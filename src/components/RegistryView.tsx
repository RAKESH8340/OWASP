import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Search,
  ShieldAlert,
  X,
  CheckSquare,
  Square,
} from 'lucide-react';
import { CYCLE_METADATA, OWASP_CATEGORIES, OWASP_CYCLES } from '../data/owaspData';
import {
  ComplianceStatus,
  MitigationControl,
  MonitoredSystem,
  OwaspCategory,
  OwaspCycleYear,
  SystemAssessment,
} from '../types/owasp';

interface RegistryViewProps {
  isAdmin: boolean;
  selectedCycle: OwaspCycleYear;
  onSelectCycle: (cycle: OwaspCycleYear) => void;
  inspectedCategoryId: string | null;
  onInspectCategory: (id: string | null) => void;
  systems: MonitoredSystem[];
  assessments: SystemAssessment[];
  onUpdateAssessment: (
    systemId: string,
    shortCode: string,
    cycle: OwaspCycleYear,
    status: ComplianceStatus,
    notes?: string
  ) => void;
  controlsMap: Record<string, MitigationControl[]>;
  onToggleControl: (categoryId: string, controlId: string) => void;
}

export const RegistryView: React.FC<RegistryViewProps> = ({
  isAdmin,
  selectedCycle,
  onSelectCycle,
  inspectedCategoryId,
  onInspectCategory,
  systems,
  assessments,
  onUpdateAssessment,
  controlsMap,
  onToggleControl,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'action_needed' | 'mitigated'>('all');

  const trackedCycle: OwaspCycleYear = selectedCycle === '2021' ? '2021' : '2025';

  const cycleCategories = useMemo(() => {
    return OWASP_CATEGORIES.filter((c) => c.cycle === selectedCycle)
      .sort((a, b) => a.rank - b.rank)
      .filter((cat) => {
        const q = searchQuery.trim().toLowerCase();
        const matchesQuery =
          !q ||
          cat.id.toLowerCase().includes(q) ||
          cat.title.toLowerCase().includes(q) ||
          cat.mappedCwes.some((cwe) => cwe.toLowerCase().includes(q));

        if (!matchesQuery) return false;
        if (statusFilter === 'all') return true;

        const rows = assessments.filter(
          (a) =>
            a.cycle === trackedCycle &&
            a.categoryShortCode === cat.shortCode &&
            a.status !== 'not_applicable'
        );
        const allMitigated = rows.length > 0 && rows.every((r) => r.status === 'mitigated');
        return statusFilter === 'mitigated' ? allMitigated : !allMitigated;
      });
  }, [selectedCycle, searchQuery, statusFilter, assessments, trackedCycle]);

  const inspectedCategory: OwaspCategory | null = useMemo(() => {
    if (!inspectedCategoryId) return null;
    return OWASP_CATEGORIES.find((c) => c.id === inspectedCategoryId) ?? null;
  }, [inspectedCategoryId]);

  const getCategoryStats = (cat: OwaspCategory) => {
    const evalCycle: OwaspCycleYear = cat.cycle === '2021' ? '2021' : '2025';
    const rows = assessments.filter(
      (a) =>
        a.cycle === evalCycle &&
        a.categoryShortCode === cat.shortCode &&
        a.status !== 'not_applicable'
    );
    const mitigated = rows.filter((r) => r.status === 'mitigated').length;
    const nonCompliant = rows.filter((r) => r.status === 'non_compliant').length;
    const inProgress = rows.filter((r) => r.status === 'in_progress').length;
    const pct = rows.length > 0 ? Math.round((mitigated / rows.length) * 100) : 0;
    return { total: rows.length, mitigated, nonCompliant, inProgress, pct, evalCycle };
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {OWASP_CYCLES.map((yr) => (
              <button
                key={yr}
                onClick={() => onSelectCycle(yr)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedCycle === yr
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {yr}
                {yr === '2025' ? ' Latest' : ''}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400">
            {CYCLE_METADATA[selectedCycle].edition} · Released {CYCLE_METADATA[selectedCycle].releaseDate}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial sm:w-64">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by ID, risk, or CWE..."
              aria-label="Filter OWASP categories"
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'action_needed', label: 'Gaps Open' },
                { key: 'mitigated', label: 'Mitigated' },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                onClick={() => setStatusFilter(f.key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === f.key
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split: Registry Table + Optional Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            inspectedCategory ? 'xl:col-span-7' : 'xl:col-span-12'
          } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}
        >
          {cycleCategories.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No OWASP categories match your current filter.
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="mt-3 px-3.5 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/50"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 pl-5 pr-3 w-28">Code</th>
                    <th className="py-3 px-3">Risk Category &amp; 4-Year Shift</th>
                    <th className="py-3 px-3 text-right">CWEs</th>
                    <th className="py-3 px-3 text-right">Incidence</th>
                    <th className="py-3 px-3 text-right">System Posture</th>
                    <th className="py-3 pl-3 pr-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {cycleCategories.map((cat) => {
                    const stats = getCategoryStats(cat);
                    const isSelected = inspectedCategory?.id === cat.id;

                    return (
                      <tr
                        key={cat.id}
                        onClick={() => onInspectCategory(cat.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50/70 dark:bg-blue-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3.5 pl-5 pr-3 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {cat.id}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {cat.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {cat.rankDeltaLabel} · {cat.mappedCwes.slice(0, 3).join(', ')}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                          {cat.cweCount}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                          {cat.incidenceRate}
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden hidden sm:block">
                              <div
                                className={`h-full ${
                                  stats.pct >= 80
                                    ? 'bg-emerald-600'
                                    : stats.pct >= 50
                                    ? 'bg-amber-500'
                                    : 'bg-red-600'
                                }`}
                                style={{ width: `${stats.pct}%` }}
                              />
                            </div>
                            <span className="font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-slate-100 w-9 text-right">
                              {stats.pct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                          {stats.nonCompliant > 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400">
                              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                              {stats.nonCompliant} Gap{stats.nonCompliant > 1 ? 's' : ''}
                            </span>
                          ) : stats.inProgress > 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              In Progress
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Mitigated
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right-Hand Risk & Mitigation Inspector */}
        {inspectedCategory && (
          <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
                  {inspectedCategory.id} · Rank #{inspectedCategory.rank} · {inspectedCategory.rankDeltaLabel}
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  {inspectedCategory.title}
                </h3>
              </div>
              <button
                onClick={() => onInspectCategory(null)}
                aria-label="Close inspector"
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {inspectedCategory.summary}
            </p>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                4-Year Cycle Shift Note
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                {inspectedCategory.cycleChangeNote}
              </p>
              <div className="mt-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                Mapped CWEs: {inspectedCategory.mappedCwes.join(' · ')}
              </div>
            </div>

            {/* Interactive Mitigation Controls Checklist */}
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
                Standard Mitigation Controls
              </h4>
              <div className="space-y-2">
                {(controlsMap[inspectedCategory.id] ??
                  inspectedCategory.mitigationGuidance.map((g, i) => ({
                    id: `${inspectedCategory.id}-static-${i}`,
                    label: g,
                    completed: false,
                  }))
                ).map((ctrl) => {
                  const isInteractive = isAdmin && Boolean(controlsMap[inspectedCategory.id]);
                  return (
                    <button
                      key={ctrl.id}
                      type="button"
                      disabled={!isInteractive}
                      onClick={() =>
                        isInteractive && onToggleControl(inspectedCategory.id, ctrl.id)
                      }
                      className={`w-full text-left flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors ${
                        ctrl.completed
                          ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'border-slate-200 dark:border-slate-800'
                      } ${isInteractive ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40' : 'cursor-default'}`}
                    >
                      {ctrl.completed ? (
                        <CheckSquare
                          className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <Square
                          className="w-4 h-4 text-slate-400 mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`text-xs leading-relaxed ${
                          ctrl.completed
                            ? 'text-slate-600 dark:text-slate-400 line-through'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {ctrl.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Per-System Status Quick Toggles */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
                System Compliance Breakdown ({inspectedCategory.cycle === '2021' ? '2021' : '2025'} Tracking)
              </h4>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto pr-1">
                {systems.map((sys) => {
                  const evalCycle: OwaspCycleYear =
                    inspectedCategory.cycle === '2021' ? '2021' : '2025';
                  const assessment = assessments.find(
                    (a) =>
                      a.systemId === sys.id &&
                      a.categoryShortCode === inspectedCategory.shortCode &&
                      a.cycle === evalCycle
                  );
                  const currentStatus = assessment?.status ?? 'in_progress';

                  return (
                    <div
                      key={sys.id}
                      className="py-2 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {sys.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {sys.owner}
                        </div>
                      </div>
                      {isAdmin ? (
                        <select
                          aria-label={`Compliance status for ${sys.name}`}
                          value={currentStatus}
                          onChange={(e) =>
                            onUpdateAssessment(
                              sys.id,
                              inspectedCategory.shortCode,
                              evalCycle,
                              e.target.value as ComplianceStatus
                            )
                          }
                          className="text-xs font-medium px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        >
                          <option value="mitigated">Mitigated</option>
                          <option value="in_progress">In Progress</option>
                          <option value="non_compliant">Non-Compliant</option>
                          <option value="not_applicable">N/A</option>
                        </select>
                      ) : (
                        <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
                          {currentStatus === 'mitigated'
                            ? 'Mitigated'
                            : currentStatus === 'in_progress'
                            ? 'In Progress'
                            : currentStatus === 'non_compliant'
                            ? 'Non-Compliant'
                            : 'N/A'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
