import React, { useState } from 'react';
import { Plus, X, CheckCircle2, Clock, ShieldAlert, Minus, Lock } from 'lucide-react';
import { OWASP_CATEGORIES } from '../data/owaspData';
import {
  ComplianceStatus,
  MonitoredSystem,
  OwaspCycleYear,
  SystemAssessment,
} from '../types/owasp';

interface SystemsMatrixViewProps {
  isAdmin: boolean;
  selectedCycle: OwaspCycleYear;
  systems: MonitoredSystem[];
  assessments: SystemAssessment[];
  onUpdateAssessment: (
    systemId: string,
    shortCode: string,
    cycle: OwaspCycleYear,
    status: ComplianceStatus,
    notes?: string,
    targetDate?: string
  ) => void;
  onAddSystem: (system: Omit<MonitoredSystem, 'id'>) => void;
}

const SHORT_CODES = ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10'];

export const SystemsMatrixView: React.FC<SystemsMatrixViewProps> = ({
  isAdmin,
  selectedCycle,
  systems,
  assessments,
  onUpdateAssessment,
  onAddSystem,
}) => {
  const trackedCycle: OwaspCycleYear = selectedCycle === '2021' ? '2021' : '2025';
  const [envFilter, setEnvFilter] = useState<'All' | 'Production' | 'Internal'>('All');
  const [editingCell, setEditingCell] = useState<{
    system: MonitoredSystem;
    shortCode: string;
  } | null>(null);
  const [cellStatus, setCellStatus] = useState<ComplianceStatus>('in_progress');
  const [cellDate, setCellDate] = useState('');
  const [cellNotes, setCellNotes] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [newEnv, setNewEnv] = useState<'Production' | 'Staging' | 'Internal'>('Production');
  const [newTier, setNewTier] = useState<'Tier 1' | 'Tier 2' | 'Tier 3'>('Tier 1');
  const [newEndpoint, setNewEndpoint] = useState('');

  const categories = OWASP_CATEGORIES.filter((c) => c.cycle === trackedCycle).sort(
    (a, b) => a.rank - b.rank
  );

  const filteredSystems = systems.filter((s) =>
    envFilter === 'All' ? true : s.environment === envFilter
  );

  const openCellEditor = (system: MonitoredSystem, shortCode: string) => {
    const existing = assessments.find(
      (a) =>
        a.systemId === system.id &&
        a.categoryShortCode === shortCode &&
        a.cycle === trackedCycle
    );
    setCellStatus(existing?.status ?? 'in_progress');
    setCellDate(existing?.targetDate ?? '2026-12-20');
    setCellNotes(existing?.notes ?? '');
    setEditingCell({ system, shortCode });
  };

  const saveCellEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell) return;
    onUpdateAssessment(
      editingCell.system.id,
      editingCell.shortCode,
      trackedCycle,
      cellStatus,
      cellNotes,
      cellDate
    );
    setEditingCell(null);
  };

  const handleCreateSystem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newOwner.trim()) return;
    onAddSystem({
      name: newName.trim(),
      owner: newOwner.trim(),
      environment: newEnv,
      criticality: newTier,
      lastAuditDate: '2026-12-06',
      repoOrEndpoint: newEndpoint.trim() || 'internal-service.corp',
    });
    setNewName('');
    setNewOwner('');
    setNewEndpoint('');
    setShowAddModal(false);
  };

  const renderStatusCell = (status: ComplianceStatus) => {
    switch (status) {
      case 'mitigated':
        return (
          <span className="inline-flex items-center justify-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            Pass
          </span>
        );
      case 'in_progress':
        return (
          <span className="inline-flex items-center justify-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            WIP
          </span>
        );
      case 'non_compliant':
        return (
          <span className="inline-flex items-center justify-center gap-1 text-xs font-medium text-red-700 dark:text-red-400">
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            Fail
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center justify-center gap-1 text-xs text-slate-400 dark:text-slate-500">
            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
            N/A
          </span>
        );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['All', 'Production', 'Internal'] as const).map((env) => (
              <button
                key={env}
                onClick={() => setEnvFilter(env)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  envFilter === env
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {env}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Evaluating {filteredSystems.length} systems against OWASP Top 10:{trackedCycle} · {isAdmin ? 'Click any cell to update mitigation status' : 'Read-only view · Click any cell to inspect details'}
          </span>
        </div>

        {isAdmin ? (
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Register System
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Admin required to modify</span>
          </div>
        )}
      </div>

      {/* Compliance Matrix Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-5 pr-4 min-w-[210px]">System &amp; Owner</th>
                {categories.map((cat) => (
                  <th
                    key={cat.id}
                    title={cat.title}
                    className="py-3 px-2 text-center font-mono min-w-[74px]"
                  >
                    <div>{cat.shortCode}</div>
                    <div className="text-[10px] font-sans font-normal text-slate-400 dark:text-slate-500 truncate max-w-[74px]">
                      {cat.title.split(' ')[0]}
                    </div>
                  </th>
                ))}
                <th className="py-3 pl-3 pr-5 text-right min-w-[88px]">Compliance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filteredSystems.map((sys) => {
                const sysAssessments = assessments.filter(
                  (a) =>
                    a.systemId === sys.id &&
                    a.cycle === trackedCycle &&
                    a.status !== 'not_applicable'
                );
                const passed = sysAssessments.filter((a) => a.status === 'mitigated').length;
                const pct =
                  sysAssessments.length > 0
                    ? Math.round((passed / sysAssessments.length) * 100)
                    : 0;

                return (
                  <tr
                    key={sys.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3 pl-5 pr-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {sys.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {sys.environment} · {sys.criticality} · {sys.owner}
                      </div>
                    </td>

                    {SHORT_CODES.map((code) => {
                      const entry = assessments.find(
                        (a) =>
                          a.systemId === sys.id &&
                          a.categoryShortCode === code &&
                          a.cycle === trackedCycle
                      );
                      const status = entry?.status ?? 'in_progress';
                      return (
                        <td key={code} className="py-2 px-1 text-center">
                          <button
                            onClick={() => openCellEditor(sys, code)}
                            title={`${sys.name} · ${code}:${trackedCycle}`}
                            className={`w-full py-1.5 px-1.5 rounded-md border transition-colors ${
                              status === 'non_compliant'
                                ? 'border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 hover:bg-red-100/70 dark:hover:bg-red-950/40'
                                : status === 'in_progress'
                                ? 'border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 hover:bg-amber-100/60 dark:hover:bg-amber-950/40'
                                : status === 'mitigated'
                                ? 'border-transparent hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                                : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {renderStatusCell(status)}
                          </button>
                        </td>
                      );
                    })}

                    <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {pct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cell Status Edit Modal */}
      {editingCell && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-cell-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="text-xs font-mono text-blue-600 dark:text-blue-400">
                  {editingCell.shortCode}:{trackedCycle} Control Assessment
                </div>
                <h3
                  id="edit-cell-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5"
                >
                  {editingCell.system.name}
                </h3>
              </div>
              <button
                onClick={() => setEditingCell(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={saveCellEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Compliance Status
                </label>
                <select
                  disabled={!isAdmin}
                  value={cellStatus}
                  onChange={(e) => setCellStatus(e.target.value as ComplianceStatus)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-70"
                >
                  <option value="mitigated">Mitigated (Compliant)</option>
                  <option value="in_progress">In Remediation</option>
                  <option value="non_compliant">Non-Compliant (Gap Open)</option>
                  <option value="not_applicable">Not Applicable</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Target Verification Date / State
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={cellDate}
                  onChange={(e) => setCellDate(e.target.value)}
                  placeholder="e.g. 2026-12-20 or Verified"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-70"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Evidence &amp; Mitigation Notes
                </label>
                <textarea
                  rows={3}
                  disabled={!isAdmin}
                  value={cellNotes}
                  onChange={(e) => setCellNotes(e.target.value)}
                  placeholder="Document compensating controls, PR links, or scan evidence..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-70"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {isAdmin ? 'Cancel' : 'Close'}
                </button>
                {isAdmin && (
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                  >
                    Save Assessment
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Register System Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-system-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3
                id="add-system-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Register Monitored System
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSystem} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  System Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Billing Webhook Relay"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Owning Team
                </label>
                <input
                  type="text"
                  required
                  value={newOwner}
                  onChange={(e) => setNewOwner(e.target.value)}
                  placeholder="e.g. Core FinTech Engineering"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Environment
                  </label>
                  <select
                    value={newEnv}
                    onChange={(e) =>
                      setNewEnv(e.target.value as 'Production' | 'Staging' | 'Internal')
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Production">Production</option>
                    <option value="Internal">Internal</option>
                    <option value="Staging">Staging</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Criticality Tier
                  </label>
                  <select
                    value={newTier}
                    onChange={(e) =>
                      setNewTier(e.target.value as 'Tier 1' | 'Tier 2' | 'Tier 3')
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Tier 1">Tier 1</option>
                    <option value="Tier 2">Tier 2</option>
                    <option value="Tier 3">Tier 3</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Repository or Endpoint
                </label>
                <input
                  type="text"
                  value={newEndpoint}
                  onChange={(e) => setNewEndpoint(e.target.value)}
                  placeholder="e.g. hooks.billing.corp"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  Add System
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
