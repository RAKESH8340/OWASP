import React, { useState } from 'react';
import {
  Check,
  Database,
  Download,
  Edit3,
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { BOOTSTRAP_ADMIN_EMAIL } from '../data/owaspData';
import {
  AdminPasswordStatus,
  DatabaseSummaryStats,
  ManagedUserRecord,
  UserProfile,
  UserRole,
} from '../types/owasp';
import { AdminPasswordGate } from './AdminPasswordGate';

interface UsersAdminViewProps {
  currentUser: UserProfile;
  usersList: UserProfile[];
  managedUsers: ManagedUserRecord[];
  adminStatus: AdminPasswordStatus;
  dbStats: DatabaseSummaryStats | null;
  seeding: boolean;
  syncingDb: boolean;
  onClaimFirstRunPassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  onVerifyPassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  onChangeAdminPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onLockAdminPanel: () => void;
  onChangeUserRole: (uid: string, nextRole: UserRole) => Promise<void>;
  onUpdateWorkspaceUserDetails: (
    uid: string,
    patch: { displayName: string; department: string; jobTitle: string; role: UserRole }
  ) => Promise<void>;
  onSaveManagedUser: (
    payload: Omit<ManagedUserRecord, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteManagedUser: (id: string) => Promise<void>;
  onSeedBaselineToFirestore: () => Promise<void>;
  onSyncAllToDatabase: () => Promise<void>;
  onExportServerDatabase: () => Promise<void>;
}

export const UsersAdminView: React.FC<UsersAdminViewProps> = ({
  currentUser,
  usersList,
  managedUsers,
  adminStatus,
  dbStats,
  seeding,
  syncingDb,
  onClaimFirstRunPassword,
  onVerifyPassword,
  onChangeAdminPassword,
  onLockAdminPanel,
  onChangeUserRole,
  onUpdateWorkspaceUserDetails,
  onSaveManagedUser,
  onDeleteManagedUser,
  onSeedBaselineToFirestore,
  onSyncAllToDatabase,
  onExportServerDatabase,
}) => {
  // Inline editor for Firestore Workspace Users
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editWsName, setEditWsName] = useState('');
  const [editWsDept, setEditWsDept] = useState('');
  const [editWsJob, setEditWsJob] = useState('');
  const [editWsRole, setEditWsRole] = useState<UserRole>('user');
  const [savingWsUser, setSavingWsUser] = useState(false);

  // Add / Edit form for SQLite User Details Database
  const [editingManagedId, setEditingManagedId] = useState<string | null>(null);
  const [mName, setMName] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mDept, setMDept] = useState('Application Security');
  const [mJob, setMJob] = useState('Security Analyst');
  const [mRole, setMRole] = useState<UserRole>('user');
  const [mPhone, setMPhone] = useState('');
  const [mStatus, setMStatus] = useState<'Active' | 'Suspended' | 'Pending'>('Active');
  const [mNotes, setMNotes] = useState('');
  const [mError, setMError] = useState<string | null>(null);
  const [savingManaged, setSavingManaged] = useState(false);

  // Rotate Admin Password state
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmNewPass, setConfirmNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [updatingPass, setUpdatingPass] = useState(false);

  if (!adminStatus.unlocked) {
    return (
      <div className="py-6">
        <AdminPasswordGate
          status={adminStatus}
          onClaimFirstRunPassword={onClaimFirstRunPassword}
          onVerifyPassword={onVerifyPassword}
        />
      </div>
    );
  }

  const startEditWorkspaceUser = (u: UserProfile) => {
    setEditingUid(u.uid);
    setEditWsName(u.displayName);
    setEditWsDept(u.department);
    setEditWsJob(u.jobTitle);
    setEditWsRole(u.role);
  };

  const handleSaveWorkspaceUser = async (u: UserProfile) => {
    if (!editWsName.trim() || !editWsDept.trim() || !editWsJob.trim()) return;
    setSavingWsUser(true);
    try {
      await onUpdateWorkspaceUserDetails(u.uid, {
        displayName: editWsName.trim(),
        department: editWsDept.trim(),
        jobTitle: editWsJob.trim(),
        role: editWsRole,
      });
      setEditingUid(null);
    } finally {
      setSavingWsUser(false);
    }
  };

  const startEditManagedUser = (u: ManagedUserRecord) => {
    setEditingManagedId(u.id);
    setMName(u.displayName);
    setMEmail(u.email);
    setMDept(u.department);
    setMJob(u.jobTitle);
    setMRole(u.role);
    setMPhone(u.phone);
    setMStatus(u.status);
    setMNotes(u.notes);
    setMError(null);
  };

  const resetManagedForm = () => {
    setEditingManagedId(null);
    setMName('');
    setMEmail('');
    setMDept('Application Security');
    setMJob('Security Analyst');
    setMRole('user');
    setMPhone('');
    setMStatus('Active');
    setMNotes('');
    setMError(null);
  };

  const handleSubmitManagedUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMError(null);
    setSavingManaged(true);
    try {
      const res = await onSaveManagedUser(
        {
          displayName: mName.trim(),
          email: mEmail.trim(),
          department: mDept.trim(),
          jobTitle: mJob.trim(),
          role: mRole,
          phone: mPhone.trim(),
          status: mStatus,
          notes: mNotes.trim(),
        },
        editingManagedId || undefined
      );
      if (!res.ok) {
        setMError(res.error || 'Could not save user record to database.');
      } else {
        resetManagedForm();
      }
    } finally {
      setSavingManaged(false);
    }
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    if (newPass.length < 8) {
      setPassMsg({ ok: false, text: 'New Admin password must be at least 8 characters.' });
      return;
    }
    if (newPass !== confirmNewPass) {
      setPassMsg({ ok: false, text: 'New password confirmation does not match.' });
      return;
    }
    setUpdatingPass(true);
    try {
      const res = await onChangeAdminPassword(curPass, newPass);
      if (res.ok) {
        setPassMsg({ ok: true, text: 'Admin password updated in server database.' });
        setCurPass('');
        setNewPass('');
        setConfirmNewPass('');
      } else {
        setPassMsg({ ok: false, text: res.error || 'Could not update Admin password.' });
      }
    } finally {
      setUpdatingPass(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Database Storage & Admin Security Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Persistent Database &amp; Cloud Sync</span>
            </h2>
            <button
              type="button"
              onClick={onLockAdminPanel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Lock className="w-3.5 h-3.5" />
              Lock Admin Panel
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Data persists across two synchronized stores: <strong>Cloud Firestore</strong> for live collaborative OWASP compliance &amp; lab records, and the <strong>Server SQLite Database</strong> (<code className="font-mono">{dbStats?.databasePath || 'data/sentinel.db'}</code>) for user directory records, compliance snapshots, and hashed Admin credentials.
          </p>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-slate-500 dark:text-slate-400">DB User Records</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {dbStats?.managedUsersCount ?? managedUsers.length}
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-slate-500 dark:text-slate-400">DB Snapshots</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {dbStats?.complianceSnapshotsCount ?? 0}
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-slate-500 dark:text-slate-400">Workspace Accounts</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {usersList.length}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onSyncAllToDatabase}
              disabled={syncingDb}
              className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              {syncingDb ? 'Saving to SQLite DB...' : 'Save Snapshot to Server Database'}
            </button>
            <button
              type="button"
              onClick={onSeedBaselineToFirestore}
              disabled={seeding}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              {seeding ? 'Syncing Firestore...' : 'Sync Baseline to Firestore'}
            </button>
            <button
              type="button"
              onClick={onExportServerDatabase}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export DB Backup (JSON)
            </button>
          </div>
        </div>

        {/* Admin Password Rotation Card */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Admin Password Security
            </h2>
          </div>

          {adminStatus.envConfigured ? (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Your Admin password is actively enforced via the server environment secret (<code className="font-mono">ADMIN_PASSWORD</code>). Update it in your environment secrets configuration to rotate it.
            </p>
          ) : (
            <form onSubmit={handlePasswordChangeSubmit} className="space-y-2.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Rotate the server-hashed Admin password stored in the database.
              </p>
              <input
                type="password"
                value={curPass}
                onChange={(e) => setCurPass(e.target.value)}
                placeholder="Current Admin password"
                autoComplete="current-password"
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="New password (8+ chars)"
                  autoComplete="new-password"
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="password"
                  value={confirmNewPass}
                  onChange={(e) => setConfirmNewPass(e.target.value)}
                  placeholder="Confirm new password"
                  autoComplete="new-password"
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              {passMsg && (
                <div
                  className={`text-xs ${
                    passMsg.ok
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {passMsg.text}
                </div>
              )}
              <button
                type="submit"
                disabled={updatingPass}
                className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg"
              >
                {updatingPass ? 'Updating...' : 'Update Admin Password'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Add / Edit User Details in Server Database */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {editingManagedId ? 'Edit User Details Record' : 'Add User Details to Database'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Store, update, and manage full personnel details, contact info, role access, and account status inside the SQLite database.
            </p>
          </div>
          {editingManagedId && (
            <button
              type="button"
              onClick={resetManagedForm}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmitManagedUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input
            type="text"
            value={mName}
            onChange={(e) => setMName(e.target.value)}
            placeholder="Full Name *"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="email"
            value={mEmail}
            onChange={(e) => setMEmail(e.target.value)}
            placeholder="Email Address *"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="text"
            value={mDept}
            onChange={(e) => setMDept(e.target.value)}
            placeholder="Department *"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="text"
            value={mJob}
            onChange={(e) => setMJob(e.target.value)}
            placeholder="Job Title *"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <input
            type="text"
            value={mPhone}
            onChange={(e) => setMPhone(e.target.value)}
            placeholder="Phone / Contact Extension"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <select
            value={mRole}
            onChange={(e) => setMRole(e.target.value as UserRole)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="user">User (Read-Only)</option>
            <option value="admin">Admin (Full Access)</option>
          </select>
          <select
            value={mStatus}
            onChange={(e) => setMStatus(e.target.value as 'Active' | 'Suspended' | 'Pending')}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="Active">Status: Active</option>
            <option value="Pending">Status: Pending</option>
            <option value="Suspended">Status: Suspended</option>
          </select>
          <input
            type="text"
            value={mNotes}
            onChange={(e) => setMNotes(e.target.value)}
            placeholder="Security Clearance / Notes"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          />

          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1">
            {mError ? (
              <span className="text-rose-600 dark:text-rose-400">{mError}</span>
            ) : (
              <span className="text-slate-400">Stored securely in SQLite table managed_users</span>
            )}
            <button
              type="submit"
              disabled={savingManaged}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              {savingManaged
                ? 'Saving...'
                : editingManagedId
                ? 'Update User Record'
                : 'Add User to Database'}
            </button>
          </div>
        </form>

        {managedUsers.length > 0 && (
          <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800 pt-4">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 font-medium">Name &amp; Email</th>
                  <th className="py-2.5 px-3 font-medium">Department &amp; Title</th>
                  <th className="py-2.5 px-3 font-medium">Phone &amp; Status</th>
                  <th className="py-2.5 px-3 font-medium">Role</th>
                  <th className="py-2.5 px-3 font-medium">Notes</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {managedUsers.map((mu) => (
                  <tr key={mu.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{mu.displayName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{mu.email}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                      {mu.department} · {mu.jobTitle}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-mono text-[11px] text-slate-500">{mu.phone || '—'}</div>
                      <div
                        className={
                          mu.status === 'Active'
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : mu.status === 'Suspended'
                            ? 'text-rose-600 dark:text-rose-400 font-medium'
                            : 'text-amber-600 dark:text-amber-400 font-medium'
                        }
                      >
                        {mu.status}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {mu.role === 'admin' ? 'Admin' : 'User'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 max-w-xs truncate">
                      {mu.notes || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEditManagedUser(mu)}
                        className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteManagedUser(mu.id)}
                        aria-label={`Delete ${mu.displayName}`}
                        className="text-slate-400 hover:text-rose-600"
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

      {/* Registered Workspace Google Accounts (Firestore /users) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Registered Workspace Accounts &amp; Live User Details (Firestore)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Edit profile details, department assignments, job titles, and Admin/User role permissions for signed-in workspace accounts.
          </p>
        </div>

        {usersList.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No registered workspace accounts loaded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-6 pr-3">Name &amp; Email</th>
                  <th className="py-3 px-3">Department</th>
                  <th className="py-3 px-3">Job Title</th>
                  <th className="py-3 px-3">Panel Access</th>
                  <th className="py-3 pl-3 pr-6 text-right">Manage Details &amp; Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {usersList.map((u) => {
                  const isSelf = u.uid === currentUser.uid;
                  const isRootAdmin = u.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
                  const isEditing = editingUid === u.uid;

                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3.5 pl-6 pr-3">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editWsName}
                            onChange={(e) => setEditWsName(e.target.value)}
                            className="w-full px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                          />
                        ) : (
                          <div className="font-medium text-slate-900 dark:text-white">
                            {u.displayName} {isSelf ? '(You)' : ''}
                          </div>
                        )}
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                          {u.email}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-700 dark:text-slate-300">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editWsDept}
                            onChange={(e) => setEditWsDept(e.target.value)}
                            className="w-full px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                          />
                        ) : (
                          u.department
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-700 dark:text-slate-300">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editWsJob}
                            onChange={(e) => setEditWsJob(e.target.value)}
                            className="w-full px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                          />
                        ) : (
                          u.jobTitle
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-xs font-medium whitespace-nowrap">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-400">
                            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            Admin Panel (Full Write)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            User Panel (Read-Only)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-right space-x-2 whitespace-nowrap">
                        {isEditing ? (
                          <>
                            <select
                              disabled={isSelf || isRootAdmin}
                              value={editWsRole}
                              onChange={(e) => setEditWsRole(e.target.value as UserRole)}
                              className="text-xs px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              <option value="user">User</option>
                              <option value="admin">Admin</option>
                            </select>
                            <button
                              type="button"
                              disabled={savingWsUser}
                              onClick={() => handleSaveWorkspaceUser(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-600 text-white rounded"
                            >
                              <Check className="w-3 h-3" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingUid(null)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditWorkspaceUser(u)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline mr-2"
                            >
                              <Edit3 className="w-3 h-3" />
                              Edit Details
                            </button>
                            <select
                              aria-label={`Change role for ${u.displayName}`}
                              disabled={isSelf || isRootAdmin}
                              value={u.role}
                              onChange={(e) => onChangeUserRole(u.uid, e.target.value as UserRole)}
                              className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 disabled:opacity-50"
                            >
                              <option value="user">User (Read-Only)</option>
                              <option value="admin">Admin (Full Access)</option>
                            </select>
                          </>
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
    </div>
  );
};
