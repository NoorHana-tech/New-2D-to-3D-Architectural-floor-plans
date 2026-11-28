import React from 'react';
import { FloorPlanProject } from '../types/floorplan';
import { ROOM_DEFAULTS } from '../data/samplePlans';
import { formatLength } from '../data/projectStorage';

export interface PlanSvgPreviewProps {
  project: FloorPlanProject;
  variant?: 'dark' | 'print';
  colorMode?: 'monochrome' | 'tinted';
  showDimensions?: boolean;
  showFurniture?: boolean;
  showRoomMetrics?: boolean;
  showNorthArrow?: boolean;
  showScaleBar?: boolean;
  className?: string;
  svgRef?: React.Ref<SVGSVGElement>;
}

const PRINT_ROOM_TINTS: Record<string, string> = {
  living: '#f0f9ff',
  bedroom: '#f5f3ff',
  kitchen: '#fffbeb',
  bathroom: '#f0fdfa',
  dining: '#fff7ed',
  study: '#ecfdf5',
  hallway: '#f8fafc',
  balcony: '#f0fdf4',
  garage: '#f1f5f9',
  storage: '#f8fafc',
};

export const PlanSvgPreview: React.FC<PlanSvgPreviewProps> = ({
  project,
  variant = 'dark',
  colorMode = 'tinted',
  showDimensions = true,
  showFurniture = true,
  showRoomMetrics = true,
  showNorthArrow = false,
  showScaleBar = false,
  className = 'w-full h-full',
  svgRef,
}) => {
  const isPrint = variant === 'print';

  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;

  for (const r of project.rooms) {
    minX = Math.min(minX, r.x);
    minZ = Math.min(minZ, r.z);
    maxX = Math.max(maxX, r.x + r.width);
    maxZ = Math.max(maxZ, r.z + r.depth);
  }
  for (const w of project.walls) {
    minX = Math.min(minX, w.x1, w.x2);
    minZ = Math.min(minZ, w.z1, w.z2);
    maxX = Math.max(maxX, w.x1, w.x2);
    maxZ = Math.max(maxZ, w.z1, w.z2);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minZ = 0;
    maxX = 8;
    maxZ = 6;
  }

  const spanX = Math.max(2, maxX - minX);
  const spanZ = Math.max(2, maxZ - minZ);

  // Convert meters to SVG units (50 px per meter base scale for crisp vector coordinates)
  const scale = 50;
  const padLeft = showDimensions ? 68 : 28;
  const padRight = showNorthArrow ? 68 : 28;
  const padTop = showDimensions ? 56 : 28;
  const padBottom = showScaleBar ? 62 : 28;

  const vbWidth = spanX * scale + padLeft + padRight;
  const vbHeight = spanZ * scale + padTop + padBottom;

  const tx = (x: number) => padLeft + (x - minX) * scale;
  const ty = (z: number) => padTop + (z - minZ) * scale;

  const bgFill = isPrint ? '#ffffff' : '#090f1d';
  const wallExteriorColor = isPrint ? '#0f172a' : '#e2e8f0';
  const wallInteriorColor = isPrint ? '#1e293b' : '#94a3b8';
  const wallRailingColor = isPrint ? '#64748b' : '#64748b';
  const roomTextPrimary = isPrint ? '#0f172a' : '#e2e8f0';
  const roomTextSecondary = isPrint ? '#475569' : '#38bdf8';
  const furnFill = isPrint ? '#f8fafc' : 'rgba(30, 41, 59, 0.85)';
  const furnStroke = isPrint ? '#64748b' : '#475569';
  const furnText = isPrint ? '#334155' : '#cbd5e1';
  const doorStroke = isPrint ? '#0f172a' : '#f59e0b';
  const doorSwingStroke = isPrint ? '#64748b' : 'rgba(245, 158, 11, 0.55)';
  const windowStroke = isPrint ? '#0284c7' : '#38bdf8';
  const windowFill = isPrint ? '#e0f2fe' : 'rgba(56, 189, 248, 0.25)';
  const dimStroke = isPrint ? '#334155' : '#38bdf8';

  const units = project.units || 'm';
  const scaleStepMeters = units === 'ft' ? 3.048 : 2.0; // 10 ft or 2 m bar
  const scaleStepPx = scaleStepMeters * scale;

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      className={className}
      preserveAspectRatio="xMidYMid meet"
    >
      <rect x={0} y={0} width={vbWidth} height={vbHeight} fill={bgFill} />

      {/* Subtle architectural grid in print sheet */}
      {isPrint && (
        <g opacity={0.35}>
          {Array.from({ length: Math.ceil(spanX) + 1 }).map((_, idx) => {
            const gx = tx(Math.floor(minX) + idx);
            return (
              <line
                key={`gx_${idx}`}
                x1={gx}
                y1={padTop - 10}
                x2={gx}
                y2={ty(maxZ) + 10}
                stroke="#e2e8f0"
                strokeWidth={0.75}
              />
            );
          })}
          {Array.from({ length: Math.ceil(spanZ) + 1 }).map((_, idx) => {
            const gy = ty(Math.floor(minZ) + idx);
            return (
              <line
                key={`gy_${idx}`}
                x1={padLeft - 10}
                y1={gy}
                x2={tx(maxX) + 10}
                y2={gy}
                stroke="#e2e8f0"
                strokeWidth={0.75}
              />
            );
          })}
        </g>
      )}

      {/* Room zones */}
      {project.rooms.map((r) => {
        const rx = tx(r.x);
        const rz = ty(r.z);
        const rw = r.width * scale;
        const rd = r.depth * scale;
        const fill = isPrint
          ? colorMode === 'tinted'
            ? PRINT_ROOM_TINTS[r.type] || '#f8fafc'
            : '#ffffff'
          : ROOM_DEFAULTS[r.type]?.tint2D || 'rgba(56, 189, 248, 0.1)';

        return (
          <g key={r.id}>
            <rect
              x={rx}
              y={rz}
              width={rw}
              height={rd}
              fill={fill}
              stroke={isPrint ? '#cbd5e1' : 'rgba(148, 163, 184, 0.25)'}
              strokeWidth={1}
            />
          </g>
        );
      })}

      {/* Furniture outlines */}
      {showFurniture &&
        project.furniture.map((f) => {
          const fw = f.width * scale;
          const fd = f.depth * scale;
          const deg = (f.rotation * 180) / Math.PI;
          return (
            <g
              key={f.id}
              transform={`translate(${tx(f.x)}, ${ty(f.z)}) rotate(${deg})`}
            >
              <rect
                x={-fw / 2}
                y={-fd / 2}
                width={fw}
                height={fd}
                rx={2}
                fill={furnFill}
                stroke={furnStroke}
                strokeWidth={isPrint ? 1.1 : 1}
              />
              {isPrint && fw > 24 && fd > 14 && (
                <text
                  x={0}
                  y={3}
                  textAnchor="middle"
                  fill={furnText}
                  fontSize={7.5}
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {f.label.split(' ')[0]}
                </text>
              )}
            </g>
          );
        })}

      {/* Structural Walls */}
      {project.walls.map((w) => (
        <line
          key={w.id}
          x1={tx(w.x1)}
          y1={ty(w.z1)}
          x2={tx(w.x2)}
          y2={ty(w.z2)}
          stroke={
            w.isRailing
              ? wallRailingColor
              : w.isExterior
              ? wallExteriorColor
              : wallInteriorColor
          }
          strokeWidth={
            w.isRailing ? 2.5 : Math.max(isPrint ? 4.5 : 3.5, w.thickness * scale)
          }
          strokeDasharray={w.isRailing ? '6 4' : undefined}
          strokeLinecap="square"
        />
      ))}

      {/* Doors & Windows */}
      {project.openings.map((op) => {
        const ow = op.width * scale;
        const deg = (op.angle * 180) / Math.PI;
        return (
          <g
            key={op.id}
            transform={`translate(${tx(op.x)}, ${ty(op.z)}) rotate(${deg})`}
          >
            {/* Gap cut into wall */}
            <rect x={-ow / 2} y={-7} width={ow} height={14} fill={bgFill} />

            {op.kind === 'window' ? (
              <>
                <rect
                  x={-ow / 2}
                  y={-4.5}
                  width={ow}
                  height={9}
                  fill={windowFill}
                  stroke={windowStroke}
                  strokeWidth={1.6}
                />
                <line
                  x1={-ow / 2}
                  y1={0}
                  x2={ow / 2}
                  y2={0}
                  stroke={windowStroke}
                  strokeWidth={1}
                />
              </>
            ) : op.subtype === 'garage_door' || op.width >= 2.15 ? (
              <>
                <rect
                  x={-ow / 2}
                  y={-4.5}
                  width={ow}
                  height={9}
                  fill={isPrint ? '#fef3c7' : 'rgba(245, 158, 11, 0.25)'}
                  stroke={doorStroke}
                  strokeWidth={1.5}
                />
                <line
                  x1={-ow / 2}
                  y1={0}
                  x2={ow / 2}
                  y2={0}
                  stroke={doorStroke}
                  strokeWidth={1.2}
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
                  stroke={doorStroke}
                  strokeWidth={2}
                />
                <path
                  d={`M ${-ow / 2} ${-ow / 2} A ${ow / 2} ${ow / 2} 0 0 1 0 0`}
                  fill="none"
                  stroke={doorSwingStroke}
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                />
                <line
                  x1={ow / 2}
                  y1={0}
                  x2={ow / 2}
                  y2={-ow / 2}
                  stroke={doorStroke}
                  strokeWidth={2}
                />
                <path
                  d={`M ${ow / 2} ${-ow / 2} A ${ow / 2} ${ow / 2} 0 0 0 0 0`}
                  fill="none"
                  stroke={doorSwingStroke}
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
                  stroke={doorStroke}
                  strokeWidth={2.2}
                />
                <path
                  d={
                    op.swing === 'right'
                      ? `M ${-ow / 2} ${ow} A ${ow} ${ow} 0 0 0 ${ow / 2} 0`
                      : `M ${-ow / 2} ${-ow} A ${ow} ${ow} 0 0 1 ${ow / 2} 0`
                  }
                  fill="none"
                  stroke={doorSwingStroke}
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                />
              </>
            )}
          </g>
        );
      })}

      {/* Room labels on top so legible above rugs/furniture */}
      {showRoomMetrics &&
        project.rooms.map((r) => {
          const rx = tx(r.x);
          const rz = ty(r.z);
          const rw = r.width * scale;
          const rd = r.depth * scale;
          if (rw < 32 || rd < 24) return null;
          const cx = rx + rw / 2;
          const cy = rz + rd / 2;
          return (
            <g key={`lbl_${r.id}`}>
              {isPrint && (
                <rect
                  x={cx - Math.min(rw * 0.46, 54)}
                  y={cy - 14}
                  width={Math.min(rw * 0.92, 108)}
                  height={showDimensions ? 27 : 15}
                  rx={2}
                  fill="rgba(255,255,255,0.86)"
                />
              )}
              <text
                x={cx}
                y={showDimensions ? cy - 3 : cy + 3}
                textAnchor="middle"
                fill={roomTextPrimary}
                fontSize={isPrint ? 10.5 : 9.5}
                fontWeight={600}
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                {r.name}
              </text>
              {showDimensions && (
                <text
                  x={cx}
                  y={cy + 9.5}
                  textAnchor="middle"
                  fill={roomTextSecondary}
                  fontSize={isPrint ? 8.5 : 8}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatLength(r.width, units)} × {formatLength(r.depth, units)}
                </text>
              )}
            </g>
          );
        })}

      {/* Overall Exterior Dimension Callouts */}
      {showDimensions && (
        <g>
          {/* Top Overall Width */}
          <line
            x1={tx(minX)}
            y1={padTop - 24}
            x2={tx(maxX)}
            y2={padTop - 24}
            stroke={dimStroke}
            strokeWidth={1.2}
          />
          <line
            x1={tx(minX)}
            y1={padTop - 32}
            x2={tx(minX)}
            y2={padTop - 8}
            stroke={dimStroke}
            strokeWidth={1}
          />
          <line
            x1={tx(maxX)}
            y1={padTop - 32}
            x2={tx(maxX)}
            y2={padTop - 8}
            stroke={dimStroke}
            strokeWidth={1}
          />
          <rect
            x={(tx(minX) + tx(maxX)) / 2 - 34}
            y={padTop - 33}
            width={68}
            height={16}
            fill={bgFill}
          />
          <text
            x={(tx(minX) + tx(maxX)) / 2}
            y={padTop - 21}
            textAnchor="middle"
            fill={dimStroke}
            fontSize={10.5}
            fontWeight={600}
            fontFamily="JetBrains Mono, monospace"
          >
            {formatLength(spanX, units, 2)}
          </text>

          {/* Left Overall Depth */}
          <line
            x1={padLeft - 24}
            y1={ty(minZ)}
            x2={padLeft - 24}
            y2={ty(maxZ)}
            stroke={dimStroke}
            strokeWidth={1.2}
          />
          <line
            x1={padLeft - 32}
            y1={ty(minZ)}
            x2={padLeft - 8}
            y2={ty(minZ)}
            stroke={dimStroke}
            strokeWidth={1}
          />
          <line
            x1={padLeft - 32}
            y1={ty(maxZ)}
            x2={padLeft - 8}
            y2={ty(maxZ)}
            stroke={dimStroke}
            strokeWidth={1}
          />
          <g transform={`translate(${padLeft - 27}, ${(ty(minZ) + ty(maxZ)) / 2}) rotate(-90)`}>
            <rect x={-34} y={-11} width={68} height={15} fill={bgFill} />
            <text
              x={0}
              y={0}
              textAnchor="middle"
              fill={dimStroke}
              fontSize={10.5}
              fontWeight={600}
              fontFamily="JetBrains Mono, monospace"
            >
              {formatLength(spanZ, units, 2)}
            </text>
          </g>
        </g>
      )}

      {/* Architectural North Arrow */}
      {showNorthArrow && (
        <g transform={`translate(${vbWidth - 36}, 42)`}>
          <circle
            cx={0}
            cy={0}
            r={16}
            fill="none"
            stroke={isPrint ? '#334155' : '#64748b'}
            strokeWidth={1.2}
          />
          <polygon points="0,-12 5,5 0,1 -5,5" fill={isPrint ? '#0f172a' : '#e2e8f0'} />
          <text
            x={0}
            y={25}
            textAnchor="middle"
            fill={isPrint ? '#0f172a' : '#94a3b8'}
            fontSize={9}
            fontWeight={700}
            fontFamily="JetBrains Mono, monospace"
          >
            N
          </text>
        </g>
      )}

      {/* Graphic Architectural Scale Bar */}
      {showScaleBar && (
        <g transform={`translate(${padLeft}, ${vbHeight - 28})`}>
          <rect x={0} y={0} width={scaleStepPx / 2} height={6} fill={isPrint ? '#0f172a' : '#e2e8f0'} />
          <rect
            x={scaleStepPx / 2}
            y={0}
            width={scaleStepPx / 2}
            height={6}
            fill="none"
            stroke={isPrint ? '#0f172a' : '#e2e8f0'}
            strokeWidth={1}
          />
          <text
            x={0}
            y={17}
            fill={isPrint ? '#475569' : '#94a3b8'}
            fontSize={8.5}
            fontFamily="JetBrains Mono, monospace"
          >
            0
          </text>
          <text
            x={scaleStepPx / 2}
            y={17}
            textAnchor="middle"
            fill={isPrint ? '#475569' : '#94a3b8'}
            fontSize={8.5}
            fontFamily="JetBrains Mono, monospace"
          >
            {units === 'ft' ? "5'" : '1m'}
          </text>
          <text
            x={scaleStepPx}
            y={17}
            textAnchor="middle"
            fill={isPrint ? '#475569' : '#94a3b8'}
            fontSize={8.5}
            fontFamily="JetBrains Mono, monospace"
          >
            {units === 'ft' ? "10'" : '2m'}
          </text>
        </g>
      )}
    </svg>
  );
};
