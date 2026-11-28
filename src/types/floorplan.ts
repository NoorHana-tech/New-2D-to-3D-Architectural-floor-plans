export type RoomType =
  | 'living'
  | 'bedroom'
  | 'kitchen'
  | 'bathroom'
  | 'dining'
  | 'study'
  | 'hallway'
  | 'balcony'
  | 'garage'
  | 'storage';

export type FloorMaterial =
  | 'hardwood'
  | 'tile'
  | 'marble'
  | 'carpet'
  | 'concrete'
  | 'deck';

export type FurnitureType =
  | 'sofa'
  | 'armchair'
  | 'bed'
  | 'single_bed'
  | 'dining_table'
  | 'coffee_table'
  | 'tv_console'
  | 'kitchen_counter'
  | 'kitchen_island'
  | 'fridge'
  | 'stove'
  | 'toilet'
  | 'bathtub'
  | 'shower'
  | 'vanity'
  | 'desk'
  | 'wardrobe'
  | 'washer_dryer'
  | 'fireplace'
  | 'plant'
  | 'rug';

export interface Room {
  id: string;
  name: string;
  type: RoomType;
  /** Top-left X coordinate in meters */
  x: number;
  /** Top-left Z coordinate in meters */
  z: number;
  /** Width along X axis in meters */
  width: number;
  /** Depth along Z axis in meters */
  depth: number;
  floorMaterial: FloorMaterial;
  wallColor: string;
  ceilingHeight?: number;
  confidence?: number;
  /** Edges where no full wall exists (open-concept boundary between rooms) */
  openEdges?: ('n' | 's' | 'e' | 'w')[];
}

export interface Wall {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  thickness: number;
  height: number;
  isExterior?: boolean;
  isCustom?: boolean;
  isRailing?: boolean;
  color?: string;
}

export type OpeningKind = 'door' | 'window';
export type OpeningSubtype = 'single_door' | 'double_door' | 'garage_door' | 'window';

export interface Opening {
  id: string;
  kind: OpeningKind;
  subtype?: OpeningSubtype;
  /** Center X in meters */
  x: number;
  /** Center Z in meters */
  z: number;
  /** Orientation angle in radians (0 = horizontal along X, Math.PI/2 = vertical along Z) */
  angle: number;
  /** Opening width in meters */
  width: number;
  /** Opening height in meters */
  height: number;
  /** Bottom sill height in meters (0 for doors, ~0.9 for windows) */
  sillHeight: number;
  wallId?: string;
  swing?: 'left' | 'right';
}

export interface FurnitureItem {
  id: string;
  type: FurnitureType;
  label: string;
  roomId?: string;
  /** Center X in meters */
  x: number;
  /** Center Z in meters */
  z: number;
  width: number;
  depth: number;
  height: number;
  /** Rotation around Y axis in radians */
  rotation: number;
  color?: string;
}

export interface SourceBlueprintMeta {
  dataUrl: string;
  imageWidth: number;
  imageHeight: number;
  scalePxPerMeter: number;
  /** World offset (meters) of the image's top-left corner relative to model origin (0,0) */
  offsetX?: number;
  offsetZ?: number;
  cvMetrics?: CVMetrics;
}

export interface CVMetrics {
  processingTimeMs: number;
  detectedWalls: number;
  detectedRooms: number;
  detectedDoors: number;
  detectedWindows: number;
  totalAreaSqM: number;
  confidence: number;
  wallThreshold: number;
  analysisMode?: 'ai_cv' | 'cv_only';
  warning?: string;
}

export type ProjectCategory = 'uploaded' | 'custom' | 'template';

export interface FloorPlanProject {
  id: string;
  name: string;
  units: 'm' | 'ft';
  wallHeight: number;
  rooms: Room[];
  customWalls: Wall[];
  walls: Wall[];
  openings: Opening[];
  furniture: FurnitureItem[];
  sourceImage?: SourceBlueprintMeta;
  updatedAt?: number;
  category?: ProjectCategory;
  description?: string;
  architect?: string;
}

export type ViewMode = 'split' | '3d' | '2d';
export type CameraPreset = 'perspective' | 'isometric' | 'top' | 'walkthrough';
export type LightingPreset = 'daylight' | 'golden' | 'night';
export type EditorTool =
  | 'select'
  | 'wall'
  | 'room'
  | 'door'
  | 'window'
  | 'pan';

export interface ChatActionLog {
  summary: string;
  changesCount: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  actionLog?: ChatActionLog;
  suggestions?: string[];
}
