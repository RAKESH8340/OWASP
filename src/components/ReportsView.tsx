import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { OWASP_CATEGORIES } from '../data/owaspData';
import {
  AuditReportFinding,
  FindingSeverity,
  FindingStatus,
  MonitoredSystem,
} from '../types/owasp';

interface ReportsViewProps {
  isAdmin: boolean;
  reports: AuditReportFinding[];
  systems: MonitoredSystem[];
  onAddReport: (finding: Omit<AuditReportFinding, 'id'>) => void;
  onUpdateReportStatus: (id: string, status: FindingStatus) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  isAdmin,
  reports,
  systems,
  onAddReport,
  onUpdateReportStatus,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | FindingStatus>('All');
  const [severityFilter, setSeverityFilter] = useState<'All' | FindingSeverity>('All');

  const [showAddModal, setShowAddModal] = useState(false);
  const [reportTitle, setReportTitle] = useState('');
  const [reportSource, setReportSource] = useState('External Pentest');
  const [systemId, setSystemId] = useState(systems[0]?.id ?? '');
  const [owaspId, setOwaspId] = useState('A01:2025');
  const [severity, setSeverity] = useState<FindingSeverity>('High');
  const [summary, setSummary] = useState('');
  const [mitigationPlan, setMitigationPlan] = useState('');
  const [owner, setOwner] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-20');

  const latest2025Categories = OWASP_CATEGORIES.filter((c) => c.cycle === '2025');

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (severityFilter !== 'All' && r.severity !== severityFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      const sysName = systems.find((s) => s.id === r.systemId)?.name.toLowerCase() ?? '';
      return (
        r.id.toLowerCase().includes(q) ||
        r.reportTitle.toLowerCase().includes(q) ||
        r.owaspId.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        sysName.includes(q)
      );
    });
  }, [reports, statusFilter, severityFilter, searchQuery, systems]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim() || !summary.trim()) return;
    onAddReport({
      reportTitle: reportTitle.trim(),
      reportSource,
      reportedDate: '2026-12-06',
      systemId: systemId || systems[0]?.id || '',
      owaspId,
      severity,
      status: 'Open',
      summary: summary.trim(),
      mitigationPlan:
        mitigationPlan.trim() || 'Assign engineering team and verify patch in staging.',
      owner: owner.trim() || 'AppSec On-Call',
      dueDate,
    });
    setReportTitle('');
    setSummary('');
    setMitigationPlan('');
    setOwner('');
    setShowAddModal(false);
  };

  const renderStatusLabel = (status: FindingStatus) => {
    if (status === 'Verified') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Verified
        </span>
      );
    }
    if (status === 'In Remediation') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          In Remediation
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400">
        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
        Open
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Filter & Action Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reports, systems, OWASP..."
              aria-label="Search audit reports"
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['All', 'Open', 'In Remediation', 'Verified'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'All' | FindingSeverity)}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
          >
            <option value="All">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>

        {isAdmin ? (
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Log Report Finding
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Read-Only · Admin required to modify</span>
          </div>
        )}
      </div>

      {/* Findings List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
        {filteredReports.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No post-report findings match your filters.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('All');
                setSeverityFilter('All');
              }}
              className="mt-3 px-3.5 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/50"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          filteredReports.map((finding) => {
            const sysName =
              systems.find((s) => s.id === finding.systemId)?.name ?? 'Unknown System';

            return (
              <div
                key={finding.id}
                className="p-5 sm:p-6 hover:bg-slate-50/60 dark:hover:bg-slate-800/20 transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-2 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {finding.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-blue-600 dark:text-blue-400">
                        {finding.owaspId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          finding.severity === 'Critical'
                            ? 'text-red-700 dark:text-red-400'
                            : finding.severity === 'High'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {finding.severity}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{finding.reportSource}</span>
                      <span aria-hidden="true">·</span>
                      <span>Reported {finding.reportedDate}</span>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {finding.reportTitle}
                    </h3>

                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {finding.summary}
                    </p>

                    <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Mitigation Plan:
                      </span>{' '}
                      {finding.mitigationPlan}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <span>System: {sysName}</span>
                      <span aria-hidden="true">·</span>
                      <span>Owner: {finding.owner}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">Due: {finding.dueDate}</span>
                    </div>
                  </div>

                  <div className="flex sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-3 shrink-0">
                    <div>{renderStatusLabel(finding.status)}</div>

                    {isAdmin && (
                      <select
                        aria-label={`Update workflow status for ${finding.id}`}
                        value={finding.status}
                        onChange={(e) =>
                          onUpdateReportStatus(finding.id, e.target.value as FindingStatus)
                        }
                        className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                      >
                        <option value="Open">Open</option>
                        <option value="In Remediation">In Remediation</option>
                        <option value="Verified">Verified</option>
                      </select>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Log Report Finding Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="log-report-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3
                id="log-report-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Log Post-Report Vulnerability Finding
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Report / Finding Title
                </label>
                <input
                  type="text"
                  required
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder="e.g. Q4 Pentest — Missing Rate Limit on Password Reset"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target System
                  </label>
                  <select
                    value={systemId}
                    onChange={(e) => setSystemId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {systems.map((sys) => (
                      <option key={sys.id} value={sys.id}>
                        {sys.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    OWASP 2025 Category
                  </label>
                  <select
                    value={owaspId}
                    onChange={(e) => setOwaspId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {latest2025Categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.id} — {cat.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Source
                  </label>
                  <select
                    value={reportSource}
                    onChange={(e) => setReportSource(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="External Pentest">External Pentest</option>
                    <option value="SCA / SBOM Scan">SCA / SBOM Scan</option>
                    <option value="SAST Pipeline">SAST Pipeline</option>
                    <option value="Cloud Security Audit">Cloud Security Audit</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Severity
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as FindingSeverity)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Vulnerability Summary
                </label>
                <textarea
                  rows={2}
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Describe the finding, affected endpoint, and exploit condition..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Mitigation Plan
                </label>
                <textarea
                  rows={2}
                  value={mitigationPlan}
                  onChange={(e) => setMitigationPlan(e.target.value)}
                  placeholder="Specify remediation steps and verification criteria..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Assigned Owner
                </label>
                <input
                  type="text"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  placeholder="e.g. Elena Vance (AppSec)"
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
                  Create Finding
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
