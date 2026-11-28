import React, { useRef, useState } from 'react';
import {
  Download,
  FileCode2,
  Printer,
  X,
} from 'lucide-react';
import { FloorPlanProject } from '../types/floorplan';
import { PlanSvgPreview } from './PlanSvgPreview';
import {
  computeProjectMetrics,
  formatArea,
  formatLength,
} from '../data/projectStorage';

interface PrintBlueprintModalProps {
  project: FloorPlanProject;
  onClose: () => void;
  onChangeUnits?: (units: 'm' | 'ft') => void;
}

export const PrintBlueprintModal: React.FC<PrintBlueprintModalProps> = ({
  project,
  onClose,
  onChangeUnits,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  const [paperSize, setPaperSize] = useState<'letter' | 'a4'>('letter');
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [colorMode, setColorMode] = useState<'monochrome' | 'tinted'>('tinted');
  const [scaleLabel, setScaleLabel] = useState<'NTS / Auto' | '1:50' | '1:100'>('NTS / Auto');
  const [showDimensions, setShowDimensions] = useState(true);
  const [showFurniture, setShowFurniture] = useState(true);
  const [showSchedule, setShowSchedule] = useState(true);
  const [sheetNumber, setSheetNumber] = useState('A-101');
  const [preparedBy, setPreparedBy] = useState(project.architect || 'ArchVision Studio');

  const metrics = computeProjectMetrics(project);
  const todayStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n', source], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/\s+/g, '_')}_2d_sheet.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const vb = svg.viewBox.baseVal;
    const w = vb?.width || 1200;
    const h = vb?.height || 800;

    // 300-DPI style crisp rasterization canvas
    const targetWidth = orientation === 'landscape' ? 2400 : 1800;
    const targetHeight = Math.round((targetWidth * h) / w);

    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight + 170;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      // Architectural title strip footer
      const fy = targetHeight + 10;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.strokeRect(24, fy, targetWidth - 48, 136);

      ctx.fillStyle = '#0f172a';
      ctx.font = '700 32px sans-serif';
      ctx.fillText(project.name.toUpperCase(), 54, fy + 54);

      ctx.fillStyle = '#475569';
      ctx.font = '500 22px monospace';
      ctx.fillText(
        `AREA: ${formatArea(metrics.totalAreaSqM, project.units)}   ·   ROOMS: ${metrics.roomCount}   ·   OPENINGS: ${metrics.doorCount} DOORS / ${metrics.windowCount} WINDOWS   ·   CEILING: ${formatLength(project.wallHeight, project.units)}`,
        54,
        fy + 98
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 28px monospace';
      ctx.fillText(`SHEET ${sheetNumber}`, targetWidth - 54, fy + 54);
      ctx.fillStyle = '#475569';
      ctx.font = '500 20px monospace';
      ctx.fillText(`${scaleLabel} · ${preparedBy} · ${todayStr}`, targetWidth - 54, fy + 98);

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `${project.name.toLowerCase().replace(/\s+/g, '_')}_2d_print.png`;
      a.click();
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div
      id="print-modal-root"
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 backdrop-blur-sm"
    >
      {/* Print Studio Controls (Hidden when printing) */}
      <div className="no-print shrink-0 border-b border-slate-800 bg-slate-900 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Printer className="w-5 h-5 text-cyan-400" />
          <div>
            <h2 className="text-sm font-semibold text-white">2D Architectural Print Sheet</h2>
            <p className="text-xs text-slate-400">
              Live vector blueprint generated from your edited 3D &amp; 2D model
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {onChangeUnits && (
            <div className="flex items-center rounded border border-slate-700 bg-slate-950 p-0.5">
              {(['m', 'ft'] as const).map((u) => (
                <button
                  key={u}
                  onClick={() => onChangeUnits(u)}
                  className={`px-2 py-1 rounded text-xs font-mono transition ${
                    project.units === u ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {u === 'm' ? 'Metric (m)' : 'Imperial (ft)'}
                </button>
              ))}
            </div>
          )}

          <select
            aria-label="Paper size"
            value={paperSize}
            onChange={(e) => setPaperSize(e.target.value as 'letter' | 'a4')}
            className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            <option value="letter">US Letter (8.5 × 11 in)</option>
            <option value="a4">ISO A4 (210 × 297 mm)</option>
          </select>

          <select
            aria-label="Orientation"
            value={orientation}
            onChange={(e) => setOrientation(e.target.value as 'landscape' | 'portrait')}
            className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            <option value="landscape">Landscape</option>
            <option value="portrait">Portrait</option>
          </select>

          <select
            aria-label="Drawing style"
            value={colorMode}
            onChange={(e) => setColorMode(e.target.value as 'monochrome' | 'tinted')}
            className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            <option value="tinted">Zone Tints</option>
            <option value="monochrome">CAD Monochrome Ink</option>
          </select>

          <select
            aria-label="Drawing scale"
            value={scaleLabel}
            onChange={(e) => setScaleLabel(e.target.value as 'NTS / Auto' | '1:50' | '1:100')}
            className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
          >
            <option value="NTS / Auto">Scale: Auto Fit</option>
            <option value="1:50">Scale: 1:50</option>
            <option value="1:100">Scale: 1:100</option>
          </select>

          <label className="flex items-center gap-1.5 text-slate-300 px-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showDimensions}
              onChange={(e) => setShowDimensions(e.target.checked)}
              className="accent-cyan-400"
            />
            Dimensions
          </label>
          <label className="flex items-center gap-1.5 text-slate-300 px-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showFurniture}
              onChange={(e) => setShowFurniture(e.target.checked)}
              className="accent-cyan-400"
            />
            Furniture
          </label>
          <label className="flex items-center gap-1.5 text-slate-300 px-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showSchedule}
              onChange={(e) => setShowSchedule(e.target.checked)}
              className="accent-cyan-400"
            />
            Schedule
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleDownloadSvg}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition"
          >
            <FileCode2 className="w-3.5 h-3.5 text-cyan-400" />
            CAD SVG
          </button>
          <button
            onClick={handleDownloadPng}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            Print PNG
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition"
          >
            <Printer className="w-3.5 h-3.5" />
            Print 2D Sheet
          </button>
          <button
            onClick={onClose}
            aria-label="Close print preview"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sheet Customization Bar (no-print) */}
      <div className="no-print shrink-0 border-b border-slate-800/80 bg-slate-900/60 px-6 py-2 flex flex-wrap items-center gap-4 text-xs text-slate-400">
        <label className="flex items-center gap-2">
          <span>Sheet #</span>
          <input
            type="text"
            value={sheetNumber}
            onChange={(e) => setSheetNumber(e.target.value)}
            className="w-20 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
          />
        </label>
        <label className="flex items-center gap-2">
          <span>Prepared By</span>
          <input
            type="text"
            value={preparedBy}
            onChange={(e) => setPreparedBy(e.target.value)}
            className="w-48 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200 focus:outline-none focus:border-cyan-500"
          />
        </label>
        <span className="ml-auto font-mono text-[11px] text-slate-500">
          {paperSize.toUpperCase()} · {orientation.toUpperCase()} · {formatArea(metrics.totalAreaSqM, project.units)}
        </span>
      </div>

      {/* Scrollable Paper Sheet Preview */}
      <div
        id="print-sheet-wrapper"
        className="flex-1 overflow-y-auto p-6 md:p-10 flex justify-center items-start bg-slate-950"
      >
        <div
          id="printable-blueprint-sheet"
          className={`w-full bg-white text-slate-900 border-2 border-slate-900 shadow-2xl flex flex-col ${
            orientation === 'landscape' ? 'max-w-5xl' : 'max-w-3xl'
          }`}
        >
          {/* Drawing Area + Optional Side/Bottom Schedule */}
          <div
            className={`flex-1 flex ${
              orientation === 'landscape' && showSchedule ? 'flex-col lg:flex-row' : 'flex-col'
            }`}
          >
            <div className="flex-1 p-4 min-h-[380px] flex items-center justify-center bg-white">
              <PlanSvgPreview
                svgRef={svgRef}
                project={project}
                variant="print"
                colorMode={colorMode}
                showDimensions={showDimensions}
                showFurniture={showFurniture}
                showRoomMetrics={true}
                showNorthArrow={true}
                showScaleBar={true}
                className="w-full h-full max-h-[600px]"
              />
            </div>

            {showSchedule && (
              <div
                className={`border-slate-900 bg-slate-50/70 p-4 ${
                  orientation === 'landscape'
                    ? 'lg:w-72 border-t lg:border-t-0 lg:border-l'
                    : 'border-t'
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-1.5 mb-2">
                  Room Area Schedule
                </div>
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-300">
                      <th className="py-1 font-semibold">Space</th>
                      <th className="py-1 font-semibold text-right">Size</th>
                      <th className="py-1 font-semibold text-right">Area</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                    {project.rooms.map((r) => (
                      <tr key={r.id}>
                        <td className="py-1 pr-2 font-sans font-medium text-slate-900 truncate max-w-[110px]">
                          {r.name}
                        </td>
                        <td className="py-1 text-right text-slate-600">
                          {formatLength(r.width, project.units)}×{formatLength(r.depth, project.units)}
                        </td>
                        <td className="py-1 text-right font-semibold text-slate-900">
                          {formatArea(r.width * r.depth, project.units)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-900 font-bold text-slate-900 font-mono tabular-nums">
                      <td className="pt-1.5 font-sans">TOTAL ({metrics.roomCount})</td>
                      <td className="pt-1.5 text-right text-slate-600">
                        {formatLength(metrics.spanX, project.units)}×{formatLength(metrics.spanZ, project.units)}
                      </td>
                      <td className="pt-1.5 text-right">
                        {formatArea(metrics.totalAreaSqM, project.units)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                <div className="mt-4 pt-3 border-t border-slate-300 grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <div className="text-slate-500">Doors</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      {metrics.doorCount} units
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Windows</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      {metrics.windowCount} units
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Ceiling Height</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatLength(project.wallHeight, project.units)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Walls</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      {metrics.wallCount} segs
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Architectural Title Block */}
          <div className="border-t-2 border-slate-900 grid grid-cols-1 md:grid-cols-12 bg-white text-xs">
            <div className="md:col-span-5 p-3 border-b md:border-b-0 md:border-r border-slate-900">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Project Title
              </div>
              <div className="text-base font-bold text-slate-900 mt-0.5">{project.name}</div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                2D Architectural Floor Plan — Synchronized 3D Model
              </div>
            </div>

            <div className="md:col-span-3 p-3 border-b md:border-b-0 md:border-r border-slate-900">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Prepared By
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">{preparedBy}</div>
              <div className="text-[11px] font-mono text-slate-600 mt-0.5">Issued: {todayStr}</div>
            </div>

            <div className="md:col-span-2 p-3 border-b md:border-b-0 md:border-r border-slate-900">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Scale &amp; Units
              </div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5">{scaleLabel}</div>
              <div className="text-[11px] font-mono text-slate-600 mt-0.5">
                {project.units === 'ft' ? 'Imperial (ft)' : 'Metric (m)'}
              </div>
            </div>

            <div className="md:col-span-2 p-3 bg-slate-900 text-white flex flex-col justify-center">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Sheet No.
              </div>
              <div className="text-xl font-mono font-bold tracking-tight mt-0.5 tabular-nums">
                {sheetNumber}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
