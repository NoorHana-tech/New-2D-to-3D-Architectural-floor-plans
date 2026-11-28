import {
  CVMetrics,
  FloorPlanProject,
  FurnitureItem,
  FurnitureType,
  Opening,
  OpeningSubtype,
  Room,
  RoomType,
  Wall,
} from '../types/floorplan';
import {
  FURNITURE_CATALOG,
  ROOM_DEFAULTS,
  generateFurnitureForRoom,
  syncPlanGeometry,
  uid,
} from '../data/samplePlans';

export interface CVAnalysisOptions {
  wallThreshold?: number;
  scalePxPerMeter?: number;
  wallHeight?: number;
  autoFurnish?: boolean;
}

export interface CVAnalysisOutput {
  project: FloorPlanProject;
  metrics: CVMetrics;
  overlayDataUrl: string;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode floor plan image'));
    img.src = dataUrl;
  });
}

function dilate(src: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!src[y * w + x]) continue;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
            out[ny * w + nx] = 1;
          }
        }
      }
    }
  }
  return out;
}

function erode(src: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = radius; y < h - radius; y++) {
    for (let x = radius; x < w - radius; x++) {
      let all = true;
      for (let dy = -radius; dy <= radius && all; dy++) {
        for (let dx = -radius; dx <= radius && all; dx++) {
          if (!src[(y + dy) * w + (x + dx)]) all = false;
        }
      }
      if (all) out[y * w + x] = 1;
    }
  }
  return out;
}

/**
 * Isolates thick / long structural wall segments while stripping thin 1-2px
 * furniture lines, text labels, door swing arcs, and dashed garage symbols.
 */
function extractStructuralWalls(rawInk: Uint8Array, w: number, h: number): {
  structWalls: Uint8Array;
  wallThickPx: number;
  hWallLines: number[];
  vWallLines: number[];
} {
  // Measure horizontal & vertical ink run lengths at each pixel
  const hRun = new Uint16Array(w * h);
  const vRun = new Uint16Array(w * h);

  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (!rawInk[y * w + x]) { x++; continue; }
      let end = x;
      while (end < w && rawInk[y * w + end]) end++;
      const len = end - x;
      for (let k = x; k < end; k++) hRun[y * w + k] = len;
      x = end;
    }
  }

  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h) {
      if (!rawInk[y * w + x]) { y++; continue; }
      let end = y;
      while (end < h && rawInk[end * w + x]) end++;
      const len = end - y;
      for (let k = y; k < end; k++) vRun[k * w + x] = len;
      y = end;
    }
  }

  // Estimate interior wall thickness (25th percentile of >=3px runs so thick exterior walls don't erase interior walls,
  // and 1-2px dimension/stair/text lines don't pull the threshold down)
  const thickGe3: number[] = [];
  const thickAll: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!rawInk[i]) continue;
    if (hRun[i] >= 22 && vRun[i] >= 2 && vRun[i] <= 26) {
      thickAll.push(vRun[i]);
      if (vRun[i] >= 3) thickGe3.push(vRun[i]);
    }
    if (vRun[i] >= 22 && hRun[i] >= 2 && hRun[i] <= 26) {
      thickAll.push(hRun[i]);
      if (hRun[i] >= 3) thickGe3.push(hRun[i]);
    }
  }
  thickGe3.sort((a, b) => a - b);
  thickAll.sort((a, b) => a - b);

  const wallThickPx = thickGe3.length >= 150
    ? thickGe3[Math.floor(thickGe3.length * 0.25)]
    : thickAll.length > 10
    ? thickAll[Math.floor(thickAll.length * 0.5)]
    : 5;

  const minBand = thickGe3.length >= 150
    ? Math.max(3, Math.floor(wallThickPx * 0.65))
    : Math.max(2, Math.floor(wallThickPx * 0.55));
  const minLen = Math.max(16, Math.round(Math.min(w, h) * 0.04));

  const structWalls = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!rawInk[i]) continue;
    // Keep wall segments AND corners/T-junctions where long orthogonal walls meet
    const isHorizWall = hRun[i] >= minLen && vRun[i] >= minBand && (vRun[i] <= 28 || hRun[i] >= 28);
    const isVertWall = vRun[i] >= minLen && hRun[i] >= minBand && (hRun[i] <= 28 || vRun[i] >= 28);
    if (isHorizWall || isVertWall) {
      structWalls[i] = 1;
    }
  }

  // Remove small isolated text/arrow blobs via connected-component bounding-box filter
  const vis = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!structWalls[i] || vis[i]) continue;
    const queue = [i];
    vis[i] = 1;
    let head = 0;
    let minX = w, maxX = 0, minY = h, maxY = 0;
    while (head < queue.length) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (const n of [idx - 1, idx + 1, idx - w, idx + w]) {
        if (n >= 0 && n < w * h && structWalls[n] && !vis[n]) {
          const nx = n % w;
          const ny = (n - nx) / w;
          if (Math.abs(nx - x) + Math.abs(ny - y) === 1) {
            vis[n] = 1;
            queue.push(n);
          }
        }
      }
    }
    if (maxX - minX < 14 && maxY - minY < 14) {
      for (const p of queue) structWalls[p] = 0;
    }
  }

  // Extract dominant horizontal & vertical wall centerlines using ONLY contiguous runs >= minLen
  const hProj = new Float32Array(h);
  const vProj = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    let x = 0;
    let sum = 0;
    while (x < w) {
      if (!structWalls[y * w + x]) { x++; continue; }
      let e = x;
      while (e < w && structWalls[y * w + e]) e++;
      if (e - x >= minLen) sum += e - x;
      x = e;
    }
    hProj[y] = sum;
  }
  for (let x = 0; x < w; x++) {
    let y = 0;
    let sum = 0;
    while (y < h) {
      if (!structWalls[y * w + x]) { y++; continue; }
      let e = y;
      while (e < h && structWalls[e * w + x]) e++;
      if (e - y >= minLen) sum += e - y;
      y = e;
    }
    vProj[x] = sum;
  }

  const extractPeaks = (proj: Float32Array, minRunLen: number, mergeDist: number): number[] => {
    const lines: number[] = [];
    let start = -1;
    for (let i = 0; i <= proj.length; i++) {
      const active = i < proj.length && proj[i] >= minRunLen;
      if (active && start === -1) start = i;
      else if (!active && start !== -1) {
        let wSum = 0;
        let wTot = 0;
        for (let k = start; k < i; k++) {
          wSum += k * proj[k];
          wTot += proj[k];
        }
        const center = wTot > 0 ? Math.round(wSum / wTot) : Math.round((start + i - 1) / 2);
        if (lines.length === 0 || center - lines[lines.length - 1] > mergeDist) {
          lines.push(center);
        }
        start = -1;
      }
    }
    return lines;
  };

  const mergeDist = Math.max(6, wallThickPx + 2);
  const hWallLines = extractPeaks(hProj, minLen, mergeDist);
  const vWallLines = extractPeaks(vProj, minLen, mergeDist);

  return { structWalls, wallThickPx, hWallLines, vWallLines };
}

function bfsFill(
  seeds: number[],
  barrier: Uint8Array,
  w: number,
  h: number,
  existingVisited?: Uint8Array
): { visited: Uint8Array; pixels: number[]; minX: number; minY: number; maxX: number; maxY: number } {
  const visited = existingVisited ? new Uint8Array(existingVisited) : new Uint8Array(w * h);
  const queue: number[] = [];
  let head = 0;
  const pixels: number[] = [];
  let minX = w, minY = h, maxX = 0, maxY = 0;

  for (const s of seeds) {
    if (!visited[s] && !barrier[s]) {
      visited[s] = 1;
      queue.push(s);
      pixels.push(s);
    }
  }

  while (head < queue.length) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    const neighbors = [idx - 1, idx + 1, idx - w, idx + w];
    for (const n of neighbors) {
      if (n < 0 || n >= w * h) continue;
      const nx = n % w;
      const ny = (n - nx) / w;
      if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
      if (!visited[n] && !barrier[n]) {
        visited[n] = 1;
        queue.push(n);
        pixels.push(n);
      }
    }
  }

  return { visited, pixels, minX, minY, maxX, maxY };
}

interface AIAnalyzedPayload {
  buildingWidthMeters: number;
  rooms: {
    name: string;
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
    openEdges?: string[];
  }[];
  customWalls?: { x1: number; y1: number; x2: number; y2: number }[];
  openings: {
    kind: string;
    subtype?: string;
    x: number;
    y: number;
    orientation: string;
    widthNorm: number;
    swing?: string;
  }[];
  furniture?: {
    type: string;
    x: number;
    y: number;
    widthNorm?: number;
    depthNorm?: number;
    rotationDeg?: number;
  }[];
}

const VALID_ROOM_TYPES = new Set<RoomType>([
  'living', 'bedroom', 'kitchen', 'bathroom', 'dining',
  'study', 'hallway', 'balcony', 'garage', 'storage',
]);

const VALID_FURNITURE_TYPES = new Set<FurnitureType>(
  Object.keys(FURNITURE_CATALOG) as FurnitureType[]
);

function snapCoordToLines(px: number, lines: number[], maxSnapPx: number): number {
  let best = px;
  let bestDist = maxSnapPx;
  for (const line of lines) {
    const d = Math.abs(line - px);
    if (d < bestDist) {
      bestDist = d;
      best = line;
    }
  }
  return best;
}

export async function analyzeFloorPlanImage(
  dataUrl: string,
  fileName = 'Uploaded Floor Plan',
  options: CVAnalysisOptions = {}
): Promise<CVAnalysisOutput> {
  const t0 = performance.now();
  const wallThreshold = options.wallThreshold ?? 125;
  const wallHeight = options.wallHeight ?? 2.8;
  const autoFurnish = options.autoFurnish ?? true;

  const img = await loadImage(dataUrl);
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  const maxDim = 760;
  const downscale = Math.min(1, maxDim / Math.max(origW, origH));
  const w = Math.max(64, Math.round(origW * downscale));
  const h = Math.max(64, Math.round(origH * downscale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  let lumSum = 0;
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    lumSum += 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }
  const isDark = lumSum / (w * h) < 100;

  const rawInk = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    rawInk[i] = isDark ? (lum > 180 ? 1 : 0) : (lum < wallThreshold && chroma < 55 ? 1 : 0);
  }

  // ── CV Step 1: Isolate true thick structural walls (no furniture/text noise) ──
  const { structWalls, wallThickPx, hWallLines, vWallLines } = extractStructuralWalls(rawInk, w, h);

  let minBx = w, minBy = h, maxBx = 0, maxBy = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (structWalls[y * w + x]) {
        if (x < minBx) minBx = x;
        if (y < minBy) minBy = y;
        if (x > maxBx) maxBx = x;
        if (y > maxBy) maxBy = y;
      }
    }
  }
  if (maxBx <= minBx || maxBy <= minBy) {
    minBx = Math.round(w * 0.05);
    minBy = Math.round(h * 0.05);
    maxBx = Math.round(w * 0.95);
    maxBy = Math.round(h * 0.95);
  }

  // ── Step 2: Hybrid AI Vision + CV Fusion via server-side Gemini ──
  let aiWarning: string | undefined;
  try {
    const resp = await fetch('/api/analyze-floorplan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl: dataUrl,
        fileName,
        cvHints: {
          imageWidth: origW,
          imageHeight: origH,
          wallThicknessPx: Math.round(wallThickPx / downscale),
          wallBoundingBoxNorm: {
            x: Math.round((minBx / w) * 1000),
            y: Math.round((minBy / h) * 1000),
            width: Math.round(((maxBx - minBx) / w) * 1000),
            height: Math.round(((maxBy - minBy) / h) * 1000),
          },
        },
      }),
    });

    if (resp.ok) {
      const payload = (await resp.json()) as { result?: AIAnalyzedPayload };
      if (payload.result && Array.isArray(payload.result.rooms) && payload.result.rooms.length > 0) {
        return buildHybridProject(
          payload.result,
          {
            dataUrl,
            fileName,
            origW,
            origH,
            w,
            h,
            downscale,
            wallHeight,
            wallThreshold,
            autoFurnish,
            workCanvas,
            structWalls,
            hWallLines,
            vWallLines,
            t0,
          }
        );
      }
    } else {
      const errJson = await resp.json().catch(() => ({}));
      if (errJson?.error && errJson?.code !== 'NO_API_KEY') {
        aiWarning = String(errJson.error);
      }
    }
  } catch {
    // Fall back to pure Computer Vision pipeline
  }

  // ── Step 3: Pure Computer Vision Fallback (structural-wall flood fill + line-based opening scan) ──
  return buildPureCVProject({
    dataUrl,
    fileName,
    origW,
    origH,
    w,
    h,
    downscale,
    wallHeight,
    wallThreshold,
    autoFurnish,
    options,
    workCanvas,
    rawInk,
    structWalls,
    wallThickPx,
    hWallLines,
    vWallLines,
    minBx,
    minBy,
    maxBx,
    maxBy,
    t0,
    warning: aiWarning,
  });
}

function buildHybridProject(
  ai: AIAnalyzedPayload,
  ctxData: {
    dataUrl: string;
    fileName: string;
    origW: number;
    origH: number;
    w: number;
    h: number;
    downscale: number;
    wallHeight: number;
    wallThreshold: number;
    autoFurnish: boolean;
    workCanvas: HTMLCanvasElement;
    structWalls: Uint8Array;
    hWallLines: number[];
    vWallLines: number[];
    t0: number;
  }
): CVAnalysisOutput {
  const {
    dataUrl, fileName, origW, origH, w, h, downscale,
    wallHeight, wallThreshold, autoFurnish, workCanvas,
    structWalls, hWallLines, vWallLines, t0,
  } = ctxData;

  const snapTolX = Math.max(8, w * 0.018);
  const snapTolY = Math.max(8, h * 0.018);

  // Convert normalized [0..1000] room boxes to work-canvas px and snap edges to CV wall lines
  const pxRooms = ai.rooms.map((r) => {
    const rawX1 = (r.x / 1000) * w;
    const rawY1 = (r.y / 1000) * h;
    const rawX2 = ((r.x + r.width) / 1000) * w;
    const rawY2 = ((r.y + r.height) / 1000) * h;

    const x1 = snapCoordToLines(rawX1, vWallLines, snapTolX);
    const y1 = snapCoordToLines(rawY1, hWallLines, snapTolY);
    const x2 = snapCoordToLines(rawX2, vWallLines, snapTolX);
    const y2 = snapCoordToLines(rawY2, hWallLines, snapTolY);

    return {
      raw: r,
      x1: Math.min(x1, x2 - 8),
      y1: Math.min(y1, y2 - 8),
      x2: Math.max(x2, x1 + 8),
      y2: Math.max(y2, y1 + 8),
    };
  });

  // Align shared edges across adjacent rooms within 6px so walls merge seamlessly
  const clusterEdges = (vals: number[], tol: number) => {
    const sorted = [...vals].sort((a, b) => a - b);
    const clusters: number[] = [];
    for (const v of sorted) {
      if (clusters.length === 0 || v - clusters[clusters.length - 1] > tol) {
        clusters.push(v);
      }
    }
    return (v: number) => {
      let best = v;
      let bd = tol + 1;
      for (const c of clusters) {
        const d = Math.abs(c - v);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    };
  };

  const snapXCluster = clusterEdges(pxRooms.flatMap((r) => [r.x1, r.x2]), 6);
  const snapYCluster = clusterEdges(pxRooms.flatMap((r) => [r.y1, r.y2]), 6);

  for (const r of pxRooms) {
    r.x1 = snapXCluster(r.x1);
    r.x2 = snapXCluster(r.x2);
    r.y1 = snapYCluster(r.y1);
    r.y2 = snapYCluster(r.y2);
  }

  const originPxX = Math.min(...pxRooms.map((r) => r.x1));
  const originPxY = Math.min(...pxRooms.map((r) => r.y1));
  const maxPxX = Math.max(...pxRooms.map((r) => r.x2));
  const spanPxX = Math.max(40, maxPxX - originPxX);

  const estSpanMeters = Math.max(5, Math.min(45, Number(ai.buildingWidthMeters) || 16));
  const scaleWorkPx = spanPxX / estSpanMeters;

  const toM = (px: number, origin: number) => Math.round(((px - origin) / scaleWorkPx) * 20) / 20;

  const rooms: Room[] = pxRooms.map((pr) => {
    const rawType = String(pr.raw.type || 'bedroom').toLowerCase() as RoomType;
    const type: RoomType = VALID_ROOM_TYPES.has(rawType) ? rawType : 'bedroom';
    const def = ROOM_DEFAULTS[type];
    const x = Math.max(0, toM(pr.x1, originPxX));
    const z = Math.max(0, toM(pr.y1, originPxY));
    const width = Math.max(0.8, Math.round((toM(pr.x2, originPxX) - x) * 20) / 20);
    const depth = Math.max(0.8, Math.round((toM(pr.y2, originPxY) - z) * 20) / 20);
    const openEdges = Array.isArray(pr.raw.openEdges)
      ? pr.raw.openEdges.filter((e): e is 'n' | 's' | 'e' | 'w' =>
          e === 'n' || e === 's' || e === 'e' || e === 'w'
        )
      : undefined;

    return {
      id: uid('ai_room'),
      name: String(pr.raw.name || def.label),
      type,
      x,
      z,
      width,
      depth,
      floorMaterial: def.floorMaterial,
      wallColor: def.wallColor,
      confidence: 0.94,
      openEdges: openEdges && openEdges.length > 0 ? openEdges : undefined,
    };
  });

  const customWalls: Wall[] = Array.isArray(ai.customWalls)
    ? ai.customWalls
        .map((cw) => {
          const x1 = toM(snapCoordToLines((cw.x1 / 1000) * w, vWallLines, snapTolX), originPxX);
          const z1 = toM(snapCoordToLines((cw.y1 / 1000) * h, hWallLines, snapTolY), originPxY);
          const x2 = toM(snapCoordToLines((cw.x2 / 1000) * w, vWallLines, snapTolX), originPxX);
          const z2 = toM(snapCoordToLines((cw.y2 / 1000) * h, hWallLines, snapTolY), originPxY);
          if (Math.hypot(x2 - x1, z2 - z1) < 0.35) return null;
          return {
            id: uid('ai_cwall'),
            x1,
            z1,
            x2,
            z2,
            thickness: 0.16,
            height: wallHeight,
            isCustom: true,
          } as Wall;
        })
        .filter((cw): cw is Wall => cw !== null)
    : [];

  const rawOpenings: Opening[] = Array.isArray(ai.openings)
    ? ai.openings.map((op) => {
        const isWin = op.kind === 'window' || op.subtype === 'window';
        const subtype: OpeningSubtype = isWin
          ? 'window'
          : op.subtype === 'garage_door'
          ? 'garage_door'
          : op.subtype === 'double_door'
          ? 'double_door'
          : 'single_door';

        const isVert = String(op.orientation || '').toLowerCase() === 'vertical';
        const pxX = snapCoordToLines((op.x / 1000) * w, vWallLines, isVert ? snapTolX : 0);
        const pxY = snapCoordToLines((op.y / 1000) * h, hWallLines, !isVert ? snapTolY : 0);

        const rawWidthM = ((Number(op.widthNorm) || 0) / 1000) * (isVert ? h : w) / scaleWorkPx;
        const defaultW =
          subtype === 'garage_door' ? 2.6
          : subtype === 'double_door' ? 1.65
          : subtype === 'window' ? 1.4
          : 0.9;
        const width =
          rawWidthM >= 0.55 && rawWidthM <= 4.2
            ? Math.round(rawWidthM * 20) / 20
            : defaultW;

        return {
          id: uid('ai_op'),
          kind: isWin ? 'window' : 'door',
          subtype,
          x: toM(pxX, originPxX),
          z: toM(pxY, originPxY),
          angle: isVert ? Math.PI / 2 : 0,
          width,
          height: isWin ? 1.35 : subtype === 'garage_door' ? 2.25 : 2.15,
          sillHeight: isWin ? 0.85 : 0,
          swing: op.swing === 'right' ? 'right' : 'left',
        };
      })
    : [];

  const { walls, openings } = syncPlanGeometry(rooms, customWalls, rawOpenings, wallHeight);

  // Place AI-detected fixtures & furniture accurately; auto-furnish empty living/bed/dining rooms only if needed
  const detectedFurn: FurnitureItem[] = [];
  const furnishedRoomIds = new Set<string>();

  if (Array.isArray(ai.furniture)) {
    for (const f of ai.furniture) {
      const fType = String(f.type || '').toLowerCase() as FurnitureType;
      if (!VALID_FURNITURE_TYPES.has(fType)) continue;
      const spec = FURNITURE_CATALOG[fType];
      const fx = toM((f.x / 1000) * w, originPxX);
      const fz = toM((f.y / 1000) * h, originPxY);
      const hostRoom = rooms.find(
        (r) => fx >= r.x - 0.15 && fx <= r.x + r.width + 0.15 && fz >= r.z - 0.15 && fz <= r.z + r.depth + 0.15
      );
      if (hostRoom) furnishedRoomIds.add(hostRoom.id);

      const estW = f.widthNorm ? ((f.widthNorm / 1000) * w) / scaleWorkPx : spec.width;
      const estD = f.depthNorm ? ((f.depthNorm / 1000) * h) / scaleWorkPx : spec.depth;
      const rotDeg = Number(f.rotationDeg) || 0;
      const rotation = (rotDeg * Math.PI) / 180;

      detectedFurn.push({
        id: uid('ai_furn'),
        type: fType,
        label: spec.label,
        roomId: hostRoom?.id,
        x: Math.round(fx * 100) / 100,
        z: Math.round(fz * 100) / 100,
        width: Math.max(0.35, Math.min(3.5, Math.round((estW || spec.width) * 100) / 100)),
        depth: Math.max(0.35, Math.min(3.0, Math.round((estD || spec.depth) * 100) / 100)),
        height: spec.height,
        rotation,
        color: spec.color,
      });
    }
  }

  const extraFurn = autoFurnish
    ? rooms
        .filter((r) => !furnishedRoomIds.has(r.id) && r.type !== 'balcony' && r.type !== 'garage' && r.type !== 'storage' && r.type !== 'hallway')
        .flatMap((r) => generateFurnitureForRoom(r))
    : [];

  const furniture = [...detectedFurn, ...extraFurn];

  const totalAreaSqM = rooms.reduce((s, r) => s + r.width * r.depth, 0);
  const elapsed = Math.round(performance.now() - t0);

  const overlayDataUrl = renderVerificationOverlay(
    workCanvas,
    structWalls,
    w,
    h,
    rooms,
    openings,
    originPxX,
    originPxY,
    scaleWorkPx
  );

  const metrics: CVMetrics = {
    processingTimeMs: elapsed,
    detectedWalls: walls.length,
    detectedRooms: rooms.length,
    detectedDoors: openings.filter((o) => o.kind === 'door').length,
    detectedWindows: openings.filter((o) => o.kind === 'window').length,
    totalAreaSqM: Math.round(totalAreaSqM * 10) / 10,
    confidence: 95,
    wallThreshold,
    analysisMode: 'ai_cv',
  };

  return {
    project: {
      id: uid('proj'),
      name: fileName.replace(/\.[^/.]+$/, '') || 'Analyzed Floor Plan',
      units: 'm',
      wallHeight,
      rooms,
      customWalls,
      walls,
      openings,
      furniture,
      sourceImage: {
        dataUrl,
        imageWidth: origW,
        imageHeight: origH,
        scalePxPerMeter: Math.round((scaleWorkPx / downscale) * 100) / 100,
        offsetX: Math.round((-originPxX / scaleWorkPx) * 100) / 100,
        offsetZ: Math.round((-originPxY / scaleWorkPx) * 100) / 100,
        cvMetrics: metrics,
      },
    },
    metrics,
    overlayDataUrl,
  };
}

function buildPureCVProject(params: {
  dataUrl: string;
  fileName: string;
  origW: number;
  origH: number;
  w: number;
  h: number;
  downscale: number;
  wallHeight: number;
  wallThreshold: number;
  autoFurnish: boolean;
  options: CVAnalysisOptions;
  workCanvas: HTMLCanvasElement;
  rawInk: Uint8Array;
  structWalls: Uint8Array;
  wallThickPx: number;
  hWallLines: number[];
  vWallLines: number[];
  minBx: number;
  minBy: number;
  maxBx: number;
  maxBy: number;
  t0: number;
  warning?: string;
}): CVAnalysisOutput {
  const {
    dataUrl, fileName, origW, origH, w, h, downscale,
    wallHeight, wallThreshold, autoFurnish, options, workCanvas,
    rawInk, structWalls, wallThickPx, hWallLines, vWallLines,
    minBx, minBy, maxBx, maxBy, t0, warning,
  } = params;

  const activeW = Math.max(40, maxBx - minBx);
  const activeH = Math.max(40, maxBy - minBy);
  const maxSpanPx = Math.max(activeW, activeH);

  // Build light-ink mask to detect thin gray/colored window glazing lines, door swings & threshold lines
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true })!;
  const imgData = ctx.getImageData(0, 0, w, h).data;
  let lumSum = 0;
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    lumSum += 0.299 * imgData[p] + 0.587 * imgData[p + 1] + 0.114 * imgData[p + 2];
  }
  const isDark = lumSum / (w * h) < 100;
  const lightInk = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const lum = 0.299 * imgData[p] + 0.587 * imgData[p + 1] + 0.114 * imgData[p + 2];
    lightInk[i] = isDark ? (lum > 110 ? 1 : 0) : (lum < 222 ? 1 : 0);
  }

  const bandHalf = Math.max(3, Math.ceil(wallThickPx * 0.85));
  const hasH = (x: number, y: number) => {
    for (let dy = -bandHalf; dy <= bandHalf; dy++) {
      const yy = y + dy;
      if (yy >= 0 && yy < h && structWalls[yy * w + x]) return true;
    }
    return false;
  };
  const hasV = (x: number, y: number) => {
    for (let dx = -bandHalf; dx <= bandHalf; dx++) {
      const xx = x + dx;
      if (xx >= 0 && xx < w && structWalls[y * w + xx]) return true;
    }
    return false;
  };

  const getWallSegs = (coord: number, isHoriz: boolean): [number, number][] => {
    const limit = isHoriz ? w : h;
    const raw: [number, number][] = [];
    let st = -1;
    for (let t = 0; t <= limit; t++) {
      const hit = t < limit && (isHoriz ? hasH(t, coord) : hasV(coord, t));
      if (hit && st === -1) st = t;
      else if (!hit && st !== -1) {
        if (t - st >= 5) raw.push([st, t]);
        st = -1;
      }
    }
    const merged: [number, number][] = [];
    for (const seg of raw) {
      if (merged.length > 0 && seg[0] - merged[merged.length - 1][1] <= 3) {
        merged[merged.length - 1][1] = seg[1];
      } else {
        merged.push([seg[0], seg[1]]);
      }
    }
    return merged.filter((s) => s[1] - s[0] >= 5);
  };

  // Detect candidate openings in pixel space FIRST so door widths can calibrate scale accurately
  const rawPxOpenings = detectOpeningsAlongWallLinesPx(
    structWalls,
    lightInk,
    w,
    h,
    bandHalf,
    hWallLines,
    vWallLines,
    getWallSegs,
    hasH,
    hasV
  );

  // Calibrate pixels-per-meter from detected single doors (standard ~0.90m) or aspect-aware fallback
  const fallbackScale = maxSpanPx / 14.5;
  let estScalePx = fallbackScale;
  if (options.scalePxPerMeter) {
    estScalePx = options.scalePxPerMeter * downscale;
  } else {
    const doorGaps = rawPxOpenings
      .filter((o) => o.kind === 'door' && o.gapPx >= 20 && o.gapPx <= 76)
      .map((o) => o.gapPx)
      .sort((a, b) => a - b);
    if (doorGaps.length >= 2) {
      const medianDoorPx = doorGaps[Math.floor(doorGaps.length * 0.5)];
      const doorCalibrated = medianDoorPx / 0.90;
      estScalePx = Math.max(maxSpanPx / 26, Math.min(maxSpanPx / 8, doorCalibrated));
    } else if (activeW < activeH * 0.72) {
      estScalePx = maxSpanPx / 14.0;
    } else {
      estScalePx = activeW / 16.0;
    }
  }

  // Seal genuine doorways, windows, thin partitions, and collinear wall gaps in sealedMask for room flood-fill
  const sealedMask = new Uint8Array(structWalls);
  const maxBridge = Math.max(48, Math.round(estScalePx * 2.2));
  const bridgePad = Math.max(2, Math.ceil(wallThickPx * 0.45));

  const rawInkSpanCov = (coord: number, start: number, end: number, isHoriz: boolean): number => {
    const span = Math.max(1, end - start);
    let hits = 0;
    const pad = Math.max(4, bandHalf);
    for (let t = start; t < end; t++) {
      let on = false;
      for (let d = -pad; d <= pad; d++) {
        const px = isHoriz ? t : coord + d;
        const py = isHoriz ? coord + d : t;
        if (px >= 0 && px < w && py >= 0 && py < h && rawInk[py * w + px]) {
          on = true;
          break;
        }
      }
      if (on) hits++;
    }
    return hits / span;
  };

  for (const y of hWallLines) {
    const segs = getWallSegs(y, true);
    for (let i = 0; i < segs.length - 1; i++) {
      const aLen = segs[i][1] - segs[i][0];
      const bLen = segs[i + 1][1] - segs[i + 1][0];
      const aEnd = segs[i][1];
      const bStart = segs[i + 1][0];
      const gap = bStart - aEnd;
      const isDetectedOp = rawPxOpenings.some(
        (o) => o.isHoriz && Math.abs(o.coord - y) <= 4 && o.mid >= aEnd && o.mid <= bStart
      );
      const smallNib = gap <= 24 && Math.max(aLen, bLen) >= 13;
      const collinear = gap <= maxBridge && Math.min(aLen, bLen) >= 11;
      const thinPartition =
        gap <= maxBridge * 1.4 &&
        Math.max(aLen, bLen) >= 12 &&
        rawInkSpanCov(y, aEnd, bStart, true) >= 0.80;
      if (isDetectedOp || smallNib || collinear || thinPartition) {
        for (let gx = aEnd; gx <= bStart; gx++) {
          for (let dy = -bridgePad; dy <= bridgePad; dy++) {
            const yy = y + dy;
            if (yy >= 0 && yy < h) sealedMask[yy * w + gx] = 1;
          }
        }
      }
    }
  }

  for (const x of vWallLines) {
    const segs = getWallSegs(x, false);
    for (let i = 0; i < segs.length - 1; i++) {
      const aLen = segs[i][1] - segs[i][0];
      const bLen = segs[i + 1][1] - segs[i + 1][0];
      const aEnd = segs[i][1];
      const bStart = segs[i + 1][0];
      const gap = bStart - aEnd;
      const isDetectedOp = rawPxOpenings.some(
        (o) => !o.isHoriz && Math.abs(o.coord - x) <= 4 && o.mid >= aEnd && o.mid <= bStart
      );
      const smallNib = gap <= 24 && Math.max(aLen, bLen) >= 13;
      const collinear = gap <= maxBridge && Math.min(aLen, bLen) >= 11;
      const thinPartition =
        gap <= maxBridge * 1.4 &&
        Math.max(aLen, bLen) >= 12 &&
        rawInkSpanCov(x, aEnd, bStart, false) >= 0.80;
      if (isDetectedOp || smallNib || collinear || thinPartition) {
        for (let gy = aEnd; gy <= bStart; gy++) {
          for (let dx = -bridgePad; dx <= bridgePad; dx++) {
            const xx = x + dx;
            if (xx >= 0 && xx < w) sealedMask[gy * w + xx] = 1;
          }
        }
      }
    }
  }

  // Seal open parking/porch perimeter bays on outermost bottom/top horizontal wall lines so open bays register as rooms
  let closedBottomBay: { y: number; x1: number; x2: number } | null = null;
  if (hWallLines.length >= 2 && vWallLines.length >= 2) {
    const bottomY = hWallLines[hWallLines.length - 1];
    const segs = getWallSegs(bottomY, true);
    if (segs.length >= 2) {
      const firstEnd = segs[0][1];
      const lastStart = segs[segs.length - 1][0];
      const buildingSpanW = vWallLines[vWallLines.length - 1] - vWallLines[0];
      if (lastStart > firstEnd + 10 && lastStart - firstEnd <= buildingSpanW * 0.8) {
        closedBottomBay = { y: bottomY, x1: firstEnd, x2: lastStart };
        for (let gx = firstEnd; gx <= lastStart; gx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const yy = bottomY + dy;
            if (yy >= 0 && yy < h) sealedMask[yy * w + gx] = 1;
          }
        }
      }
    }
  }

  const borderSeeds: number[] = [];
  for (let x = 0; x < w; x++) borderSeeds.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) borderSeeds.push(y * w, y * w + (w - 1));
  const { visited: exterior } = bfsFill(borderSeeds, sealedMask, w, h);

  const visited = new Uint8Array(exterior);
  for (let i = 0; i < w * h; i++) {
    if (sealedMask[i]) visited[i] = 1;
  }

  interface RawRegion {
    minX: number; minY: number; maxX: number; maxY: number;
    areaPx: number;
    pixels: number[];
    isOpenBayBottom?: boolean;
  }
  const makeRegion = (pixels: number[]): RawRegion => {
    let minX = w, minY = h, maxX = 0, maxY = 0;
    for (const idx of pixels) {
      const x = idx % w;
      const y = (idx - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { minX, minY, maxX, maxY, areaPx: pixels.length, pixels };
  };

  let regions: RawRegion[] = [];
  const minAreaPx = Math.max(220, estScalePx * estScalePx * 0.45);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (visited[idx]) continue;
      const fill = bfsFill([idx], sealedMask, w, h, visited);
      for (const p of fill.pixels) visited[p] = 1;
      if (fill.pixels.length >= minAreaPx) {
        regions.push({
          minX: fill.minX, minY: fill.minY,
          maxX: fill.maxX, maxY: fill.maxY,
          areaPx: fill.pixels.length,
          pixels: fill.pixels,
        });
      }
    }
  }

  // Split any non-rectangular merged region (fill < 0.78) along interior structural wall lines using true pixels
  const splitRegions: RawRegion[] = [];
  const trySplitQueue = [...regions];
  let safety = 0;
  while (trySplitQueue.length > 0 && safety++ < 40) {
    const reg = trySplitQueue.shift()!;
    const rw = Math.max(1, reg.maxX - reg.minX + 1);
    const rh = Math.max(1, reg.maxY - reg.minY + 1);
    const fillRatio = reg.areaPx / (rw * rh);
    if (rw < 36 && rh < 36) {
      splitRegions.push(reg);
      continue;
    }

    let bestAxis: 'h' | 'v' | null = null;
    let bestCoord = 0;
    let bestScore = 0;

    const evalSplitFill = (aPx: number[], bPx: number[]): number => {
      if (aPx.length < minAreaPx || bPx.length < minAreaPx) return 0;
      const ra = makeRegion(aPx);
      const rb = makeRegion(bPx);
      const fa = ra.areaPx / Math.max(1, (ra.maxX - ra.minX + 1) * (ra.maxY - ra.minY + 1));
      const fb = rb.areaPx / Math.max(1, (rb.maxX - rb.minX + 1) * (rb.maxY - rb.minY + 1));
      return (fa * ra.areaPx + fb * rb.areaPx) / Math.max(1, reg.areaPx);
    };

    for (const y of hWallLines) {
      if (y <= reg.minY + 24 || y >= reg.maxY - 24) continue;
      let unionHits = 0;
      const hasAny = new Uint8Array(w);
      const topPx: number[] = [];
      const botPx: number[] = [];
      for (const idx of reg.pixels) {
        const px = idx % w;
        const py = (idx - px) / w;
        if (Math.abs(py - y) <= 18) hasAny[px] = 1;
        if (py < y) topPx.push(idx);
        else if (py > y) botPx.push(idx);
      }
      if (topPx.length < minAreaPx || botPx.length < minAreaPx) continue;
      let activeCols = 0;
      for (let x = reg.minX; x <= reg.maxX; x++) {
        if (hasAny[x]) {
          activeCols++;
          if (hasH(x, y)) unionHits++;
        }
      }
      if (activeCols < 12) continue;
      const globalCov = unionHits / rw;
      const weightedFill = evalSplitFill(topPx, botPx);
      if (fillRatio >= 0.78) {
        const localCov = unionHits / activeCols;
        if (localCov >= 0.56 && globalCov >= 0.52) {
          const score = localCov * 0.6 + weightedFill * 0.4;
          if (score > bestScore) { bestScore = score; bestAxis = 'h'; bestCoord = y; }
        }
      } else if (weightedFill > fillRatio + 0.08 && globalCov >= 0.16) {
        const score = (weightedFill - fillRatio) + globalCov * 0.25;
        if (score > bestScore) { bestScore = score; bestAxis = 'h'; bestCoord = y; }
      }
    }

    for (const x of vWallLines) {
      if (x <= reg.minX + 24 || x >= reg.maxX - 24) continue;
      let unionHits = 0;
      const hasAny = new Uint8Array(h);
      const leftPx: number[] = [];
      const rightPx: number[] = [];
      for (const idx of reg.pixels) {
        const px = idx % w;
        const py = (idx - px) / w;
        if (Math.abs(px - x) <= 18) hasAny[py] = 1;
        if (px < x) leftPx.push(idx);
        else if (px > x) rightPx.push(idx);
      }
      if (leftPx.length < minAreaPx || rightPx.length < minAreaPx) continue;
      let activeRows = 0;
      for (let y = reg.minY; y <= reg.maxY; y++) {
        if (hasAny[y]) {
          activeRows++;
          if (hasV(x, y)) unionHits++;
        }
      }
      if (activeRows < 12) continue;
      const globalCov = unionHits / rh;
      const weightedFill = evalSplitFill(leftPx, rightPx);
      if (fillRatio >= 0.78) {
        const localCov = unionHits / activeRows;
        if (localCov >= 0.56 && globalCov >= 0.52) {
          const score = localCov * 0.6 + weightedFill * 0.4;
          if (score > bestScore) { bestScore = score; bestAxis = 'v'; bestCoord = x; }
        }
      } else if (weightedFill > fillRatio + 0.08 && globalCov >= 0.16) {
        const score = (weightedFill - fillRatio) + globalCov * 0.25;
        if (score > bestScore) { bestScore = score; bestAxis = 'v'; bestCoord = x; }
      }
    }

    if (bestAxis === 'h') {
      const topPx: number[] = [];
      const botPx: number[] = [];
      for (const idx of reg.pixels) {
        const py = Math.floor(idx / w);
        if (py < bestCoord) topPx.push(idx);
        else if (py > bestCoord) botPx.push(idx);
      }
      if (
        topPx.length >= minAreaPx &&
        botPx.length >= minAreaPx &&
        bestCoord - reg.minY >= 24 &&
        reg.maxY - bestCoord >= 24
      ) {
        trySplitQueue.push(makeRegion(topPx), makeRegion(botPx));
      } else {
        splitRegions.push(reg);
      }
    } else if (bestAxis === 'v') {
      const leftPx: number[] = [];
      const rightPx: number[] = [];
      for (const idx of reg.pixels) {
        const px = idx % w;
        if (px < bestCoord) leftPx.push(idx);
        else if (px > bestCoord) rightPx.push(idx);
      }
      if (
        leftPx.length >= minAreaPx &&
        rightPx.length >= minAreaPx &&
        bestCoord - reg.minX >= 24 &&
        reg.maxX - bestCoord >= 24
      ) {
        trySplitQueue.push(makeRegion(leftPx), makeRegion(rightPx));
      } else {
        splitRegions.push(reg);
      }
    } else {
      splitRegions.push(reg);
    }
  }
  regions = splitRegions;

  // Snap region edges to nearest CV wall line so touching rooms share exact wall centerlines
  const snapTol = Math.max(6, wallThickPx + 4);
  const snappedRegions = regions
    .sort((a, b) => b.areaPx - a.areaPx)
    .slice(0, 24)
    .map((reg) => {
      const x1 = snapCoordToLines(reg.minX, vWallLines, snapTol);
      const y1 = snapCoordToLines(reg.minY, hWallLines, snapTol);
      const x2 = snapCoordToLines(reg.maxX, vWallLines, snapTol);
      const y2 = snapCoordToLines(reg.maxY, hWallLines, snapTol);
      const isOpenBayBottom = Boolean(
        closedBottomBay &&
        Math.abs(y2 - closedBottomBay.y) <= 8 &&
        x2 > closedBottomBay.x1 + 10 &&
        x1 < closedBottomBay.x2 - 10
      );
      return { reg, x1, y1, x2, y2, isOpenBayBottom };
    })
    .filter((r) => r.x2 - r.x1 >= 12 && r.y2 - r.y1 >= 12);

  // Align adjacent snapped edges within 5px
  for (let i = 0; i < snappedRegions.length; i++) {
    for (let j = i + 1; j < snappedRegions.length; j++) {
      const a = snappedRegions[i];
      const b = snappedRegions[j];
      if (Math.abs(a.x2 - b.x1) <= 5) { const m = Math.round((a.x2 + b.x1) / 2); a.x2 = m; b.x1 = m; }
      if (Math.abs(b.x2 - a.x1) <= 5) { const m = Math.round((b.x2 + a.x1) / 2); b.x2 = m; a.x1 = m; }
      if (Math.abs(a.y2 - b.y1) <= 5) { const m = Math.round((a.y2 + b.y1) / 2); a.y2 = m; b.y1 = m; }
      if (Math.abs(b.y2 - a.y1) <= 5) { const m = Math.round((b.y2 + a.y1) / 2); b.y2 = m; a.y1 = m; }
    }
  }

  const originX = snappedRegions.length > 0 ? Math.min(...snappedRegions.map((r) => r.x1)) : minBx;
  const originY = snappedRegions.length > 0 ? Math.min(...snappedRegions.map((r) => r.y1)) : minBy;

  const toMetersX = (px: number) => Math.round(((px - originX) / estScalePx) * 20) / 20;
  const toMetersZ = (py: number) => Math.round(((py - originY) / estScalePx) * 20) / 20;

  // Measure whether each room edge has wall ink, detected openings, or thin partition lines
  const edgeWallCoverage = (x1: number, y1: number, x2: number, y2: number, isHoriz: boolean): number => {
    const start = isHoriz ? x1 : y1;
    const end = isHoriz ? x2 : y2;
    const fixed = isHoriz ? y1 : x1;
    const span = Math.max(1, end - start);
    let hits = 0;
    for (let t = start + 3; t < end - 3; t++) {
      let covered = isHoriz ? hasH(t, fixed) : hasV(fixed, t);
      if (!covered) {
        for (const op of rawPxOpenings) {
          if (
            op.isHoriz === isHoriz &&
            Math.abs(op.coord - fixed) <= 6 &&
            Math.abs(t - op.mid) <= op.gapPx * 0.55
          ) {
            covered = true;
            break;
          }
        }
      }
      if (!covered) {
        // Also count thin 1-2px partition lines along interior borders
        for (let d = -2; d <= 2; d++) {
          const px = isHoriz ? t : fixed + d;
          const py = isHoriz ? fixed + d : t;
          if (px >= 0 && px < w && py >= 0 && py < h && rawInk[py * w + px]) {
            covered = true;
            break;
          }
        }
      }
      if (covered) hits++;
    }
    return hits / span;
  };

  // Detect parallel staircase treads inside a snapped region
  const detectStairwell = (x1: number, y1: number, x2: number, y2: number): boolean => {
    const ix1 = x1 + 8;
    const ix2 = x2 - 8;
    const iy1 = y1 + 8;
    const iy2 = y2 - 8;
    const iw = ix2 - ix1;
    const ih = iy2 - iy1;
    if (iw < 30 || ih < 30) return false;

    let vStripes = 0;
    let lastVx = -999;
    for (let x = ix1; x <= ix2; x++) {
      let colHits = 0;
      for (let y = iy1; y <= iy2; y++) {
        if (lightInk[y * w + x]) colHits++;
      }
      if (colHits >= ih * 0.72) {
        if (x - lastVx >= 6) vStripes++;
        lastVx = x;
      }
    }
    if (vStripes >= 4) return true;

    let hStripes = 0;
    let lastHy = -999;
    for (let y = iy1; y <= iy2; y++) {
      let rowHits = 0;
      for (let x = ix1; x <= ix2; x++) {
        if (lightInk[y * w + x]) rowHits++;
      }
      if (rowHits >= iw * 0.72) {
        if (y - lastHy >= 6) hStripes++;
        lastHy = y;
      }
    }
    return hStripes >= 4;
  };

  const rooms: Room[] = snappedRegions.map((sr, idx) => {
    const { reg, x1, y1, x2, y2, isOpenBayBottom } = sr;
    const x = Math.max(0, toMetersX(x1));
    const z = Math.max(0, toMetersZ(y1));
    const width = Math.max(0.5, Math.round((toMetersX(x2) - x) * 20) / 20);
    const depth = Math.max(0.5, Math.round((toMetersZ(y2) - z) * 20) / 20);
    const rectFill = reg.areaPx / Math.max(1, (reg.maxX - reg.minX + 1) * (reg.maxY - reg.minY + 1));
    const isStairwell = !isOpenBayBottom && detectStairwell(x1, y1, x2, y2);

    const openEdges: ('n' | 's' | 'e' | 'w')[] = [];
    if (isOpenBayBottom) openEdges.push('s');
    if (edgeWallCoverage(x1, y1, x2, y1, true) < 0.28) openEdges.push('n');
    if (!isOpenBayBottom && edgeWallCoverage(x1, y2, x2, y2, true) < 0.28) openEdges.push('s');
    if (edgeWallCoverage(x1, y1, x1, y2, false) < 0.28) openEdges.push('w');
    if (edgeWallCoverage(x2, y1, x2, y2, false) < 0.28) openEdges.push('e');

    return {
      id: uid('cv_room'),
      name: `Room ${idx + 1}`,
      type: 'bedroom' as RoomType,
      x,
      z,
      width,
      depth,
      floorMaterial: 'hardwood',
      wallColor: '#f4f1ea',
      confidence: Math.min(0.95, Math.max(0.7, rectFill)),
      openEdges: openEdges.length > 0 ? openEdges : undefined,
      ...(isOpenBayBottom ? { _openBay: true } : {}),
      ...(isStairwell ? { _isStairwell: true } : {}),
    } as Room;
  });

  if (rooms.length === 0) {
    rooms.push({
      id: uid('cv_room'),
      name: 'Main Space',
      type: 'living',
      x: 0,
      z: 0,
      width: Math.max(4, Math.round((activeW / estScalePx) * 10) / 10),
      depth: Math.max(4, Math.round((activeH / estScalePx) * 10) / 10),
      floorMaterial: 'hardwood',
      wallColor: '#f4f1ea',
      confidence: 0.65,
    });
  }

  classifyRoomsGeneric(rooms);

  // Convert detected pixel-space openings into meters and snap to actual generated walls
  const candidateOpenings: Opening[] = rawPxOpenings.map((op) => {
    const rawWidthM = Math.round((op.gapPx / estScalePx) * 20) / 20;
    const widthM = op.kind === 'window'
      ? Math.min(2.8, Math.max(0.65, rawWidthM))
      : Math.min(2.8, Math.max(0.75, rawWidthM));
    const xM = toMetersX(op.isHoriz ? op.mid : op.coord);
    const zM = toMetersZ(op.isHoriz ? op.coord : op.mid);
    return {
      id: uid('cv_op'),
      kind: op.kind,
      subtype: op.kind === 'window'
        ? 'window'
        : widthM >= 2.15
        ? 'garage_door'
        : widthM >= 1.35
        ? 'double_door'
        : 'single_door',
      x: xM,
      z: zM,
      angle: op.isHoriz ? 0 : Math.PI / 2,
      width: widthM,
      height: op.kind === 'window' ? 1.35 : 2.15,
      sillHeight: op.kind === 'window' ? 0.85 : 0,
      swing: op.swing,
    };
  });

  const { walls, openings: rawSnappedOpenings } = syncPlanGeometry(rooms, [], candidateOpenings, wallHeight);

  // Keep only openings that genuinely snapped to a wall and deduplicate overlaps
  const openings: Opening[] = [];
  for (const op of rawSnappedOpenings) {
    if (!op.wallId) continue;
    if (openings.some((ex) => ex.wallId === op.wallId && Math.hypot(ex.x - op.x, ex.z - op.z) < 0.65)) {
      continue;
    }
    openings.push(op);
  }

  const furniture = autoFurnish
    ? rooms
        .filter((r) => r.type !== 'storage' && r.type !== 'garage' && r.type !== 'hallway' && r.type !== 'balcony')
        .flatMap((r) => generateFurnitureForRoom(r))
    : [];

  const totalAreaSqM = rooms.reduce((s, r) => s + r.width * r.depth, 0);
  const avgConf = rooms.reduce((s, r) => s + (r.confidence ?? 0.82), 0) / Math.max(1, rooms.length);
  const elapsed = Math.round(performance.now() - t0);

  const overlayDataUrl = renderVerificationOverlay(
    workCanvas,
    structWalls,
    w,
    h,
    rooms,
    openings,
    originX,
    originY,
    estScalePx
  );

  const metrics: CVMetrics = {
    processingTimeMs: elapsed,
    detectedWalls: walls.length,
    detectedRooms: rooms.length,
    detectedDoors: openings.filter((o) => o.kind === 'door').length,
    detectedWindows: openings.filter((o) => o.kind === 'window').length,
    totalAreaSqM: Math.round(totalAreaSqM * 10) / 10,
    confidence: Math.round(avgConf * 100),
    wallThreshold,
    analysisMode: 'cv_only',
    warning,
  };

  return {
    project: {
      id: uid('proj'),
      name: fileName.replace(/\.[^/.]+$/, '') || 'Analyzed Floor Plan',
      units: 'm',
      wallHeight,
      rooms,
      customWalls: [],
      walls,
      openings,
      furniture,
      sourceImage: {
        dataUrl,
        imageWidth: origW,
        imageHeight: origH,
        scalePxPerMeter: Math.round((estScalePx / downscale) * 100) / 100,
        offsetX: Math.round((-originX / estScalePx) * 100) / 100,
        offsetZ: Math.round((-originY / estScalePx) * 100) / 100,
        cvMetrics: metrics,
      },
    },
    metrics,
    overlayDataUrl,
  };
}

interface PxOpeningCandidate {
  isHoriz: boolean;
  coord: number;
  mid: number;
  gapPx: number;
  kind: 'door' | 'window';
  swing: 'left' | 'right';
}

/**
 * Scans ONLY along detected structural wall lines for genuine wall gaps,
 * separating multi-line parallel glazed windows from swing doors (leaf + quarter-circle arc)
 * and leaving open architectural passages unblocked.
 */
function detectOpeningsAlongWallLinesPx(
  structWalls: Uint8Array,
  lightInk: Uint8Array,
  w: number,
  h: number,
  bandHalf: number,
  hWallLines: number[],
  vWallLines: number[],
  getWallSegs: (coord: number, isHoriz: boolean) => [number, number][],
  hasH: (x: number, y: number) => boolean,
  hasV: (x: number, y: number) => boolean
): PxOpeningCandidate[] {
  const openings: PxOpeningCandidate[] = [];
  const minGap = 14;
  const maxGap = 130;

  // Dilate structWalls by 2px so anti-aliased edges of perpendicular walls don't register as door leaves
  const nearWall = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!structWalls[y * w + x]) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) nearWall[ny * w + nx] = 1;
        }
      }
    }
  }

  interface RawGap {
    isHoriz: boolean;
    coord: number;
    mid: number;
    gapLen: number;
    lightCov: number;
    avgStripes: number;
    bestLeaf: number;
    bestArc: number;
    hasStairPattern: boolean;
    swing: 'left' | 'right';
    minSegLen: number;
    maxSegLen: number;
    bothOnCross: boolean;
  }

  const candidates: RawGap[] = [];

  const scanAxis = (lines: number[], crossLines: number[], isHoriz: boolean) => {
    for (const coord of lines) {
      const segs = getWallSegs(coord, isHoriz);
      for (let i = 0; i < segs.length - 1; i++) {
        const aStart = segs[i][0];
        const aEnd = segs[i][1];
        const bStart = segs[i + 1][0];
        const bEnd = segs[i + 1][1];
        const aLen = aEnd - aStart;
        const bLen = bEnd - bStart;
        const bothOnCross =
          crossLines.some((c) => c >= aStart - 4 && c <= aEnd + 4) &&
          crossLines.some((c) => c >= bStart - 4 && c <= bEnd + 4);
        if (Math.max(aLen, bLen) < 13 && !bothOnCross) continue;

        const gapLen = bStart - aEnd;
        if (gapLen < minGap || gapLen > maxGap) continue;

        // Skip gaps straddling a crossing structural wall (T-junction)
        const hasCross = crossLines.some(
          (c) => c > aEnd + 6 && c < bStart - 6 && (isHoriz ? hasV(c, coord) : hasH(coord, c))
        );
        if (hasCross) continue;

        // Check parallel glazing lines inside the wall band
        let lightCols = 0;
        let stripeCrossings = 0;
        const span = Math.max(1, gapLen - 4);
        for (let t = aEnd + 2; t < bStart - 2; t++) {
          let hit = false;
          let prev = false;
          let transitions = 0;
          for (let d = -bandHalf - 1; d <= bandHalf + 1; d++) {
            const px = isHoriz ? t : coord + d;
            const py = isHoriz ? coord + d : t;
            const on = px >= 0 && px < w && py >= 0 && py < h ? lightInk[py * w + px] === 1 : false;
            if (on) hit = true;
            if (on !== prev) {
              transitions++;
              prev = on;
            }
          }
          if (hit) lightCols++;
          stripeCrossings += Math.floor(transitions / 2);
        }
        const lightCov = lightCols / span;
        const avgStripes = stripeCrossings / span;

        // Check for staircase treads (multiple parallel perpendicular lines across the gap)
        let midPerpHits = 0;
        for (const side of [-1, 1]) {
          let colLines = 0;
          for (const frac of [0.22, 0.36, 0.5, 0.64, 0.78]) {
            const tx = Math.round(aEnd + gapLen * frac);
            let hits = 0;
            const maxD = Math.round(gapLen * 0.9);
            for (let d = bandHalf + 4; d <= maxD; d++) {
              let found = false;
              for (let off = -1; off <= 1; off++) {
                const px = isHoriz ? tx + off : coord + side * d;
                const py = isHoriz ? coord + side * d : tx + off;
                if (px >= 0 && px < w && py >= 0 && py < h && lightInk[py * w + px] && !nearWall[py * w + px]) {
                  found = true;
                  break;
                }
              }
              if (found) hits++;
            }
            if (hits > (maxD - bandHalf) * 0.65) colLines++;
          }
          if (colLines >= 2) midPerpHits = Math.max(midPerpHits, colLines);
        }
        const hasStairPattern = midPerpHits >= 2;

        // Check door leaf + quarter-circle swing arc using non-wall ink
        let bestScore = 0;
        let bestLeaf = 0;
        let bestArc = 0;
        let bestSwing: 'left' | 'right' = 'left';

        for (const jamb of [aEnd, bStart]) {
          const oppSign = jamb === aEnd ? 1 : -1;
          for (const side of [-1, 1]) {
            let maxLeafRatio = 0;
            for (const jOff of [0, oppSign * 2, oppSign * 4, oppSign * 7]) {
              const jx = jamb + jOff;
              let leafHits = 0;
              let leafSteps = 0;
              const maxD = Math.round(gapLen * 0.85);
              for (let d = bandHalf + 3; d <= maxD; d++) {
                leafSteps++;
                let hit = false;
                for (let off = -2; off <= 2; off++) {
                  const px = isHoriz ? jx + off : coord + side * d;
                  const py = isHoriz ? coord + side * d : jx + off;
                  if (px >= 0 && px < w && py >= 0 && py < h && lightInk[py * w + px] && !nearWall[py * w + px]) {
                    hit = true;
                    break;
                  }
                }
                if (hit) leafHits++;
              }
              const lr = leafSteps > 0 ? leafHits / leafSteps : 0;
              if (lr > maxLeafRatio) maxLeafRatio = lr;
            }

            let maxArcRatio = 0;
            for (const rScale of [0.74, 0.86, 0.96]) {
              const R = gapLen * rScale;
              let arcHits = 0;
              let arcSteps = 0;
              for (let a = 0.15; a <= Math.PI / 2 - 0.12; a += 0.08) {
                arcSteps++;
                const dAlong = oppSign * R * Math.cos(a);
                const dPerp = side * R * Math.sin(a);
                let hit = false;
                for (let dr = -3; dr <= 3 && !hit; dr++) {
                  for (let dc = -3; dc <= 3 && !hit; dc++) {
                    const px = Math.round((isHoriz ? jamb + dAlong : coord + dPerp) + dc);
                    const py = Math.round((isHoriz ? coord + dPerp : jamb + dAlong) + dr);
                    if (px >= 0 && px < w && py >= 0 && py < h && lightInk[py * w + px] && !nearWall[py * w + px]) {
                      hit = true;
                    }
                  }
                }
                if (hit) arcHits++;
              }
              const ar = arcSteps > 0 ? arcHits / arcSteps : 0;
              if (ar > maxArcRatio) maxArcRatio = ar;
            }

            const score = maxLeafRatio * 0.5 + maxArcRatio * 0.5;
            if (score > bestScore) {
              bestScore = score;
              bestLeaf = maxLeafRatio;
              bestArc = maxArcRatio;
              bestSwing = jamb === aEnd ? 'left' : 'right';
            }
          }
        }

        candidates.push({
          isHoriz,
          coord,
          mid: Math.round((aEnd + bStart) / 2),
          gapLen,
          lightCov,
          avgStripes,
          bestLeaf,
          bestArc,
          hasStairPattern,
          swing: bestSwing,
          minSegLen: Math.min(aLen, bLen),
          maxSegLen: Math.max(aLen, bLen),
          bothOnCross,
        });
      }
    }
  };

  scanAxis(hWallLines, vWallLines, true);
  scanAxis(vWallLines, hWallLines, false);

  // First pass: classify using strong glazing vs door leaf+arc symbols
  let symbolCount = 0;
  for (const c of candidates) {
    // Reject phantom gaps between two tiny perpendicular wall-junction stubs unless a crisp full swing door exists
    if (c.maxSegLen < 13 && !(c.bothOnCross && c.bestLeaf >= 0.72 && c.bestArc >= 0.72 && c.gapLen <= 85)) {
      continue;
    }

    const isMultiStripeWindow = c.lightCov >= 0.65 && c.avgStripes >= 1.25;
    const isGlazedPanelWindow = c.lightCov >= 0.80 && (c.hasStairPattern || (c.bestLeaf < 0.35 && c.bestArc < 0.35));
    const hasDoorSymbol =
      !isMultiStripeWindow &&
      !c.hasStairPattern &&
      (c.lightCov >= 0.65
        ? (c.bestLeaf >= 0.75 && c.bestArc >= 0.82)
        : ((c.bestLeaf >= 0.58 && c.bestArc >= 0.50) ||
            (c.bestLeaf >= 0.78 && c.bestArc >= 0.30 && c.lightCov < 0.45) ||
            (c.bestArc >= 0.72 && c.bestLeaf >= 0.35 && c.lightCov < 0.45)));
    const isWindow = isMultiStripeWindow || (isGlazedPanelWindow && !hasDoorSymbol);

    if (isWindow || hasDoorSymbol) {
      symbolCount++;
      openings.push({
        isHoriz: c.isHoriz,
        coord: c.coord,
        mid: c.mid,
        gapPx: c.gapLen,
        kind: isWindow ? 'window' : 'door',
        swing: c.swing,
      });
    }
  }

  // Fallback ONLY for ultra-minimal plans with zero drawn door/window symbols
  if (symbolCount === 0) {
    for (const c of candidates) {
      if (c.minSegLen >= 14 && c.gapLen >= 22 && c.gapLen <= 68 && c.lightCov < 0.25) {
        openings.push({
          isHoriz: c.isHoriz,
          coord: c.coord,
          mid: c.mid,
          gapPx: c.gapLen,
          kind: 'door',
          swing: c.swing,
        });
      }
    }
  }

  return openings;
}

function classifyRoomsGeneric(rooms: Room[]) {
  if (rooms.length === 0) return;
  const avgArea = rooms.reduce((s, r) => s + r.width * r.depth, 0) / rooms.length;
  const assign = (r: Room, type: RoomType, name: string) => {
    const def = ROOM_DEFAULTS[type];
    r.type = type;
    r.name = name;
    r.floorMaterial = def.floorMaterial;
    r.wallColor = def.wallColor;
  };

  let assignedLiving = false;
  let assignedDining = false;
  let assignedKitchen = false;
  let bedCount = 0;
  let bathCount = 0;
  let storageCount = 0;
  let garageCount = 0;

  const sorted = [...rooms].sort((a, b) => b.width * b.depth - a.width * a.depth);
  for (const r of sorted) {
    const area = r.width * r.depth;
    const minDim = Math.min(r.width, r.depth);
    const maxDim = Math.max(r.width, r.depth);
    const aspect = maxDim / Math.max(0.5, minDim);
    const isOpenBay = Boolean((r as Room & { _openBay?: boolean })._openBay);
    if ('_openBay' in r) {
      delete (r as Room & { _openBay?: boolean })._openBay;
    }
    const isStairwell = Boolean((r as Room & { _isStairwell?: boolean })._isStairwell);
    if ('_isStairwell' in r) {
      delete (r as Room & { _isStairwell?: boolean })._isStairwell;
    }

    if (isOpenBay && area >= 7.0) {
      garageCount++;
      assign(r, 'garage', garageCount === 1 ? 'Parking / Garage' : `Parking ${garageCount}`);
    } else if (isStairwell) {
      assign(r, 'hallway', 'Stairwell / Entry');
    } else if ((r.openEdges?.length ?? 0) >= 2 && area < 4.8) {
      assign(r, 'hallway', 'Hallway');
    } else if (area < 1.85 || (minDim < 1.05 && area < 2.2)) {
      storageCount++;
      assign(r, 'storage', storageCount === 1 ? 'Utility / OTS' : `Utility ${storageCount}`);
    } else if (aspect >= 2.25 && minDim <= 2.1 && area < avgArea * 1.1) {
      assign(r, 'hallway', 'Hallway');
    } else if (area < Math.max(5.8, avgArea * 0.55) && minDim <= 2.45) {
      bathCount++;
      assign(r, 'bathroom', bathCount === 1 ? 'Bathroom' : `Bathroom ${bathCount}`);
    } else if (!assignedLiving && area >= avgArea * 0.95) {
      assign(r, 'living', 'Living Room');
      assignedLiving = true;
    } else if (rooms.length >= 6 && !assignedKitchen && area >= 4.5 && area <= 11.5 && ((r.openEdges?.length ?? 0) > 0 || (area <= 7.2 && bedCount >= 2))) {
      assign(r, 'kitchen', 'Kitchen');
      assignedKitchen = true;
    } else if (rooms.length >= 6 && !assignedDining && area >= 5.5 && area <= 12.5 && (r.openEdges?.length ?? 0) > 0) {
      assign(r, 'dining', 'Dining Room');
      assignedDining = true;
    } else {
      bedCount++;
      assign(r, 'bedroom', bedCount === 1 ? 'Master Bedroom' : `Bedroom ${bedCount}`);
    }
  }
}

function renderVerificationOverlay(
  workCanvas: HTMLCanvasElement,
  structWalls: Uint8Array,
  w: number,
  h: number,
  rooms: Room[],
  openings: Opening[],
  originPxX: number,
  originPxY: number,
  scalePxPerMeter: number
): string {
  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.width = w;
  overlayCanvas.height = h;
  const oCtx = overlayCanvas.getContext('2d')!;
  oCtx.drawImage(workCanvas, 0, 0);

  // Highlight CV-detected structural walls in semi-transparent red
  const imgData = oCtx.getImageData(0, 0, w, h);
  const px = imgData.data;
  for (let i = 0; i < w * h; i++) {
    if (structWalls[i]) {
      const p = i * 4;
      px[p] = 225;
      px[p + 1] = 45;
      px[p + 2] = 72;
    }
  }
  oCtx.putImageData(imgData, 0, 0);

  const TINTS = [
    'rgba(56,189,248,0.20)',
    'rgba(167,139,250,0.20)',
    'rgba(52,211,153,0.20)',
    'rgba(251,191,36,0.18)',
    'rgba(251,146,60,0.18)',
    'rgba(45,212,191,0.20)',
  ];

  rooms.forEach((r, idx) => {
    const rx = originPxX + r.x * scalePxPerMeter;
    const ry = originPxY + r.z * scalePxPerMeter;
    const rw = r.width * scalePxPerMeter;
    const rh = r.depth * scalePxPerMeter;
    oCtx.fillStyle = TINTS[idx % TINTS.length];
    oCtx.fillRect(rx, ry, rw, rh);
    oCtx.strokeStyle = 'rgba(14,165,233,0.9)';
    oCtx.lineWidth = 1.5;
    oCtx.strokeRect(rx, ry, rw, rh);

    oCtx.fillStyle = '#0f172a';
    oCtx.font = 'bold 10px sans-serif';
    oCtx.fillText(r.name, rx + 4, ry + 13);
  });

  for (const op of openings) {
    const ox = originPxX + op.x * scalePxPerMeter;
    const oy = originPxY + op.z * scalePxPerMeter;
    oCtx.fillStyle = op.kind === 'window' ? '#06b6d4' : '#f59e0b';
    oCtx.strokeStyle = '#ffffff';
    oCtx.lineWidth = 1.2;
    oCtx.beginPath();
    oCtx.arc(ox, oy, 5, 0, Math.PI * 2);
    oCtx.fill();
    oCtx.stroke();
  }

  return overlayCanvas.toDataURL('image/png');
}
