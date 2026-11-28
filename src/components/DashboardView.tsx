import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Check,
  Copy,
  FilePlus2,
  Pencil,
  Printer,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { FloorPlanProject } from '../types/floorplan';
import { PlanSvgPreview } from './PlanSvgPreview';
import { computeProjectMetrics, formatArea } from '../data/projectStorage';

interface DashboardViewProps {
  projects: FloorPlanProject[];
  activeProject: FloorPlanProject;
  onOpenStudio: (projectId: string) => void;
  onPrintProject: (project: FloorPlanProject) => void;
  onUploadFile: (file: File) => void;
  onCreateBlank: () => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onRenameProject: (projectId: string, name: string) => void;
  onBrowseTemplates: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  activeProject,
  onOpenStudio,
  onPrintProject,
  onUploadFile,
  onCreateBlank,
  onDuplicateProject,
  onDeleteProject,
  onRenameProject,
  onBrowseTemplates,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'uploaded' | 'custom' | 'template'>('all');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const activeMetrics = useMemo(() => computeProjectMetrics(activeProject), [activeProject]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (filter !== 'all' && (p.category || 'custom') !== filter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          p.rooms.some((r) => r.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [projects, search, filter]);

  const handleDropFile = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onUploadFile(file);
    }
  };

  const commitRename = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed) onRenameProject(id, trimmed);
    setEditingId(null);
  };

  const formatDate = (ts?: number) => {
    if (!ts) return 'Saved';
    return new Date(ts).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      {/* Hero Workspace Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900 p-7 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-cyan-400">
              Architectural CAD &amp; Spatial Studio
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              Convert 2D Floor Plans into Interactive 3D Models
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl leading-relaxed">
              Upload any 2D architectural blueprint to detect walls, rooms, doors, and windows.
              Edit dimensions in real time, walk through your 3D interior, and print scaled 2D
              construction sheets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => onOpenStudio(activeProject.id)}
              className="flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition"
            >
              <Box className="w-4 h-4" />
              Open Active Studio
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => onPrintProject(activeProject)}
              className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-4 py-2.5 text-sm font-medium text-slate-100 transition"
            >
              <Printer className="w-4 h-4 text-cyan-400" />
              Print 2D Sheet
            </button>

            <button
              onClick={onCreateBlank}
              className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-300 transition"
            >
              <FilePlus2 className="w-4 h-4" />
              New Blank Plan
            </button>
          </div>

          {/* Drag & Drop Blueprint Intake */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleDropFile}
            className={`flex items-center justify-between gap-4 rounded-lg border border-dashed px-4 py-3.5 cursor-pointer transition ${
              isDraggingFile
                ? 'border-cyan-400 bg-cyan-950/30'
                : 'border-slate-700 bg-slate-950/70 hover:border-cyan-500/60'
            }`}
          >
            <div className="flex items-center gap-3">
              <Upload className="w-5 h-5 text-cyan-400 shrink-0" />
              <div>
                <div className="text-sm font-medium text-slate-200">
                  Drop a 2D floor plan image or click to scan
                </div>
                <div className="text-xs text-slate-400">
                  Supports PNG, JPG, WebP, and CAD blueprint exports
                </div>
              </div>
            </div>
            <span className="shrink-0 text-xs font-mono text-cyan-300">Select File</span>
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
        </div>

        {/* Active Project Live Vector Preview */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900 flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                Active Plan
              </div>
              <div className="text-sm font-semibold text-white truncate">{activeProject.name}</div>
            </div>
            <button
              onClick={() => onOpenStudio(activeProject.id)}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 shrink-0"
            >
              Edit 2D / 3D
            </button>
          </div>
          <div className="flex-1 min-h-[240px] bg-slate-950 p-3">
            <PlanSvgPreview
              project={activeProject}
              variant="dark"
              showDimensions={true}
              showFurniture={true}
              showRoomMetrics={true}
              className="w-full h-60"
            />
          </div>
          <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
            <span>
              {activeMetrics.roomCount} rooms · {activeMetrics.doorCount} doors ·{' '}
              {activeMetrics.windowCount} windows
            </span>
            <span className="text-cyan-300 font-semibold">
              {formatArea(activeMetrics.totalAreaSqM, activeProject.units)}
            </span>
          </div>
        </div>
      </section>

      {/* Saved Projects Library */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Floor Plan Library</h2>
            <p className="text-xs text-slate-400">
              All 2D &amp; 3D edits sync automatically and stay ready for printing
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search plans or rooms..."
                className="bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none w-44"
              />
            </div>

            <div className="flex items-center gap-1 border-b border-slate-800 text-xs">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'uploaded', label: 'Uploaded' },
                  { id: 'custom', label: 'Custom' },
                  { id: 'template', label: 'Templates' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1.5 font-medium border-b-2 transition ${
                    filter === tab.id
                      ? 'border-cyan-400 text-cyan-300'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-10 text-center space-y-3">
            <div className="text-sm font-medium text-slate-200">No matching floor plans</div>
            <p className="text-xs text-slate-400">
              Clear your search filter, upload a new blueprint, or start from a template.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                Reset Filters
              </button>
              <button
                onClick={onBrowseTemplates}
                className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Browse Templates
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredProjects.map((proj) => {
              const m = computeProjectMetrics(proj);
              const isActive = proj.id === activeProject.id;
              const isEditing = editingId === proj.id;

              return (
                <article
                  key={proj.id}
                  className={`rounded-xl border bg-slate-900 flex flex-col overflow-hidden transition ${
                    isActive
                      ? 'border-cyan-500/70'
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenStudio(proj.id)}
                    className="h-44 w-full bg-slate-950 border-b border-slate-800 p-2 block text-left"
                  >
                    <PlanSvgPreview
                      project={proj}
                      variant="dark"
                      showDimensions={false}
                      showFurniture={true}
                      showRoomMetrics={true}
                      className="w-full h-full"
                    />
                  </button>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5 flex-1">
                            <input
                              type="text"
                              autoFocus
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename(proj.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              className="w-full rounded border border-cyan-500 bg-slate-950 px-2 py-1 text-sm text-white focus:outline-none"
                            />
                            <button
                              onClick={() => commitRename(proj.id)}
                              aria-label="Save name"
                              className="p-1 rounded bg-cyan-500 text-slate-950"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <h3 className="text-sm font-semibold text-white truncate">
                            {proj.name}
                          </h3>
                        )}
                        <span className="shrink-0 text-[11px] font-mono text-slate-400">
                          {formatDate(proj.updatedAt)}
                        </span>
                      </div>

                      <div className="mt-1 text-xs text-slate-400 font-mono tabular-nums">
                        {formatArea(m.totalAreaSqM, proj.units)} · {m.roomCount} rooms ·{' '}
                        {m.doorCount}d / {m.windowCount}w
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => onOpenStudio(proj.id)}
                          className="rounded-md bg-cyan-500 hover:bg-cyan-400 px-2.5 py-1 text-xs font-semibold text-slate-950 transition"
                        >
                          Open Studio
                        </button>
                        <button
                          onClick={() => onPrintProject(proj)}
                          className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition"
                        >
                          <Printer className="w-3 h-3 text-cyan-400" />
                          Print 2D
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditingId(proj.id);
                            setEditingName(proj.name);
                          }}
                          title="Rename plan"
                          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDuplicateProject(proj.id)}
                          title="Duplicate plan"
                          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {projects.length > 1 && (
                          <button
                            onClick={() => onDeleteProject(proj.id)}
                            title="Delete plan"
                            className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
