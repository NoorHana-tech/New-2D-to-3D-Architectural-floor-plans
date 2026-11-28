import {
  FloorMaterial,
  FloorPlanProject,
  FurnitureItem,
  FurnitureType,
  Opening,
  Room,
  RoomType,
  Wall,
} from '../types/floorplan';

let idCounter = 100;
export function uid(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export const ROOM_DEFAULTS: Record<
  RoomType,
  {
    label: string;
    floorMaterial: FloorMaterial;
    wallColor: string;
    tint2D: string;
    defaultWidth: number;
    defaultDepth: number;
  }
> = {
  living: {
    label: 'Living Room',
    floorMaterial: 'hardwood',
    wallColor: '#f4f1ea',
    tint2D: 'rgba(56, 189, 248, 0.12)',
    defaultWidth: 5.4,
    defaultDepth: 4.4,
  },
  bedroom: {
    label: 'Bedroom',
    floorMaterial: 'carpet',
    wallColor: '#eef2f6',
    tint2D: 'rgba(167, 139, 250, 0.13)',
    defaultWidth: 3.8,
    defaultDepth: 3.6,
  },
  kitchen: {
    label: 'Kitchen',
    floorMaterial: 'tile',
    wallColor: '#f8fafc',
    tint2D: 'rgba(251, 191, 36, 0.12)',
    defaultWidth: 3.4,
    defaultDepth: 3.2,
  },
  bathroom: {
    label: 'Bathroom',
    floorMaterial: 'marble',
    wallColor: '#e2e8f0',
    tint2D: 'rgba(45, 212, 191, 0.14)',
    defaultWidth: 2.4,
    defaultDepth: 2.2,
  },
  dining: {
    label: 'Dining Room',
    floorMaterial: 'hardwood',
    wallColor: '#f5f0e6',
    tint2D: 'rgba(251, 146, 60, 0.12)',
    defaultWidth: 3.6,
    defaultDepth: 3.2,
  },
  study: {
    label: 'Study / Office',
    floorMaterial: 'hardwood',
    wallColor: '#eef3ef',
    tint2D: 'rgba(52, 211, 153, 0.12)',
    defaultWidth: 3.2,
    defaultDepth: 3.0,
  },
  hallway: {
    label: 'Hallway',
    floorMaterial: 'tile',
    wallColor: '#f1f5f9',
    tint2D: 'rgba(148, 163, 184, 0.14)',
    defaultWidth: 4.0,
    defaultDepth: 1.5,
  },
  balcony: {
    label: 'Balcony',
    floorMaterial: 'deck',
    wallColor: '#cbd5e1',
    tint2D: 'rgba(34, 197, 94, 0.11)',
    defaultWidth: 4.2,
    defaultDepth: 1.6,
  },
  garage: {
    label: 'Garage',
    floorMaterial: 'concrete',
    wallColor: '#e2e8f0',
    tint2D: 'rgba(100, 116, 139, 0.16)',
    defaultWidth: 5.5,
    defaultDepth: 3.5,
  },
  storage: {
    label: 'Storage / Closet',
    floorMaterial: 'concrete',
    wallColor: '#f1f5f9',
    tint2D: 'rgba(148, 163, 184, 0.12)',
    defaultWidth: 2.0,
    defaultDepth: 1.8,
  },
};

export const FURNITURE_CATALOG: Record<
  FurnitureType,
  { label: string; width: number; depth: number; height: number; color: string; category: string }
> = {
  sofa: { label: '3-Seat Sofa', width: 2.1, depth: 0.9, height: 0.82, color: '#475569', category: 'Living' },
  armchair: { label: 'Armchair', width: 0.85, depth: 0.85, height: 0.8, color: '#64748b', category: 'Living' },
  coffee_table: { label: 'Coffee Table', width: 1.2, depth: 0.65, height: 0.42, color: '#92613a', category: 'Living' },
  tv_console: { label: 'TV Console', width: 1.8, depth: 0.45, height: 0.55, color: '#334155', category: 'Living' },
  rug: { label: 'Area Rug', width: 2.4, depth: 1.6, height: 0.02, color: '#cbd5e1', category: 'Living' },
  bed: { label: 'Queen Bed', width: 1.65, depth: 2.05, height: 0.95, color: '#6366f1', category: 'Bedroom' },
  single_bed: { label: 'Single Bed', width: 1.05, depth: 1.95, height: 0.85, color: '#818cf8', category: 'Bedroom' },
  wardrobe: { label: 'Wardrobe', width: 1.4, depth: 0.6, height: 2.0, color: '#78583e', category: 'Bedroom' },
  dining_table: { label: 'Dining Set', width: 1.6, depth: 0.95, height: 0.75, color: '#8b5e3c', category: 'Dining' },
  kitchen_counter: { label: 'Kitchen Counter', width: 2.2, depth: 0.65, height: 0.9, color: '#e2e8f0', category: 'Kitchen' },
  kitchen_island: { label: 'Kitchen Island', width: 1.8, depth: 0.95, height: 0.9, color: '#cbd5e1', category: 'Kitchen' },
  fridge: { label: 'Refrigerator', width: 0.75, depth: 0.72, height: 1.85, color: '#94a3b8', category: 'Kitchen' },
  stove: { label: 'Cooktop & Oven', width: 0.75, depth: 0.65, height: 0.9, color: '#334155', category: 'Kitchen' },
  toilet: { label: 'Toilet', width: 0.45, depth: 0.68, height: 0.76, color: '#f8fafc', category: 'Bath' },
  bathtub: { label: 'Bathtub', width: 1.65, depth: 0.78, height: 0.58, color: '#f8fafc', category: 'Bath' },
  shower: { label: 'Walk-in Shower', width: 1.0, depth: 1.0, height: 2.1, color: '#bae6fd', category: 'Bath' },
  vanity: { label: 'Sink Vanity', width: 0.95, depth: 0.52, height: 0.85, color: '#cbd5e1', category: 'Bath' },
  desk: { label: 'Work Desk', width: 1.4, depth: 0.7, height: 0.75, color: '#855e42', category: 'Office' },
  washer_dryer: { label: 'Washer & Dryer', width: 1.35, depth: 0.7, height: 0.88, color: '#e2e8f0', category: 'Utility' },
  fireplace: { label: 'Fireplace', width: 1.5, depth: 0.55, height: 1.35, color: '#78716c', category: 'Living' },
  plant: { label: 'Indoor Plant', width: 0.45, depth: 0.45, height: 1.15, color: '#16a34a', category: 'Decor' },
};

const EPS = 0.08;

interface AxisSeg {
  axis: 'h' | 'v';
  coord: number; // z for h, x for v
  start: number; // min x for h, min z for v
  end: number;   // max x for h, max z for v
  roomCount: number;
  isRailing: boolean;
}

interface RawEdgeSeg {
  c: number;
  a: number;
  b: number;
  isBalcony: boolean;
  isOpen: boolean;
  isEnclosedType: boolean;
}

const OPEN_PLAN_TYPES = new Set<RoomType>(['living', 'dining', 'kitchen', 'hallway']);

/**
 * Generates clean merged exterior + interior walls from axis-aligned rooms,
 * respects open-concept room boundaries & porch railings, combines with custom walls,
 * and snaps openings onto nearest orientation-matched wall segments.
 */
export function syncPlanGeometry(
  rooms: Room[],
  customWalls: Wall[],
  openings: Opening[],
  wallHeight = 2.8
): { walls: Wall[]; openings: Opening[] } {
  const rawHoriz: RawEdgeSeg[] = [];
  const rawVert: RawEdgeSeg[] = [];

  for (const r of rooms) {
    const open = new Set(r.openEdges ?? []);
    const isBalcony = r.type === 'balcony';
    const isEnclosedType = !isBalcony && !OPEN_PLAN_TYPES.has(r.type);

    rawHoriz.push({ c: r.z, a: r.x, b: r.x + r.width, isBalcony, isOpen: open.has('n'), isEnclosedType });
    rawHoriz.push({ c: r.z + r.depth, a: r.x, b: r.x + r.width, isBalcony, isOpen: open.has('s'), isEnclosedType });
    rawVert.push({ c: r.x, a: r.z, b: r.z + r.depth, isBalcony, isOpen: open.has('w'), isEnclosedType });
    rawVert.push({ c: r.x + r.width, a: r.z, b: r.z + r.depth, isBalcony, isOpen: open.has('e'), isEnclosedType });
  }

  const mergeAxis = (items: RawEdgeSeg[], axis: 'h' | 'v'): AxisSeg[] => {
    const groups: { c: number; segs: RawEdgeSeg[] }[] = [];
    for (const item of items) {
      const a = Math.min(item.a, item.b);
      const b = Math.max(item.a, item.b);
      if (b - a < 0.05) continue;
      let grp = groups.find((g) => Math.abs(g.c - item.c) <= EPS);
      if (!grp) {
        grp = { c: item.c, segs: [] };
        groups.push(grp);
      }
      grp.segs.push({ ...item, a, b });
    }

    const result: AxisSeg[] = [];
    for (const g of groups) {
      const pts = new Set<number>();
      for (const s of g.segs) {
        pts.add(Math.round(s.a * 100) / 100);
        pts.add(Math.round(s.b * 100) / 100);
      }
      const sorted = Array.from(pts).sort((x, y) => x - y);
      const elementary: { a: number; b: number; roomCount: number; isRailing: boolean }[] = [];

      for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i];
        const b = sorted[i + 1];
        if (b - a < 0.05) continue;
        const mid = (a + b) / 2;
        const covering = g.segs.filter((s) => s.a <= mid + 0.02 && s.b >= mid - 0.02);
        if (covering.length === 0) continue;

        const openCount = covering.filter((s) => s.isOpen).length;
        const closedPrivateCount = covering.filter((s) => !s.isOpen && s.isEnclosedType).length;
        const solidIndoorCount = covering.filter((s) => !s.isOpen && !s.isBalcony).length;
        const balconyCount = covering.filter((s) => !s.isOpen && s.isBalcony).length;

        // Open-concept boundary between open-plan rooms (never opens private bedrooms/baths/garages)
        if (openCount > 0 && closedPrivateCount === 0 && covering.length >= 2) {
          continue;
        }
        // Single-sided open edge on open-plan room (only skip if not an exterior boundary)
        if (openCount > 0 && solidIndoorCount === 0 && balconyCount === 0) {
          continue;
        }

        if (solidIndoorCount > 0) {
          elementary.push({ a, b, roomCount: solidIndoorCount + balconyCount, isRailing: false });
        } else if (balconyCount > 0) {
          elementary.push({ a, b, roomCount: 1, isRailing: true });
        }
      }

      for (const el of elementary) {
        const isShared = el.roomCount >= 2;
        const prev = result[result.length - 1];
        if (
          prev &&
          prev.axis === axis &&
          Math.abs(prev.coord - g.c) <= EPS &&
          Math.abs(prev.end - el.a) <= 0.04 &&
          (prev.roomCount >= 2) === isShared &&
          prev.isRailing === el.isRailing
        ) {
          prev.end = el.b;
        } else {
          result.push({
            axis,
            coord: Math.round(g.c * 100) / 100,
            start: el.a,
            end: el.b,
            roomCount: el.roomCount,
            isRailing: el.isRailing,
          });
        }
      }
    }
    return result;
  };

  const hSegs = mergeAxis(rawHoriz, 'h');
  const vSegs = mergeAxis(rawVert, 'v');

  const generatedWalls: Wall[] = [
    ...hSegs.map((s, idx) => ({
      id: `wall_h_${idx}`,
      x1: s.start,
      z1: s.coord,
      x2: s.end,
      z2: s.coord,
      thickness: s.isRailing ? 0.1 : s.roomCount >= 2 ? 0.14 : 0.22,
      height: s.isRailing ? 0.95 : wallHeight,
      isExterior: s.roomCount < 2,
      isCustom: false,
      isRailing: s.isRailing,
    })),
    ...vSegs.map((s, idx) => ({
      id: `wall_v_${idx}`,
      x1: s.coord,
      z1: s.start,
      x2: s.coord,
      z2: s.end,
      thickness: s.isRailing ? 0.1 : s.roomCount >= 2 ? 0.14 : 0.22,
      height: s.isRailing ? 0.95 : wallHeight,
      isExterior: s.roomCount < 2,
      isCustom: false,
      isRailing: s.isRailing,
    })),
  ];

  const allWalls = [...generatedWalls, ...customWalls.map((w) => ({ ...w, height: w.height || wallHeight }))];

  // Snap each opening to closest orientation-compatible wall segment
  const snappedOpenings = openings.map((op) => {
    let bestWall: Wall | null = null;
    let bestScore = 0.95;
    let bestProjX = op.x;
    let bestProjZ = op.z;
    let bestAngle = op.angle;

    for (const w of allWalls) {
      if (w.isRailing) continue;
      const dx = w.x2 - w.x1;
      const dz = w.z2 - w.z1;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 0.04) continue;
      const len = Math.sqrt(lenSq);
      let t = ((op.x - w.x1) * dx + (op.z - w.z1) * dz) / lenSq;
      const margin = Math.min(0.45, (op.width * 0.5 + 0.06) / len);
      if (len > op.width + 0.12) {
        t = Math.max(margin, Math.min(1 - margin, t));
      } else {
        t = 0.5;
      }
      const px = w.x1 + t * dx;
      const pz = w.z1 + t * dz;
      const dist = Math.hypot(op.x - px, op.z - pz);
      const wallAngle = Math.atan2(dz, dx);
      const alignment = Math.abs(Math.cos(op.angle - wallAngle));
      const orientPenalty = alignment < 0.7 ? 0.45 : 0;
      const score = dist + orientPenalty;
      if (score < bestScore && dist < 0.85) {
        bestScore = score;
        bestWall = w;
        bestProjX = px;
        bestProjZ = pz;
        bestAngle = wallAngle;
      }
    }

    if (bestWall) {
      return {
        ...op,
        x: Math.round(bestProjX * 100) / 100,
        z: Math.round(bestProjZ * 100) / 100,
        angle: bestAngle,
        wallId: bestWall.id,
      };
    }
    return { ...op, wallId: undefined };
  });

  return { walls: allWalls, openings: snappedOpenings };
}

/**
 * Generates sensible starter furniture for a room based on its type and dimensions.
 */
export function generateFurnitureForRoom(room: Room): FurnitureItem[] {
  const items: FurnitureItem[] = [];
  const cx = room.x + room.width / 2;
  const cz = room.z + room.depth / 2;
  const pad = 0.35;

  const make = (
    type: FurnitureType,
    x: number,
    z: number,
    rotation = 0,
    overrideSize?: Partial<{ width: number; depth: number }>
  ): FurnitureItem => {
    const spec = FURNITURE_CATALOG[type];
    return {
      id: uid('furn'),
      type,
      label: spec.label,
      roomId: room.id,
      x: Math.round(x * 100) / 100,
      z: Math.round(z * 100) / 100,
      width: overrideSize?.width ?? spec.width,
      depth: overrideSize?.depth ?? spec.depth,
      height: spec.height,
      rotation,
      color: spec.color,
    };
  };

  switch (room.type) {
    case 'living': {
      const sofaW = Math.min(2.2, Math.max(1.5, room.width * 0.45));
      items.push(make('rug', cx, cz + 0.1, 0, { width: Math.min(2.6, room.width * 0.55), depth: Math.min(1.8, room.depth * 0.45) }));
      items.push(make('sofa', cx, room.z + room.depth - 0.65, 0, { width: sofaW }));
      items.push(make('coffee_table', cx, cz + 0.15, 0));
      items.push(make('tv_console', cx, room.z + 0.42, 0, { width: Math.min(1.9, room.width * 0.4) }));
      if (room.width >= 4.2) {
        items.push(make('armchair', cx - sofaW * 0.68, cz + 0.1, Math.PI / 2));
        items.push(make('plant', room.x + pad + 0.15, room.z + pad + 0.15, 0));
      }
      break;
    }
    case 'bedroom': {
      const useQueen = room.width >= 3.0 && room.depth >= 3.0;
      const bedType: FurnitureType = useQueen ? 'bed' : 'single_bed';
      items.push(make(bedType, cx, room.z + 1.15, 0));
      if (room.width >= 3.2) {
        items.push(make('wardrobe', room.x + room.width - 0.4, cz + 0.5, Math.PI / 2));
      }
      if (room.width >= 3.6 && room.depth >= 3.4) {
        items.push(make('plant', room.x + 0.45, room.z + room.depth - 0.45, 0));
      }
      break;
    }
    case 'kitchen': {
      items.push(
        make('kitchen_counter', cx - 0.25, room.z + 0.42, 0, {
          width: Math.min(2.4, Math.max(1.4, room.width - 1.1)),
        })
      );
      items.push(make('fridge', room.x + room.width - 0.5, room.z + 0.46, 0));
      items.push(make('stove', room.x + 0.52, room.z + room.depth - 0.45, Math.PI));
      break;
    }
    case 'dining': {
      items.push(make('dining_table', cx, cz, 0));
      items.push(make('plant', room.x + 0.42, room.z + 0.42, 0));
      break;
    }
    case 'bathroom': {
      items.push(make('vanity', room.x + 0.58, room.z + 0.36, 0));
      items.push(make('toilet', room.x + room.width - 0.42, room.z + 0.44, 0));
      if (room.width >= 2.1 && room.depth >= 2.0) {
        items.push(make('bathtub', cx, room.z + room.depth - 0.48, 0, { width: Math.min(1.65, room.width - 0.4) }));
      }
      break;
    }
    case 'study': {
      items.push(make('desk', cx, room.z + 0.55, 0));
      items.push(make('plant', room.x + room.width - 0.42, room.z + room.depth - 0.42, 0));
      break;
    }
    default:
      break;
  }

  return items;
}

export function buildSampleModernApartment(): FloorPlanProject {
  const rooms: Room[] = [
    {
      id: 'room_living',
      name: 'Living Room',
      type: 'living',
      x: 0,
      z: 0,
      width: 5.4,
      depth: 4.4,
      floorMaterial: 'hardwood',
      wallColor: '#f4f1ea',
    },
    {
      id: 'room_dining',
      name: 'Dining Area',
      type: 'dining',
      x: 5.4,
      z: 0,
      width: 3.4,
      depth: 2.6,
      floorMaterial: 'hardwood',
      wallColor: '#f5f0e6',
    },
    {
      id: 'room_kitchen',
      name: 'Kitchen',
      type: 'kitchen',
      x: 5.4,
      z: 2.6,
      width: 3.4,
      depth: 3.2,
      floorMaterial: 'tile',
      wallColor: '#f8fafc',
    },
    {
      id: 'room_hall',
      name: 'Hallway',
      type: 'hallway',
      x: 3.4,
      z: 4.4,
      width: 2.0,
      depth: 3.4,
      floorMaterial: 'tile',
      wallColor: '#f1f5f9',
    },
    {
      id: 'room_bed1',
      name: 'Master Bedroom',
      type: 'bedroom',
      x: 0,
      z: 4.4,
      width: 3.4,
      depth: 3.4,
      floorMaterial: 'carpet',
      wallColor: '#eef2f6',
    },
    {
      id: 'room_bath',
      name: 'Bathroom',
      type: 'bathroom',
      x: 5.4,
      z: 5.8,
      width: 3.4,
      depth: 2.0,
      floorMaterial: 'marble',
      wallColor: '#e2e8f0',
    },
  ];

  const openings: Opening[] = [
    // Main entry door into Living Room
    { id: 'op_entry', kind: 'door', x: 1.1, z: 0, angle: 0, width: 1.0, height: 2.15, sillHeight: 0, swing: 'left' },
    // Living <-> Dining wide opening/door
    { id: 'op_ld', kind: 'door', x: 5.4, z: 1.3, angle: Math.PI / 2, width: 1.4, height: 2.2, sillHeight: 0, swing: 'right' },
    // Dining <-> Kitchen
    { id: 'op_dk', kind: 'door', x: 7.1, z: 2.6, angle: 0, width: 1.1, height: 2.15, sillHeight: 0, swing: 'left' },
    // Living <-> Hallway
    { id: 'op_lh', kind: 'door', x: 4.4, z: 4.4, angle: 0, width: 1.0, height: 2.15, sillHeight: 0, swing: 'right' },
    // Hallway <-> Master Bedroom
    { id: 'op_hb1', kind: 'door', x: 3.4, z: 5.6, angle: Math.PI / 2, width: 0.9, height: 2.1, sillHeight: 0, swing: 'left' },
    // Hallway <-> Bathroom
    { id: 'op_hbath', kind: 'door', x: 5.4, z: 6.8, angle: Math.PI / 2, width: 0.82, height: 2.1, sillHeight: 0, swing: 'left' },
    // Windows
    { id: 'op_w1', kind: 'window', x: 3.2, z: 0, angle: 0, width: 1.8, height: 1.35, sillHeight: 0.85 },
    { id: 'op_w2', kind: 'window', x: 0, z: 2.2, angle: Math.PI / 2, width: 1.6, height: 1.35, sillHeight: 0.85 },
    { id: 'op_w3', kind: 'window', x: 8.8, z: 1.3, angle: Math.PI / 2, width: 1.4, height: 1.3, sillHeight: 0.9 },
    { id: 'op_w4', kind: 'window', x: 8.8, z: 4.2, angle: Math.PI / 2, width: 1.3, height: 1.15, sillHeight: 1.05 },
    { id: 'op_w5', kind: 'window', x: 1.7, z: 7.8, angle: 0, width: 1.5, height: 1.3, sillHeight: 0.9 },
    { id: 'op_w6', kind: 'window', x: 7.1, z: 7.8, angle: 0, width: 0.9, height: 0.8, sillHeight: 1.35 },
  ];

  const wallHeight = 2.8;
  const { walls, openings: snappedOpenings } = syncPlanGeometry(rooms, [], openings, wallHeight);
  const furniture = rooms.flatMap((r) => generateFurnitureForRoom(r));

  return {
    id: 'sample_modern_2bhk',
    name: 'Modern Courtyard Apartment',
    units: 'm',
    wallHeight,
    rooms,
    customWalls: [],
    walls,
    openings: snappedOpenings,
    furniture,
    category: 'template',
    description: 'Open living-dining layout with private master bedroom suite and central corridor.',
    updatedAt: Date.now() - 86400_000 * 3,
  };
}

export function buildSampleFamilyVilla(): FloorPlanProject {
  const rooms: Room[] = [
    { id: 'v_living', name: 'Living Room', type: 'living', x: 0, z: 0, width: 6.0, depth: 4.6, floorMaterial: 'hardwood', wallColor: '#f5f2eb' },
    { id: 'v_kitchen', name: 'Kitchen', type: 'kitchen', x: 6.0, z: 0, width: 3.6, depth: 3.4, floorMaterial: 'tile', wallColor: '#f8fafc' },
    { id: 'v_dining', name: 'Dining Room', type: 'dining', x: 6.0, z: 3.4, width: 3.6, depth: 2.8, floorMaterial: 'hardwood', wallColor: '#f4efe6' },
    { id: 'v_study', name: 'Home Office', type: 'study', x: 0, z: 4.6, width: 3.2, depth: 3.2, floorMaterial: 'hardwood', wallColor: '#eef3ef' },
    { id: 'v_hall', name: 'Central Hall', type: 'hallway', x: 3.2, z: 4.6, width: 2.8, depth: 1.6, floorMaterial: 'marble', wallColor: '#f1f5f9' },
    { id: 'v_bed1', name: 'Master Bedroom', type: 'bedroom', x: 3.2, z: 6.2, width: 4.0, depth: 3.6, floorMaterial: 'carpet', wallColor: '#eef2f6' },
    { id: 'v_bath', name: 'Main Bathroom', type: 'bathroom', x: 7.2, z: 6.2, width: 2.4, depth: 3.6, floorMaterial: 'marble', wallColor: '#e2e8f0' },
  ];

  const openings: Opening[] = [
    { id: 'vo_1', kind: 'door', x: 1.2, z: 0, angle: 0, width: 1.05, height: 2.2, sillHeight: 0, swing: 'left' },
    { id: 'vo_2', kind: 'door', x: 6.0, z: 1.7, angle: Math.PI / 2, width: 1.1, height: 2.15, sillHeight: 0, swing: 'left' },
    { id: 'vo_3', kind: 'door', x: 6.0, z: 4.1, angle: Math.PI / 2, width: 1.2, height: 2.15, sillHeight: 0, swing: 'right' },
    { id: 'vo_4', kind: 'door', x: 4.6, z: 4.6, angle: 0, width: 1.1, height: 2.15, sillHeight: 0, swing: 'left' },
    { id: 'vo_5', kind: 'door', x: 3.2, z: 5.4, angle: Math.PI / 2, width: 0.9, height: 2.1, sillHeight: 0, swing: 'left' },
    { id: 'vo_6', kind: 'door', x: 4.6, z: 6.2, angle: 0, width: 0.95, height: 2.1, sillHeight: 0, swing: 'right' },
    { id: 'vo_7', kind: 'door', x: 7.2, z: 7.8, angle: Math.PI / 2, width: 0.85, height: 2.1, sillHeight: 0, swing: 'left' },
    { id: 'vw_1', kind: 'window', x: 3.6, z: 0, angle: 0, width: 2.0, height: 1.4, sillHeight: 0.85 },
    { id: 'vw_2', kind: 'window', x: 0, z: 2.3, angle: Math.PI / 2, width: 1.8, height: 1.4, sillHeight: 0.85 },
    { id: 'vw_3', kind: 'window', x: 9.6, z: 1.7, angle: Math.PI / 2, width: 1.4, height: 1.25, sillHeight: 0.95 },
    { id: 'vw_4', kind: 'window', x: 9.6, z: 4.8, angle: Math.PI / 2, width: 1.4, height: 1.35, sillHeight: 0.85 },
    { id: 'vw_5', kind: 'window', x: 5.2, z: 9.8, angle: 0, width: 1.6, height: 1.35, sillHeight: 0.85 },
    { id: 'vw_6', kind: 'window', x: 1.6, z: 7.8, angle: 0, width: 1.4, height: 1.3, sillHeight: 0.9 },
  ];

  const wallHeight = 2.9;
  const { walls, openings: snappedOpenings } = syncPlanGeometry(rooms, [], openings, wallHeight);
  const furniture = rooms.flatMap((r) => generateFurnitureForRoom(r));

  return {
    id: 'sample_villa',
    name: 'Executive Residence Plan',
    units: 'm',
    wallHeight,
    rooms,
    customWalls: [],
    walls,
    openings: snappedOpenings,
    furniture,
    category: 'template',
    description: 'Single-level executive residence featuring dedicated home office, generous kitchen, and spacious lounge.',
    updatedAt: Date.now() - 86400_000 * 2,
  };
}

export function buildSampleStudioLoft(): FloorPlanProject {
  const rooms: Room[] = [
    { id: 's_living', name: 'Studio Living', type: 'living', x: 0, z: 0, width: 4.8, depth: 4.2, floorMaterial: 'hardwood', wallColor: '#f3f1ed' },
    { id: 's_kitchen', name: 'Open Kitchen', type: 'kitchen', x: 4.8, z: 0, width: 3.0, depth: 2.8, floorMaterial: 'tile', wallColor: '#f8fafc' },
    { id: 's_bath', name: 'Bath Suite', type: 'bathroom', x: 4.8, z: 2.8, width: 3.0, depth: 1.4, floorMaterial: 'marble', wallColor: '#e2e8f0' },
  ];

  const openings: Opening[] = [
    { id: 'so_1', kind: 'door', x: 1.0, z: 0, angle: 0, width: 0.95, height: 2.15, sillHeight: 0, swing: 'left' },
    { id: 'so_2', kind: 'door', x: 4.8, z: 1.4, angle: Math.PI / 2, width: 1.3, height: 2.15, sillHeight: 0, swing: 'right' },
    { id: 'so_3', kind: 'door', x: 4.8, z: 3.5, angle: Math.PI / 2, width: 0.8, height: 2.1, sillHeight: 0, swing: 'left' },
    { id: 'sw_1', kind: 'window', x: 2.8, z: 0, angle: 0, width: 1.8, height: 1.4, sillHeight: 0.85 },
    { id: 'sw_2', kind: 'window', x: 2.4, z: 4.2, angle: 0, width: 2.0, height: 1.45, sillHeight: 0.8 },
    { id: 'sw_3', kind: 'window', x: 7.8, z: 1.4, angle: Math.PI / 2, width: 1.2, height: 1.2, sillHeight: 0.95 },
  ];

  const wallHeight = 2.8;
  const { walls, openings: snappedOpenings } = syncPlanGeometry(rooms, [], openings, wallHeight);
  const furniture = rooms.flatMap((r) => generateFurnitureForRoom(r));

  return {
    id: 'sample_studio',
    name: 'Compact Urban Studio',
    units: 'm',
    wallHeight,
    rooms,
    customWalls: [],
    walls,
    openings: snappedOpenings,
    furniture,
    category: 'template',
    description: 'Efficient 33 m² city studio maximizing daylight and open-kitchen circulation.',
    updatedAt: Date.now() - 86400_000,
  };
}

export function buildSampleNarrowLotTownhome(): FloorPlanProject {
  const rooms: Room[] = [
    { id: 'nl_bed1', name: 'Rear Bedroom 1', type: 'bedroom', x: 0, z: 0, width: 3.0, depth: 3.0, floorMaterial: 'carpet', wallColor: '#eef2f6' },
    { id: 'nl_bed2', name: 'Rear Bedroom 2', type: 'bedroom', x: 3.0, z: 0, width: 3.1, depth: 3.0, floorMaterial: 'carpet', wallColor: '#eef2f6' },
    { id: 'nl_bath1', name: 'West Bath', type: 'bathroom', x: 0, z: 3.0, width: 1.8, depth: 2.2, floorMaterial: 'marble', wallColor: '#e2e8f0' },
    { id: 'nl_hall', name: 'Central Spine', type: 'hallway', x: 1.8, z: 3.0, width: 1.3, depth: 4.6, floorMaterial: 'tile', wallColor: '#f1f5f9', openEdges: ['s'] },
    { id: 'nl_bath2', name: 'East Bath', type: 'bathroom', x: 3.1, z: 3.0, width: 1.6, depth: 1.8, floorMaterial: 'marble', wallColor: '#e2e8f0' },
    { id: 'nl_ots', name: 'Light Well', type: 'balcony', x: 4.7, z: 3.0, width: 1.4, depth: 1.8, floorMaterial: 'deck', wallColor: '#cbd5e1' },
    { id: 'nl_bed3', name: 'Guest Bedroom', type: 'bedroom', x: 3.1, z: 4.8, width: 3.0, depth: 2.8, floorMaterial: 'carpet', wallColor: '#eef2f6' },
    { id: 'nl_dining', name: 'Dining Hall', type: 'dining', x: 0, z: 5.2, width: 3.1, depth: 2.8, floorMaterial: 'hardwood', wallColor: '#f5f0e6', openEdges: ['e', 's'] },
    { id: 'nl_living', name: 'Drawing Room', type: 'living', x: 3.1, z: 7.6, width: 3.0, depth: 2.8, floorMaterial: 'hardwood', wallColor: '#f4f1ea', openEdges: ['w'] },
    { id: 'nl_kitchen', name: 'Kitchen', type: 'kitchen', x: 0, z: 8.0, width: 3.1, depth: 2.6, floorMaterial: 'tile', wallColor: '#f8fafc', openEdges: ['n'] },
    { id: 'nl_garage', name: 'Covered Parking', type: 'garage', x: 3.1, z: 10.4, width: 3.0, depth: 3.4, floorMaterial: 'concrete', wallColor: '#e2e8f0' },
    { id: 'nl_porch', name: 'Entry Porch', type: 'balcony', x: 0, z: 10.6, width: 3.1, depth: 3.2, floorMaterial: 'deck', wallColor: '#cbd5e1' },
  ];

  const openings: Opening[] = [
    { id: 'nl_d1', kind: 'door', x: 2.3, z: 3.0, angle: 0, width: 0.9, height: 2.1, sillHeight: 0, swing: 'left' },
    { id: 'nl_d2', kind: 'door', x: 3.6, z: 3.0, angle: 0, width: 0.9, height: 2.1, sillHeight: 0, swing: 'right' },
    { id: 'nl_d3', kind: 'door', x: 1.8, z: 4.1, angle: Math.PI / 2, width: 0.82, height: 2.1, sillHeight: 0, swing: 'left' },
    { id: 'nl_d4', kind: 'door', x: 3.1, z: 3.9, angle: Math.PI / 2, width: 0.82, height: 2.1, sillHeight: 0, swing: 'right' },
    { id: 'nl_d5', kind: 'door', x: 3.1, z: 6.2, angle: Math.PI / 2, width: 0.9, height: 2.1, sillHeight: 0, swing: 'left' },
    { id: 'nl_d6', kind: 'door', x: 3.1, z: 9.0, angle: Math.PI / 2, width: 1.0, height: 2.15, sillHeight: 0, swing: 'left' },
    { id: 'nl_dg', kind: 'door', subtype: 'garage_door', x: 4.6, z: 13.8, angle: 0, width: 2.5, height: 2.25, sillHeight: 0 },
    { id: 'nl_w1', kind: 'window', x: 1.5, z: 0, angle: 0, width: 1.4, height: 1.3, sillHeight: 0.9 },
    { id: 'nl_w2', kind: 'window', x: 4.5, z: 0, angle: 0, width: 1.4, height: 1.3, sillHeight: 0.9 },
    { id: 'nl_w3', kind: 'window', x: 0, z: 6.6, angle: Math.PI / 2, width: 1.3, height: 1.3, sillHeight: 0.9 },
    { id: 'nl_w4', kind: 'window', x: 0, z: 9.3, angle: Math.PI / 2, width: 1.2, height: 1.2, sillHeight: 1.0 },
    { id: 'nl_w5', kind: 'window', x: 6.1, z: 9.0, angle: Math.PI / 2, width: 1.4, height: 1.3, sillHeight: 0.9 },
  ];

  const wallHeight = 2.9;
  const { walls, openings: snappedOpenings } = syncPlanGeometry(rooms, [], openings, wallHeight);
  const furniture = rooms.flatMap((r) => generateFurnitureForRoom(r));

  return {
    id: 'sample_narrow_lot',
    name: 'Narrow Lot 3-Bedroom Townhome',
    units: 'ft',
    wallHeight,
    rooms,
    customWalls: [],
    walls,
    openings: snappedOpenings,
    furniture,
    category: 'template',
    description: '20×45 ft narrow-lot residence with covered parking, 3 bedrooms, courtyard light well, and open kitchen-dining spine.',
    updatedAt: Date.now() - 86400_000 * 4,
  };
}

export function createBlankProject(name = 'Untitled Floor Plan'): FloorPlanProject {
  const rooms: Room[] = [
    {
      id: uid('room'),
      name: 'Main Space',
      type: 'living',
      x: 0,
      z: 0,
      width: 5.4,
      depth: 4.4,
      floorMaterial: 'hardwood',
      wallColor: '#f4f1ea',
    },
  ];
  const openings: Opening[] = [
    {
      id: uid('op'),
      kind: 'door',
      x: 1.2,
      z: 0,
      angle: 0,
      width: 0.95,
      height: 2.15,
      sillHeight: 0,
      swing: 'left',
    },
    {
      id: uid('op'),
      kind: 'window',
      x: 3.4,
      z: 0,
      angle: 0,
      width: 1.6,
      height: 1.35,
      sillHeight: 0.85,
    },
  ];
  const wallHeight = 2.8;
  const { walls, openings: snappedOpenings } = syncPlanGeometry(rooms, [], openings, wallHeight);
  return {
    id: uid('proj'),
    name,
    units: 'm',
    wallHeight,
    rooms,
    customWalls: [],
    walls,
    openings: snappedOpenings,
    furniture: generateFurnitureForRoom(rooms[0]),
    category: 'custom',
    description: 'Custom architectural plan.',
    updatedAt: Date.now(),
  };
}

/**
 * Renders a crisp raster architectural 2D floor plan PNG data URL from a project,
 * so users can test the real Computer Vision pipeline on realistic architectural blueprints
 * with one click (and also upload their own images!).
 */
export function renderProjectAsBlueprintImage(project: FloorPlanProject): string {
  const pxPerMeter = 42;
  const pad = 64;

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
  if (!Number.isFinite(minX)) {
    minX = 0; minZ = 0; maxX = 10; maxZ = 8;
  }

  const widthPx = Math.round((maxX - minX) * pxPerMeter + pad * 2);
  const heightPx = Math.round((maxZ - minZ) * pxPerMeter + pad * 2);

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d')!;

  // Paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, widthPx, heightPx);

  // Subtle architectural grid
  ctx.strokeStyle = '#eef2f6';
  ctx.lineWidth = 1;
  for (let x = pad % pxPerMeter; x < widthPx; x += pxPerMeter) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, heightPx);
    ctx.stroke();
  }
  for (let y = pad % pxPerMeter; y < heightPx; y += pxPerMeter) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(widthPx, y);
    ctx.stroke();
  }

  const tx = (x: number) => pad + (x - minX) * pxPerMeter;
  const ty = (z: number) => pad + (z - minZ) * pxPerMeter;

  // Room labels (light gray so CV ignores text while flood-fill finds rooms)
  ctx.font = '600 13px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const r of project.rooms) {
    const cx = tx(r.x + r.width / 2);
    const cy = ty(r.z + r.depth / 2);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(r.name.toUpperCase(), cx, cy - 8);
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.fillText(`${r.width.toFixed(1)}m x ${r.depth.toFixed(1)}m`, cx, cy + 9);
    ctx.font = '600 13px Inter, system-ui, sans-serif';
  }

  // Draw solid dark walls
  ctx.strokeStyle = '#0f172a';
  ctx.lineCap = 'square';
  for (const w of project.walls) {
    ctx.lineWidth = Math.max(6, w.thickness * pxPerMeter);
    ctx.beginPath();
    ctx.moveTo(tx(w.x1), ty(w.z1));
    ctx.lineTo(tx(w.x2), ty(w.z2));
    ctx.stroke();
  }

  // Carve openings + draw CAD symbols (door swing arcs & window glazing lines)
  for (const op of project.openings) {
    ctx.save();
    ctx.translate(tx(op.x), ty(op.z));
    ctx.rotate(op.angle);
    const wPx = op.width * pxPerMeter;

    // Clear wall under opening
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-wPx / 2, -10, wPx, 20);

    if (op.kind === 'window') {
      // Double thin cyan-slate glass lines for CV window detection
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(-wPx / 2, -3, wPx, 6);
    } else {
      // Door jambs + thin leaf + quarter-circle swing arc
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-wPx / 2, 0);
      ctx.lineTo(-wPx / 2, -wPx);
      ctx.stroke();

      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-wPx / 2, 0, wPx, -Math.PI / 2, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}
