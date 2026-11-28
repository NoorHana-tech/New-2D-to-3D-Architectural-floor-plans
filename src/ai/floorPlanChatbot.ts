import {
  FloorMaterial,
  FloorPlanProject,
  Opening,
  Room,
  RoomType,
} from '../types/floorplan';
import {
  ROOM_DEFAULTS,
  generateFurnitureForRoom,
  syncPlanGeometry,
  uid,
} from '../data/samplePlans';

export interface ChatbotExecutionResult {
  reply: string;
  updatedProject: FloorPlanProject | null;
  actionSummary?: string;
  changesCount: number;
  suggestions: string[];
}

const ROOM_SYNONYMS: { keywords: string[]; type: RoomType }[] = [
  { keywords: ['living room', 'living', 'lounge', 'iving room', 'drawing room', 'cathedral', 'great room', 'family room', 'sitting room'], type: 'living' },
  { keywords: ['master bedroom', 'master bed', 'primary bedroom', 'bedroom', 'bed room', 'guest room', 'guest bedroom'], type: 'bedroom' },
  { keywords: ['kitchen', 'kitchenette', 'galley'], type: 'kitchen' },
  { keywords: ['master bathroom', 'master bath', 'bathroom', 'bath', 'washroom', 'restroom', 'toilet', 'wc', 'powder room', 'ensuite'], type: 'bathroom' },
  { keywords: ['dining room', 'dining area', 'dining', 'breakfast nook', 'breakfast room'], type: 'dining' },
  { keywords: ['study', 'office', 'home office', 'workspace', 'den', 'library'], type: 'study' },
  { keywords: ['hallway', 'corridor', 'hall', 'foyer', 'entry', 'entryway', 'staircase', 'stair', 'landing'], type: 'hallway' },
  { keywords: ['balcony', 'terrace', 'patio', 'deck', 'covered porch', 'porch', 'veranda', 'sunroom'], type: 'balcony' },
  { keywords: ['garage', 'carport', 'car port'], type: 'garage' },
  { keywords: ['storage', 'closet', 'pantry', 'utility', 'laundry', 'mud room', 'mudroom', 'mechanical'], type: 'storage' },
];

const MATERIAL_SYNONYMS: { keywords: string[]; material: FloorMaterial }[] = [
  { keywords: ['hardwood', 'wood', 'oak', 'parquet', 'timber'], material: 'hardwood' },
  { keywords: ['tile', 'ceramic', 'porcelain'], material: 'tile' },
  { keywords: ['marble', 'granite', 'stone'], material: 'marble' },
  { keywords: ['carpet', 'rug', 'plush'], material: 'carpet' },
  { keywords: ['concrete', 'cement', 'industrial'], material: 'concrete' },
  { keywords: ['deck', 'decking', 'outdoor wood'], material: 'deck' },
];

const COLOR_MAP: Record<string, string> = {
  // Neutrals & whites
  white: '#f8fafc',
  'off white': '#faf8f5',
  'off-white': '#faf8f5',
  ivory: '#faf8f2',
  cream: '#f5f0e6',
  linen: '#f2ede0',
  beige: '#e7dfd3',
  sand: '#e3d8c5',
  tan: '#d4b896',
  khaki: '#c8b89a',
  // Grays
  gray: '#cbd5e1',
  grey: '#cbd5e1',
  'light gray': '#e2e8f0',
  'light grey': '#e2e8f0',
  'dark gray': '#64748b',
  'dark grey': '#64748b',
  slate: '#94a3b8',
  charcoal: '#475569',
  'warm gray': '#d1cbc4',
  'warm grey': '#d1cbc4',
  // Blues
  blue: '#dbeafe',
  'sky blue': '#bae6fd',
  'baby blue': '#cce7f7',
  navy: '#93c5fd',
  'deep blue': '#60a5fa',
  'powder blue': '#bfdbfe',
  teal: '#99f6e4',
  // Greens
  green: '#bbf7d0',
  sage: '#c7d8c6',
  'sage green': '#c7d8c6',
  olive: '#bec99a',
  mint: '#d1fae5',
  'forest green': '#86efac',
  'hunter green': '#4ade80',
  // Warm tones
  yellow: '#fef3c7',
  'warm yellow': '#fde68a',
  gold: '#fcd34d',
  orange: '#fed7aa',
  terracotta: '#fca07a',
  'burnt orange': '#f97316',
  coral: '#fda4af',
  salmon: '#fca5a5',
  // Pinks & reds
  pink: '#fce7f3',
  blush: '#fce7f3',
  rose: '#fecdd3',
  mauve: '#e9bfc8',
  burgundy: '#fbb6ce',
  // Purples
  purple: '#ede9fe',
  lavender: '#ede9fe',
  lilac: '#e9d5ff',
  violet: '#d8b4fe',
  // Browns
  brown: '#d4a483',
  taupe: '#d4c5b2',
  chocolate: '#c68c6a',
  // Special
  black: '#1e293b',
  'dark charcoal': '#334155',
};

function findTargetRoom(text: string, rooms: Room[]): Room | null {
  const lower = text.toLowerCase();

  // Exact or partial room name match first (longest match wins)
  const sortedByNameLen = [...rooms].sort((a, b) => b.name.length - a.name.length);
  for (const r of sortedByNameLen) {
    if (lower.includes(r.name.toLowerCase())) {
      return r;
    }
  }

  // Indexed bedroom match e.g. "bedroom 2"
  const numMatch = lower.match(/(bedroom|bathroom|bath|room)\s*(\d+)/);
  if (numMatch) {
    const idx = parseInt(numMatch[2], 10) - 1;
    const typeHint = numMatch[1].startsWith('bath') ? 'bathroom' : 'bedroom';
    const matching = rooms.filter((r) => r.type === typeHint);
    if (matching[idx]) return matching[idx];
  }

  // Fuzzy synonym match (handles typos like "iving room")
  for (const syn of ROOM_SYNONYMS) {
    if (syn.keywords.some((kw) => lower.includes(kw))) {
      const found = rooms.find((r) => r.type === syn.type);
      if (found) return found;
    }
  }

  return null;
}

function detectRoomType(text: string): RoomType | null {
  const lower = text.toLowerCase();
  for (const syn of ROOM_SYNONYMS) {
    if (syn.keywords.some((kw) => lower.includes(kw))) {
      return syn.type;
    }
  }
  return null;
}

function roomsOverlap(a: { x: number; z: number; width: number; depth: number }, b: Room, margin = 0.05): boolean {
  return (
    a.x < b.x + b.width - margin &&
    a.x + a.width > b.x + margin &&
    a.z < b.z + b.depth - margin &&
    a.z + a.depth > b.z + margin
  );
}

/**
 * Finds an adjacent non-overlapping position next to an anchor room (or building perimeter)
 * so newly added rooms connect cleanly with shared walls.
 */
function findBestAdjacentSlot(
  rooms: Room[],
  newW: number,
  newD: number,
  anchor?: Room | null,
  preferredDir?: 'north' | 'south' | 'east' | 'west'
): { x: number; z: number; sharedWall: { x1: number; z1: number; x2: number; z2: number } | null } {
  if (rooms.length === 0) {
    return { x: 0, z: 0, sharedWall: null };
  }

  const anchors = anchor ? [anchor, ...rooms.filter((r) => r.id !== anchor.id)] : rooms;
  const dirs: ('east' | 'south' | 'west' | 'north')[] = preferredDir
    ? [preferredDir, 'east', 'south', 'west', 'north']
    : ['east', 'south', 'west', 'north'];

  for (const a of anchors) {
    for (const dir of dirs) {
      let candX = a.x;
      let candZ = a.z;
      let shared: { x1: number; z1: number; x2: number; z2: number } | null = null;

      if (dir === 'east') {
        candX = Math.round((a.x + a.width) * 10) / 10;
        candZ = a.z;
        shared = { x1: candX, z1: Math.max(a.z, candZ), x2: candX, z2: Math.min(a.z + a.depth, candZ + newD) };
      } else if (dir === 'south') {
        candX = a.x;
        candZ = Math.round((a.z + a.depth) * 10) / 10;
        shared = { x1: Math.max(a.x, candX), z1: candZ, x2: Math.min(a.x + a.width, candX + newW), z2: candZ };
      } else if (dir === 'west') {
        candX = Math.round((a.x - newW) * 10) / 10;
        candZ = a.z;
        shared = { x1: a.x, z1: Math.max(a.z, candZ), x2: a.x, z2: Math.min(a.z + a.depth, candZ + newD) };
      } else {
        candX = a.x;
        candZ = Math.round((a.z - newD) * 10) / 10;
        shared = { x1: Math.max(a.x, candX), z1: a.z, x2: Math.min(a.x + a.width, candX + newW), z2: a.z };
      }

      const candidate = { x: candX, z: candZ, width: newW, depth: newD };
      const collides = rooms.some((r) => roomsOverlap(candidate, r));
      if (!collides) {
        return { x: candX, z: candZ, sharedWall: shared };
      }
    }
  }

  // Fallback: place to the right of bounding box
  const maxX = Math.max(...rooms.map((r) => r.x + r.width));
  const minZ = Math.min(...rooms.map((r) => r.z));
  return { x: Math.round(maxX * 10) / 10, z: minZ, sharedWall: null };
}

function cloneAndSync(
  project: FloorPlanProject,
  rooms: Room[],
  openings: Opening[],
  furniture = project.furniture,
  wallHeight = project.wallHeight
): FloorPlanProject {
  const { walls, openings: snapped } = syncPlanGeometry(
    rooms,
    project.customWalls,
    openings,
    wallHeight
  );
  return {
    ...project,
    wallHeight,
    rooms,
    walls,
    openings: snapped,
    furniture,
  };
}

function shiftTouchingRoomsAfterResize(
  rooms: Room[],
  resizedId: string,
  oldRoom: Room,
  newRoom: Room
): Room[] {
  const dx = newRoom.width - oldRoom.width;
  const dz = newRoom.depth - oldRoom.depth;
  const oldRight = oldRoom.x + oldRoom.width;
  const oldBottom = oldRoom.z + oldRoom.depth;

  return rooms.map((r) => {
    if (r.id === resizedId) return newRoom;
    let nx = r.x;
    let nz = r.z;
    // Shift rooms that sit at or beyond the expanded right edge and overlap vertically
    if (Math.abs(dx) > 0.01 && r.x >= oldRight - 0.15) {
      const vertOverlap = r.z < oldBottom + 4 && r.z + r.depth > oldRoom.z - 4;
      if (vertOverlap) nx = Math.round((r.x + dx) * 100) / 100;
    }
    // Shift rooms that sit at or beyond the expanded bottom edge and overlap horizontally
    if (Math.abs(dz) > 0.01 && r.z >= oldBottom - 0.15) {
      const horizOverlap = r.x < oldRight + 4 && r.x + r.width > oldRoom.x - 4;
      if (horizOverlap) nz = Math.round((r.z + dz) * 100) / 100;
    }
    return { ...r, x: nx, z: nz };
  });
}

/**
 * Deterministic architectural NLU engine + optional Gemini LLM augmentation.
 * Understands resizing ("increase the width of the living room by 20%"),
 * adding rooms ("add an extra bedroom"), adding doors/windows, materials, wall heights,
 * furniture, and spatial queries.
 */
export async function processFloorPlanCommand(
  userInput: string,
  project: FloorPlanProject
): Promise<ChatbotExecutionResult> {
  const text = userInput.trim();
  const lower = text.toLowerCase();

  // 1. Query commands (total area, dimensions, room list)
  if (
    /\b(total area|how big|dimensions|list rooms|summary|area of|square)\b/.test(lower) &&
    !/\b(increase|decrease|reduce|expand|resize|add|make|set|change)\b/.test(lower)
  ) {
    const totalArea = project.rooms.reduce((s, r) => s + r.width * r.depth, 0);
    const lines = project.rooms.map(
      (r) => `• ${r.name}: ${r.width.toFixed(1)}m × ${r.depth.toFixed(1)}m (${(r.width * r.depth).toFixed(1)} m²)`
    );
    return {
      reply: `Current floor plan "${project.name}" spans ${totalArea.toFixed(1)} m² (${(totalArea * 10.764).toFixed(0)} sq ft) across ${project.rooms.length} rooms:\n${lines.join('\n')}`,
      updatedProject: null,
      changesCount: 0,
      suggestions: [
        'Increase the width of the living room by 20%',
        'Add an extra bedroom',
        'Make walls 3.2m tall',
      ],
    };
  }

  // 2. Resize room by percentage or meters
  // e.g. "increase the width of the living room by 20%", "reduce kitchen depth by 15%", "make bedroom 1.5m wider"
  const resizeMatch = lower.match(
    /(increase|expand|enlarge|widen|grow|decrease|reduce|shrink|narrow|make|set|resize)/
  );
  if (resizeMatch && (/%|percent|meter|metre|m\b|wider|longer|bigger|larger|smaller|width|depth|length|to\s+\d/.test(lower))) {
    const target = findTargetRoom(lower, project.rooms);
    if (target && !/\bwall height\b|\bwalls?\s+\d/.test(lower)) {
      const pctMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/);
      const meterMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:m\b|meters?|metres?)/);
      const dimPairMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:m)?\s*[x×by]+\s*(\d+(?:\.\d+)?)/);

      const isShrink = /(decrease|reduce|shrink|narrow|smaller)/.test(lower);
      const sign = isShrink ? -1 : 1;

      const affectsWidth = /\b(width|wide|wider|x)\b/.test(lower) || (!/\b(depth|length|long|longer)\b/.test(lower));
      const affectsDepth = /\b(depth|length|long|longer|deep)\b/.test(lower) || /\b(bigger|larger|smaller|both)\b/.test(lower);

      let newWidth = target.width;
      let newDepth = target.depth;

      if (dimPairMatch && /\b(to|resize|make|set)\b/.test(lower)) {
        newWidth = Math.max(1.4, parseFloat(dimPairMatch[1]));
        newDepth = Math.max(1.4, parseFloat(dimPairMatch[2]));
      } else if (pctMatch) {
        const factor = 1 + sign * (parseFloat(pctMatch[1]) / 100);
        if (affectsWidth) newWidth = Math.max(1.4, Math.round(target.width * factor * 100) / 100);
        if (affectsDepth) newDepth = Math.max(1.4, Math.round(target.depth * factor * 100) / 100);
      } else if (meterMatch) {
        const delta = parseFloat(meterMatch[1]);
        if (/\bto\b/.test(lower)) {
          if (affectsWidth && !affectsDepth) newWidth = Math.max(1.4, delta);
          else if (affectsDepth && !affectsWidth) newDepth = Math.max(1.4, delta);
          else {
            newWidth = Math.max(1.4, delta);
            newDepth = Math.max(1.4, delta);
          }
        } else {
          if (affectsWidth) newWidth = Math.max(1.4, Math.round((target.width + sign * delta) * 100) / 100);
          if (affectsDepth) newDepth = Math.max(1.4, Math.round((target.depth + sign * delta) * 100) / 100);
        }
      } else {
        // Default 15% adjustment
        const factor = 1 + sign * 0.15;
        if (affectsWidth) newWidth = Math.round(target.width * factor * 100) / 100;
        if (affectsDepth) newDepth = Math.round(target.depth * factor * 100) / 100;
      }

      const newRoom: Room = { ...target, width: newWidth, depth: newDepth };
      const shiftedRooms = shiftTouchingRoomsAfterResize(project.rooms, target.id, target, newRoom);

      // Re-center or keep furniture inside resized room + shift furniture in shifted rooms
      const updatedFurniture = project.furniture.map((f) => {
        const oldR = project.rooms.find((r) => r.id === f.roomId);
        const newR = shiftedRooms.find((r) => r.id === f.roomId);
        if (!oldR || !newR) return f;
        if (f.roomId === target.id) {
          // Proportionally scale furniture position inside resized room
          const relX = (f.x - oldR.x) / Math.max(0.5, oldR.width);
          const relZ = (f.z - oldR.z) / Math.max(0.5, oldR.depth);
          return {
            ...f,
            x: Math.round((newR.x + relX * newR.width) * 100) / 100,
            z: Math.round((newR.z + relZ * newR.depth) * 100) / 100,
          };
        }
        return {
          ...f,
          x: Math.round((f.x + (newR.x - oldR.x)) * 100) / 100,
          z: Math.round((f.z + (newR.z - oldR.z)) * 100) / 100,
        };
      });

      // Shift openings on shifted walls proportionally
      const updatedOpenings = project.openings.map((op) => {
        // Keep openings bounded nicely; if room expanded right, shift openings past oldRight
        const oldRight = target.x + target.width;
        const oldBottom = target.z + target.depth;
        const dx = newRoom.width - target.width;
        const dz = newRoom.depth - target.depth;
        let nx = op.x;
        let nz = op.z;
        if (op.x >= oldRight - 0.15) nx = Math.round((op.x + dx) * 100) / 100;
        if (op.z >= oldBottom - 0.15) nz = Math.round((op.z + dz) * 100) / 100;
        return { ...op, x: nx, z: nz };
      });

      const nextProj = cloneAndSync(project, shiftedRooms, updatedOpenings, updatedFurniture);
      return {
        reply: `Resized **${target.name}** from ${target.width.toFixed(2)}m × ${target.depth.toFixed(2)}m to **${newWidth.toFixed(2)}m × ${newDepth.toFixed(2)}m** (${(newWidth * newDepth).toFixed(1)} m²) and automatically shifted adjacent rooms and walls to keep the plan watertight. You can fine-tune it anytime by dragging its handles in the 2D Blueprint view.`,
        updatedProject: nextProj,
        actionSummary: `Resized ${target.name} to ${newWidth.toFixed(1)}m × ${newDepth.toFixed(1)}m`,
        changesCount: 1,
        suggestions: [
          'Add an extra bedroom',
          'Add a window to the living room',
          'Change living room floor to marble',
        ],
      };
    }
  }

  // 3. Add a door or window
  if (/\b(add|put|place|insert)\b.*\b(door|window)\b/.test(lower)) {
    const isWindow = /\bwindow\b/.test(lower);
    const target = findTargetRoom(lower, project.rooms) || project.rooms[0];
    if (target) {
      let x = target.x + target.width / 2;
      let z = target.z;
      let angle = 0;

      if (/\b(south|bottom)\b/.test(lower)) {
        z = target.z + target.depth;
      } else if (/\b(east|right)\b/.test(lower)) {
        x = target.x + target.width;
        z = target.z + target.depth / 2;
        angle = Math.PI / 2;
      } else if (/\b(west|left)\b/.test(lower)) {
        x = target.x;
        z = target.z + target.depth / 2;
        angle = Math.PI / 2;
      } else if (isWindow) {
        // Prefer an exterior wall of target room
        const isTopExterior = !project.rooms.some(
          (r) => r.id !== target.id && Math.abs(r.z + r.depth - target.z) < 0.2
        );
        const isBottomExterior = !project.rooms.some(
          (r) => r.id !== target.id && Math.abs(r.z - (target.z + target.depth)) < 0.2
        );
        if (isTopExterior) {
          z = target.z;
          x = target.x + target.width * 0.5;
          angle = 0;
        } else if (isBottomExterior) {
          z = target.z + target.depth;
          x = target.x + target.width * 0.5;
          angle = 0;
        } else {
          x = target.x + target.width;
          z = target.z + target.depth * 0.5;
          angle = Math.PI / 2;
        }
      }

      const newOpening: Opening = {
        id: uid('op'),
        kind: isWindow ? 'window' : 'door',
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
        angle,
        width: isWindow ? 1.5 : 0.95,
        height: isWindow ? 1.35 : 2.15,
        sillHeight: isWindow ? 0.85 : 0,
        swing: 'left',
      };

      const nextProj = cloneAndSync(
        project,
        project.rooms,
        [...project.openings, newOpening]
      );
      return {
        reply: `Added a new **${isWindow ? 'window (1.5m)' : 'door (0.95m)'}** to **${target.name}**. You can drag it along any wall in the 2D Blueprint editor to reposition it.`,
        updatedProject: nextProj,
        actionSummary: `Added ${isWindow ? 'window' : 'door'} to ${target.name}`,
        changesCount: 1,
        suggestions: [
          'Add an extra bedroom',
          'Increase living room width by 20%',
          'Make walls 3.2m tall',
        ],
      };
    }
  }

  // 4. Add a new room (e.g., "add an extra bedroom", "add a bathroom next to the bedroom", "add a balcony")
  if (/\b(add|create|build|append|insert)\b/.test(lower)) {
    const newType = detectRoomType(lower);
    if (newType) {
      const def = ROOM_DEFAULTS[newType];
      // Check if user specified "next to <room>"
      const nextToMatch = lower.match(/(?:next to|beside|adjacent to|off|near)\s+(?:the\s+)?([a-z0-9\s]+)/);
      let anchor: Room | null = null;
      if (nextToMatch) {
        anchor = findTargetRoom(nextToMatch[1], project.rooms);
      }
      if (!anchor) {
        anchor =
          project.rooms.find((r) => r.type === 'hallway') ||
          project.rooms.find((r) => r.type === 'living') ||
          project.rooms[project.rooms.length - 1];
      }

      let prefDir: 'north' | 'south' | 'east' | 'west' | undefined;
      if (/\b(east|right)\b/.test(lower)) prefDir = 'east';
      else if (/\b(west|left)\b/.test(lower)) prefDir = 'west';
      else if (/\b(south|bottom|front)\b/.test(lower)) prefDir = 'south';
      else if (/\b(north|top|back)\b/.test(lower)) prefDir = 'north';

      const dimMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:m)?\s*[x×by]+\s*(\d+(?:\.\d+)?)/);
      const width = dimMatch ? Math.max(1.5, parseFloat(dimMatch[1])) : def.defaultWidth;
      const depth = dimMatch ? Math.max(1.5, parseFloat(dimMatch[2])) : def.defaultDepth;

      const existingCount = project.rooms.filter((r) => r.type === newType).length;
      const roomName =
        existingCount === 0 ? def.label : `${def.label} ${existingCount + 1}`;

      const slot = findBestAdjacentSlot(project.rooms, width, depth, anchor, prefDir);
      const newRoom: Room = {
        id: uid('room'),
        name: roomName,
        type: newType,
        x: slot.x,
        z: slot.z,
        width,
        depth,
        floorMaterial: def.floorMaterial,
        wallColor: def.wallColor,
      };

      const newOpenings = [...project.openings];
      // Add connecting door on shared wall if present
      if (slot.sharedWall) {
        const sw = slot.sharedWall;
        const len = Math.hypot(sw.x2 - sw.x1, sw.z2 - sw.z1);
        if (len >= 1.1) {
          newOpenings.push({
            id: uid('op'),
            kind: 'door',
            x: Math.round(((sw.x1 + sw.x2) / 2) * 100) / 100,
            z: Math.round(((sw.z1 + sw.z2) / 2) * 100) / 100,
            angle: Math.abs(sw.z2 - sw.z1) < 0.05 ? 0 : Math.PI / 2,
            width: 0.9,
            height: 2.15,
            sillHeight: 0,
            swing: 'left',
          });
        }
      }

      // Add an exterior window for habitable rooms
      if (newType !== 'hallway' && newType !== 'storage' && newType !== 'balcony') {
        newOpenings.push({
          id: uid('op'),
          kind: 'window',
          x: Math.round((newRoom.x + newRoom.width / 2) * 100) / 100,
          z: Math.round((newRoom.z + newRoom.depth) * 100) / 100,
          angle: 0,
          width: 1.4,
          height: 1.3,
          sillHeight: 0.9,
        });
      }

      const newRooms = [...project.rooms, newRoom];
      const newFurn = [...project.furniture, ...generateFurnitureForRoom(newRoom)];
      const nextProj = cloneAndSync(project, newRooms, newOpenings, newFurn);

      return {
        reply: `Added **${roomName}** (${width.toFixed(1)}m × ${depth.toFixed(1)}m) connected to the plan with an interior door, exterior window, and matching 3D furniture. Drag it anywhere in the 2D Blueprint editor to rearrange its placement!`,
        updatedProject: nextProj,
        actionSummary: `Added ${roomName} (${width.toFixed(1)}m × ${depth.toFixed(1)}m)`,
        changesCount: 1,
        suggestions: [
          `Increase ${roomName.toLowerCase()} width by 15%`,
          'Add a bathroom next to the bedroom',
          'Add a balcony',
        ],
      };
    }
  }

  // 5. Remove / Delete a room
  if (/\b(remove|delete|drop)\b/.test(lower)) {
    const target = findTargetRoom(lower, project.rooms);
    if (target && project.rooms.length > 1) {
      const remainingRooms = project.rooms.filter((r) => r.id !== target.id);
      const remainingFurn = project.furniture.filter((f) => f.roomId !== target.id);
      const nextProj = cloneAndSync(project, remainingRooms, project.openings, remainingFurn);
      return {
        reply: `Removed **${target.name}** and its interior furnishings from the floor plan.`,
        updatedProject: nextProj,
        actionSummary: `Removed ${target.name}`,
        changesCount: 1,
        suggestions: ['Add an extra bedroom', 'Add a home office', 'Show total area'],
      };
    }
  }

  // 6. Change floor material or wall color
  if (/\b(floor|flooring|material|tile|hardwood|marble|carpet|concrete|paint|repaint|colour|color|wall color|wall colour|wall paint)\b/.test(lower)) {
    const target = findTargetRoom(lower, project.rooms);
    const matMatch = MATERIAL_SYNONYMS.find((m) => m.keywords.some((kw) => lower.includes(kw)));
    const colorEntry = Object.entries(COLOR_MAP).find(([name]) => lower.includes(name));

    if (matMatch || colorEntry) {
      const applyToAll = /\b(all|every|entire|whole)\b/.test(lower) || !target;
      const updatedRooms = project.rooms.map((r) => {
        if (!applyToAll && r.id !== target?.id) return r;
        return {
          ...r,
          floorMaterial: matMatch ? matMatch.material : r.floorMaterial,
          wallColor: colorEntry ? colorEntry[1] : r.wallColor,
        };
      });
      const nextProj = cloneAndSync(project, updatedRooms, project.openings);
      const scope = applyToAll ? 'all rooms' : target!.name;
      const changes: string[] = [];
      if (matMatch) changes.push(`${matMatch.material} flooring`);
      if (colorEntry) changes.push(`${colorEntry[0]} walls`);
      return {
        reply: `Updated **${scope}** with ${changes.join(' and ')}.`,
        updatedProject: nextProj,
        actionSummary: `Updated ${scope}: ${changes.join(', ')}`,
        changesCount: 1,
        suggestions: [
          'Increase living room width by 20%',
          'Add an extra bedroom',
          'Make walls 3.2m tall',
        ],
      };
    }
  }

  // 7. Wall height adjustment
  const wallHeightMatch = lower.match(/wall(?:s|\s+height)?.*?(?:to|=|\s)\s*(\d+(?:\.\d+)?)\s*(?:m|meter|metre)?/);
  if (wallHeightMatch && /\b(wall|ceiling|height|tall)\b/.test(lower)) {
    const h = Math.max(2.1, Math.min(5.0, parseFloat(wallHeightMatch[1])));
    const nextProj = cloneAndSync(project, project.rooms, project.openings, project.furniture, h);
    return {
      reply: `Updated building wall & ceiling height to **${h.toFixed(2)}m** across all 3D walls.`,
      updatedProject: nextProj,
      actionSummary: `Set wall height to ${h.toFixed(2)}m`,
      changesCount: 1,
      suggestions: ['Add an extra bedroom', 'Increase living room width by 20%'],
    };
  }

  // 8. Auto-furnish / clear furniture
  if (/\b(furnish|re-furnish|populate furniture|auto-furnish)\b/.test(lower)) {
    const newFurn = project.rooms.flatMap((r) => generateFurnitureForRoom(r));
    const nextProj = cloneAndSync(project, project.rooms, project.openings, newFurn);
    return {
      reply: `Automatically arranged **${newFurn.length} 3D furniture pieces** across your ${project.rooms.length} rooms.`,
      updatedProject: nextProj,
      actionSummary: `Auto-furnished ${project.rooms.length} rooms`,
      changesCount: 1,
      suggestions: ['Increase living room width by 20%', 'Add a study'],
    };
  }

  if (/\b(clear furniture|remove furniture|empty rooms)\b/.test(lower)) {
    const nextProj = cloneAndSync(project, project.rooms, project.openings, []);
    return {
      reply: `Cleared all interior furniture so you can inspect the bare architectural shell or drag & drop custom pieces.`,
      updatedProject: nextProj,
      actionSummary: 'Cleared interior furniture',
      changesCount: 1,
      suggestions: ['Auto-furnish all rooms', 'Add an extra bedroom'],
    };
  }

  // 9. Server-side Gemini LLM fallback for complex phrasings
  try {
    const llmReply = await callGeminiArchitectAssistant(text, project);
    if (llmReply) return llmReply;
  } catch {
    // Fall through to helpful guidance
  }

  return {
    reply: `I can modify your floor plan and 3D model directly! Try commands like:\n• **"Increase the width of the living room by 20%"**\n• **"Add an extra bedroom"**\n• **"Add a bathroom next to the master bedroom"**\n• **"Add a window to the kitchen"**\n• **"Change living room floor to marble"**\n• **"Make walls 3.2m tall"**`,
    updatedProject: null,
    changesCount: 0,
    suggestions: [
      'Increase the width of the living room by 20%',
      'Add an extra bedroom',
      'What is the total area?',
    ],
  };
}

async function callGeminiArchitectAssistant(
  userPrompt: string,
  project: FloorPlanProject
): Promise<ChatbotExecutionResult | null> {
  const summaryRooms = project.rooms.map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    x: r.x,
    z: r.z,
    width: r.width,
    depth: r.depth,
    floorMaterial: r.floorMaterial,
  }));

  const resp = await fetch('/api/chat-floorplan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userPrompt, rooms: summaryRooms }),
  });
  if (!resp.ok) return null;
  const json = await resp.json();
  const parsed = json?.result;
  if (!parsed || !Array.isArray(parsed.rooms) || parsed.rooms.length === 0) return null;

  const updatedRooms: Room[] = parsed.rooms.map((r: Record<string, unknown>) => {
    const existing = project.rooms.find((er) => er.id === r.id);
    const type = (String(r.type || existing?.type || 'bedroom') as RoomType) in ROOM_DEFAULTS
      ? (String(r.type || existing?.type || 'bedroom') as RoomType)
      : 'bedroom';
    const def = ROOM_DEFAULTS[type];
    return {
      id: String(r.id || uid('room')),
      name: String(r.name || def.label),
      type,
      x: Number(r.x) || 0,
      z: Number(r.z) || 0,
      width: Math.max(1.2, Number(r.width) || def.defaultWidth),
      depth: Math.max(1.2, Number(r.depth) || def.defaultDepth),
      floorMaterial: (r.floorMaterial as FloorMaterial) || existing?.floorMaterial || def.floorMaterial,
      wallColor: String(r.wallColor || existing?.wallColor || def.wallColor),
    };
  });

  // Add furniture for any newly created rooms
  const existingIds = new Set(project.rooms.map((r) => r.id));
  const addedFurn = updatedRooms
    .filter((r) => !existingIds.has(r.id))
    .flatMap((r) => generateFurnitureForRoom(r));

  const nextProj = cloneAndSync(
    project,
    updatedRooms,
    project.openings,
    [...project.furniture, ...addedFurn]
  );

  return {
    reply: String(parsed.reply || 'Updated your floor plan.'),
    updatedProject: nextProj,
    actionSummary: 'AI Architect updated floor plan',
    changesCount: 1,
    suggestions: ['Add an extra bedroom', 'Show total area'],
  };
}
