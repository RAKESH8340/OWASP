import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth } from '../firebase';
import { ApkAnalysisResult, ApkReportSummary } from '../types/owasp';

interface ApkAnalyzerViewProps {
  reports: ApkReportSummary[];
  onSaveApkReport: (result: ApkAnalysisResult) => Promise<void>;
  onDeleteApkReport: (reportId: string) => Promise<void>;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export const ApkAnalyzerView: React.FC<ApkAnalyzerViewProps> = ({
  reports,
  onSaveApkReport,
  onDeleteApkReport,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [authorizedOwner, setAuthorizedOwner] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<ApkAnalysisResult | null>(null);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedFile) {
      setError('Select an .apk archive or AndroidManifest.xml file first.');
      return;
    }
    if (!authorizedOwner) {
      setError('You must confirm ownership or explicit authorization before analyzing this APK.');
      return;
    }
    if (selectedFile.size > 22 * 1024 * 1024) {
      setError('Uploaded file exceeds the 22 MB static inspection limit.');
      return;
    }

    setAnalyzing(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setError('Authentication token missing. Sign in again.');
        return;
      }

      const buf = await selectedFile.arrayBuffer();
      const fileBase64 = arrayBufferToBase64(buf);

      const res = await fetch('/api/apk/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fileName: selectedFile.name,
          fileBase64,
          authorizedOwner: true,
        }),
      });

      const data = (await res.json()) as ApkAnalysisResult & { error?: string };
      if (!res.ok) {
        setError(data.error || 'Static APK inspection failed.');
        return;
      }

      setAnalysis(data);
      await onSaveApkReport(data);
    } catch {
      setError('Network error while analyzing APK archive.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload & Authorization Gate */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Static Android APK &amp; Manifest Analyzer (OWASP MASVS / MASTG)
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Static Inspection Only · Max 22 MB
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Upload an Android <code className="font-mono">.apk</code> package or <code className="font-mono">AndroidManifest.xml</code> you own or have written authorization to assess. Archives are inspected strictly in memory for manifest flags, permissions, exported components, network config, storage patterns, and third-party SDKs—unknown APKs are never executed.
        </p>

        <form onSubmit={handleAnalyze} className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
              <Upload className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{selectedFile ? selectedFile.name : 'Choose .apk or AndroidManifest.xml'}</span>
              <input
                type="file"
                accept=".apk,.xml"
                className="hidden"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              />
            </label>
            {selectedFile && (
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
              </span>
            )}
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={authorizedOwner}
              onChange={(e) => setAuthorizedOwner(e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
            <span>
              I confirm that I own this Android application or hold explicit authorization to perform static OWASP MASVS security analysis.
            </span>
          </label>

          {error && <div className="text-xs text-rose-600 dark:text-rose-400">{error}</div>}

          <button
            type="submit"
            disabled={analyzing || !selectedFile}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg transition-colors"
          >
            <ShieldCheck className="w-4 h-4" />
            {analyzing ? 'Inspecting Archive in Memory...' : 'Run Static MASVS Assessment'}
          </button>
        </form>
      </div>

      {/* Live Analysis Report */}
      {analysis && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Assessment Report · {analysis.packageName}
                </h3>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 break-all">
                  SHA-256: {analysis.sha256}
                </div>
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                v{analysis.versionName} · {analysis.totalArchiveEntries} entries
              </div>
            </div>

            {/* Manifest Security Flags */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Debuggable</div>
                <div className={`text-sm font-semibold mt-0.5 ${analysis.manifestFlags.debuggable ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {analysis.manifestFlags.debuggable ? 'Flagged True' : 'False / Not Flagged'}
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Allow Backup</div>
                <div className={`text-sm font-semibold mt-0.5 ${analysis.manifestFlags.allowBackup ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {analysis.manifestFlags.allowBackup ? 'Enabled' : 'Disabled'}
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Cleartext Traffic</div>
                <div className={`text-sm font-semibold mt-0.5 ${analysis.manifestFlags.usesCleartextTraffic ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {analysis.manifestFlags.usesCleartextTraffic ? 'Permitted' : 'Blocked'}
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Network Security Config</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                  {analysis.manifestFlags.hasNetworkSecurityConfig ? 'Present' : 'Default'}
                </div>
              </div>
            </div>

            {/* OWASP MASVS / MASTG Findings */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                OWASP MASVS &amp; MASTG Assessment
              </h4>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {analysis.masvsFindings.map((finding, idx) => (
                  <div key={idx} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 bg-white dark:bg-slate-900">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                        {finding.status === 'Pass' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                        <span>{finding.title}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
                        {finding.recommendation}
                      </p>
                    </div>
                    <div className="text-xs font-mono shrink-0 text-right pl-6 sm:pl-0">
                      <div className="text-blue-600 dark:text-blue-400">{finding.masvsId}</div>
                      <div className="text-slate-400">{finding.mastgRef} · {finding.severity}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Permissions, Exported Components, Storage & Secrets */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Permissions ({analysis.permissions.length} total · {analysis.dangerousPermissions.length} sensitive)
                </div>
                {analysis.permissions.length === 0 ? (
                  <div className="text-slate-500">No explicit Android permissions extracted.</div>
                ) : (
                  <ul className="space-y-1 max-h-40 overflow-y-auto font-mono text-[11px]">
                    {analysis.permissions.map((perm) => (
                      <li
                        key={perm}
                        className={
                          analysis.dangerousPermissions.includes(perm)
                            ? 'text-amber-700 dark:text-amber-400 font-semibold'
                            : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {perm}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Activities, Services &amp; Exported IPC ({analysis.exportedComponents.length})
                </div>
                {analysis.exportedComponents.length === 0 ? (
                  <div className="text-slate-500">No component names matched in manifest strings.</div>
                ) : (
                  <ul className="space-y-1 max-h-40 overflow-y-auto font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    {analysis.exportedComponents.map((comp) => (
                      <li key={comp} className="truncate">{comp}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Third-Party SDK &amp; Native Library Inventory
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  {analysis.thirdPartyLibraries.length > 0
                    ? analysis.thirdPartyLibraries.join(' · ')
                    : 'No recognized third-party SDK signatures detected.'}
                </div>
                {analysis.nativeLibraries.length > 0 && (
                  <div className="font-mono text-[11px] text-slate-500 pt-1">
                    Native libs: {analysis.nativeLibraries.slice(0, 6).join(', ')}
                  </div>
                )}
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Storage &amp; Secret Indicators
                </div>
                {analysis.secretIndicators.length === 0 && analysis.insecureStorageIndicators.length === 0 ? (
                  <div className="text-emerald-600 dark:text-emerald-400">
                    No hardcoded key patterns or insecure storage APIs matched.
                  </div>
                ) : (
                  <ul className="space-y-1 max-h-40 overflow-y-auto text-[11px]">
                    {analysis.secretIndicators.map((sec, i) => (
                      <li key={`sec-${i}`} className="text-rose-600 dark:text-rose-400 font-mono">
                        {sec.type} ({sec.location}): {sec.maskedSample}
                      </li>
                    ))}
                    {analysis.insecureStorageIndicators.map((ind, i) => (
                      <li key={`stor-${i}`} className="text-amber-700 dark:text-amber-400">
                        {ind}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Saved Private APK Report History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Saved Private APK Assessment History
          </h3>
        </div>
        {reports.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
            No APK assessment summaries stored yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                  <th className="py-3 px-4 font-medium">Package</th>
                  <th className="py-3 px-4 font-medium">Version</th>
                  <th className="py-3 px-4 font-medium">Permissions</th>
                  <th className="py-3 px-4 font-medium">Flags</th>
                  <th className="py-3 px-4 font-medium">MASVS Summary</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reports.map((rpt) => (
                  <tr key={rpt.id}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      <div>{rpt.packageName}</div>
                      <div className="font-mono text-[11px] text-slate-400">{rpt.fileName}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {rpt.versionName}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {rpt.permissionsCount} ({rpt.dangerousPermissionsCount} sensitive)
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      {rpt.debuggable ? 'Debuggable · ' : ''}
                      {rpt.allowBackup ? 'Backup · ' : ''}
                      {rpt.usesCleartextTraffic ? 'Cleartext' : 'TLS Strict'}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                      {rpt.masvsSummary}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteApkReport(rpt.id)}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label={`Delete ${rpt.packageName}`}
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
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
