import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  ClipboardCopy,
  KeyRound,
  Link2Off,
  Plus,
  QrCode,
  ShieldAlert,
  Smartphone,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth } from '../firebase';
import { MobileActivityLog, MobileDevice } from '../types/owasp';

interface MobileLabViewProps {
  uid: string;
  devices: MobileDevice[];
  logs: MobileActivityLog[];
  pairingStatusMessage: string | null;
  onRegisterDevice: (device: {
    deviceName: string;
    model: string;
    androidVersion: string;
    connectionMethod: 'browser_qr' | 'adb_bridge';
    permissionGranted: boolean;
  }) => Promise<MobileDevice | null>;
  onUpdateDeviceStatus: (
    deviceId: string,
    status: MobileDevice['status'],
    details: string
  ) => Promise<void>;
  onDeleteDevice: (deviceId: string) => Promise<void>;
  onLogActivity: (deviceId: string, action: string, details: string) => Promise<void>;
  onVerifyPairingToken: (token: string) => Promise<{ ok: boolean; message: string }>;
}

export const MobileLabView: React.FC<MobileLabViewProps> = ({
  devices,
  logs,
  pairingStatusMessage,
  onRegisterDevice,
  onUpdateDeviceStatus,
  onDeleteDevice,
  onLogActivity,
  onVerifyPairingToken,
}) => {
  const [deviceName, setDeviceName] = useState('');
  const [model, setModel] = useState('');
  const [androidVersion, setAndroidVersion] = useState('Android 15');
  const [connectionMethod, setConnectionMethod] = useState<'browser_qr' | 'adb_bridge'>('browser_qr');
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // QR Pairing state
  const [qrDeviceId, setQrDeviceId] = useState<string | null>(null);
  const [pairingToken, setPairingToken] = useState<string | null>(null);
  const [pairingExpiresAt, setPairingExpiresAt] = useState<number | null>(null);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [generatingQr, setGeneratingQr] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Manual token verification on mobile
  const [manualToken, setManualToken] = useState('');
  const [manualVerifyResult, setManualVerifyResult] = useState<string | null>(null);

  // User-permitted browser info
  const [browserTelemetry, setBrowserTelemetry] = useState<{
    platform: string;
    language: string;
    viewport: string;
    userAgent: string;
  } | null>(null);

  // Mobile companion test result submission
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [testAction, setTestAction] = useState('MASVS Mobile Test Result');
  const [testDetails, setTestDetails] = useState('');
  const [submittingLog, setSubmittingLog] = useState(false);

  const activeDevices = devices.filter((d) => d.status !== 'revoked');

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!deviceName.trim() || !model.trim()) {
      setFormError('Device name and model are required.');
      return;
    }
    if (!permissionGranted) {
      setFormError('Explicit user permission is required before storing Android device metadata.');
      return;
    }

    setRegistering(true);
    try {
      const created = await onRegisterDevice({
        deviceName: deviceName.trim(),
        model: model.trim(),
        androidVersion: androidVersion.trim(),
        connectionMethod,
        permissionGranted,
      });
      if (created) {
        setDeviceName('');
        setModel('');
        setPermissionGranted(false);
        setSelectedDeviceId(created.id);
        if (connectionMethod === 'browser_qr') {
          await handleGenerateQr(created);
        }
      }
    } finally {
      setRegistering(false);
    }
  };

  const handleGenerateQr = async (device: MobileDevice) => {
    setPairingError(null);
    setGeneratingQr(true);
    setCopiedUrl(false);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setPairingError('Authentication session expired. Sign in again.');
        return;
      }
      const res = await fetch('/api/mobile/pairing-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          deviceId: device.id,
          deviceName: device.deviceName,
        }),
      });
      const data = (await res.json()) as { token?: string; expiresAt?: number; error?: string };
      if (!res.ok || !data.token) {
        setPairingError(data.error || 'Could not generate pairing token.');
        return;
      }
      setQrDeviceId(device.id);
      setPairingToken(data.token);
      setPairingExpiresAt(data.expiresAt ?? null);
      await onLogActivity(device.id, 'QR Pairing Token Issued', `Short-lived HMAC token generated for ${device.deviceName}.`);
    } catch {
      setPairingError('Network error generating QR pairing token.');
    } finally {
      setGeneratingQr(false);
    }
  };

  const pairingUrl = pairingToken ? `${window.location.origin}/?pairToken=${encodeURIComponent(pairingToken)}` : '';

  const handleCopyPairingUrl = () => {
    if (!pairingUrl) return;
    navigator.clipboard.writeText(pairingUrl).then(() => {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }).catch(() => {});
  };

  const handleReadBrowserDeviceInfo = () => {
    setBrowserTelemetry({
      platform: navigator.platform || 'Android Browser',
      language: navigator.language || 'en-US',
      viewport: `${window.innerWidth} x ${window.innerHeight}`,
      userAgent: navigator.userAgent,
    });
  };

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualToken.trim()) return;
    const result = await onVerifyPairingToken(manualToken.trim());
    setManualVerifyResult(result.message);
    if (result.ok) {
      setManualToken('');
    }
  };

  const handleSubmitCompanionLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedDeviceId || devices[0]?.id;
    if (!targetId || !testDetails.trim()) return;
    setSubmittingLog(true);
    try {
      await onLogActivity(targetId, testAction, testDetails.trim().slice(0, 290));
      setTestDetails('');
    } finally {
      setSubmittingLog(false);
    }
  };

  const handleAuthorizedMobileFileLog = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = selectedDeviceId || devices[0]?.id;
    if (!file || !targetId) return;
    void onLogActivity(
      targetId,
      'Mobile Evidence Attached',
      `Authorized mobile artifact "${file.name}" (${Math.round(file.size / 1024)} KB) recorded for review.`
    );
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {pairingStatusMessage && (
        <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 rounded-xl p-4 flex items-center gap-3 text-sm text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{pairingStatusMessage}</span>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Registered Devices</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {devices.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {activeDevices.filter((d) => d.status === 'connected').length} actively connected
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Connection Modes</div>
          <div className="text-lg font-bold text-slate-900 dark:text-white mt-1">
            Browser QR &amp; Local ADB
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Signed 10-minute HMAC pairing tokens
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Activity Events Logged</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {logs.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Private per-researcher telemetry
          </div>
        </div>
      </div>

      {/* Registration + QR Code Pairing Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Register Android Test Device
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Enroll only authorized physical or emulator Android devices you own. Device model and OS version are recorded solely with explicit permission.
          </p>

          <form onSubmit={handleRegisterSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Device Label
              </label>
              <input
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="e.g. Lab Pixel 8 Pro"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Hardware Model
                </label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. Pixel 8 Pro / Galaxy S24"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Android Version
                </label>
                <select
                  value={androidVersion}
                  onChange={(e) => setAndroidVersion(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="Android 15">Android 15</option>
                  <option value="Android 14">Android 14</option>
                  <option value="Android 13">Android 13</option>
                  <option value="Android 12">Android 12</option>
                  <option value="Android 11">Android 11</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Connection Method
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConnectionMethod('browser_qr')}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                    connectionMethod === 'browser_qr'
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Method A: Browser QR Pairing
                </button>
                <button
                  type="button"
                  onClick={() => setConnectionMethod('adb_bridge')}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                    connectionMethod === 'adb_bridge'
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Method B: Local ADB Bridge
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={permissionGranted}
                onChange={(e) => setPermissionGranted(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                I grant explicit permission to store this device’s model, Android version, and test activity logs inside my private Sentinel OWASP account.
              </span>
            </label>

            {formError && (
              <div className="text-xs text-rose-600 dark:text-rose-400">{formError}</div>
            )}

            <button
              type="submit"
              disabled={registering}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {registering ? 'Registering Device...' : 'Register Device & Pair'}
            </button>
          </form>
        </div>

        {/* QR Pairing & Token Verification */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                QR-Code Device Pairing (Method A)
              </h2>
            </div>
            {pairingExpiresAt && (
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Expires {new Date(pairingExpiresAt).toLocaleTimeString()}
              </span>
            )}
          </div>

          {pairingError && (
            <div className="text-xs text-rose-600 dark:text-rose-400">{pairingError}</div>
          )}

          {pairingToken && qrDeviceId ? (
            <div className="flex flex-col sm:flex-row items-center gap-5 p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl">
              <div className="p-3 bg-white rounded-lg border border-slate-200 shrink-0">
                <QRCodeSVG value={pairingUrl} size={148} />
              </div>
              <div className="space-y-2.5 min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Scan from your Android browser
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Opening the URL on your Android phone verifies the HMAC-signed pairing token against your authenticated session and activates the responsive companion workspace.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPairingUrl}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ClipboardCopy className="w-3.5 h-3.5" />
                    {copiedUrl ? 'Copied Pairing URL' : 'Copy Pairing Link'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-5 bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-500 dark:text-slate-400">
              Register a device or click “Generate QR” on any registered device below to issue a short-lived signed pairing token.
            </div>
          )}

          {/* Verify pairing token directly if opened manually */}
          <form onSubmit={handleManualVerify} className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Verify Pairing Token (Manual / Same-Device Check)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Paste pairing token..."
                className="flex-1 px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap"
              >
                Verify Token
              </button>
            </div>
            {manualVerifyResult && (
              <div className="text-xs text-blue-600 dark:text-blue-400">{manualVerifyResult}</div>
            )}
          </form>
        </div>
      </div>

      {/* Registered Devices Dashboard */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Device Information &amp; Connection Dashboard
          </h2>
          <button
            type="button"
            onClick={handleReadBrowserDeviceInfo}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <KeyRound className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            Inspect Current Browser Telemetry (Permitted)
          </button>
        </div>

        {browserTelemetry && (
          <div className="px-6 py-3 bg-blue-50/60 dark:bg-blue-950/30 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 grid grid-cols-1 md:grid-cols-3 gap-2">
            <div><span className="font-semibold">Platform:</span> {browserTelemetry.platform}</div>
            <div><span className="font-semibold">Viewport:</span> {browserTelemetry.viewport} · {browserTelemetry.language}</div>
            <div className="truncate"><span className="font-semibold">UA:</span> {browserTelemetry.userAgent}</div>
          </div>
        )}

        {devices.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
            No Android devices registered yet. Use the registration panel above to enroll your first test device.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                  <th className="py-3 px-4 font-medium">Device</th>
                  <th className="py-3 px-4 font-medium">Model &amp; OS</th>
                  <th className="py-3 px-4 font-medium">Method</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Last Active</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {devices.map((dev) => (
                  <tr key={dev.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      {dev.deviceName}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {dev.permissionGranted
                        ? `${dev.model} · ${dev.androidVersion}`
                        : 'Metadata hidden (permission not granted)'}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">
                      {dev.connectionMethod === 'browser_qr' ? 'Browser QR' : 'Local ADB'}
                    </td>
                    <td className="py-3 px-4 font-medium">
                      <span
                        className={
                          dev.status === 'connected'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : dev.status === 'revoked'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }
                      >
                        {dev.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">
                      {dev.lastActiveAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {dev.status !== 'revoked' && (
                        <>
                          <button
                            type="button"
                            disabled={generatingQr}
                            onClick={() => handleGenerateQr(dev)}
                            className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                          >
                            Generate QR
                          </button>
                          {dev.status === 'connected' ? (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateDeviceStatus(
                                  dev.id,
                                  'disconnected',
                                  'Device session disconnected by user.'
                                )
                              }
                              className="text-amber-600 dark:text-amber-400 hover:underline font-medium"
                            >
                              Disconnect
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateDeviceStatus(
                                  dev.id,
                                  'connected',
                                  'Device marked connected by user.'
                                )
                              }
                              className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                            >
                              Connect
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDeviceStatus(
                                dev.id,
                                'revoked',
                                'Access permanently revoked by owner.'
                              )
                            }
                            className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400 hover:underline font-medium"
                          >
                            <Link2Off className="w-3 h-3" />
                            Revoke
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteDevice(dev.id)}
                        aria-label={`Delete ${dev.deviceName}`}
                        className="text-slate-400 hover:text-rose-600 align-middle"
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

      {/* Responsive Companion Actions + Local ADB Testing Method B */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Mobile Companion Result &amp; Artifact Logger
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Submit mobile security test notes or log authorized uploads directly from your Android browser.
          </p>
          <form onSubmit={handleSubmitCompanionLog} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Device
              </label>
              <select
                value={selectedDeviceId || devices[0]?.id || ''}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {devices.length === 0 ? (
                  <option value="">Register a device first</option>
                ) : (
                  devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.deviceName} ({d.model})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Test Category
              </label>
              <input
                type="text"
                value={testAction}
                onChange={(e) => setTestAction(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Observation / Test Result
              </label>
              <textarea
                rows={2}
                value={testDetails}
                onChange={(e) => setTestDetails(e.target.value)}
                placeholder="e.g. Verified biometric prompt fallback and WebView mixed-content rejection..."
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={submittingLog || devices.length === 0}
                className="px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
              >
                {submittingLog ? 'Saving...' : 'Submit Test Result'}
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="w-3.5 h-3.5" />
                Attach Authorized File Note
                <input
                  type="file"
                  className="hidden"
                  onChange={handleAuthorizedMobileFileLog}
                  disabled={devices.length === 0}
                />
              </label>
            </div>
          </form>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Local Android ADB Testing Bridge (Method B)
            </h2>
          </div>
          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Web browsers run inside a security sandbox and cannot directly inspect raw Android OS internals or USB debugging interfaces. Never expose ADB (port 5037 / 5555) to the public internet.
            </span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
            <p>
              To perform USB-authorized local debugging, run Android Platform Tools exclusively on your local workstation bound to <code className="font-mono text-blue-600 dark:text-blue-400">127.0.0.1</code>:
            </p>
            <pre className="p-3 bg-slate-950 text-slate-100 rounded-lg font-mono text-[11px] overflow-x-auto">
{`# 1. Enable USB Debugging & accept RSA fingerprint prompt on device
adb devices -l

# 2. Verify app package flags & backup settings locally
adb shell dumpsys package com.yourcompany.app | grep -E "flags|versionName"

# 3. Export authorized APK directly for Sentinel APK Analyzer
adb shell pm path com.yourcompany.app
adb pull /data/app/.../base.apk ./authorized-target.apk`}
            </pre>
          </div>
        </div>
      </div>

      {/* Device Activity Logs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Device Activity Logs
        </h2>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No mobile activity recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.slice(0, 20).map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">{log.action}</span>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="text-slate-600 dark:text-slate-300">{log.details}</span>
                </div>
                <span className="font-mono text-[11px] text-slate-400 shrink-0">
                  Device {log.deviceId.slice(-8)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
