import React, { useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  Download,
  FileCheck2,
  Lock,
  Server,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { SecurityAuditLog, UserProfile } from '../types/owasp';

interface GovernanceCloudViewProps {
  userProfile: UserProfile;
  auditLogs: SecurityAuditLog[];
  onExportAccountData: () => void;
  onDeleteAccountAndData: () => Promise<{ ok: boolean; error?: string }>;
}

export const GovernanceCloudView: React.FC<GovernanceCloudViewProps> = ({
  userProfile,
  auditLogs,
  onExportAccountData,
  onDeleteAccountAndData,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleConfirmDelete = async () => {
    if (confirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeleteError(null);
    setDeleting(true);
    try {
      const res = await onDeleteAccountAndData();
      if (!res.ok) {
        setDeleteError(res.error || 'Could not delete account. Try signing out and back in first.');
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Privacy, Data Export & Account Deletion (Module 7) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Account Data Export &amp; Privacy Controls
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Download a portable JSON archive containing your researcher profile, registered Android devices, mobile activity logs, private APK assessment summaries, network evidence, and security audit trail.
          </p>
          <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-1">
            <div><span className="font-semibold">Account:</span> {userProfile.displayName} ({userProfile.email})</div>
            <div><span className="font-semibold">Role:</span> {userProfile.role === 'admin' ? 'Administrator' : 'Researcher / Reviewer'}</div>
            <div><span className="font-semibold">Private Evidence Isolation:</span> Strictly scoped to UID {userProfile.uid.slice(0, 10)}...</div>
          </div>
          <button
            type="button"
            onClick={onExportAccountData}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export My Data (JSON)
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Account &amp; Private Evidence Deletion
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Permanently erase your user profile, registered mobile devices, mobile logs, APK reports, network evidence, and personal audit records from Sentinel OWASP.
          </p>

          {!confirmOpen ? (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Request Account Deletion
            </button>
          ) : (
            <div className="p-4 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl space-y-3">
              <div className="text-xs font-medium text-rose-900 dark:text-rose-200">
                Type <span className="font-mono font-bold">DELETE</span> to permanently erase your account and private evidence.
              </div>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="Type DELETE"
                className="w-full px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-rose-300 dark:border-rose-800 rounded-lg"
              />
              {deleteError && (
                <div className="text-xs text-rose-700 dark:text-rose-300">{deleteError}</div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deleting || confirmText.trim().toUpperCase() !== 'DELETE'}
                  onClick={handleConfirmDelete}
                  className="px-3.5 py-1.5 text-xs font-medium bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg"
                >
                  {deleting ? 'Deleting Account...' : 'Permanently Delete Account'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmOpen(false);
                    setConfirmText('');
                    setDeleteError(null);
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Production Cloud Deployment & Architecture Matrix (Module 5) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Public Cloud Deployment &amp; Hardening Checklist
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Reference Guide: DEPLOYMENT.md
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
              <Server className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Cloud Stack Architecture
            </div>
            <ul className="space-y-1 text-slate-600 dark:text-slate-300 leading-relaxed">
              <li>• Frontend SPA: Vercel Edge / Cloud CDN</li>
              <li>• Backend API: Node.js Express (`server.ts`) or Supabase Edge Functions</li>
              <li>• Database &amp; Auth: Firebase Firestore Rules or Supabase PostgreSQL + RLS</li>
              <li>• Artifact Handling: Private memory/bucket inspection only</li>
            </ul>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
              <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Active API &amp; SSRF Safeguards
            </div>
            <ul className="space-y-1 text-slate-600 dark:text-slate-300 leading-relaxed">
              <li>• `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`</li>
              <li>• Origin-validated CORS allowlist (`ALLOWED_ORIGINS`)</li>
              <li>• Per-UID sliding-window rate limits &amp; concurrency caps</li>
              <li>• DNS-pinning SSRF blocker rejecting private/loopback/IP literals</li>
            </ul>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Production Env Variables
            </div>
            <ul className="space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
              <li>APP_URL=https://sentinel.example.com</li>
              <li>PAIRING_SECRET=&lt;32-byte-random-hex&gt;</li>
              <li>ALLOWED_ORIGINS=https://sentinel.example.com</li>
              <li>NODE_ENV=production</li>
            </ul>
          </div>
        </div>

        <div className="p-4 bg-slate-950 text-slate-100 rounded-xl font-mono text-[11px] overflow-x-auto space-y-1">
          <div className="text-slate-400"># Custom Domain DNS &amp; Production Smoke Check</div>
          <div>A     @        -&gt; 76.76.21.21        (Vercel Frontend / Apex TLS)</div>
          <div>CNAME api      -&gt; your-api.run.app   (Node.js Express / Edge API)</div>
          <div>TXT   _dmarc   -&gt; v=DMARC1; p=reject; rua=mailto:security@example.com</div>
          <div className="pt-2 text-emerald-400">$ npm run build &amp;&amp; NODE_ENV=production npm start</div>
          <div className="text-emerald-400">$ curl -fsS https://sentinel.example.com/api/health</div>
        </div>
      </div>

      {/* Security Audit Logs (Module 7) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Security Audit Logs
          </h3>
        </div>
        {auditLogs.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
            No security audit events recorded yet. Actions such as device pairing, APK inspection, scope updates, and network checks are logged automatically.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                  <th className="py-3 px-4 font-medium">Actor</th>
                  <th className="py-3 px-4 font-medium">Action</th>
                  <th className="py-3 px-4 font-medium">Resource</th>
                  <th className="py-3 px-4 font-medium">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.slice(0, 30).map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {log.actorEmail}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      {log.action}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">
                      {log.resource}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <span
                        className={
                          log.outcome === 'allowed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {log.outcome.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
