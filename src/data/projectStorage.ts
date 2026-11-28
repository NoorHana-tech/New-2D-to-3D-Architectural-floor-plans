import { FloorPlanProject } from '../types/floorplan';
import {
  buildSampleFamilyVilla,
  buildSampleModernApartment,
  buildSampleNarrowLotTownhome,
  buildSampleStudioLoft,
  uid,
} from './samplePlans';

const STORAGE_KEY_LIST = 'archvision_projects_v1';
const STORAGE_KEY_ACTIVE = 'archvision_active_project_v1';

export function getSeedTemplates(): FloorPlanProject[] {
  return [
    buildSampleModernApartment(),
    buildSampleFamilyVilla(),
    buildSampleStudioLoft(),
    buildSampleNarrowLotTownhome(),
  ];
}

export function computeProjectMetrics(project: FloorPlanProject) {
  const totalAreaSqM = project.rooms.reduce((s, r) => s + r.width * r.depth, 0);
  const doorCount = project.openings.filter((o) => o.kind === 'door').length;
  const windowCount = project.openings.filter((o) => o.kind === 'window').length;

  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const r of project.rooms) {
    minX = Math.min(minX, r.x);
    minZ = Math.min(minZ, r.z);
    maxX = Math.max(maxX, r.x + r.width);
    maxZ = Math.max(maxZ, r.z + r.depth);
  }
  for (const w of project.walls) {
    minX = Math.min(minX, w.x1, w.x2);
    minZ = Math.min(minZ, w.z1, w.z2);
    maxX = Math.max(maxX, w.x1, w.x2);
    maxZ = Math.max(maxZ, w.z1, w.z2);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minZ = 0;
    maxX = 8;
    maxZ = 6;
  }

  return {
    totalAreaSqM,
    totalAreaSqFt: totalAreaSqM * 10.7639,
    spanX: Math.max(0, maxX - minX),
    spanZ: Math.max(0, maxZ - minZ),
    doorCount,
    windowCount,
    roomCount: project.rooms.length,
    wallCount: project.walls.length,
    furnitureCount: project.furniture.length,
  };
}

export function formatLength(meters: number, units: 'm' | 'ft', decimals = 1): string {
  if (units === 'ft') {
    const totalInches = Math.round(meters * 39.3701);
    const feet = Math.floor(totalInches / 12);
    const inches = totalInches % 12;
    return inches === 0 ? `${feet}'` : `${feet}' ${inches}"`;
  }
  return `${meters.toFixed(decimals)}m`;
}

export function formatArea(sqMeters: number, units: 'm' | 'ft'): string {
  if (units === 'ft') {
    return `${Math.round(sqMeters * 10.7639)} sq ft`;
  }
  return `${sqMeters.toFixed(1)} m²`;
}

export function loadStoredProjects(uid?: string): {
  projects: FloorPlanProject[];
  activeId: string;
} {
  const listKey = uid ? `${STORAGE_KEY_LIST}_${uid}` : STORAGE_KEY_LIST;
  const activeKey = uid ? `${STORAGE_KEY_ACTIVE}_${uid}` : STORAGE_KEY_ACTIVE;
  try {
    const raw = localStorage.getItem(listKey);
    const savedActive = localStorage.getItem(activeKey);
    if (raw) {
      const parsed = JSON.parse(raw) as FloorPlanProject[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const active =
          savedActive && parsed.some((p) => p.id === savedActive) ? savedActive : parsed[0].id;
        return { projects: parsed, activeId: active };
      }
    }
  } catch {
    // Ignore storage read failure
  }
  const seeds = getSeedTemplates();
  return { projects: seeds, activeId: seeds[0].id };
}

export function persistProjects(
  projects: FloorPlanProject[],
  activeId: string,
  uid?: string
): void {
  const listKey = uid ? `${STORAGE_KEY_LIST}_${uid}` : STORAGE_KEY_LIST;
  const activeKey = uid ? `${STORAGE_KEY_ACTIVE}_${uid}` : STORAGE_KEY_ACTIVE;
  try {
    localStorage.setItem(activeKey, activeId);
    localStorage.setItem(listKey, JSON.stringify(projects));
  } catch {
    // Quota exceeded — trim large embedded source underlays from projects
    try {
      const compact = projects.map((p) => {
        if (p.sourceImage && p.sourceImage.dataUrl.length > 120_000) {
          return {
            ...p,
            sourceImage: {
              ...p.sourceImage,
              dataUrl: '',
            },
          };
        }
        return p;
      });
      localStorage.setItem(listKey, JSON.stringify(compact));
    } catch {
      // Give up silently if browser storage is disabled
    }
  }
}

export function cloneProjectAsCopy(source: FloorPlanProject, newName?: string): FloorPlanProject {
  return {
    ...JSON.parse(JSON.stringify(source)),
    id: uid('proj'),
    name: newName || `${source.name} (Copy)`,
    category: 'custom',
    updatedAt: Date.now(),
  };
}
