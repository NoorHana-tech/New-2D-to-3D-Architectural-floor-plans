import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, RefreshCw, ScanSearch, X } from 'lucide-react';
import { CVAnalysisOutput, analyzeFloorPlanImage } from '../cv/floorPlanAnalyzer';
import { FloorPlanProject } from '../types/floorplan';

interface CVScanModalProps {
  imageDataUrl: string;
  fileName: string;
  onClose: () => void;
  onApplyProject: (project: FloorPlanProject) => void;
}

export const CVScanModal: React.FC<CVScanModalProps> = ({
  imageDataUrl,
  fileName,
  onClose,
  onApplyProject,
}) => {
  const [wallThreshold, setWallThreshold] = useState(125);
  const [wallHeight, setWallHeight] = useState(2.8);
  const [autoFurnish, setAutoFurnish] = useState(true);
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<CVAnalysisOutput | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = async () => {
    setLoading(true);
    setError(null);
    try {
      const out = await analyzeFloorPlanImage(imageDataUrl, fileName, {
        wallThreshold,
        wallHeight,
        autoFurnish,
      });
      setResult(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze image');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runAnalysis();
  }, [imageDataUrl]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center">
              <ScanSearch className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                AI + Computer Vision Floor Plan Analysis
              </h3>
              <p className="text-xs text-slate-400">
                Detecting walls, rooms, doors, windows & fixtures from {fileName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Side-by-Side Image & CV Overlay */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
              <div className="text-[11px] font-medium text-slate-400 mb-2">
                1. Original Uploaded 2D Blueprint
              </div>
              <div className="h-60 flex items-center justify-center bg-white/95 rounded-lg overflow-hidden">
                <img
                  src={imageDataUrl}
                  alt="Uploaded blueprint"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            </div>

            <div className="rounded-xl border border-cyan-500/30 bg-slate-950 p-3">
              <div className="flex items-center justify-between text-[11px] font-medium mb-2 gap-2">
                <span className="text-cyan-300">2. AI + CV Extraction Overlay</span>
                <span className="text-slate-400 text-[10px]">
                  Red: Walls • Blue: Rooms • Amber: Doors • Cyan: Windows
                </span>
              </div>
              <div className="h-60 flex items-center justify-center bg-white/95 rounded-lg overflow-hidden">
                {loading ? (
                  <div className="flex flex-col items-center gap-2 text-slate-600 text-xs">
                    <Cpu className="w-6 h-6 text-cyan-500 animate-spin" />
                    <span>Running AI vision + structural wall alignment...</span>
                  </div>
                ) : result ? (
                  <img
                    src={result.overlayDataUrl}
                    alt="CV detection overlay"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-rose-500 text-xs">{error || 'Unable to analyze'}</span>
                )}
              </div>
            </div>
          </div>

          {result?.metrics.warning && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-200">
              {result.metrics.warning} — using built-in structural Computer Vision fallback.
            </div>
          )}

          {/* Metrics Row */}
          {result && (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              {[
                { label: 'Rooms Found', val: result.metrics.detectedRooms },
                { label: 'Wall Segments', val: result.metrics.detectedWalls },
                { label: 'Doors', val: result.metrics.detectedDoors },
                { label: 'Windows', val: result.metrics.detectedWindows },
                { label: 'Est. Area', val: `${result.metrics.totalAreaSqM} m²` },
                {
                  label: result.metrics.analysisMode === 'ai_cv' ? 'AI + CV' : 'CV Mode',
                  val: `${result.metrics.confidence}% (${result.metrics.processingTimeMs}ms)`,
                },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-lg bg-slate-800/70 border border-slate-700/70 px-3 py-2"
                >
                  <div className="text-[10px] text-slate-400">{m.label}</div>
                  <div className="text-sm font-semibold text-cyan-300 font-mono mt-0.5">
                    {m.val}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Tunable CV Sensitivity Controls */}
          <div className="rounded-xl bg-slate-800/50 border border-slate-700/70 p-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-xs text-slate-300">
                Wall Threshold: <span className="font-mono text-cyan-300">{wallThreshold}</span>
              </label>
              <input
                type="range"
                min={60}
                max={200}
                value={wallThreshold}
                onChange={(e) => setWallThreshold(Number(e.target.value))}
                className="w-32 accent-cyan-400"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-300">Wall Height (m):</label>
              <input
                type="number"
                step="0.1"
                min="2.2"
                max="4.5"
                value={wallHeight}
                onChange={(e) => setWallHeight(Number(e.target.value) || 2.8)}
                className="w-16 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoFurnish}
                onChange={(e) => setAutoFurnish(e.target.checked)}
                className="accent-cyan-400"
              />
              Auto-furnish detected rooms
            </label>

            <button
              onClick={runAnalysis}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 px-3 py-1.5 text-xs font-medium text-slate-100 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Re-Scan
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-800 bg-slate-900">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition"
          >
            Cancel
          </button>
          <button
            disabled={!result || loading}
            onClick={() => {
              if (result) {
                onApplyProject(result.project);
                onClose();
              }
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-xs font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            Generate 3D Model & Edit Plan
          </button>
        </div>
      </div>
    </div>
  );
};
