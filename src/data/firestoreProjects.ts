import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type Unsubscribe,
  type UpdateData,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { FloorPlanProject } from '../types/floorplan';

function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (obj !== null && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return obj;
}

function sanitizeProjectForFirestore(uid: string, project: FloorPlanProject) {
  const cleanName = (project.name || 'Untitled Floor Plan').trim().slice(0, 160) || 'Untitled Floor Plan';
  const cleanUnits = project.units === 'ft' ? 'ft' : 'm';
  const cleanWallHeight = Math.max(1.8, Math.min(6.0, Number(project.wallHeight) || 2.8));
  const cleanCategory =
    project.category === 'uploaded' || project.category === 'template' ? project.category : 'custom';

  const base: Record<string, unknown> = {
    ownerId: uid,
    name: cleanName,
    units: cleanUnits,
    wallHeight: cleanWallHeight,
    category: cleanCategory,
    rooms: stripUndefined(project.rooms.slice(0, 100)),
    customWalls: stripUndefined(project.customWalls.slice(0, 200)),
    walls: stripUndefined(project.walls.slice(0, 300)),
    openings: stripUndefined(project.openings.slice(0, 300)),
    furniture: stripUndefined(project.furniture.slice(0, 300)),
    updatedAtMs: project.updatedAt || Date.now(),
  };

  if (project.description) {
    base.description = project.description.slice(0, 500);
  }
  if (project.architect) {
    base.architect = project.architect.slice(0, 120);
  }
  if (project.sourceImage) {
    base.sourceMeta = stripUndefined({
      imageWidth: project.sourceImage.imageWidth,
      imageHeight: project.sourceImage.imageHeight,
      scalePxPerMeter: project.sourceImage.scalePxPerMeter,
      offsetX: project.sourceImage.offsetX ?? 0,
      offsetZ: project.sourceImage.offsetZ ?? 0,
      cvMetrics: project.sourceImage.cvMetrics,
    });
  }
  return base;
}

function hydrateProjectFromFirestore(id: string, data: Record<string, unknown>): FloorPlanProject {
  const sourceMeta = data.sourceMeta as
    | {
        imageWidth?: number;
        imageHeight?: number;
        scalePxPerMeter?: number;
        offsetX?: number;
        offsetZ?: number;
        cvMetrics?: FloorPlanProject['sourceImage'] extends infer S
          ? S extends { cvMetrics?: infer M }
            ? M
            : never
          : never;
      }
    | undefined;

  return {
    id,
    name: String(data.name || 'Untitled Floor Plan'),
    units: data.units === 'ft' ? 'ft' : 'm',
    wallHeight: Number(data.wallHeight) || 2.8,
    category:
      data.category === 'uploaded' || data.category === 'template' ? data.category : 'custom',
    description: typeof data.description === 'string' ? data.description : undefined,
    architect: typeof data.architect === 'string' ? data.architect : undefined,
    rooms: Array.isArray(data.rooms) ? (data.rooms as FloorPlanProject['rooms']) : [],
    customWalls: Array.isArray(data.customWalls)
      ? (data.customWalls as FloorPlanProject['customWalls'])
      : [],
    walls: Array.isArray(data.walls) ? (data.walls as FloorPlanProject['walls']) : [],
    openings: Array.isArray(data.openings)
      ? (data.openings as FloorPlanProject['openings'])
      : [],
    furniture: Array.isArray(data.furniture)
      ? (data.furniture as FloorPlanProject['furniture'])
      : [],
    sourceImage: sourceMeta
      ? {
          dataUrl: '',
          imageWidth: Number(sourceMeta.imageWidth) || 0,
          imageHeight: Number(sourceMeta.imageHeight) || 0,
          scalePxPerMeter: Number(sourceMeta.scalePxPerMeter) || 40,
          offsetX: Number(sourceMeta.offsetX) || 0,
          offsetZ: Number(sourceMeta.offsetZ) || 0,
          cvMetrics: sourceMeta.cvMetrics,
        }
      : undefined,
    updatedAt: Number(data.updatedAtMs) || Date.now(),
  };
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const payload: Record<string, unknown> = {
    uid: user.uid,
    email: (user.email || '').slice(0, 254),
    displayName: (user.displayName || user.email || 'Architect').slice(0, 120),
    updatedAt: serverTimestamp(),
  };
  if (user.photoURL && user.photoURL.length <= 512) {
    payload.photoURL = user.photoURL;
  }

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const updatePayload: UpdateData<DocumentData> = {
        email: String(payload.email || ''),
        displayName: String(payload.displayName || ''),
        updatedAt: serverTimestamp(),
      };
      if (typeof payload.photoURL === 'string') {
        updatePayload.photoURL = payload.photoURL;
      }
      await updateDoc(ref, updatePayload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProjects(
  uid: string,
  onProjects: (projects: FloorPlanProject[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `users/${uid}/projects`;
  const q = query(collection(db, 'users', uid, 'projects'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        hydrateProjectFromFirestore(d.id, d.data() as Record<string, unknown>)
      );
      onProjects(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveProjectToCloud(uid: string, project: FloorPlanProject): Promise<void> {
  const safeId = project.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/projects/${safeId}`;
  const ref = doc(db, 'users', uid, 'projects', safeId);
  const base = sanitizeProjectForFirestore(uid, project);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const { ownerId: _ignoredOwner, ...updateFields } = base;
      const updatePayload: UpdateData<DocumentData> = {
        ...(updateFields as UpdateData<DocumentData>),
        updatedAt: serverTimestamp(),
      };
      await updateDoc(ref, updatePayload);
    } else {
      await setDoc(ref, {
        ...base,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProjectFromCloud(uid: string, projectId: string): Promise<void> {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/projects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
