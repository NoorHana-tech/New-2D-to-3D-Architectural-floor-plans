import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Box,
  Columns2,
  Compass,
  Download,
  Eye,
  FileJson,
  Footprints,
  Grid3X3,
  Hand,
  Home,
  Layers,
  LogOut,
  Moon,
  MousePointer,
  PenLine,
  Printer,
  Redo2,
  Ruler,
  Scissors,
  Sofa,
  Square,
  Sun,
  Sunset,
  Undo2,
  Upload,
} from 'lucide-react';
import { auth } from './firebase';
import {
  deleteProjectFromCloud,
  saveProjectToCloud,
  subscribeUserProjects,
  syncUserProfile,
} from './data/firestoreProjects';
import {
  CameraPreset,
  ChatMessage,
  EditorTool,
  FloorPlanProject,
  LightingPreset,
  RoomType,
  ViewMode,
} from './types/floorplan';
import {
  ROOM_DEFAULTS,
  createBlankProject,
  renderProjectAsBlueprintImage,
} from './data/samplePlans';
import {
  cloneProjectAsCopy,
  formatArea,
  formatLength,
  getSeedTemplates,
  loadStoredProjects,
  persistProjects,
} from './data/projectStorage';
import { processFloorPlanCommand } from './ai/floorPlanChatbot';
import { Blueprint2DEditor } from './components/Blueprint2DEditor';
import { Viewport3D, Viewport3DHandle } from './components/Viewport3D';
import { ComponentPalette } from './components/ComponentPalette';
import { ChatbotSidebar } from './components/ChatbotSidebar';
import { CVScanModal } from './components/CVScanModal';
import { DashboardView } from './components/DashboardView';
import { TemplatesView } from './components/TemplatesView';
import { PrintBlueprintModal } from './components/PrintBlueprintModal';
import { LoginView } from './components/LoginView';

type AppPage = 'dashboard' | 'studio' | 'templates';

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'msg_welcome',
    role: 'assistant',
    text: 'Welcome to **ArchVision**! Upload a 2D floor plan to auto-generate a 3D model, or edit this interactive plan. Ask me to resize rooms, add spaces, change flooring, repaint walls, or click **Print 2D** anytime for a scaled architectural sheet.',
    timestamp: Date.now(),
    suggestions: [
      'Increase the width of the living room by 20%',
      'Add an extra bedroom',
      'Paint the master bedroom walls sage green',
    ],
  },
];

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [projects, setProjects] = useState<FloorPlanProject[]>(() => getSeedTemplates());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => getSeedTemplates()[0].id);
  const [page, setPage] = useState<AppPage>('dashboard');

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0],
    [projects, activeProjectId]
  );

  const [history, setHistory] = useState<FloorPlanProject[]>([]);
  const [redoStack, setRedoStack] = useState<FloorPlanProject[]>([]);

  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [tool, setTool] = useState<EditorTool>('select');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('perspective');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('daylight');
  const [cutawayWalls, setCutawayWalls] = useState(false);
  const [showRoof, setShowRoof] = useState(false);
  const [showFurniture, setShowFurniture] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);
  const [showSourceUnderlay, setShowSourceUnderlay] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedKind, setSelectedKind] = useState<'room' | 'opening' | 'furniture' | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [isThinking, setIsThinking] = useState(false);

  const [scanJob, setScanJob] = useState<{ dataUrl: string; fileName: string } | null>(null);
  const [printTargetId, setPrintTargetId] = useState<string | null>(null);
  const [adHocPrintProject, setAdHocPrintProject] = useState<FloorPlanProject | null>(null);

  const viewport3DRef = useRef<Viewport3DHandle>(null);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const seededUidRef = useRef<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      seededUidRef.current = null;
      return;
    }

    const cached = loadStoredProjects(user.uid);
    setProjects(cached.projects);
    setActiveProjectId(cached.activeId);

    syncUserProfile(user).catch((err) => {
      console.error('Failed to sync profile:', err);
    });

    const unsub = subscribeUserProjects(
      user.uid,
      (cloudProjects) => {
        if (cloudProjects.length === 0) {
          if (seededUidRef.current !== user.uid) {
            seededUidRef.current = user.uid;
            const seeds = getSeedTemplates();
            setProjects(seeds);
            setActiveProjectId(seeds[0].id);
            seeds.forEach((s) => {
              saveProjectToCloud(user.uid, s).catch(console.error);
            });
          }
          return;
        }

        seededUidRef.current = user.uid;
        setProjects((prevLocal) => {
          const merged = cloudProjects.map((cp) => {
            const localMatch = prevLocal.find((lp) => lp.id === cp.id);
            if (
              localMatch?.sourceImage?.dataUrl &&
              cp.sourceImage &&
              !cp.sourceImage.dataUrl
            ) {
              return {
                ...cp,
                sourceImage: {
                  ...cp.sourceImage,
                  dataUrl: localMatch.sourceImage.dataUrl,
                },
              };
            }
            return cp;
          });
          return merged;
        });

        setActiveProjectId((curr) =>
          cloudProjects.some((p) => p.id === curr) ? curr : cloudProjects[0].id
        );
      },
      (err) => {
        console.error('Project subscription error:', err);
      }
    );

    return () => {
      unsub();
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
      }
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    persistProjects(projects, activeProjectId, user.uid);
  }, [projects, activeProjectId, user]);

  const queueCloudSave = (target: FloorPlanProject, immediate = false) => {
    if (!user) return;
    const uid = user.uid;
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
    }
    if (immediate) {
      saveProjectToCloud(uid, target).catch(console.error);
      return;
    }
    cloudSaveTimerRef.current = window.setTimeout(() => {
      saveProjectToCloud(uid, target).catch(console.error);
    }, 450);
  };

  const updateProject = (next: FloorPlanProject, recordHistory = true) => {
    const stamped: FloorPlanProject = {
      ...next,
      updatedAt: Date.now(),
    };
    if (recordHistory) {
      setHistory((prev) => [...prev.slice(-24), project]);
      setRedoStack([]);
    }
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === stamped.id);
      return exists
        ? prev.map((p) => (p.id === stamped.id ? stamped : p))
        : [stamped, ...prev];
    });
    queueCloudSave(stamped, false);
  };

  const handleUndo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setRedoStack((r) => [...r, project]);
    setProjects((list) => list.map((p) => (p.id === prev.id ? prev : p)));
    queueCloudSave(prev, false);
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setHistory((h) => [...h, project]);
    setProjects((list) => list.map((p) => (p.id === next.id ? next : p)));
    queueCloudSave(next, false);
  };

  const openProjectInStudio = (projectId: string) => {
    setActiveProjectId(projectId);
    setHistory([]);
    setRedoStack([]);
    setSelectedId(null);
    setSelectedKind(null);
    setPage('studio');
    setTimeout(() => viewport3DRef.current?.resetCamera(cameraPreset), 80);
  };

  const handleUseTemplate = (template: FloorPlanProject) => {
    const copy = cloneProjectAsCopy(template, template.name);
    setProjects((prev) => [copy, ...prev]);
    setActiveProjectId(copy.id);
    setHistory([]);
    setRedoStack([]);
    setSelectedId(null);
    setSelectedKind(null);
    setPage('studio');
    queueCloudSave(copy, true);
    setTimeout(() => viewport3DRef.current?.resetCamera(cameraPreset), 80);
  };

  const handleCreateBlank = () => {
    const blank = createBlankProject(`Floor Plan ${projects.length + 1}`);
    setProjects((prev) => [blank, ...prev]);
    queueCloudSave(blank, true);
    openProjectInStudio(blank.id);
  };

  const handleDuplicateProject = (projectId: string) => {
    const src = projects.find((p) => p.id === projectId);
    if (!src) return;
    const copy = cloneProjectAsCopy(src);
    setProjects((prev) => [copy, ...prev]);
    queueCloudSave(copy, true);
  };

  const handleDeleteProject = (projectId: string) => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    if (activeProjectId === projectId && remaining[0]) {
      setActiveProjectId(remaining[0].id);
    }
    if (user) {
      deleteProjectFromCloud(user.uid, projectId).catch(console.error);
    }
  };

  const handleRenameProject = (projectId: string, name: string) => {
    let renamed: FloorPlanProject | null = null;
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id === projectId) {
          renamed = { ...p, name, updatedAt: Date.now() };
          return renamed;
        }
        return p;
      })
    );
    if (renamed) queueCloudSave(renamed, true);
  };

  const handleUploadFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScanJob({ dataUrl: reader.result, fileName: file.name });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleScanBlueprintDemo = () => {
    const png = renderProjectAsBlueprintImage(project);
    setScanJob({ dataUrl: png, fileName: `${project.name}_2D_Blueprint.png` });
  };

  const handleApplyScannedProject = (scanned: FloorPlanProject) => {
    const finalized: FloorPlanProject = {
      ...scanned,
      category: 'uploaded',
      updatedAt: Date.now(),
      description: `CV + AI extracted plan (${scanned.rooms.length} rooms, ${scanned.openings.length} openings).`,
    };
    setProjects((prev) => [finalized, ...prev]);
    setActiveProjectId(finalized.id);
    setHistory([]);
    setRedoStack([]);
    setSelectedId(null);
    setSelectedKind(null);
    setPage('studio');
    queueCloudSave(finalized, true);
    setMessages((prev) => [
      ...prev,
      {
        id: `cv_${Date.now()}`,
        role: 'assistant',
        text: `Analyzed **${finalized.name}** — found **${finalized.rooms.length} rooms**, **${finalized.walls.length} walls**, **${finalized.openings.length} doors/windows** (${finalized.sourceImage?.cvMetrics?.totalAreaSqM ?? 0} m²). Orbit in 3D, refine in 2D, or print the updated 2D sheet.`,
        timestamp: Date.now(),
        actionLog: {
          summary: `Converted 2D → ${finalized.rooms.length} 3D rooms`,
          changesCount: 1,
        },
        suggestions: [
          'Increase the width of the living room by 20%',
          'Add an extra bedroom',
          'Paint the kitchen walls white',
        ],
      },
    ]);
    setTimeout(() => viewport3DRef.current?.resetCamera(cameraPreset), 90);
  };

  const handleSendChat = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsThinking(true);
    try {
      const res = await processFloorPlanCommand(text, project);
      if (res.updatedProject) updateProject(res.updatedProject, true);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now() + 1}`,
          role: 'assistant',
          text: res.reply,
          timestamp: Date.now(),
          actionLog:
            res.changesCount > 0 && res.actionSummary
              ? { summary: res.actionSummary, changesCount: res.changesCount }
              : undefined,
          suggestions: res.suggestions,
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleQuickAddRoom = async (roomType: RoomType) => {
    await handleSendChat(`Add an extra ${ROOM_DEFAULTS[roomType].label.toLowerCase()}`);
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setPage('dashboard');
    setSelectedId(null);
    setSelectedKind(null);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen w-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center gap-3">
        <svg
          width="32"
          height="32"
          viewBox="0 0 24 24"
          fill="none"
          className="text-cyan-400"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 13H13V21" stroke="currentColor" strokeWidth="1.8" />
          <path d="M13 3V9H21" stroke="currentColor" strokeWidth="1.8" />
        </svg>
        <div className="text-xs font-mono text-slate-400">Loading workspace...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  const activePrintProject = printTargetId
    ? projects.find((p) => p.id === printTargetId) || project
    : adHocPrintProject;

  const totalArea = project.rooms.reduce((s, r) => s + r.width * r.depth, 0);

  return (
    <div
      className={`flex flex-col bg-slate-950 text-slate-100 ${
        page === 'studio' ? 'h-screen w-screen overflow-hidden' : 'min-h-screen w-full'
      }`}
    >
      {/* ── 3-Zone Top Navigation Header ── */}
      <header className="no-print h-14 shrink-0 border-b border-slate-800 bg-slate-900/95 px-6 flex items-center justify-between gap-8 sticky top-0 z-30 backdrop-blur">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setPage('dashboard')}
          className="flex items-center gap-2.5 shrink-0 whitespace-nowrap text-left"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            className="text-cyan-400 shrink-0"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="1.8" />
            <path d="M3 13H13V21" stroke="currentColor" strokeWidth="1.8" />
            <path d="M13 3V9H21" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          <span className="text-base font-bold tracking-tight text-white">ArchVision</span>
        </button>

        {/* Zone 2: Navigation Tabs */}
        <nav className="flex items-center gap-6 h-full overflow-x-auto">
          {(
            [
              { id: 'dashboard', label: 'Dashboard' },
              { id: 'studio', label: '3D Studio' },
              { id: 'templates', label: 'Templates' },
            ] as const
          ).map((nav) => (
            <button
              key={nav.id}
              onClick={() => setPage(nav.id)}
              className={`h-full px-1 text-sm font-medium whitespace-nowrap border-b-2 transition ${
                page === nav.id
                  ? 'border-cyan-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Upload CTA & Signed-In Account */}
        <div className="shrink-0 flex items-center gap-4">
          <label className="flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3.5 py-2 text-xs font-semibold text-slate-950 cursor-pointer whitespace-nowrap transition">
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Upload Blueprint</span>
            <span className="sm:hidden">Upload</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadFile(f);
                e.target.value = '';
              }}
            />
          </label>

          <div className="flex items-center gap-2.5 pl-3 border-l border-slate-800">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account'}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full border border-slate-700 object-cover"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-semibold text-cyan-300">
                {(user.displayName || user.email || 'A').charAt(0).toUpperCase()}
              </div>
            )}
            <span className="hidden xl:inline text-xs font-medium text-slate-300 max-w-[140px] truncate">
              {user.displayName || user.email}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Page Views ── */}
      {page === 'dashboard' && (
        <main className="no-print flex-1">
          <DashboardView
            projects={projects}
            activeProject={project}
            onOpenStudio={openProjectInStudio}
            onPrintProject={(proj) => {
              setAdHocPrintProject(null);
              setPrintTargetId(proj.id);
            }}
            onUploadFile={handleUploadFile}
            onCreateBlank={handleCreateBlank}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
            onRenameProject={handleRenameProject}
            onBrowseTemplates={() => setPage('templates')}
          />
        </main>
      )}

      {page === 'templates' && (
        <main className="no-print flex-1">
          <TemplatesView
            onUseTemplate={handleUseTemplate}
            onPrintTemplate={(tpl) => {
              setPrintTargetId(null);
              setAdHocPrintProject(tpl);
            }}
          />
        </main>
      )}

      {page === 'studio' && (
        <div className="no-print flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* ── Studio Workspace Action Bar ── */}
          <div className="h-11 shrink-0 flex items-center justify-between gap-3 px-4 border-b border-slate-800 bg-slate-900/80 overflow-x-auto">
            <div className="flex items-center gap-2.5 shrink-0">
              <select
                aria-label="Active floor plan project"
                value={project.id}
                onChange={(e) => openProjectInStudio(e.target.value)}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 focus:outline-none focus:border-cyan-500 max-w-[220px]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-xs">
                {(
                  [
                    { id: 'split', label: 'Split 2D + 3D', icon: Columns2 },
                    { id: '2d', label: '2D Plan', icon: Layers },
                    { id: '3d', label: '3D Model', icon: Box },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => setViewMode(id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition ${
                      viewMode === id
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden lg:inline">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={handleUndo}
                disabled={!history.length}
                title="Undo"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 border border-slate-700"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleRedo}
                disabled={!redoStack.length}
                title="Redo"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 border border-slate-700"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>

              <div className="h-5 w-px bg-slate-800 mx-1" />

              <div className="flex items-center rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[11px] font-mono">
                {(['m', 'ft'] as const).map((u) => (
                  <button
                    key={u}
                    onClick={() => updateProject({ ...project, units: u }, false)}
                    className={`px-2 py-0.5 rounded transition ${
                      project.units === u
                        ? 'bg-slate-800 text-cyan-300 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>

              <button
                onClick={() => {
                  setAdHocPrintProject(null);
                  setPrintTargetId(project.id);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition"
              >
                <Printer className="w-3.5 h-3.5 text-cyan-400" />
                <span>Print 2D</span>
              </button>

              <button
                onClick={() => viewport3DRef.current?.exportGLB()}
                title="Export 3D GLB"
                className="flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 transition"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden xl:inline">Export 3D</span>
              </button>

              <button
                onClick={handleExportJSON}
                title="Export JSON"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300"
              >
                <FileJson className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* ── Main Studio Split ── */}
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <ComponentPalette
              project={project}
              selectedId={selectedId}
              selectedKind={selectedKind}
              onUploadFile={handleUploadFile}
              onScanBlueprintDemo={handleScanBlueprintDemo}
              onChangeProject={updateProject}
              onQuickAddRoom={handleQuickAddRoom}
            />

            <main className="flex-1 flex flex-col min-w-0 bg-slate-950">
              {/* ── 2D & 3D Viewport Sub-Toolbar ── */}
              <div className="h-10 shrink-0 flex items-center gap-2 px-3 border-b border-slate-800/80 bg-slate-900/60 overflow-x-auto">
                {viewMode !== '3d' && (
                  <div className="flex items-center gap-0.5">
                    {(
                      [
                        { id: 'select', icon: MousePointer, label: 'Select' },
                        { id: 'room', icon: Square, label: 'Room' },
                        { id: 'wall', icon: PenLine, label: 'Wall' },
                        { id: 'door', icon: Home, label: 'Door' },
                        { id: 'window', icon: Grid3X3, label: 'Window' },
                        { id: 'pan', icon: Hand, label: 'Pan' },
                      ] as const
                    ).map((t) => {
                      const Icon = t.icon;
                      return (
                        <button
                          key={t.id}
                          onClick={() => setTool(t.id)}
                          title={t.label}
                          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition ${
                            tool === t.id
                              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline">{t.label}</span>
                        </button>
                      );
                    })}

                    <div className="w-px h-5 bg-slate-800 mx-1" />

                    <button
                      onClick={() => setShowDimensions((d) => !d)}
                      title="Toggle Dimensions"
                      className={`p-1.5 rounded text-xs ${
                        showDimensions
                          ? 'text-cyan-300 bg-slate-800'
                          : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      <Ruler className="w-3.5 h-3.5" />
                    </button>

                    {project.sourceImage && project.sourceImage.dataUrl && (
                      <button
                        onClick={() => setShowSourceUnderlay((u) => !u)}
                        className={`px-2 py-1 rounded text-[11px] transition ${
                          showSourceUnderlay
                            ? 'text-cyan-300 bg-slate-800'
                            : 'text-slate-500 hover:text-slate-200'
                        }`}
                      >
                        Underlay
                      </button>
                    )}
                  </div>
                )}

                {viewMode !== '2d' && (
                  <div className="flex items-center gap-1.5 ml-auto">
                    <div className="flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px]">
                      {(
                        [
                          { id: 'perspective', label: 'Orbit', icon: Compass },
                          { id: 'isometric', label: 'Iso', icon: Box },
                          { id: 'top', label: 'Top', icon: Eye },
                          { id: 'walkthrough', label: 'Walk', icon: Footprints },
                        ] as const
                      ).map((cam) => {
                        const Icon = cam.icon;
                        return (
                          <button
                            key={cam.id}
                            onClick={() => {
                              setCameraPreset(cam.id);
                              viewport3DRef.current?.resetCamera(cam.id);
                            }}
                            className={`flex items-center gap-1 px-2 py-0.5 rounded transition ${
                              cameraPreset === cam.id
                                ? 'bg-slate-800 text-cyan-300 font-medium'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{cam.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px]">
                      {(
                        [
                          { id: 'daylight', icon: Sun, title: 'Daylight' },
                          { id: 'golden', icon: Sunset, title: 'Golden Hour' },
                          { id: 'night', icon: Moon, title: 'Night Interior' },
                        ] as const
                      ).map((l) => {
                        const Icon = l.icon;
                        return (
                          <button
                            key={l.id}
                            onClick={() => setLightingPreset(l.id)}
                            title={l.title}
                            className={`p-1 rounded transition ${
                              lightingPreset === l.id
                                ? 'bg-slate-800 text-cyan-300'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <Icon className="w-3 h-3" />
                          </button>
                        );
                      })}
                    </div>

                    <button
                      onClick={() => setCutawayWalls((c) => !c)}
                      title="Cutaway Wall Height"
                      className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] transition ${
                        cutawayWalls
                          ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200'
                          : 'bg-slate-800/70 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Scissors className="w-3 h-3" />
                      <span className="hidden xl:inline">Cutaway</span>
                    </button>

                    <button
                      onClick={() => setShowRoof((r) => !r)}
                      title="Toggle Roof Slab"
                      className={`px-2 py-1 rounded border text-[11px] transition ${
                        showRoof
                          ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200'
                          : 'bg-slate-800/70 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Roof
                    </button>

                    <button
                      onClick={() => setShowFurniture((f) => !f)}
                      title="Toggle Furniture"
                      className={`p-1.5 rounded border transition ${
                        showFurniture
                          ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200'
                          : 'bg-slate-800/70 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Sofa className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* ── 2D + 3D Viewports ── */}
              <div className="flex-1 flex min-h-0 overflow-hidden">
                {viewMode !== '3d' && (
                  <div
                    className={`${
                      viewMode === 'split' ? 'w-1/2 border-r border-slate-800' : 'w-full'
                    } h-full relative`}
                  >
                    <Blueprint2DEditor
                      project={project}
                      tool={tool}
                      selectedId={selectedId}
                      selectedKind={selectedKind}
                      showDimensions={showDimensions}
                      showGrid={true}
                      showSourceUnderlay={showSourceUnderlay}
                      onSelect={(id, kind) => {
                        setSelectedId(id);
                        setSelectedKind(kind ?? null);
                      }}
                      onChangeProject={updateProject}
                    />
                  </div>
                )}

                {viewMode !== '2d' && (
                  <div className={`${viewMode === 'split' ? 'w-1/2' : 'w-full'} h-full relative`}>
                    <Viewport3D
                      ref={viewport3DRef}
                      project={project}
                      cameraPreset={cameraPreset}
                      lightingPreset={lightingPreset}
                      cutawayWalls={cutawayWalls}
                      showFurniture={showFurniture}
                      showRoof={showRoof}
                      selectedId={selectedId}
                      onSelect={(id, kind) => {
                        setSelectedId(id);
                        setSelectedKind(kind ?? null);
                      }}
                    />
                    <div className="pointer-events-none absolute top-2.5 right-3 rounded bg-slate-900/75 px-2.5 py-1 text-[11px] text-slate-300 border border-slate-800/80 backdrop-blur">
                      Drag to orbit · Scroll to zoom · Right-drag to pan
                    </div>
                  </div>
                )}
              </div>

              {/* ── Status Bar ── */}
              <footer className="h-7 shrink-0 flex items-center justify-between px-3.5 border-t border-slate-800 bg-slate-900/90 text-[11px] text-slate-400 overflow-hidden font-mono tabular-nums">
                <div className="flex items-center gap-4">
                  <span>
                    Rooms: <strong className="text-slate-200">{project.rooms.length}</strong>
                  </span>
                  <span>
                    Walls: <strong className="text-slate-200">{project.walls.length}</strong>
                  </span>
                  <span>
                    Openings: <strong className="text-slate-200">{project.openings.length}</strong>
                  </span>
                  <span>
                    Area:{' '}
                    <strong className="text-cyan-300">
                      {formatArea(totalArea, project.units)}
                    </strong>
                  </span>
                  <span>
                    Ceiling:{' '}
                    <strong className="text-slate-200">
                      {formatLength(project.wallHeight, project.units)}
                    </strong>
                  </span>
                </div>
                <div className="hidden sm:block text-slate-500">
                  {project.sourceImage?.cvMetrics
                    ? `CV: ${project.sourceImage.cvMetrics.confidence}% confidence · ${project.sourceImage.cvMetrics.processingTimeMs}ms`
                    : '2D & 3D Synchronized'}
                </div>
              </footer>
            </main>

            {/* ── AI Architect Assistant ── */}
            <div className="w-80 lg:w-88 shrink-0 h-full">
              <ChatbotSidebar
                messages={messages}
                isThinking={isThinking}
                canUndo={history.length > 0}
                onSendMessage={handleSendChat}
                onUndo={handleUndo}
              />
            </div>
          </div>
        </div>
      )}

      {scanJob && (
        <CVScanModal
          imageDataUrl={scanJob.dataUrl}
          fileName={scanJob.fileName}
          onClose={() => setScanJob(null)}
          onApplyProject={(p) => {
            handleApplyScannedProject(p);
            setScanJob(null);
          }}
        />
      )}

      {activePrintProject && (
        <PrintBlueprintModal
          project={activePrintProject}
          onClose={() => {
            setPrintTargetId(null);
            setAdHocPrintProject(null);
          }}
          onChangeUnits={
            printTargetId === project.id
              ? (u) => updateProject({ ...project, units: u }, false)
              : undefined
          }
        />
      )}
    </div>
  );
}

export default App;
