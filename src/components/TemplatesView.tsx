import React from 'react';
import { ArrowRight, Printer } from 'lucide-react';
import { FloorPlanProject } from '../types/floorplan';
import { getSeedTemplates, computeProjectMetrics, formatArea, formatLength } from '../data/projectStorage';
import { PlanSvgPreview } from './PlanSvgPreview';

interface TemplatesViewProps {
  onUseTemplate: (template: FloorPlanProject) => void;
  onPrintTemplate: (template: FloorPlanProject) => void;
}

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  onUseTemplate,
  onPrintTemplate,
}) => {
  const templates = getSeedTemplates();

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      <div className="space-y-1.5">
        <div className="text-xs font-mono uppercase tracking-wider text-cyan-400">
          Architectural Templates
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Starter Residential Floor Plans
        </h1>
        <p className="text-sm text-slate-400 max-w-2xl">
          Launch an editable 2D + 3D project from a calibrated architectural layout or print the
          2D blueprint immediately.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {templates.map((tpl) => {
          const m = computeProjectMetrics(tpl);
          return (
            <article
              key={tpl.id}
              className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden flex flex-col"
            >
              <div className="h-64 bg-slate-950 border-b border-slate-800 p-4">
                <PlanSvgPreview
                  project={tpl}
                  variant="dark"
                  showDimensions={true}
                  showFurniture={true}
                  showRoomMetrics={true}
                  className="w-full h-full"
                />
              </div>

              <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="text-lg font-semibold text-white">{tpl.name}</h2>
                    <span className="font-mono text-xs text-cyan-300 tabular-nums shrink-0">
                      {formatArea(m.totalAreaSqM, tpl.units)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {tpl.description || 'Calibrated multi-room architectural blueprint.'}
                  </p>
                  <div className="pt-1 text-xs font-mono text-slate-500 tabular-nums">
                    {m.roomCount} rooms · {m.doorCount} doors · {m.windowCount} windows ·{' '}
                    {formatLength(m.spanX, tpl.units)} × {formatLength(m.spanZ, tpl.units)}
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2 border-t border-slate-800">
                  <button
                    onClick={() => onUseTemplate(tpl)}
                    className="flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3.5 py-2 text-xs font-semibold text-slate-950 transition"
                  >
                    Use in 3D Studio
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onPrintTemplate(tpl)}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 transition"
                  >
                    <Printer className="w-3.5 h-3.5 text-cyan-400" />
                    Print 2D Sheet
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
