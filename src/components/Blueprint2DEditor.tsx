import React, { useEffect, useRef, useState } from 'react';
import {
  EditorTool,
  FloorPlanProject,
  FurnitureItem,
  FurnitureType,
  Opening,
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
import { Maximize2, RotateCw, Trash2, ZoomIn, ZoomOut } from 'lucide-react';

interface Blueprint2DEditorProps {
  project: FloorPlanProject;
  tool: EditorTool;
  selectedId: string | null;
  selectedKind: 'room' | 'opening' | 'furniture' | null;
  showDimensions: boolean;
  showGrid: boolean;
  showSourceUnderlay: boolean;
  onSelect: (id: string | null, kind?: 'room' | 'opening' | 'furniture') => void;
  onChangeProject: (next: FloorPlanProject, recordHistory?: boolean) => void;
}

type DragState =
  | { kind: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
  | {
      kind: 'move_room';
      roomId: string;
      startWorldX: number;
      startWorldZ: number;
      origX: number;
      origZ: number;
      origFurn: { id: string; x: number; z: number }[];
    }
  | {
      kind: 'resize_room';
      roomId: string;
      handle: 'e' | 'w' | 'n' | 's' | 'se' | 'ne' | 'sw' | 'nw';
      startWorldX: number;
      startWorldZ: number;
      origRoom: Room;
    }
  | { kind: 'move_opening'; openingId: string }
  | { kind: 'move_furniture'; furnId: string; offsetX: number; offsetZ: number }
  | { kind: 'draw_wall'; x1: number; z1: number; x2: number; z2: number }
  | { kind: 'draw_room'; x1: number; z1: number; x2: number; z2: number };

const snap = (v: number, step = 0.1) => Math.round(v / step) * step;

export const Blueprint2DEditor: React.FC<Blueprint2DEditorProps> = ({
  project,
  tool,
  selectedId,
  selectedKind,
  showDimensions,
  showGrid,
  showSourceUnderlay,
  onSelect,
  onChangeProject,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Pixels per meter and pan offset in screen px
  const [ppm, setPpm] = useState(46);
  const [pan, setPan] = useState({ x: 80, y: 70 });
  const [drag, setDrag] = useState<DragState | null>(null);
  const [liveProject, setLiveProject] = useState<FloorPlanProject | null>(null);

  const activeProject = liveProject || project;

  const fitToView = () => {
    const el = containerRef.current;
    if (!el || project.rooms.length === 0) return;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const r of project.rooms) {
      minX = Math.min(minX, r.x);
      minZ = Math.min(minZ, r.z);
      maxX = Math.max(maxX, r.x + r.width);
      maxZ = Math.max(maxZ, r.z + r.depth);
    }
    const cw = el.clientWidth || 600;
    const ch = el.clientHeight || 500;
    const planW = Math.max(2, maxX - minX);
    const planH = Math.max(2, maxZ - minZ);
    const nextPpm = Math.max(20, Math.min(72, Math.min((cw - 110) / planW, (ch - 110) / planH)));
    setPpm(nextPpm);
    setPan({
      x: (cw - planW * nextPpm) / 2 - minX * nextPpm,
      y: (ch - planH * nextPpm) / 2 - minZ * nextPpm,
    });
  };

  useEffect(() => {
    fitToView();
    const el = containerRef.current;
    if (!el) return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      fitToView();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [project.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        deleteSelected();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const clientToWorld = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, z: 0 };
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - pan.x) / ppm,
      z: (sy - pan.y) / ppm,
    };
  };

  const formatLen = (m: number) => {
    if (activeProject.units === 'ft') {
      return `${(m * 3.28084).toFixed(1)} ft`;
    }
    return `${m.toFixed(1)} m`;
  };

  const commitDragProject = (next: FloorPlanProject) => {
    setLiveProject(null);
    onChangeProject(next, true);
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const world = clientToWorld(e.clientX, e.clientY);

    if (e.button === 1 || tool === 'pan') {
      setDrag({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      });
      return;
    }

    if (tool === 'wall') {
      const sx = snap(world.x);
      const sz = snap(world.z);
      setDrag({ kind: 'draw_wall', x1: sx, z1: sz, x2: sx, z2: sz });
      return;
    }

    if (tool === 'room') {
      const sx = snap(world.x);
      const sz = snap(world.z);
      setDrag({ kind: 'draw_room', x1: sx, z1: sz, x2: sx + 0.5, z2: sz + 0.5 });
      return;
    }

    if (tool === 'door' || tool === 'window') {
      const isWin = tool === 'window';
      const newOp: Opening = {
        id: uid('op'),
        kind: isWin ? 'window' : 'door',
        x: snap(world.x),
        z: snap(world.z),
        angle: 0,
        width: isWin ? 1.4 : 0.95,
        height: isWin ? 1.3 : 2.15,
        sillHeight: isWin ? 0.9 : 0,
        swing: 'left',
      };
      const { walls, openings } = syncPlanGeometry(
        project.rooms,
        project.customWalls,
        [...project.openings, newOp],
        project.wallHeight
      );
      onChangeProject({ ...project, walls, openings }, true);
      onSelect(newOp.id, 'opening');
      return;
    }

    // Clicked empty space
    if (e.target === svgRef.current) {
      onSelect(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const world = clientToWorld(e.clientX, e.clientY);

    if (drag.kind === 'pan') {
      setPan({
        x: drag.origPanX + (e.clientX - drag.startClientX),
        y: drag.origPanY + (e.clientY - drag.startClientY),
      });
      return;
    }

    if (drag.kind === 'draw_wall') {
      const dx = Math.abs(world.x - drag.x1);
      const dz = Math.abs(world.z - drag.z1);
      // Orthogonal snap assist when Shift not held
      const x2 = !e.shiftKey && dx < dz * 0.25 ? drag.x1 : snap(world.x);
      const z2 = !e.shiftKey && dz < dx * 0.25 ? drag.z1 : snap(world.z);
      setDrag({ ...drag, x2, z2 });
      return;
    }

    if (drag.kind === 'draw_room') {
      setDrag({ ...drag, x2: snap(world.x), z2: snap(world.z) });
      return;
    }

    if (drag.kind === 'move_room') {
      const dx = snap(world.x - drag.startWorldX);
      const dz = snap(world.z - drag.startWorldZ);
      const nextRooms = project.rooms.map((r) =>
        r.id === drag.roomId
          ? { ...r, x: snap(drag.origX + dx), z: snap(drag.origZ + dz) }
          : r
      );
      const nextFurn = project.furniture.map((f) => {
        const orig = drag.origFurn.find((o) => o.id === f.id);
        return orig ? { ...f, x: snap(orig.x + dx), z: snap(orig.z + dz) } : f;
      });
      const { walls, openings } = syncPlanGeometry(
        nextRooms,
        project.customWalls,
        project.openings,
        project.wallHeight
      );
      setLiveProject({ ...project, rooms: nextRooms, walls, openings, furniture: nextFurn });
      return;
    }

    if (drag.kind === 'resize_room') {
      const dx = snap(world.x - drag.startWorldX);
      const dz = snap(world.z - drag.startWorldZ);
      const o = drag.origRoom;
      let { x, z, width, depth } = o;
      const h = drag.handle;

      if (h.includes('e')) width = Math.max(1.2, snap(o.width + dx));
      if (h.includes('s')) depth = Math.max(1.2, snap(o.depth + dz));
      if (h.includes('w')) {
        const newW = Math.max(1.2, snap(o.width - dx));
        x = snap(o.x + (o.width - newW));
        width = newW;
      }
      if (h.includes('n')) {
        const newD = Math.max(1.2, snap(o.depth - dz));
        z = snap(o.z + (o.depth - newD));
        depth = newD;
      }

      const nextRooms = project.rooms.map((r) =>
        r.id === drag.roomId ? { ...r, x, z, width, depth } : r
      );
      const { walls, openings } = syncPlanGeometry(
        nextRooms,
        project.customWalls,
        project.openings,
        project.wallHeight
      );
      setLiveProject({ ...project, rooms: nextRooms, walls, openings });
      return;
    }

    if (drag.kind === 'move_opening') {
      const nextOpenings = project.openings.map((o) =>
        o.id === drag.openingId ? { ...o, x: snap(world.x, 0.05), z: snap(world.z, 0.05) } : o
      );
      const { walls, openings } = syncPlanGeometry(
        project.rooms,
        project.customWalls,
        nextOpenings,
        project.wallHeight
      );
      setLiveProject({ ...project, walls, openings });
      return;
    }

    if (drag.kind === 'move_furniture') {
      const nx = snap(world.x - drag.offsetX, 0.05);
      const nz = snap(world.z - drag.offsetZ, 0.05);
      const hostRoom = project.rooms.find(
        (r) => nx >= r.x && nx <= r.x + r.width && nz >= r.z && nz <= r.z + r.depth
      );
      const nextFurn = project.furniture.map((f) =>
        f.id === drag.furnId ? { ...f, x: nx, z: nz, roomId: hostRoom?.id ?? f.roomId } : f
      );
      setLiveProject({ ...project, furniture: nextFurn });
    }
  };

  const handlePointerUp = () => {
    if (!drag) return;
    if (drag.kind === 'draw_wall') {
      const len = Math.hypot(drag.x2 - drag.x1, drag.z2 - drag.z1);
      if (len >= 0.4) {
        const newWall: Wall = {
          id: uid('cwall'),
          x1: drag.x1,
          z1: drag.z1,
          x2: drag.x2,
          z2: drag.z2,
          thickness: 0.16,
          height: project.wallHeight,
          isCustom: true,
        };
        const nextCustom = [...project.customWalls, newWall];
        const { walls, openings } = syncPlanGeometry(
          project.rooms,
          nextCustom,
          project.openings,
          project.wallHeight
        );
        onChangeProject({ ...project, customWalls: nextCustom, walls, openings }, true);
      }
      setDrag(null);
      return;
    }

    if (drag.kind === 'draw_room') {
      const x = Math.min(drag.x1, drag.x2);
      const z = Math.min(drag.z1, drag.z2);
      const width = Math.abs(drag.x2 - drag.x1);
      const depth = Math.abs(drag.z2 - drag.z1);
      if (width >= 1.2 && depth >= 1.2) {
        const def = ROOM_DEFAULTS.bedroom;
        const idx = project.rooms.filter((r) => r.type === 'bedroom').length + 1;
        const newRoom: Room = {
          id: uid('room'),
          name: `Room ${project.rooms.length + 1}`,
          type: 'bedroom',
          x,
          z,
          width,
          depth,
          floorMaterial: def.floorMaterial,
          wallColor: def.wallColor,
        };
        const nextRooms = [...project.rooms, newRoom];
        const { walls, openings } = syncPlanGeometry(
          nextRooms,
          project.customWalls,
          project.openings,
          project.wallHeight
        );
        onChangeProject({ ...project, rooms: nextRooms, walls, openings }, true);
        onSelect(newRoom.id, 'room');
      }
      setDrag(null);
      return;
    }

    if (liveProject) {
      commitDragProject(liveProject);
    }
    setDrag(null);
  };

  // HTML5 Drag & Drop handler from left Component Palette
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('application/archvision-item');
    if (!raw) return;

    try {
      const payload = JSON.parse(raw) as
        | { kind: 'room'; roomType: RoomType }
        | { kind: 'opening'; openingKind: 'door' | 'window' }
        | { kind: 'furniture'; furnitureType: FurnitureType };

      const world = clientToWorld(e.clientX, e.clientY);
      const wx = snap(world.x);
      const wz = snap(world.z);

      if (payload.kind === 'room') {
        const def = ROOM_DEFAULTS[payload.roomType];
        const count = project.rooms.filter((r) => r.type === payload.roomType).length;
        const newRoom: Room = {
          id: uid('room'),
          name: count === 0 ? def.label : `${def.label} ${count + 1}`,
          type: payload.roomType,
          x: snap(wx - def.defaultWidth / 2),
          z: snap(wz - def.defaultDepth / 2),
          width: def.defaultWidth,
          depth: def.defaultDepth,
          floorMaterial: def.floorMaterial,
          wallColor: def.wallColor,
        };
        const nextRooms = [...project.rooms, newRoom];
        const nextFurn = [...project.furniture, ...generateFurnitureForRoom(newRoom)];
        const { walls, openings } = syncPlanGeometry(
          nextRooms,
          project.customWalls,
          project.openings,
          project.wallHeight
        );
        onChangeProject({ ...project, rooms: nextRooms, walls, openings, furniture: nextFurn }, true);
        onSelect(newRoom.id, 'room');
      } else if (payload.kind === 'opening') {
        const isWin = payload.openingKind === 'window';
        const newOp: Opening = {
          id: uid('op'),
          kind: payload.openingKind,
          x: wx,
          z: wz,
          angle: 0,
          width: isWin ? 1.4 : 0.95,
          height: isWin ? 1.3 : 2.15,
          sillHeight: isWin ? 0.9 : 0,
          swing: 'left',
        };
        const { walls, openings } = syncPlanGeometry(
          project.rooms,
          project.customWalls,
          [...project.openings, newOp],
          project.wallHeight
        );
        onChangeProject({ ...project, walls, openings }, true);
        onSelect(newOp.id, 'opening');
      } else if (payload.kind === 'furniture') {
        const spec = FURNITURE_CATALOG[payload.furnitureType];
        const hostRoom = project.rooms.find(
          (r) => wx >= r.x && wx <= r.x + r.width && wz >= r.z && wz <= r.z + r.depth
        );
        const newFurn: FurnitureItem = {
          id: uid('furn'),
          type: payload.furnitureType,
          label: spec.label,
          roomId: hostRoom?.id,
          x: wx,
          z: wz,
          width: spec.width,
          depth: spec.depth,
          height: spec.height,
          rotation: 0,
          color: spec.color,
        };
        onChangeProject({ ...project, furniture: [...project.furniture, newFurn] }, true);
        onSelect(newFurn.id, 'furniture');
      }
    } catch {
      // Ignore malformed drop payload
    }
  };

  const rotateSelected = () => {
    if (!selectedId) return;
    if (selectedKind === 'furniture') {
      const next = project.furniture.map((f) =>
        f.id === selectedId ? { ...f, rotation: (f.rotation + Math.PI / 2) % (Math.PI * 2) } : f
      );
      onChangeProject({ ...project, furniture: next }, true);
    } else if (selectedKind === 'opening') {
      const next = project.openings.map((o) =>
        o.id === selectedId
          ? { ...o, swing: o.swing === 'left' ? ('right' as const) : ('left' as const) }
          : o
      );
      onChangeProject({ ...project, openings: next }, true);
    }
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    if (selectedKind === 'room' && project.rooms.length > 1) {
      const nextRooms = project.rooms.filter((r) => r.id !== selectedId);
      const nextFurn = project.furniture.filter((f) => f.roomId !== selectedId);
      const { walls, openings } = syncPlanGeometry(
        nextRooms,
        project.customWalls,
        project.openings,
        project.wallHeight
      );
      onChangeProject({ ...project, rooms: nextRooms, walls, openings, furniture: nextFurn }, true);
      onSelect(null);
    } else if (selectedKind === 'opening') {
      const nextOps = project.openings.filter((o) => o.id !== selectedId);
      const { walls, openings } = syncPlanGeometry(
        project.rooms,
        project.customWalls,
        nextOps,
        project.wallHeight
      );
      onChangeProject({ ...project, walls, openings }, true);
      onSelect(null);
    } else if (selectedKind === 'furniture') {
      onChangeProject(
        { ...project, furniture: project.furniture.filter((f) => f.id !== selectedId) },
        true
      );
      onSelect(null);
    }
  };

  const selectedRoom = selectedKind === 'room' ? activeProject.rooms.find((r) => r.id === selectedId) : null;

  return (
    <div
      ref={containerRef}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      className={`relative w-full h-full overflow-hidden bg-slate-950 ${showGrid ? 'blueprint-grid' : ''}`}
      onWheel={(e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        setPpm((prev) => Math.max(18, Math.min(110, prev * factor)));
      }}
    >
      {/* Interactive SVG Blueprint Canvas */}
      <svg
        ref={svgRef}
        className={`w-full h-full ${
          tool === 'pan' ? 'cursor-grab' : tool === 'wall' || tool === 'room' ? 'cursor-crosshair' : 'cursor-default'
        }`}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <g transform={`translate(${pan.x}, ${pan.y})`}>
          {/* Optional source image underlay */}
          {showSourceUnderlay && activeProject.sourceImage && (
            <image
              href={activeProject.sourceImage.dataUrl}
              x={(activeProject.sourceImage.offsetX ?? 0) * ppm}
              y={(activeProject.sourceImage.offsetZ ?? 0) * ppm}
              width={
                (activeProject.sourceImage.imageWidth / activeProject.sourceImage.scalePxPerMeter) *
                ppm
              }
              height={
                (activeProject.sourceImage.imageHeight / activeProject.sourceImage.scalePxPerMeter) *
                ppm
              }
              opacity={0.28}
              preserveAspectRatio="none"
            />
          )}

          {/* Rooms */}
          {activeProject.rooms.map((r) => {
            const isSel = selectedId === r.id;
            const def = ROOM_DEFAULTS[r.type];
            const rx = r.x * ppm;
            const rz = r.z * ppm;
            const rw = r.width * ppm;
            const rd = r.depth * ppm;
            return (
              <g key={r.id}>
                <rect
                  x={rx}
                  y={rz}
                  width={rw}
                  height={rd}
                  fill={def.tint2D}
                  stroke={isSel ? '#38bdf8' : 'rgba(148, 163, 184, 0.25)'}
                  strokeWidth={isSel ? 2 : 1}
                  className="cursor-move"
                  onPointerDown={(e) => {
                    if (tool !== 'select') return;
                    e.stopPropagation();
                    onSelect(r.id, 'room');
                    const world = clientToWorld(e.clientX, e.clientY);
                    setDrag({
                      kind: 'move_room',
                      roomId: r.id,
                      startWorldX: world.x,
                      startWorldZ: world.z,
                      origX: r.x,
                      origZ: r.z,
                      origFurn: project.furniture
                        .filter((f) => f.roomId === r.id)
                        .map((f) => ({ id: f.id, x: f.x, z: f.z })),
                    });
                  }}
                />
                {/* Room Name + Dimensions */}
                <text
                  x={rx + rw / 2}
                  y={rz + rd / 2 - 5}
                  textAnchor="middle"
                  className="pointer-events-none select-none fill-slate-100 text-[11px] font-semibold tracking-wide"
                >
                  {r.name}
                </text>
                {showDimensions && (
                  <text
                    x={rx + rw / 2}
                    y={rz + rd / 2 + 11}
                    textAnchor="middle"
                    className="pointer-events-none select-none fill-cyan-300/80 text-[10px] font-mono"
                  >
                    {formatLen(r.width)} × {formatLen(r.depth)} ({(r.width * r.depth).toFixed(1)}m²)
                  </text>
                )}
              </g>
            );
          })}

          {/* Overall Exterior Dimension Callouts */}
          {showDimensions && activeProject.rooms.length > 0 && (() => {
            let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
            for (const r of activeProject.rooms) {
              minX = Math.min(minX, r.x);
              minZ = Math.min(minZ, r.z);
              maxX = Math.max(maxX, r.x + r.width);
              maxZ = Math.max(maxZ, r.z + r.depth);
            }
            if (!Number.isFinite(minX)) return null;
            const x1 = minX * ppm;
            const x2 = maxX * ppm;
            const z1 = minZ * ppm;
            const z2 = maxZ * ppm;
            return (
              <g className="pointer-events-none select-none">
                <line x1={x1} y1={z1 - 22} x2={x2} y2={z1 - 22} stroke="#38bdf8" strokeOpacity={0.65} strokeWidth={1.2} />
                <line x1={x1} y1={z1 - 28} x2={x1} y2={z1 - 8} stroke="#38bdf8" strokeOpacity={0.65} strokeWidth={1} />
                <line x1={x2} y1={z1 - 28} x2={x2} y2={z1 - 8} stroke="#38bdf8" strokeOpacity={0.65} strokeWidth={1} />
                <text x={(x1 + x2) / 2} y={z1 - 27} textAnchor="middle" className="fill-cyan-300 text-[10px] font-mono font-semibold">
                  {formatLen(maxX - minX)}
                </text>
                <line x1={x1 - 22} y1={z1} x2={x1 - 22} y2={z2} stroke="#38bdf8" strokeOpacity={0.65} strokeWidth={1.2} />
                <line x1={x1 - 28} y1={z1} x2={x1 - 8} y2={z1} stroke="#38bdf8" strokeOpacity={0.65} strokeWidth={1} />
                <line x1={x1 - 28} y1={z2} x2={x1 - 8} y2={z2} stroke="#38bdf8" strokeOpacity={0.65} strokeWidth={1} />
                <text
                  x={x1 - 27}
                  y={(z1 + z2) / 2}
                  textAnchor="middle"
                  transform={`rotate(-90 ${x1 - 27} ${(z1 + z2) / 2})`}
                  className="fill-cyan-300 text-[10px] font-mono font-semibold"
                >
                  {formatLen(maxZ - minZ)}
                </text>
              </g>
            );
          })()}

          {/* Walls */}
          {activeProject.walls.map((w) => (
            <line
              key={w.id}
              x1={w.x1 * ppm}
              y1={w.z1 * ppm}
              x2={w.x2 * ppm}
              y2={w.z2 * ppm}
              stroke={w.isRailing ? '#64748b' : w.isExterior ? '#e2e8f0' : '#94a3b8'}
              strokeWidth={w.isRailing ? 2.5 : Math.max(4, w.thickness * ppm)}
              strokeDasharray={w.isRailing ? '6 4' : undefined}
              strokeLinecap="square"
              className="pointer-events-none"
            />
          ))}

          {/* Furniture */}
          {activeProject.furniture.map((f) => {
            const isSel = selectedId === f.id;
            const fw = f.width * ppm;
            const fd = f.depth * ppm;
            const deg = (f.rotation * 180) / Math.PI;
            return (
              <g
                key={f.id}
                transform={`translate(${f.x * ppm}, ${f.z * ppm}) rotate(${deg})`}
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  if (tool !== 'select') return;
                  e.stopPropagation();
                  onSelect(f.id, 'furniture');
                  const world = clientToWorld(e.clientX, e.clientY);
                  setDrag({
                    kind: 'move_furniture',
                    furnId: f.id,
                    offsetX: world.x - f.x,
                    offsetZ: world.z - f.z,
                  });
                }}
              >
                <rect
                  x={-fw / 2}
                  y={-fd / 2}
                  width={fw}
                  height={fd}
                  rx={3}
                  fill="rgba(30, 41, 59, 0.8)"
                  stroke={isSel ? '#38bdf8' : '#64748b'}
                  strokeWidth={isSel ? 2 : 1}
                />
                <text
                  x={0}
                  y={3}
                  textAnchor="middle"
                  className="pointer-events-none select-none fill-slate-300 text-[8px]"
                >
                  {f.label.split(' ')[0]}
                </text>
              </g>
            );
          })}

          {/* Openings (Doors & Windows) */}
          {activeProject.openings.map((op) => {
            const isSel = selectedId === op.id;
            const ow = op.width * ppm;
            const deg = (op.angle * 180) / Math.PI;
            return (
              <g
                key={op.id}
                transform={`translate(${op.x * ppm}, ${op.z * ppm}) rotate(${deg})`}
                className="cursor-move"
                onPointerDown={(e) => {
                  if (tool !== 'select') return;
                  e.stopPropagation();
                  onSelect(op.id, 'opening');
                  setDrag({ kind: 'move_opening', openingId: op.id });
                }}
              >
                {/* Clear wall fill */}
                <rect x={-ow / 2} y={-6} width={ow} height={12} fill="#020617" />
                {op.kind === 'window' ? (
                  <>
                    <rect
                      x={-ow / 2}
                      y={-4}
                      width={ow}
                      height={8}
                      fill="rgba(56, 189, 248, 0.3)"
                      stroke={isSel ? '#facc15' : '#38bdf8'}
                      strokeWidth={isSel ? 2 : 1.5}
                    />
                    <line x1={-ow / 2} y1={0} x2={ow / 2} y2={0} stroke="#bae6fd" strokeWidth={1} />
                  </>
                ) : op.subtype === 'garage_door' || op.width >= 2.15 ? (
                  <>
                    <rect
                      x={-ow / 2}
                      y={-4}
                      width={ow}
                      height={8}
                      fill="rgba(245, 158, 11, 0.25)"
                      stroke={isSel ? '#facc15' : '#f59e0b'}
                      strokeWidth={isSel ? 2 : 1.5}
                    />
                    <line
                      x1={-ow / 2}
                      y1={0}
                      x2={ow / 2}
                      y2={0}
                      stroke="#fcd34d"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                    />
                  </>
                ) : op.subtype === 'double_door' || op.width >= 1.35 ? (
                  <>
                    <line
                      x1={-ow / 2}
                      y1={0}
                      x2={-ow / 2}
                      y2={-ow / 2}
                      stroke={isSel ? '#facc15' : '#f59e0b'}
                      strokeWidth={2}
                    />
                    <path
                      d={`M ${-ow / 2} ${-ow / 2} A ${ow / 2} ${ow / 2} 0 0 1 0 0`}
                      fill="none"
                      stroke={isSel ? '#facc15' : 'rgba(245, 158, 11, 0.55)'}
                      strokeWidth={1.2}
                      strokeDasharray="3 3"
                    />
                    <line
                      x1={ow / 2}
                      y1={0}
                      x2={ow / 2}
                      y2={-ow / 2}
                      stroke={isSel ? '#facc15' : '#f59e0b'}
                      strokeWidth={2}
                    />
                    <path
                      d={`M ${ow / 2} ${-ow / 2} A ${ow / 2} ${ow / 2} 0 0 0 0 0`}
                      fill="none"
                      stroke={isSel ? '#facc15' : 'rgba(245, 158, 11, 0.55)'}
                      strokeWidth={1.2}
                      strokeDasharray="3 3"
                    />
                  </>
                ) : (
                  <>
                    <line
                      x1={-ow / 2}
                      y1={0}
                      x2={-ow / 2}
                      y2={op.swing === 'right' ? ow : -ow}
                      stroke={isSel ? '#facc15' : '#f59e0b'}
                      strokeWidth={2.5}
                    />
                    <path
                      d={
                        op.swing === 'right'
                          ? `M ${-ow / 2} ${ow} A ${ow} ${ow} 0 0 0 ${ow / 2} 0`
                          : `M ${-ow / 2} ${-ow} A ${ow} ${ow} 0 0 1 ${ow / 2} 0`
                      }
                      fill="none"
                      stroke={isSel ? '#facc15' : 'rgba(245, 158, 11, 0.55)'}
                      strokeWidth={1.2}
                      strokeDasharray="3 3"
                    />
                  </>
                )}
              </g>
            );
          })}

          {/* Selected Room Resize Handles */}
          {selectedRoom && tool === 'select' && (
            <g>
              {(
                [
                  { h: 'nw', cx: selectedRoom.x, cz: selectedRoom.z, cur: 'nwse-resize' },
                  { h: 'n', cx: selectedRoom.x + selectedRoom.width / 2, cz: selectedRoom.z, cur: 'ns-resize' },
                  { h: 'ne', cx: selectedRoom.x + selectedRoom.width, cz: selectedRoom.z, cur: 'nesw-resize' },
                  { h: 'e', cx: selectedRoom.x + selectedRoom.width, cz: selectedRoom.z + selectedRoom.depth / 2, cur: 'ew-resize' },
                  { h: 'se', cx: selectedRoom.x + selectedRoom.width, cz: selectedRoom.z + selectedRoom.depth, cur: 'nwse-resize' },
                  { h: 's', cx: selectedRoom.x + selectedRoom.width / 2, cz: selectedRoom.z + selectedRoom.depth, cur: 'ns-resize' },
                  { h: 'sw', cx: selectedRoom.x, cz: selectedRoom.z + selectedRoom.depth, cur: 'nesw-resize' },
                  { h: 'w', cx: selectedRoom.x, cz: selectedRoom.z + selectedRoom.depth / 2, cur: 'ew-resize' },
                ] as const
              ).map((pt) => (
                <rect
                  key={pt.h}
                  x={pt.cx * ppm - 5}
                  y={pt.cz * ppm - 5}
                  width={10}
                  height={10}
                  rx={2}
                  fill="#38bdf8"
                  stroke="#0f172a"
                  strokeWidth={1.5}
                  style={{ cursor: pt.cur }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const world = clientToWorld(e.clientX, e.clientY);
                    setDrag({
                      kind: 'resize_room',
                      roomId: selectedRoom.id,
                      handle: pt.h,
                      startWorldX: world.x,
                      startWorldZ: world.z,
                      origRoom: { ...selectedRoom },
                    });
                  }}
                />
              ))}
            </g>
          )}

          {/* Live wall / room drawing preview */}
          {drag?.kind === 'draw_wall' && (
            <g>
              <line
                x1={drag.x1 * ppm}
                y1={drag.z1 * ppm}
                x2={drag.x2 * ppm}
                y2={drag.z2 * ppm}
                stroke="#38bdf8"
                strokeWidth={6}
                strokeDasharray="6 4"
              />
              <text
                x={((drag.x1 + drag.x2) / 2) * ppm}
                y={((drag.z1 + drag.z2) / 2) * ppm - 10}
                textAnchor="middle"
                className="fill-cyan-300 text-[11px] font-mono"
              >
                {Math.hypot(drag.x2 - drag.x1, drag.z2 - drag.z1).toFixed(2)}m
              </text>
            </g>
          )}
          {drag?.kind === 'draw_room' && (
            <rect
              x={Math.min(drag.x1, drag.x2) * ppm}
              y={Math.min(drag.z1, drag.z2) * ppm}
              width={Math.abs(drag.x2 - drag.x1) * ppm}
              height={Math.abs(drag.z2 - drag.z1) * ppm}
              fill="rgba(56, 189, 248, 0.2)"
              stroke="#38bdf8"
              strokeWidth={2}
              strokeDasharray="5 3"
            />
          )}
        </g>
      </svg>

      {/* Bottom Floating Zoom & Selection Quick Actions */}
      <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-lg bg-slate-900/90 border border-slate-700/80 px-2 py-1.5 shadow-lg backdrop-blur">
        <button
          onClick={() => setPpm((p) => Math.max(18, p * 0.85))}
          title="Zoom out"
          className="p-1.5 rounded hover:bg-slate-800 text-slate-300"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="text-[11px] font-mono text-slate-400 px-1">{Math.round(ppm)}px/m</span>
        <button
          onClick={() => setPpm((p) => Math.min(110, p * 1.15))}
          title="Zoom in"
          className="p-1.5 rounded hover:bg-slate-800 text-slate-300"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={fitToView}
          title="Fit blueprint to view"
          className="p-1.5 rounded hover:bg-slate-800 text-slate-300 border-l border-slate-700/80 pl-2"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {selectedId && (
        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-lg bg-slate-900/90 border border-cyan-500/40 px-2.5 py-1.5 shadow-lg backdrop-blur text-xs">
          <span className="text-cyan-300 font-medium capitalize mr-1">
            {selectedRoom ? `${selectedRoom.name}` : selectedKind}
          </span>
          {(selectedKind === 'furniture' || selectedKind === 'opening') && (
            <button
              onClick={rotateSelected}
              className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
              title="Rotate / Flip"
            >
              <RotateCw className="w-3 h-3" />
              {selectedKind === 'opening' ? 'Flip' : 'Rotate'}
            </button>
          )}
          <button
            onClick={deleteSelected}
            className="flex items-center gap-1 px-2 py-1 rounded bg-rose-950/70 hover:bg-rose-900/80 text-rose-200 border border-rose-500/30"
            title="Delete selected"
          >
            <Trash2 className="w-3 h-3" />
            Delete
          </button>
        </div>
      )}

      <div className="pointer-events-none absolute top-2.5 left-3 rounded bg-slate-900/75 px-2.5 py-1 text-[11px] text-slate-400 border border-slate-800/80 backdrop-blur">
        Drag rooms, edges, doors or furniture • Drop components from the left palette
      </div>
    </div>
  );
};
