import React, { useState } from 'react';
import { OWASP_CYCLES, RISK_TRAJECTORIES } from '../data/owaspData';
import { OwaspCycleYear, RiskTrajectory } from '../types/owasp';

interface EvolutionChartProps {
  selectedCycle: OwaspCycleYear;
  onSelectCategory2025: (categoryId: string) => void;
}

export const EvolutionChart: React.FC<EvolutionChartProps> = ({
  selectedCycle,
  onSelectCategory2025,
}) => {
  const [hoveredFamily, setHoveredFamily] = useState<string | null>(null);

  const width = 920;
  const height = 430;
  const padLeft = 58;
  const padRight = 250;
  const padTop = 44;
  const padBottom = 32;

  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const getX = (cycleIndex: number) =>
    padLeft + (cycleIndex / (OWASP_CYCLES.length - 1)) * plotWidth;

  const getY = (rank: number) =>
    padTop + ((rank - 1) / 9) * plotHeight;

  const buildPath = (traj: RiskTrajectory) => {
    const points: { x: number; y: number }[] = [];
    OWASP_CYCLES.forEach((yr, idx) => {
      const rank = traj.ranks[yr];
      if (rank !== null) {
        points.push({ x: getX(idx), y: getY(rank) });
      }
    });

    if (points.length === 0) return '';
    if (points.length === 1) return '';

    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const cx1 = prev.x + (curr.x - prev.x) * 0.45;
      const cx2 = prev.x + (curr.x - prev.x) * 0.55;
      d += ` C ${cx1} ${prev.y}, ${cx2} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    return d;
  };

  const activeTraj = hoveredFamily
    ? RISK_TRAJECTORIES.find((t) => t.familyKey === hoveredFamily)
    : null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            4-Year OWASP Top 10 Rank Trajectory (2013–2025)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Hover a rank line to trace category shifts across cycles, or click any 2025 label to inspect controls.
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
          {activeTraj
            ? `${activeTraj.label}`
            : '4-year release cadence · 10 risk families'}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[700px] h-auto select-none"
          role="img"
          aria-label="OWASP Top 10 4-year rank trajectory chart from 2013 to 2025"
        >
          {/* Horizontal rank guide lines */}
          {Array.from({ length: 10 }, (_, i) => i + 1).map((rank) => {
            const y = getY(rank);
            return (
              <g key={rank}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotWidth}
                  y2={y}
                  className="stroke-slate-100 dark:stroke-slate-800/80"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 14}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 font-mono text-[11px]"
                >
                  #{rank}
                </text>
              </g>
            );
          })}

          {/* Vertical cycle milestone columns */}
          {OWASP_CYCLES.map((yr, idx) => {
            const x = getX(idx);
            const isSelected = yr === selectedCycle;
            return (
              <g key={yr}>
                <line
                  x1={x}
                  y1={padTop - 10}
                  x2={x}
                  y2={height - padBottom + 8}
                  className={
                    isSelected
                      ? 'stroke-blue-500/40 dark:stroke-blue-400/40'
                      : 'stroke-slate-200 dark:stroke-slate-800'
                  }
                  strokeWidth={isSelected ? '1.5' : '1'}
                  strokeDasharray={isSelected ? undefined : '3 3'}
                />
                <text
                  x={x}
                  y={22}
                  textAnchor="middle"
                  className={`font-mono text-[12px] font-semibold ${
                    isSelected
                      ? 'fill-blue-600 dark:fill-blue-400'
                      : 'fill-slate-600 dark:fill-slate-400'
                  }`}
                >
                  {yr}
                  {yr === '2025' ? ' (Latest)' : ''}
                </text>
              </g>
            );
          })}

          {/* Trajectory curves */}
          {RISK_TRAJECTORIES.map((traj) => {
            const pathD = buildPath(traj);
            const isDimmed = hoveredFamily !== null && hoveredFamily !== traj.familyKey;
            const isActive = hoveredFamily === traj.familyKey;

            return (
              <g
                key={traj.familyKey}
                className="cursor-pointer transition-opacity duration-150"
                style={{ opacity: isDimmed ? 0.16 : 1 }}
                onMouseEnter={() => setHoveredFamily(traj.familyKey)}
                onMouseLeave={() => setHoveredFamily(null)}
                onClick={() => onSelectCategory2025(traj.current2025Id)}
              >
                {pathD && (
                  <>
                    {/* Wide invisible hit target for easy hover */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="14"
                    />
                    <path
                      d={pathD}
                      fill="none"
                      stroke={traj.color}
                      strokeWidth={isActive ? 3.2 : 2}
                      strokeLinecap="round"
                    />
                  </>
                )}

                {/* Milestone nodes */}
                {OWASP_CYCLES.map((yr, idx) => {
                  const rank = traj.ranks[yr];
                  const code = traj.codes[yr];
                  if (rank === null || code === null) return null;
                  const cx = getX(idx);
                  const cy = getY(rank);
                  return (
                    <g key={yr}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isActive ? 13 : 11}
                        fill={traj.color}
                        className="stroke-white dark:stroke-slate-900"
                        strokeWidth="2"
                      />
                      <text
                        x={cx}
                        y={cy + 3.5}
                        textAnchor="middle"
                        className="fill-white font-mono text-[9.5px] font-semibold pointer-events-none"
                      >
                        {code}
                      </text>
                    </g>
                  );
                })}

                {/* Right-side 2025 label */}
                {traj.ranks['2025'] !== null && (
                  <text
                    x={getX(3) + 18}
                    y={getY(traj.ranks['2025']!) + 4}
                    className={`text-[11.5px] transition-colors ${
                      isActive
                        ? 'fill-slate-900 dark:fill-white font-semibold'
                        : 'fill-slate-700 dark:fill-slate-300 font-medium'
                    }`}
                  >
                    {traj.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
