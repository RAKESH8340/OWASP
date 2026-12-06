import React from 'react';
import { ArrowUpRight, AlertTriangle, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { CYCLE_METADATA, OWASP_CATEGORIES } from '../data/owaspData';
import {
  AuditReportFinding,
  MonitoredSystem,
  OwaspCycleYear,
  SystemAssessment,
  WorkspaceTab,
} from '../types/owasp';
import { EvolutionChart } from './EvolutionChart';

interface OverviewViewProps {
  selectedCycle: OwaspCycleYear;
  onSelectCycle: (cycle: OwaspCycleYear) => void;
  systems: MonitoredSystem[];
  assessments: SystemAssessment[];
  reports: AuditReportFinding[];
  onInspectCategory: (categoryId: string) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  selectedCycle,
  onSelectCycle,
  systems,
  assessments,
  reports,
  onInspectCategory,
  onNavigateTab,
}) => {
  // Calculate compliance metrics for the active cycle (2025 or 2021 tracked in matrix; fallback to 2025 for 2013/2017)
  const trackedCycle: OwaspCycleYear =
    selectedCycle === '2021' ? '2021' : '2025';

  const cycleAssessments = assessments.filter((a) => a.cycle === trackedCycle);
  const applicable = cycleAssessments.filter((a) => a.status !== 'not_applicable');
  const mitigatedCount = applicable.filter((a) => a.status === 'mitigated').length;
  const inProgressCount = applicable.filter((a) => a.status === 'in_progress').length;
  const nonCompliantCount = applicable.filter((a) => a.status === 'non_compliant').length;

  const compliancePct =
    applicable.length > 0 ? Math.round((mitigatedCount / applicable.length) * 100) : 0;

  const openCriticalReports = reports.filter(
    (r) => r.status !== 'Verified' && (r.severity === 'Critical' || r.severity === 'High')
  );

  const cycleMeta = CYCLE_METADATA[selectedCycle];
  const latestCategories2025 = OWASP_CATEGORIES.filter((c) => c.cycle === '2025');

  // Compute per-system compliance for priority table
  const systemScores = systems
    .map((sys) => {
      const rows = cycleAssessments.filter(
        (a) => a.systemId === sys.id && a.status !== 'not_applicable'
      );
      const passed = rows.filter((a) => a.status === 'mitigated').length;
      const failed = rows.filter((a) => a.status === 'non_compliant').length;
      const pct = rows.length > 0 ? Math.round((passed / rows.length) * 100) : 0;
      const openFindings = reports.filter(
        (r) => r.systemId === sys.id && r.status !== 'Verified'
      ).length;
      return {
        system: sys,
        pct,
        failed,
        openFindings,
      };
    })
    .sort((a, b) => a.pct - b.pct);

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Enterprise Compliance ({trackedCycle} Baseline)
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {compliancePct}%
            </span>
            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {mitigatedCount}/{applicable.length} controls
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${compliancePct}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Non-Compliant System Controls
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {nonCompliantCount}
            </span>
            <span className="text-xs text-red-700 dark:text-red-400 font-medium inline-flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              {inProgressCount} in remediation
            </span>
          </div>
          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
            Across {systems.length} production &amp; internal systems
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Post-Report Critical / High Findings
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {openCriticalReports.length}
            </span>
            <button
              onClick={() => onNavigateTab('reports')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              Review log
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
            Active items from recent pentests &amp; SBOM scans
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active 4-Year Standard Cycle
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {selectedCycle}
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-300 font-medium inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              Next: {cycleMeta.nextExpected}
            </span>
          </div>
          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            Published {cycleMeta.releaseDate}
          </p>
        </div>
      </div>

      {/* 4-Year Evolution Chart */}
      <EvolutionChart
        selectedCycle={selectedCycle}
        onSelectCategory2025={(id) => onInspectCategory(id)}
      />

      {/* Cycle Shifts + System Priority Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: 4-Year Cycle Delta Brief */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {cycleMeta.edition} Highlights
              </h2>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['2013', '2017', '2021', '2025'] as OwaspCycleYear[]).map((yr) => (
                  <button
                    key={yr}
                    onClick={() => onSelectCycle(yr)}
                    className={`px-2 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedCycle === yr
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 font-medium mb-4">
              {cycleMeta.keyTheme}
            </p>

            <ul className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
              {cycleMeta.shiftsSummary.map((item, idx) => (
                <li
                  key={idx}
                  className="text-sm text-slate-600 dark:text-slate-400 flex items-start gap-2.5 leading-relaxed"
                >
                  <span className="font-mono text-xs text-blue-600 dark:text-blue-400 mt-0.5 shrink-0">
                    0{idx + 1}.
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Latest 2025 report added A10 Exceptional Conditions
            </span>
            <button
              onClick={() => onInspectCategory('A10:2025')}
              className="px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Inspect A10:2025
            </button>
          </div>
        </div>

        {/* Right: Systems Requiring Mitigation */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                System Mitigation Readiness ({trackedCycle})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ranked from lowest compliance posture to highest readiness
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('systems')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Open Matrix
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">System</th>
                  <th className="py-2.5 px-3">Criticality</th>
                  <th className="py-2.5 px-3 text-right">Non-Compliant</th>
                  <th className="py-2.5 px-3 text-right">Open Reports</th>
                  <th className="py-2.5 pl-3 text-right">Readiness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {systemScores.slice(0, 6).map(({ system, pct, failed, openFindings }) => (
                  <tr
                    key={system.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {system.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {system.owner} · Last audit {system.lastAuditDate}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300 font-mono whitespace-nowrap">
                      {system.criticality}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">
                      {failed > 0 ? (
                        <span className="text-red-700 dark:text-red-400 font-medium inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          {failed}
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                      {openFindings}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-2.5">
                        <div className="w-16 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden hidden sm:block">
                          <div
                            className={`h-full ${
                              pct >= 80
                                ? 'bg-emerald-600'
                                : pct >= 55
                                ? 'bg-amber-500'
                                : 'bg-red-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100 w-9 text-right">
                          {pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Quick 2025 Coverage Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              OWASP Top 10:2025 Category Mitigation Coverage
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Click any category to open its remediation checklist and affected systems
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('registry')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline self-start sm:self-auto whitespace-nowrap"
          >
            View all 4-year cycles
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {latestCategories2025.map((cat) => {
            const catAssessments = assessments.filter(
              (a) =>
                a.cycle === '2025' &&
                a.categoryShortCode === cat.shortCode &&
                a.status !== 'not_applicable'
            );
            const passed = catAssessments.filter((a) => a.status === 'mitigated').length;
            const pct =
              catAssessments.length > 0
                ? Math.round((passed / catAssessments.length) * 100)
                : 0;

            return (
              <button
                key={cat.id}
                onClick={() => onInspectCategory(cat.id)}
                className="text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors group"
              >
                <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {cat.id}
                  </span>
                  <span className="tabular-nums">{pct}%</span>
                </div>
                <div className="mt-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 line-clamp-1 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                  {cat.title}
                </div>
                <div className="mt-2.5 h-1 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${
                      pct >= 75
                        ? 'bg-emerald-600'
                        : pct >= 50
                        ? 'bg-amber-500'
                        : 'bg-red-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
