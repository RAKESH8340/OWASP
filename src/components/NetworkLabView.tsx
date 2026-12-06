import React, { useState } from 'react';
import {
  FileJson,
  GlobeLock,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  CaptureParseResult,
  NetworkEvidenceSummary,
  NetworkInspectionResult,
  VerifiedAsset,
} from '../types/owasp';

interface NetworkLabViewProps {
  isAdmin: boolean;
  verifiedAssets: VerifiedAsset[];
  evidenceList: NetworkEvidenceSummary[];
  onAddVerifiedAsset: (asset: Omit<VerifiedAsset, 'id'>) => Promise<void>;
  onDeleteVerifiedAsset: (id: string) => Promise<void>;
  onSaveNetworkEvidence: (item: Omit<NetworkEvidenceSummary, 'id' | 'ownerId'>) => Promise<void>;
  onDeleteNetworkEvidence: (id: string) => Promise<void>;
}

export const NetworkLabView: React.FC<NetworkLabViewProps> = ({
  isAdmin,
  verifiedAssets,
  evidenceList,
  onAddVerifiedAsset,
  onDeleteVerifiedAsset,
  onSaveNetworkEvidence,
  onDeleteNetworkEvidence,
}) => {
  // Admin-managed verified asset scope form
  const [newHostname, setNewHostname] = useState('');
  const [newEnvironment, setNewEnvironment] = useState<'Production' | 'Staging' | 'Sandbox'>('Staging');
  const [newOwner, setNewOwner] = useState('');
  const [addingAsset, setAddingAsset] = useState(false);

  // Live header / TLS inspection state
  const [selectedAssetHost, setSelectedAssetHost] = useState('');
  const [endpointPath, setEndpointPath] = useState('/');
  const [authorizedScope, setAuthorizedScope] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspectionResult, setInspectionResult] = useState<NetworkInspectionResult | null>(null);

  // HAR / Burp Capture analysis state
  const [captureFormat, setCaptureFormat] = useState<'har' | 'burp'>('har');
  const [captureAuthorized, setCaptureAuthorized] = useState(false);
  const [captureLoading, setCaptureLoading] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [captureResult, setCaptureResult] = useState<CaptureParseResult | null>(null);

  const activeHostname = selectedAssetHost || verifiedAssets[0]?.hostname || '';

  const handleCreateVerifiedAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newHostname.trim()) return;
    const cleanedHost = newHostname
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0];
    setAddingAsset(true);
    try {
      await onAddVerifiedAsset({
        hostname: cleanedHost,
        environment: newEnvironment,
        owner: newOwner.trim() || 'AppSec Engineering',
        authorizedBy: 'Sentinel Admin',
      });
      setSelectedAssetHost(cleanedHost);
      setNewHostname('');
      setNewOwner('');
    } finally {
      setAddingAsset(false);
    }
  };

  const handleRunInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setInspectError(null);
    if (!activeHostname) {
      setInspectError('An Admin must first register at least one verified domain hostname in scope.');
      return;
    }
    if (!authorizedScope) {
      setInspectError('Confirm explicit written authorization for the selected verified target.');
      return;
    }

    const normalizedPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
    const targetUrl = `https://${activeHostname}${normalizedPath}`;

    setInspecting(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setInspectError('Sign in again to obtain a valid session token.');
        return;
      }

      const res = await fetch('/api/network/inspect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ targetUrl, authorized: true }),
      });

      const data = (await res.json()) as NetworkInspectionResult & { error?: string };
      if (!res.ok) {
        setInspectError(data.error || 'TLS & Header inspection failed.');
        return;
      }

      setInspectionResult(data);

      const missingHeaderCount = Object.entries(data.headers).filter(
        ([k, v]) =>
          ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'x-frame-options'].includes(k) &&
          !v
      ).length;
      const weakCookieCount = data.cookieAudit.filter((c) => !c.httpOnly || !c.secure).length;

      await onSaveNetworkEvidence({
        kind: 'tls_header',
        targetHost: data.hostname,
        statusCode: data.statusCode,
        tlsProtocol: data.tlsInfo?.protocol || 'Unknown',
        issueCount: missingHeaderCount + weakCookieCount,
        summary: `HTTP ${data.statusCode} · ${data.tlsInfo?.protocol || 'No TLS'} · ${missingHeaderCount} missing core headers, ${weakCookieCount} cookie flags`,
      });
    } catch {
      setInspectError('Unable to reach network inspection backend.');
    } finally {
      setInspecting(false);
    }
  };

  const handleUploadCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCaptureError(null);

    if (!captureAuthorized) {
      setCaptureError('Confirm explicit authorization before importing HAR or Burp Suite captures.');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setCaptureError('Capture file exceeds 10 MB limit.');
      e.target.value = '';
      return;
    }

    setCaptureLoading(true);
    try {
      const content = await file.text();
      const detectedFormat: 'har' | 'burp' =
        file.name.toLowerCase().endsWith('.xml') || content.trimStart().startsWith('<')
          ? 'burp'
          : captureFormat;

      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setCaptureError('Session expired. Sign in again.');
        return;
      }

      const res = await fetch('/api/network/parse-capture', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          format: detectedFormat,
          content,
          authorized: true,
        }),
      });

      const data = (await res.json()) as CaptureParseResult & { error?: string };
      if (!res.ok) {
        setCaptureError(data.error || 'Could not parse capture file.');
        return;
      }

      setCaptureResult(data);
      const firstHost = (() => {
        try {
          return new URL(data.endpoints[0]?.url || '').hostname || file.name;
        } catch {
          return file.name;
        }
      })();

      await onSaveNetworkEvidence({
        kind: detectedFormat === 'burp' ? 'burp_import' : 'har_capture',
        targetHost: firstHost,
        statusCode: 200,
        tlsProtocol: detectedFormat.toUpperCase(),
        issueCount: data.issueCount,
        summary: `${data.totalRequests} requests parsed · ${data.cleartextCount} cleartext HTTP · ${data.issueCount} session/transport flags`,
      });
    } catch {
      setCaptureError('Failed to parse capture file.');
    } finally {
      setCaptureLoading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Verified Assets Scope Governance */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Approved Testing Scope (Verified Assets)
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            SSRF Guard Active · Raw IP &amp; Internal Host Scanning Blocked
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300">
          Live TLS and HTTP header inspection is strictly restricted to verified public domain assets approved by an administrator. Private CIDRs, loopback addresses, metadata services, and raw IP literals are automatically blocked.
        </p>

        {isAdmin && (
          <form onSubmit={handleCreateVerifiedAsset} className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
            <input
              type="text"
              value={newHostname}
              onChange={(e) => setNewHostname(e.target.value)}
              placeholder="Verified domain (e.g. owasp.org)"
              className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <select
              value={newEnvironment}
              onChange={(e) => setNewEnvironment(e.target.value as 'Production' | 'Staging' | 'Sandbox')}
              className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="Staging">Staging</option>
              <option value="Sandbox">Sandbox</option>
              <option value="Production">Production</option>
            </select>
            <input
              type="text"
              value={newOwner}
              onChange={(e) => setNewOwner(e.target.value)}
              placeholder="Asset Owner Team"
              className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <button
              type="submit"
              disabled={addingAsset || !newHostname.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Verified Domain
            </button>
          </form>
        )}

        {verifiedAssets.length === 0 ? (
          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-500">
            No verified domains registered in scope yet. {isAdmin ? 'Add an authorized domain above to enable live TLS/header checks.' : 'Contact an Administrator to authorize a target domain.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {verifiedAssets.map((asset) => (
              <div
                key={asset.id}
                className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-slate-900 dark:text-white truncate">
                    {asset.hostname}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {asset.environment} · {asset.owner}
                  </div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onDeleteVerifiedAsset(asset.id)}
                    className="text-slate-400 hover:text-rose-600 shrink-0"
                    aria-label={`Remove ${asset.hostname}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live TLS & Security Header Inspector + HAR/Burp Capture Importer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <GlobeLock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              TLS Certificate, Header &amp; Cookie Inspector
            </h2>
          </div>

          <form onSubmit={handleRunInspection} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Verified Target Hostname
                </label>
                <select
                  value={activeHostname}
                  onChange={(e) => setSelectedAssetHost(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {verifiedAssets.length === 0 ? (
                    <option value="">No verified assets available</option>
                  ) : (
                    verifiedAssets.map((a) => (
                      <option key={a.id} value={a.hostname}>
                        https://{a.hostname}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  API Path
                </label>
                <input
                  type="text"
                  value={endpointPath}
                  onChange={(e) => setEndpointPath(e.target.value)}
                  placeholder="/api/v1/health"
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={authorizedScope}
                onChange={(e) => setAuthorizedScope(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                I attest explicit authorization to inspect TLS configuration, response headers, and cookie flags for this verified scope asset.
              </span>
            </label>

            {inspectError && (
              <div className="text-xs text-rose-600 dark:text-rose-400">{inspectError}</div>
            )}

            <button
              type="submit"
              disabled={inspecting || verifiedAssets.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {inspecting ? 'Inspecting TLS & Headers...' : 'Inspect Authorized Endpoint'}
            </button>
          </form>

          {inspectionResult && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
              <div className="flex items-center justify-between font-mono">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {inspectionResult.targetUrl}
                </span>
                <span className="text-blue-600 dark:text-blue-400">
                  HTTP {inspectionResult.statusCode}
                </span>
              </div>

              {inspectionResult.tlsInfo && (
                <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    TLS Handshake ({inspectionResult.tlsInfo.protocol})
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                    Cipher: {inspectionResult.tlsInfo.cipher} · Trusted CA: {inspectionResult.tlsInfo.authorized ? 'Yes' : 'No'}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">
                    Subject: {inspectionResult.tlsInfo.subjectCN} · Issuer: {inspectionResult.tlsInfo.issuerCN} · Valid To: {inspectionResult.tlsInfo.validTo}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">Security Header Audit</div>
                <div className="grid grid-cols-1 gap-1 font-mono text-[11px]">
                  {Object.entries(inspectionResult.headers).map(([key, val]) => (
                    <div key={key} className="flex items-start justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/80">
                      <span className="text-slate-500 dark:text-slate-400">{key}</span>
                      <span className={val ? 'text-emerald-600 dark:text-emerald-400 text-right break-all' : 'text-amber-600 dark:text-amber-400'}>
                        {val || 'Missing'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {inspectionResult.cookieAudit.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-white">Session Cookie Flags</div>
                  {inspectionResult.cookieAudit.map((c, idx) => (
                    <div key={idx} className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {c.name}: HttpOnly={String(c.httpOnly)} · Secure={String(c.secure)} · SameSite={c.sameSite}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* HAR & Burp Suite Data Import */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileJson className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              HAR &amp; Burp Suite Capture Analyzer
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Import user-provided <code className="font-mono">.har</code> HTTP archive captures or Burp Suite XML item exports to map mobile API endpoints, flag cleartext transport, and detect exposed query tokens or weak session cookies.
          </p>

          <div className="space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCaptureFormat('har')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                  captureFormat === 'har'
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                HAR Capture (.har / .json)
              </button>
              <button
                type="button"
                onClick={() => setCaptureFormat('burp')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                  captureFormat === 'burp'
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Burp Suite XML Export (.xml)
              </button>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={captureAuthorized}
                onChange={(e) => setCaptureAuthorized(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                I confirm this HTTP capture belongs to an authorized test environment and sensitive passwords/tokens have been scrubbed where required.
              </span>
            </label>

            {captureError && (
              <div className="text-xs text-rose-600 dark:text-rose-400">{captureError}</div>
            )}

            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg cursor-pointer hover:opacity-90">
              <Upload className="w-3.5 h-3.5" />
              <span>{captureLoading ? 'Parsing Capture...' : 'Upload HAR or Burp XML'}</span>
              <input
                type="file"
                accept=".har,.json,.xml"
                className="hidden"
                onChange={handleUploadCapture}
                disabled={captureLoading}
              />
            </label>
          </div>

          {captureResult && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {captureResult.format.toUpperCase()} Inventory · {captureResult.totalRequests} requests
                </span>
                <span className="text-amber-600 dark:text-amber-400">
                  {captureResult.cleartextCount} HTTP · {captureResult.issueCount} findings
                </span>
              </div>
              <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                {captureResult.endpoints.slice(0, 30).map((ep, i) => (
                  <div key={i} className="p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {ep.method} {ep.url}
                      </span>
                      <span className="text-slate-500 shrink-0">{ep.status}</span>
                    </div>
                    {ep.issues.length > 0 && (
                      <div className="text-rose-600 dark:text-rose-400 text-[11px]">
                        {ep.issues.join(' · ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Private Network Evidence Storage */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Private Network Evidence Repository
          </h3>
        </div>
        {evidenceList.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
            No network inspection evidence stored yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Target Host / Artifact</th>
                  <th className="py-3 px-4 font-medium">Protocol</th>
                  <th className="py-3 px-4 font-medium">Issues</th>
                  <th className="py-3 px-4 font-medium">Summary</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {evidenceList.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-3 px-4 font-mono text-blue-600 dark:text-blue-400">
                      {ev.kind}
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-slate-900 dark:text-white">
                      {ev.targetHost}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {ev.tlsProtocol}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      {ev.issueCount}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {ev.summary}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteNetworkEvidence(ev.id)}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label={`Delete evidence for ${ev.targetHost}`}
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
