import React, { useState } from 'react';
import { CheckCircle2, Lock, Plus, Target, Trash2, X } from 'lucide-react';
import { NextTarget, TargetStatus } from '../types/owasp';

interface TargetsViewProps {
  targets: NextTarget[];
  isAdmin: boolean;
  onAddTarget: (target: Omit<NextTarget, 'id'>) => void;
  onUpdateTarget: (id: string, patch: Partial<NextTarget>) => void;
  onDeleteTarget: (id: string) => void;
}

export const TargetsView: React.FC<TargetsViewProps> = ({
  targets,
  isAdmin,
  onAddTarget,
  onUpdateTarget,
  onDeleteTarget,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [editingTarget, setEditingTarget] = useState<NextTarget | null>(null);

  const [title, setTitle] = useState('');
  const [owaspRef, setOwaspRef] = useState('A01:2025');
  const [targetCycle, setTargetCycle] = useState('2025 Cycle');
  const [targetScore, setTargetScore] = useState(95);
  const [currentScore, setCurrentScore] = useState(50);
  const [dueDate, setDueDate] = useState('2027-03-31');
  const [owner, setOwner] = useState('');
  const [status, setStatus] = useState<TargetStatus>('Planned');
  const [description, setDescription] = useState('');

  const openCreate = () => {
    setEditingTarget(null);
    setTitle('');
    setOwaspRef('A01:2025');
    setTargetCycle('2025 Cycle');
    setTargetScore(95);
    setCurrentScore(50);
    setDueDate('2027-03-31');
    setOwner('');
    setStatus('Planned');
    setDescription('');
    setShowModal(true);
  };

  const openEdit = (tgt: NextTarget) => {
    setEditingTarget(tgt);
    setTitle(tgt.title);
    setOwaspRef(tgt.owaspRef);
    setTargetCycle(tgt.targetCycle);
    setTargetScore(tgt.targetScore);
    setCurrentScore(tgt.currentScore);
    setDueDate(tgt.dueDate);
    setOwner(tgt.owner);
    setStatus(tgt.status);
    setDescription(tgt.description);
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !title.trim() || !description.trim()) return;

    const payload = {
      title: title.trim(),
      owaspRef: owaspRef.trim(),
      targetCycle: targetCycle.trim(),
      targetScore: Number(targetScore),
      currentScore: Number(currentScore),
      dueDate,
      owner: owner.trim() || 'AppSec Architecture',
      status,
      description: description.trim(),
    };

    if (editingTarget) {
      onUpdateTarget(editingTarget.id, payload);
    } else {
      onAddTarget(payload);
    }
    setShowModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>Next Target Compliance Milestones</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track upcoming remediation objectives and OWASP Top 10:2029 cycle readiness goals.
          </p>
        </div>

        {isAdmin ? (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Set Next Target
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Read-Only · Admin required to modify targets</span>
          </div>
        )}
      </div>

      {/* Targets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {targets.map((tgt) => {
          const ratio = Math.min(
            100,
            Math.round((tgt.currentScore / Math.max(1, tgt.targetScore)) * 100)
          );
          return (
            <div
              key={tgt.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3 text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    {tgt.id} · {tgt.owaspRef} · {tgt.targetCycle}
                  </span>
                  <span
                    className={`font-semibold ${
                      tgt.status === 'Achieved'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : tgt.status === 'In Progress'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tgt.status}
                  </span>
                </div>

                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {tgt.title}
                </h3>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tgt.description}
                </p>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
                    <span className="text-slate-500 dark:text-slate-400">
                      Current Progress: {tgt.currentScore}%
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Target: {tgt.targetScore}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        tgt.status === 'Achieved'
                          ? 'bg-emerald-600'
                          : 'bg-blue-600 dark:bg-blue-500'
                      }`}
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Owner: {tgt.owner} · Due <span className="font-mono">{tgt.dueDate}</span>
                  </span>

                  {isAdmin && (
                    <div className="flex items-center gap-2">
                      {tgt.status !== 'Achieved' && (
                        <button
                          onClick={() =>
                            onUpdateTarget(tgt.id, {
                              status: 'Achieved',
                              currentScore: tgt.targetScore,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-md"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Mark Achieved
                        </button>
                      )}
                      <button
                        onClick={() => openEdit(tgt)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => onDeleteTarget(tgt.id)}
                        aria-label={`Delete target ${tgt.title}`}
                        className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Admin Create/Edit Target Modal */}
      {showModal && isAdmin && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="target-modal-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3
                id="target-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                {editingTarget ? 'Modify Next Target' : 'Create Next Target Milestone'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Zero Critical A03:2025 Supply Chain Gaps"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    OWASP Reference
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={32}
                    value={owaspRef}
                    onChange={(e) => setOwaspRef(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Cycle Window
                  </label>
                  <select
                    value={targetCycle}
                    onChange={(e) => setTargetCycle(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="2025 Cycle">2025 Cycle</option>
                    <option value="2029 Cycle">2029 Cycle</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Current (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={currentScore}
                    onChange={(e) => setCurrentScore(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Goal (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={targetScore}
                    onChange={(e) => setTargetScore(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TargetStatus)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Planned">Planned</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Achieved">Achieved</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Owner
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    placeholder="e.g. Elena Vance"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Description
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={600}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  {editingTarget ? 'Save Changes' : 'Create Target'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
