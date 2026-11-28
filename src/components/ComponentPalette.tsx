import React, { useEffect, useState } from 'react';
import {
  Armchair,
  DoorOpen,
  GripVertical,
  Home,
  Layers,
  RotateCw,
  ScanSearch,
  Sliders,
  Square,
  Upload,
} from 'lucide-react';
import {
  FloorMaterial,
  FloorPlanProject,
  FurnitureItem,
  FurnitureType,
  Opening,
  OpeningKind,
  OpeningSubtype,
  Room,
  RoomType,
} from '../types/floorplan';
import { FURNITURE_CATALOG, ROOM_DEFAULTS, syncPlanGeometry } from '../data/samplePlans';

interface ComponentPaletteProps {
  project: FloorPlanProject;
  selectedId: string | null;
  selectedKind: 'room' | 'opening' | 'furniture' | null;
  onUploadFile: (file: File) => void;
  onScanBlueprintDemo: () => void;
  onChangeProject: (next: FloorPlanProject, recordHistory?: boolean) => void;
  onQuickAddRoom: (type: RoomType) => void;
}

const ROOM_ITEMS: { type: RoomType; label: string }[] = [
  { type: 'bedroom', label: 'Bedroom' },
  { type: 'living', label: 'Living Room' },
  { type: 'kitchen', label: 'Kitchen' },
  { type: 'bathroom', label: 'Bathroom' },
  { type: 'dining', label: 'Dining Room' },
  { type: 'study', label: 'Home Office' },
  { type: 'balcony', label: 'Balcony' },
  { type: 'hallway', label: 'Hallway' },
  { type: 'garage', label: 'Garage' },
];

const FURNITURE_TYPES: FurnitureType[] = [
  'sofa',
  'armchair',
  'coffee_table',
  'tv_console',
  'fireplace',
  'bed',
  'single_bed',
  'wardrobe',
  'dining_table',
  'kitchen_counter',
  'kitchen_island',
  'fridge',
  'stove',
  'toilet',
  'bathtub',
  'shower',
  'vanity',
  'washer_dryer',
  'desk',
  'plant',
];

export const ComponentPalette: React.FC<ComponentPaletteProps> = ({
  project,
  selectedId,
  selectedKind,
  onUploadFile,
  onScanBlueprintDemo,
  onChangeProject,
  onQuickAddRoom,
}) => {
  const [tab, setTab] = useState<'build' | 'furniture' | 'inspector'>('build');

  useEffect(() => {
    if (selectedId && selectedKind) {
      setTab('inspector');
    }
  }, [selectedId, selectedKind]);

  const selectedRoom: Room | undefined =
    selectedKind === 'room' ? project.rooms.find((r) => r.id === selectedId) : undefined;
  const selectedOpening: Opening | undefined =
    selectedKind === 'opening' ? project.openings.find((o) => o.id === selectedId) : undefined;
  const selectedFurniture: FurnitureItem | undefined =
    selectedKind === 'furniture' ? project.furniture.find((f) => f.id === selectedId) : undefined;

  const updateRoomField = (patch: Partial<Room>) => {
    if (!selectedRoom) return;
    const nextRooms = project.rooms.map((r) =>
      r.id === selectedRoom.id ? { ...r, ...patch } : r
    );
    const { walls, openings } = syncPlanGeometry(
      nextRooms,
      project.customWalls,
      project.openings,
      project.wallHeight
    );
    onChangeProject({ ...project, rooms: nextRooms, walls, openings }, true);
  };

  const updateOpeningField = (patch: Partial<Opening>) => {
    if (!selectedOpening) return;
    const nextOpenings = project.openings.map((o) =>
      o.id === selectedOpening.id ? { ...o, ...patch } : o
    );
    const { walls, openings } = syncPlanGeometry(
      project.rooms,
      project.customWalls,
      nextOpenings,
      project.wallHeight
    );
    onChangeProject({ ...project, walls, openings }, true);
  };

  const updateFurnitureField = (patch: Partial<FurnitureItem>) => {
    if (!selectedFurniture) return;
    const nextFurniture = project.furniture.map((f) =>
      f.id === selectedFurniture.id ? { ...f, ...patch } : f
    );
    onChangeProject({ ...project, furniture: nextFurniture }, true);
  };

  const handleDragStart = (e: React.DragEvent, payload: object) => {
    e.dataTransfer.setData('application/archvision-item', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <aside className="w-64 shrink-0 flex flex-col h-full bg-slate-900/95 border-r border-slate-800 select-none">
      {/* Upload & CV Scan CTA */}
      <div className="p-3 border-b border-slate-800 space-y-2">
        <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-cyan-500/40 bg-cyan-950/20 hover:bg-cyan-950/35 px-3 py-3 cursor-pointer transition group">
          <Upload className="w-5 h-5 text-cyan-400 group-hover:scale-110 transition-transform" />
          <span className="text-xs font-semibold text-cyan-200">Upload 2D Floor Plan</span>
          <span className="text-[10px] text-slate-400">PNG, JPG, SVG blueprint</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadFile(f);
              e.target.value = '';
            }}
          />
        </label>
        <button
          onClick={onScanBlueprintDemo}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition"
        >
          <ScanSearch className="w-3.5 h-3.5 text-cyan-400" />
          Run Live CV Scan on Blueprint
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-800 text-[11px] font-medium">
        <button
          onClick={() => setTab('build')}
          className={`py-2 flex items-center justify-center gap-1 border-b-2 transition ${
            tab === 'build'
              ? 'border-cyan-400 text-cyan-300 bg-slate-800/50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Structure
        </button>
        <button
          onClick={() => setTab('furniture')}
          className={`py-2 flex items-center justify-center gap-1 border-b-2 transition ${
            tab === 'furniture'
              ? 'border-cyan-400 text-cyan-300 bg-slate-800/50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Armchair className="w-3.5 h-3.5" />
          Interior
        </button>
        <button
          onClick={() => setTab('inspector')}
          className={`py-2 flex items-center justify-center gap-1 border-b-2 transition ${
            tab === 'inspector'
              ? 'border-cyan-400 text-cyan-300 bg-slate-800/50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          Inspect
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {tab === 'build' && (
          <>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Openings (Drag to 2D Wall)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div
                  draggable
                  onDragStart={(e) => handleDragStart(e, { kind: 'opening', openingKind: 'door' })}
                  className="flex items-center gap-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 px-2.5 py-2 cursor-grab active:cursor-grabbing text-xs text-slate-200"
                >
                  <DoorOpen className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Door</span>
                </div>
                <div
                  draggable
                  onDragStart={(e) => handleDragStart(e, { kind: 'opening', openingKind: 'window' })}
                  className="flex items-center gap-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 px-2.5 py-2 cursor-grab active:cursor-grabbing text-xs text-slate-200"
                >
                  <Square className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Window</span>
                </div>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Rooms (Drag to Plan or Click +)
              </div>
              <div className="space-y-1.5">
                {ROOM_ITEMS.map((item) => {
                  const def = ROOM_DEFAULTS[item.type];
                  return (
                    <div
                      key={item.type}
                      draggable
                      onDragStart={(e) =>
                        handleDragStart(e, { kind: 'room', roomType: item.type })
                      }
                      className="flex items-center justify-between rounded-lg bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 px-2.5 py-2 cursor-grab active:cursor-grabbing group"
                    >
                      <div className="flex items-center gap-2">
                        <GripVertical className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400" />
                        <div>
                          <div className="text-xs font-medium text-slate-200">{item.label}</div>
                          <div className="text-[10px] text-slate-500">
                            {def.defaultWidth}m × {def.defaultDepth}m
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => onQuickAddRoom(item.type)}
                        title={`Auto-place ${item.label}`}
                        className="px-2 py-0.5 rounded bg-slate-700/80 hover:bg-cyan-500 hover:text-slate-950 text-[11px] font-semibold text-slate-200 transition"
                      >
                        +
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {tab === 'furniture' && (
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Drag Furniture onto 2D Rooms
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {FURNITURE_TYPES.map((ft) => {
                const spec = FURNITURE_CATALOG[ft];
                return (
                  <div
                    key={ft}
                    draggable
                    onDragStart={(e) =>
                      handleDragStart(e, { kind: 'furniture', furnitureType: ft })
                    }
                    className="flex flex-col justify-between rounded-lg bg-slate-800/75 hover:bg-slate-800 border border-slate-700/70 p-2 cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] text-cyan-400 font-medium">{spec.category}</span>
                      <GripVertical className="w-3 h-3 text-slate-500" />
                    </div>
                    <div className="text-[11px] font-medium text-slate-200 leading-tight">
                      {spec.label}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {spec.width}×{spec.depth}m
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'inspector' && (
          <div className="space-y-3">
            {selectedRoom ? (
              <div className="rounded-lg bg-slate-800/70 border border-slate-700 p-2.5 space-y-2.5">
                <div className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5" />
                  Room Properties
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Room Label</label>
                  <input
                    type="text"
                    value={selectedRoom.name}
                    onChange={(e) => updateRoomField({ name: e.target.value })}
                    className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Room Type</label>
                  <select
                    value={selectedRoom.type}
                    onChange={(e) => updateRoomField({ type: e.target.value as RoomType })}
                    className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                  >
                    {(Object.keys(ROOM_DEFAULTS) as RoomType[]).map((rt) => (
                      <option key={rt} value={rt}>
                        {ROOM_DEFAULTS[rt].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Width (m)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="1.2"
                      value={selectedRoom.width}
                      onChange={(e) =>
                        updateRoomField({ width: Math.max(1.2, parseFloat(e.target.value) || 2) })
                      }
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Depth (m)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="1.2"
                      value={selectedRoom.depth}
                      onChange={(e) =>
                        updateRoomField({ depth: Math.max(1.2, parseFloat(e.target.value) || 2) })
                      }
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Floor Material</label>
                  <select
                    value={selectedRoom.floorMaterial}
                    onChange={(e) =>
                      updateRoomField({ floorMaterial: e.target.value as FloorMaterial })
                    }
                    className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                  >
                    <option value="hardwood">Hardwood Oak</option>
                    <option value="tile">Ceramic Tile</option>
                    <option value="marble">Polished Marble</option>
                    <option value="carpet">Plush Carpet</option>
                    <option value="concrete">Concrete</option>
                    <option value="deck">Timber Deck</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Wall Paint</label>
                  <input
                    type="color"
                    value={selectedRoom.wallColor}
                    onChange={(e) => updateRoomField({ wallColor: e.target.value })}
                    className="w-full h-7 rounded bg-slate-950 border border-slate-700 cursor-pointer"
                  />
                </div>
              </div>
            ) : selectedOpening ? (
              <div className="rounded-lg bg-slate-800/70 border border-slate-700 p-2.5 space-y-2.5">
                <div className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                  <DoorOpen className="w-3.5 h-3.5" />
                  Opening Properties
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Category</label>
                    <select
                      value={selectedOpening.kind}
                      onChange={(e) => {
                        const k = e.target.value as OpeningKind;
                        updateOpeningField({
                          kind: k,
                          subtype: k === 'window' ? 'window' : 'single_door',
                          sillHeight: k === 'window' ? 0.9 : 0,
                          height: k === 'window' ? 1.3 : 2.15,
                        });
                      }}
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                    >
                      <option value="door">Door</option>
                      <option value="window">Window</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Style</label>
                    <select
                      value={
                        selectedOpening.subtype ||
                        (selectedOpening.kind === 'window' ? 'window' : 'single_door')
                      }
                      onChange={(e) =>
                        updateOpeningField({ subtype: e.target.value as OpeningSubtype })
                      }
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                    >
                      {selectedOpening.kind === 'door' ? (
                        <>
                          <option value="single_door">Single Swing</option>
                          <option value="double_door">Double Leaf</option>
                          <option value="garage_door">Garage Door</option>
                        </>
                      ) : (
                        <option value="window">Glazed Window</option>
                      )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Width (m)</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.5"
                      value={selectedOpening.width}
                      onChange={(e) =>
                        updateOpeningField({
                          width: Math.max(0.5, parseFloat(e.target.value) || 0.9),
                        })
                      }
                      className="w-full rounded bg-slate-950 border border-slate-700 px-1.5 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Height (m)</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.4"
                      value={selectedOpening.height}
                      onChange={(e) =>
                        updateOpeningField({
                          height: Math.max(0.4, parseFloat(e.target.value) || 2.1),
                        })
                      }
                      className="w-full rounded bg-slate-950 border border-slate-700 px-1.5 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Sill (m)</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      value={selectedOpening.sillHeight}
                      onChange={(e) =>
                        updateOpeningField({
                          sillHeight: Math.max(0, parseFloat(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded bg-slate-950 border border-slate-700 px-1.5 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                </div>

                {selectedOpening.kind === 'door' && (
                  <button
                    onClick={() =>
                      updateOpeningField({
                        swing: selectedOpening.swing === 'left' ? 'right' : 'left',
                      })
                    }
                    className="w-full flex items-center justify-center gap-1.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 py-1.5 text-xs text-slate-200 transition"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-cyan-400" />
                    Flip Swing ({selectedOpening.swing === 'right' ? 'Right' : 'Left'})
                  </button>
                )}
              </div>
            ) : selectedFurniture ? (
              <div className="rounded-lg bg-slate-800/70 border border-slate-700 p-2.5 space-y-2.5">
                <div className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                  <Armchair className="w-3.5 h-3.5" />
                  Furniture Properties
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Item Label</label>
                  <input
                    type="text"
                    value={selectedFurniture.label}
                    onChange={(e) => updateFurnitureField({ label: e.target.value })}
                    className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Width (m)</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.25"
                      value={selectedFurniture.width}
                      onChange={(e) =>
                        updateFurnitureField({
                          width: Math.max(0.25, parseFloat(e.target.value) || 0.8),
                        })
                      }
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Depth (m)</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.25"
                      value={selectedFurniture.depth}
                      onChange={(e) =>
                        updateFurnitureField({
                          depth: Math.max(0.25, parseFloat(e.target.value) || 0.8),
                        })
                      }
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                </div>
                <button
                  onClick={() =>
                    updateFurnitureField({
                      rotation: (selectedFurniture.rotation + Math.PI / 2) % (Math.PI * 2),
                    })
                  }
                  className="w-full flex items-center justify-center gap-1.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 py-1.5 text-xs text-slate-200 transition"
                >
                  <RotateCw className="w-3.5 h-3.5 text-cyan-400" />
                  Rotate 90°
                </button>
              </div>
            ) : (
              <div className="rounded-lg bg-slate-800/50 border border-slate-800 p-3 text-xs text-slate-400 space-y-3">
                <p>
                  Select any room, door, window, or furniture item in the 2D or 3D viewport to edit
                  its exact geometry.
                </p>

                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Project Name</label>
                    <input
                      type="text"
                      value={project.name}
                      onChange={(e) =>
                        onChangeProject({ ...project, name: e.target.value }, false)
                      }
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Global Ceiling Height (m)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="2.2"
                      max="4.8"
                      value={project.wallHeight}
                      onChange={(e) => {
                        const wh = Math.max(2.2, Math.min(4.8, parseFloat(e.target.value) || 2.8));
                        const { walls, openings } = syncPlanGeometry(
                          project.rooms,
                          project.customWalls,
                          project.openings,
                          wh
                        );
                        onChangeProject({ ...project, wallHeight: wh, walls, openings }, true);
                      }}
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800 space-y-1 text-[11px] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Rooms:</span>
                    <span className="text-slate-200 font-mono">{project.rooms.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Walls:</span>
                    <span className="text-slate-200 font-mono">{project.walls.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Doors / Windows:</span>
                    <span className="text-slate-200 font-mono">{project.openings.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Area:</span>
                    <span className="text-cyan-300 font-mono">
                      {project.rooms.reduce((s, r) => s + r.width * r.depth, 0).toFixed(1)} m²
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
