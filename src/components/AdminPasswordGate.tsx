import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { AdminPasswordStatus } from '../types/owasp';

interface AdminPasswordGateProps {
  status: AdminPasswordStatus;
  onClaimFirstRunPassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  onVerifyPassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  compact?: boolean;
}

export const AdminPasswordGate: React.FC<AdminPasswordGateProps> = ({
  status,
  onClaimFirstRunPassword,
  onVerifyPassword,
  compact = false,
}) => {
  const isFirstRunSetup = !status.envConfigured && !status.hasClaimedPassword;

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isFirstRunSetup) {
      if (password.length < 8) {
        setError('Choose an Admin password of at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await onClaimFirstRunPassword(password);
        if (!res.ok) {
          setError(res.error || 'Could not save Admin password.');
        } else {
          setPassword('');
          setConfirmPassword('');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setError('Enter your Admin password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onVerifyPassword(password);
      if (!res.ok) {
        setError(res.error || 'Incorrect Admin password.');
      } else {
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl ${
        compact ? 'p-5' : 'p-6 sm:p-8 max-w-lg mx-auto'
      } space-y-4`}
    >
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
          {isFirstRunSetup ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {isFirstRunSetup
              ? 'First-Run Admin Password Setup'
              : 'Admin Password Required to Control Admin Panel'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            {isFirstRunSetup
              ? 'Set your initial Admin password to protect the Admin Panel, user details management, and database controls. Your password is hashed on the server and stored in the database.'
              : 'Enter the Admin password to unlock editing for OWASP compliance matrices, targets, reports, verified assets, user details, and database storage.'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            {isFirstRunSetup ? 'Create Admin Password (min 8 characters)' : 'Admin Password'}
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={isFirstRunSetup ? 'new-password' : 'current-password'}
            placeholder="••••••••••••"
            className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>

        {isFirstRunSetup && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Confirm Admin Password
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="••••••••••••"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>
        )}

        {error && <div className="text-xs text-rose-600 dark:text-rose-400">{error}</div>}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
        >
          <ShieldCheck className="w-4 h-4" />
          {submitting
            ? 'Verifying...'
            : isFirstRunSetup
            ? 'Set Admin Password & Unlock Panel'
            : 'Unlock Admin Panel'}
        </button>
      </form>
    </div>
  );
};
