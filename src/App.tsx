import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteUser, onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Cloud,
  Download,
  FileCode2,
  FileWarning,
  GlobeLock,
  Grid,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Target,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  generateInitialAssessments,
  generateInitialControlChecklists,
  INITIAL_REPORTS,
  INITIAL_SYSTEMS,
  INITIAL_TARGETS,
  OWASP_CATEGORIES,
  WORKSPACE_ID,
} from './data/owaspData';
import {
  AdminPasswordStatus,
  ApkAnalysisResult,
  ApkReportSummary,
  AppRoute,
  AuditReportFinding,
  ComplianceStatus,
  DatabaseSummaryStats,
  FindingStatus,
  ManagedUserRecord,
  MitigationControl,
  MobileActivityLog,
  MobileDevice,
  MonitoredSystem,
  NetworkEvidenceSummary,
  NextTarget,
  OwaspCycleYear,
  SecurityAuditLog,
  SystemAssessment,
  UserProfile,
  UserRole,
  VerifiedAsset,
  WorkspaceTab,
} from './types/owasp';
import { HomeView } from './components/HomeView';
import { OverviewView } from './components/OverviewView';
import { RegistryView } from './components/RegistryView';
import { SystemsMatrixView } from './components/SystemsMatrixView';
import { ReportsView } from './components/ReportsView';
import { TargetsView } from './components/TargetsView';
import { UsersAdminView } from './components/UsersAdminView';
import { MobileLabView } from './components/MobileLabView';
import { ApkAnalyzerView } from './components/ApkAnalyzerView';
import { NetworkLabView } from './components/NetworkLabView';
import { GovernanceCloudView } from './components/GovernanceCloudView';
import { AdminPasswordGate } from './components/AdminPasswordGate';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sentinel_owasp_dark') === 'true';
    } catch {
      return false;
    }
  });

  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Domain data state (defaults to baseline so Home Summary is rich before sign-in & before seed)
  const [systems, setSystems] = useState<MonitoredSystem[]>(INITIAL_SYSTEMS);
  const [assessments, setAssessments] = useState<SystemAssessment[]>(() =>
    generateInitialAssessments()
  );
  const [reports, setReports] = useState<AuditReportFinding[]>(INITIAL_REPORTS);
  const [controlsMap, setControlsMap] = useState<Record<string, MitigationControl[]>>(() =>
    generateInitialControlChecklists()
  );
  const [targets, setTargets] = useState<NextTarget[]>(INITIAL_TARGETS);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [cloudSeeded, setCloudSeeded] = useState<boolean>(true);
  const [seeding, setSeeding] = useState<boolean>(false);

  // Extended Security Lab & Governance state
  const [mobileDevices, setMobileDevices] = useState<MobileDevice[]>([]);
  const [mobileLogs, setMobileLogs] = useState<MobileActivityLog[]>([]);
  const [apkReports, setApkReports] = useState<ApkReportSummary[]>([]);
  const [networkEvidence, setNetworkEvidence] = useState<NetworkEvidenceSummary[]>([]);
  const [verifiedAssets, setVerifiedAssets] = useState<VerifiedAsset[]>([]);
  const [securityAuditLogs, setSecurityAuditLogs] = useState<SecurityAuditLog[]>([]);
  const [pendingPairToken, setPendingPairToken] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('pairToken');
    } catch {
      return null;
    }
  });
  const [pairingStatusMessage, setPairingStatusMessage] = useState<string | null>(null);

  // Admin Password & Server Database state (adminToken held strictly in JS memory)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminPasswordStatus>({
    envConfigured: false,
    hasClaimedPassword: false,
    unlocked: false,
  });
  const [managedUsers, setManagedUsers] = useState<ManagedUserRecord[]>([]);
  const [dbStats, setDbStats] = useState<DatabaseSummaryStats | null>(null);
  const [syncingDb, setSyncingDb] = useState(false);
  const [showAdminUnlockModal, setShowAdminUnlockModal] = useState(false);

  // Workspace UI state
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [selectedCycle, setSelectedCycle] = useState<OwaspCycleYear>('2025');
  const [inspectedCategoryId, setInspectedCategoryId] = useState<string | null>('A01:2025');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = userProfile?.role === 'admin';
  const isAdminUnlocked = isAdmin && Boolean(adminToken);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('sentinel_owasp_dark', String(darkMode));
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  // Helper to ensure user profile doc exists in Firestore
  const ensureUserProfile = async (
    user: User,
    registrationDetails?: { displayName: string; department: string; jobTitle: string }
  ): Promise<UserProfile> => {
    const userRef = doc(db, 'users', user.uid);
    let snap;
    try {
      snap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
    }

    const isBootstrapAdmin =
      Boolean(user.emailVerified) &&
      user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

    if (snap && snap.exists()) {
      const existing = snap.data() as UserProfile;
      if (isBootstrapAdmin && existing.role !== 'admin') {
        try {
          await setDoc(
            doc(db, 'admins', user.uid),
            {
              uid: user.uid,
              grantedBy: 'bootstrap',
              createdAt: serverTimestamp(),
            },
            { merge: false }
          );
        } catch {
          // Admin marker may already exist
        }
        try {
          await updateDoc(userRef, {
            role: 'admin',
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
        }
        return { ...existing, role: 'admin' };
      }
      return existing;
    }

    const newProfile: UserProfile = {
      uid: user.uid,
      displayName:
        registrationDetails?.displayName || user.displayName || user.email?.split('@')[0] || 'Security User',
      email: user.email || '',
      department: registrationDetails?.department || 'Application Security',
      jobTitle:
        registrationDetails?.jobTitle || (isBootstrapAdmin ? 'Security Administrator' : 'Security Reviewer'),
      role: isBootstrapAdmin ? 'admin' : 'user',
    };

    try {
      await setDoc(userRef, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
    }

    if (isBootstrapAdmin) {
      try {
        await setDoc(doc(db, 'admins', user.uid), {
          uid: user.uid,
          grantedBy: 'bootstrap',
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `admins/${user.uid}`);
      }
    }

    return newProfile;
  };

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const profile = await ensureUserProfile(user);
          setUserProfile(profile);
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Unable to load user profile.');
        }
      } else {
        setUserProfile(null);
        setRoute('home');
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Subscribe to Firestore collections when authenticated
  const uid = firebaseUser?.uid;
  const userRole = userProfile?.role;

  useEffect(() => {
    if (!authReady || !uid || !userRole) return;

    const systemsQ = query(
      collection(db, 'systems'),
      where('workspaceId', '==', WORKSPACE_ID),
      limit(100)
    );
    const unsubSystems = onSnapshot(
      systemsQ,
      (snap) => {
        if (snap.empty) {
          setCloudSeeded(false);
          setSystems(INITIAL_SYSTEMS);
        } else {
          setCloudSeeded(true);
          setSystems(snap.docs.map((d) => d.data() as MonitoredSystem));
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'systems')
    );

    const assessmentsQ = query(
      collection(db, 'assessments'),
      where('workspaceId', '==', WORKSPACE_ID),
      limit(400)
    );
    const unsubAssessments = onSnapshot(
      assessmentsQ,
      (snap) => {
        if (snap.empty) {
          setAssessments(generateInitialAssessments());
        } else {
          setAssessments(snap.docs.map((d) => d.data() as SystemAssessment));
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'assessments')
    );

    const reportsQ = query(
      collection(db, 'reports'),
      where('workspaceId', '==', WORKSPACE_ID),
      limit(200)
    );
    const unsubReports = onSnapshot(
      reportsQ,
      (snap) => {
        if (snap.empty) {
          setReports(INITIAL_REPORTS);
        } else {
          const list = snap.docs.map((d) => d.data() as AuditReportFinding);
          list.sort((a, b) => b.reportedDate.localeCompare(a.reportedDate));
          setReports(list);
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'reports')
    );

    const targetsQ = query(
      collection(db, 'targets'),
      where('workspaceId', '==', WORKSPACE_ID),
      limit(100)
    );
    const unsubTargets = onSnapshot(
      targetsQ,
      (snap) => {
        if (snap.empty) {
          setTargets(INITIAL_TARGETS);
        } else {
          setTargets(snap.docs.map((d) => d.data() as NextTarget));
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'targets')
    );

    const controlsQ = query(
      collection(db, 'controls'),
      where('workspaceId', '==', WORKSPACE_ID),
      limit(50)
    );
    const unsubControls = onSnapshot(
      controlsQ,
      (snap) => {
        if (snap.empty) {
          setControlsMap(generateInitialControlChecklists());
        } else {
          const base = generateInitialControlChecklists();
          snap.docs.forEach((d) => {
            const data = d.data() as { categoryId: string; completedIds: string[] };
            if (base[data.categoryId]) {
              base[data.categoryId] = base[data.categoryId].map((item) => ({
                ...item,
                completed: data.completedIds.includes(item.id),
              }));
            }
          });
          setControlsMap(base);
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'controls')
    );

    let unsubUsers = () => {};
    if (userRole === 'admin') {
      const usersQ = query(collection(db, 'users'), limit(100));
      unsubUsers = onSnapshot(
        usersQ,
        (snap) => {
          setUsersList(snap.docs.map((d) => d.data() as UserProfile));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'users')
      );
    } else {
      setUsersList([]);
    }

    const devicesQ =
      userRole === 'admin'
        ? query(collection(db, 'mobile_devices'), limit(100))
        : query(collection(db, 'mobile_devices'), where('ownerId', '==', uid), limit(100));
    const unsubDevices = onSnapshot(
      devicesQ,
      (snap) => setMobileDevices(snap.docs.map((d) => d.data() as MobileDevice)),
      (error) => handleFirestoreError(error, OperationType.LIST, 'mobile_devices')
    );

    const mobileLogsQ =
      userRole === 'admin'
        ? query(collection(db, 'mobile_logs'), limit(150))
        : query(collection(db, 'mobile_logs'), where('ownerId', '==', uid), limit(150));
    const unsubMobileLogs = onSnapshot(
      mobileLogsQ,
      (snap) => setMobileLogs(snap.docs.map((d) => d.data() as MobileActivityLog).reverse()),
      (error) => handleFirestoreError(error, OperationType.LIST, 'mobile_logs')
    );

    const apkQ =
      userRole === 'admin'
        ? query(collection(db, 'apk_reports'), limit(100))
        : query(collection(db, 'apk_reports'), where('ownerId', '==', uid), limit(100));
    const unsubApk = onSnapshot(
      apkQ,
      (snap) => setApkReports(snap.docs.map((d) => d.data() as ApkReportSummary).reverse()),
      (error) => handleFirestoreError(error, OperationType.LIST, 'apk_reports')
    );

    const netQ =
      userRole === 'admin'
        ? query(collection(db, 'network_evidence'), limit(100))
        : query(collection(db, 'network_evidence'), where('ownerId', '==', uid), limit(100));
    const unsubNet = onSnapshot(
      netQ,
      (snap) => setNetworkEvidence(snap.docs.map((d) => d.data() as NetworkEvidenceSummary).reverse()),
      (error) => handleFirestoreError(error, OperationType.LIST, 'network_evidence')
    );

    const assetsQ = query(
      collection(db, 'verified_assets'),
      where('workspaceId', '==', WORKSPACE_ID),
      limit(100)
    );
    const unsubAssets = onSnapshot(
      assetsQ,
      (snap) => setVerifiedAssets(snap.docs.map((d) => d.data() as VerifiedAsset)),
      (error) => handleFirestoreError(error, OperationType.LIST, 'verified_assets')
    );

    const auditQ =
      userRole === 'admin'
        ? query(collection(db, 'security_audit_logs'), limit(150))
        : query(collection(db, 'security_audit_logs'), where('actorUid', '==', uid), limit(150));
    const unsubAudit = onSnapshot(
      auditQ,
      (snap) => setSecurityAuditLogs(snap.docs.map((d) => d.data() as SecurityAuditLog).reverse()),
      (error) => handleFirestoreError(error, OperationType.LIST, 'security_audit_logs')
    );

    return () => {
      unsubSystems();
      unsubAssessments();
      unsubReports();
      unsubTargets();
      unsubControls();
      unsubUsers();
      unsubDevices();
      unsubMobileLogs();
      unsubApk();
      unsubNet();
      unsubAssets();
      unsubAudit();
    };
  }, [authReady, uid, userRole]);

  // Process QR-code ?pairToken= deep-link automatically once user is authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser || !userProfile || !pendingPairToken) return;
    const tokenToVerify = pendingPairToken;
    setPendingPairToken(null);
    void (async () => {
      const res = await handleVerifyPairingToken(tokenToVerify);
      setPairingStatusMessage(res.message);
      setRoute('workspace');
      setActiveTab('mobile_lab');
      try {
        window.history.replaceState({}, '', '/');
      } catch {
        // Ignore history errors
      }
    })();
  }, [authReady, firebaseUser, userProfile, pendingPairToken]);

  // Fetch Admin Password configuration status whenever an Admin signs in
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAdmin) {
      setAdminToken(null);
      setAdminStatus({ envConfigured: false, hasClaimedPassword: false, unlocked: false });
      return;
    }
    void (async () => {
      try {
        const idToken = await firebaseUser.getIdToken();
        const res = await fetch('/api/admin/status', {
          headers: {
            Authorization: `Bearer ${idToken}`,
            ...(adminToken ? { 'X-Admin-Token': adminToken } : {}),
          },
        });
        if (res.ok) {
          const data = (await res.json()) as AdminPasswordStatus;
          setAdminStatus({
            ...data,
            unlocked: Boolean(adminToken) && data.unlocked,
          });
        }
      } catch {
        // Ignore status check network errors
      }
    })();
  }, [authReady, firebaseUser, isAdmin, adminToken]);

  // Auth actions
  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await ensureUserProfile(cred.user);
      setUserProfile(profile);
      setRoute('workspace');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Sign-in cancelled or failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleRegister = async (details: {
    displayName: string;
    department: string;
    jobTitle: string;
  }) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await ensureUserProfile(cred.user, details);
      setUserProfile(profile);
      setRoute('workspace');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Registration failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setAdminToken(null);
    setManagedUsers([]);
    setDbStats(null);
    setUserProfile(null);
    setRoute('home');
    setActiveTab('overview');
  };

  // Seed baseline records to Firestore (Admin-only explicit action)
  const handleSeedBaselineToFirestore = async () => {
    if (!isAdminUnlocked) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);

      for (const sys of INITIAL_SYSTEMS) {
        batch.set(doc(db, 'systems', sys.id), {
          ...sys,
          workspaceId: WORKSPACE_ID,
          updatedAt: serverTimestamp(),
        });
      }

      for (const assess of generateInitialAssessments()) {
        const docId = `${assess.systemId}_${assess.cycle}_${assess.categoryShortCode}`;
        batch.set(doc(db, 'assessments', docId), {
          ...assess,
          workspaceId: WORKSPACE_ID,
          updatedAt: serverTimestamp(),
        });
      }

      for (const rpt of INITIAL_REPORTS) {
        batch.set(doc(db, 'reports', rpt.id), {
          ...rpt,
          workspaceId: WORKSPACE_ID,
          updatedAt: serverTimestamp(),
        });
      }

      for (const tgt of INITIAL_TARGETS) {
        batch.set(doc(db, 'targets', tgt.id), {
          ...tgt,
          workspaceId: WORKSPACE_ID,
          updatedAt: serverTimestamp(),
        });
      }

      const initialCtrls = generateInitialControlChecklists();
      for (const [catId, list] of Object.entries(initialCtrls)) {
        batch.set(doc(db, 'controls', catId), {
          workspaceId: WORKSPACE_ID,
          categoryId: catId,
          completedIds: list.filter((i) => i.completed).map((i) => i.id),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setCloudSeeded(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'baseline-seed');
    } finally {
      setSeeding(false);
    }
  };

  // Admin-only mutations
  const handleUpdateAssessment = async (
    systemId: string,
    shortCode: string,
    cycle: OwaspCycleYear,
    status: ComplianceStatus,
    notes?: string,
    targetDate?: string
  ) => {
    if (!isAdminUnlocked) return;
    const docId = `${systemId}_${cycle}_${shortCode}`;
    const existing = assessments.find(
      (a) =>
        a.systemId === systemId &&
        a.categoryShortCode === shortCode &&
        a.cycle === cycle
    );
    const sys = systems.find((s) => s.id === systemId);

    const nextPayload = {
      workspaceId: WORKSPACE_ID,
      systemId,
      categoryShortCode: shortCode,
      cycle,
      status,
      assignee: existing?.assignee ?? sys?.owner ?? 'Security Team',
      targetDate:
        targetDate !== undefined
          ? targetDate
          : status === 'mitigated'
          ? 'Verified'
          : existing?.targetDate ?? '2026-12-20',
      notes: notes !== undefined ? notes : existing?.notes ?? '',
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'assessments', docId), nextPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `assessments/${docId}`);
    }
  };

  const handleToggleControl = async (categoryId: string, controlId: string) => {
    if (!isAdminUnlocked) return;
    const currentList = controlsMap[categoryId] ?? [];
    const nextCompletedIds = currentList
      .map((item) =>
        item.id === controlId ? { ...item, completed: !item.completed } : item
      )
      .filter((item) => item.completed)
      .map((item) => item.id);

    try {
      await setDoc(doc(db, 'controls', categoryId), {
        workspaceId: WORKSPACE_ID,
        categoryId,
        completedIds: nextCompletedIds,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `controls/${categoryId}`);
    }
  };

  const handleAddSystem = async (newSys: Omit<MonitoredSystem, 'id'>) => {
    if (!isAdminUnlocked) return;
    const id = `sys-${Date.now()}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'systems', id), {
        ...newSys,
        id,
        workspaceId: WORKSPACE_ID,
        updatedAt: serverTimestamp(),
      });
      const codes = ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10'];
      for (const code of codes) {
        batch.set(doc(db, 'assessments', `${id}_2025_${code}`), {
          workspaceId: WORKSPACE_ID,
          systemId: id,
          categoryShortCode: code,
          cycle: '2025',
          status: 'in_progress',
          assignee: newSys.owner,
          targetDate: '2026-12-30',
          notes: 'Initial onboarding baseline assessment pending.',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `systems/${id}`);
    }
  };

  const handleAddReport = async (finding: Omit<AuditReportFinding, 'id'>) => {
    if (!isAdminUnlocked) return;
    const id = `RPT-2026-${115 + reports.length}`;
    try {
      await setDoc(doc(db, 'reports', id), {
        ...finding,
        id,
        workspaceId: WORKSPACE_ID,
        updatedAt: serverTimestamp(),
      });

      if (finding.severity === 'Critical' || finding.severity === 'High') {
        const shortCode = finding.owaspId.split(':')[0];
        const existing = assessments.find(
          (a) =>
            a.systemId === finding.systemId &&
            a.categoryShortCode === shortCode &&
            a.cycle === '2025'
        );
        if (!existing || existing.status === 'mitigated') {
          await handleUpdateAssessment(
            finding.systemId,
            shortCode,
            '2025',
            finding.severity === 'Critical' ? 'non_compliant' : 'in_progress',
            `Triggered by ${id}: ${finding.reportTitle}`,
            finding.dueDate
          );
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
    }
  };

  const handleUpdateReportStatus = async (id: string, status: FindingStatus) => {
    if (!isAdminUnlocked) return;
    try {
      await updateDoc(doc(db, 'reports', id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `reports/${id}`);
    }
  };

  const handleAddTarget = async (target: Omit<NextTarget, 'id'>) => {
    if (!isAdminUnlocked) return;
    const id = `TGT-${Date.now()}`;
    try {
      await setDoc(doc(db, 'targets', id), {
        ...target,
        id,
        workspaceId: WORKSPACE_ID,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `targets/${id}`);
    }
  };

  const handleUpdateTarget = async (id: string, patch: Partial<NextTarget>) => {
    if (!isAdminUnlocked) return;
    const existing = targets.find((t) => t.id === id);
    if (!existing) return;
    try {
      await setDoc(doc(db, 'targets', id), {
        ...existing,
        ...patch,
        id,
        workspaceId: WORKSPACE_ID,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `targets/${id}`);
    }
  };

  const handleDeleteTarget = async (id: string) => {
    if (!isAdminUnlocked) return;
    try {
      await deleteDoc(doc(db, 'targets', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `targets/${id}`);
    }
  };

  const handleChangeUserRole = async (targetUid: string, nextRole: UserRole) => {
    if (!isAdminUnlocked || !firebaseUser) return;
    try {
      if (nextRole === 'admin') {
        await setDoc(doc(db, 'admins', targetUid), {
          uid: targetUid,
          grantedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      } else {
        await deleteDoc(doc(db, 'admins', targetUid));
      }
      await updateDoc(doc(db, 'users', targetUid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  // ==================== ADMIN PASSWORD & SERVER DATABASE HANDLERS ====================
  const loadServerDatabase = async (tokenOverride?: string) => {
    const activeToken = tokenOverride || adminToken;
    if (!firebaseUser || !activeToken) return;
    try {
      const idToken = await firebaseUser.getIdToken();
      const headers = {
        Authorization: `Bearer ${idToken}`,
        'X-Admin-Token': activeToken,
      };
      const [sumRes, usersRes] = await Promise.all([
        fetch('/api/admin/db/summary', { headers }),
        fetch('/api/admin/db/users', { headers }),
      ]);
      if (sumRes.ok) {
        setDbStats((await sumRes.json()) as DatabaseSummaryStats);
      }
      if (usersRes.ok) {
        const data = (await usersRes.json()) as { users: ManagedUserRecord[] };
        setManagedUsers(data.users || []);
      }
    } catch {
      // Ignore transient load errors
    }
  };

  const handleClaimFirstRunPassword = async (
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!firebaseUser || !isAdmin) {
      return { ok: false, error: 'Admin account sign-in required.' };
    }
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/admin/bootstrap-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { adminToken?: string; error?: string };
      if (!res.ok || !data.adminToken) {
        return { ok: false, error: data.error || 'Could not claim Admin password.' };
      }
      setAdminToken(data.adminToken);
      setAdminStatus({ envConfigured: false, hasClaimedPassword: true, unlocked: true });
      setShowAdminUnlockModal(false);
      await loadServerDatabase(data.adminToken);
      await recordSecurityAudit('Admin Password Set', 'admin_credentials', 'allowed');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error setting Admin password.' };
    }
  };

  const handleVerifyAdminPassword = async (
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!firebaseUser || !isAdmin) {
      return { ok: false, error: 'Admin account sign-in required.' };
    }
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/admin/verify-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { adminToken?: string; error?: string };
      if (!res.ok || !data.adminToken) {
        await recordSecurityAudit('Admin Panel Unlock', 'admin_session', 'blocked');
        return { ok: false, error: data.error || 'Incorrect Admin password.' };
      }
      setAdminToken(data.adminToken);
      setAdminStatus((prev) => ({ ...prev, unlocked: true }));
      setShowAdminUnlockModal(false);
      await loadServerDatabase(data.adminToken);
      await recordSecurityAudit('Admin Panel Unlocked', 'admin_session', 'allowed');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error verifying Admin password.' };
    }
  };

  const handleChangeAdminPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!firebaseUser || !adminToken) {
      return { ok: false, error: 'Admin session must be unlocked first.' };
    }
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Admin-Token': adminToken,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { updated?: boolean; error?: string };
      if (!res.ok || !data.updated) {
        return { ok: false, error: data.error || 'Failed to update Admin password.' };
      }
      await recordSecurityAudit('Admin Password Rotated', 'admin_credentials', 'allowed');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error updating Admin password.' };
    }
  };

  const handleLockAdminPanel = () => {
    setAdminToken(null);
    setAdminStatus((prev) => ({ ...prev, unlocked: false }));
    setManagedUsers([]);
    setDbStats(null);
  };

  const handleUpdateWorkspaceUserDetails = async (
    targetUid: string,
    patch: { displayName: string; department: string; jobTitle: string; role: UserRole }
  ) => {
    if (!isAdminUnlocked || !firebaseUser) return;
    const targetUser = usersList.find((u) => u.uid === targetUid);
    const isProtectedSelfOrRoot =
      targetUid === firebaseUser.uid ||
      targetUser?.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

    try {
      const finalRole: UserRole = isProtectedSelfOrRoot ? targetUser?.role ?? patch.role : patch.role;
      if (!isProtectedSelfOrRoot && targetUser && targetUser.role !== finalRole) {
        if (finalRole === 'admin') {
          await setDoc(doc(db, 'admins', targetUid), {
            uid: targetUid,
            grantedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        } else {
          await deleteDoc(doc(db, 'admins', targetUid));
        }
      }
      await updateDoc(doc(db, 'users', targetUid), {
        displayName: patch.displayName.slice(0, 80),
        department: patch.department.slice(0, 80),
        jobTitle: patch.jobTitle.slice(0, 80),
        role: finalRole,
        updatedAt: serverTimestamp(),
      });
      await recordSecurityAudit('User Details Updated', targetUid, 'allowed');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const handleSaveManagedUser = async (
    payload: Omit<ManagedUserRecord, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!firebaseUser || !adminToken) {
      return { ok: false, error: 'Unlock Admin Panel first.' };
    }
    try {
      const idToken = await firebaseUser.getIdToken();
      const url = existingId ? `/api/admin/db/users/${existingId}` : '/api/admin/db/users';
      const method = existingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Admin-Token': adminToken,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not save user details.' };
      }
      await loadServerDatabase();
      await recordSecurityAudit(
        existingId ? 'DB User Updated' : 'DB User Added',
        payload.email,
        'allowed'
      );
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error saving user record.' };
    }
  };

  const handleDeleteManagedUser = async (id: string) => {
    if (!firebaseUser || !adminToken) return;
    try {
      const idToken = await firebaseUser.getIdToken();
      await fetch(`/api/admin/db/users/${id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'X-Admin-Token': adminToken,
        },
      });
      await loadServerDatabase();
      await recordSecurityAudit('DB User Deleted', id, 'allowed');
    } catch {
      // Ignore delete error
    }
  };

  const handleSyncAllToDatabase = async () => {
    if (!firebaseUser || !adminToken) return;
    setSyncingDb(true);
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/admin/db/sync-compliance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Admin-Token': adminToken,
        },
        body: JSON.stringify({
          systems,
          reports,
          targets,
          workspaceUsers: usersList,
        }),
      });
      if (res.ok) {
        await loadServerDatabase();
        await recordSecurityAudit('Database Snapshot Synced', 'data/sentinel.db', 'allowed');
      }
    } finally {
      setSyncingDb(false);
    }
  };

  const handleExportServerDatabase = async () => {
    if (!firebaseUser || !adminToken) return;
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/admin/db/export', {
        headers: {
          Authorization: `Bearer ${idToken}`,
          'X-Admin-Token': adminToken,
        },
      });
      if (!res.ok) return;
      const payload = await res.json();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `sentinel-owasp-db-backup-${Date.now()}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      // Ignore export error
    }
  };

  // ==================== EXTENDED SECURITY LAB & GOVERNANCE HANDLERS ====================
  const recordSecurityAudit = async (
    action: string,
    resource: string,
    outcome: 'allowed' | 'blocked'
  ) => {
    if (!firebaseUser) return;
    const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'security_audit_logs', id), {
        id,
        actorUid: firebaseUser.uid,
        actorEmail: (firebaseUser.email || 'user@sentinel.local').slice(0, 120),
        action: action.slice(0, 80),
        resource: resource.slice(0, 160),
        outcome,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Do not interrupt primary workflow if audit logging fails
    }
  };

  const handleLogMobileActivity = async (deviceId: string, action: string, details: string) => {
    if (!firebaseUser) return;
    const id = `mlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'mobile_logs', id), {
        id,
        ownerId: firebaseUser.uid,
        deviceId,
        action: action.slice(0, 80),
        details: details.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `mobile_logs/${id}`);
    }
  };

  const handleRegisterMobileDevice = async (input: {
    deviceName: string;
    model: string;
    androidVersion: string;
    connectionMethod: 'browser_qr' | 'adb_bridge';
    permissionGranted: boolean;
  }): Promise<MobileDevice | null> => {
    if (!firebaseUser) return null;
    const id = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const record: MobileDevice = {
      id,
      ownerId: firebaseUser.uid,
      deviceName: input.deviceName.slice(0, 80),
      model: input.model.slice(0, 80),
      androidVersion: input.androidVersion.slice(0, 32),
      connectionMethod: input.connectionMethod,
      status: 'paired',
      permissionGranted: input.permissionGranted,
      lastActiveAt: nowIso,
    };
    try {
      await setDoc(doc(db, 'mobile_devices', id), {
        ...record,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await handleLogMobileActivity(id, 'Device Registered', `${record.deviceName} enrolled via ${record.connectionMethod}.`);
      await recordSecurityAudit('Mobile Device Registered', id, 'allowed');
      return record;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `mobile_devices/${id}`);
      return null;
    }
  };

  const handleUpdateMobileStatus = async (
    deviceId: string,
    status: MobileDevice['status'],
    details: string
  ) => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'mobile_devices', deviceId), {
        status,
        lastActiveAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      await handleLogMobileActivity(deviceId, `Status -> ${status}`, details);
      await recordSecurityAudit(`Mobile Device ${status}`, deviceId, 'allowed');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `mobile_devices/${deviceId}`);
    }
  };

  const handleDeleteMobileDevice = async (deviceId: string) => {
    if (!firebaseUser) return;
    try {
      await deleteDoc(doc(db, 'mobile_devices', deviceId));
      await recordSecurityAudit('Mobile Device Deleted', deviceId, 'allowed');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `mobile_devices/${deviceId}`);
    }
  };

  const handleVerifyPairingToken = async (
    token: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (!firebaseUser) {
      return { ok: false, message: 'Sign in required to verify pairing token.' };
    }
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/mobile/verify-pairing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as {
        verified?: boolean;
        deviceId?: string;
        deviceName?: string;
        error?: string;
      };
      if (!res.ok || !data.verified || !data.deviceId) {
        await recordSecurityAudit('Mobile QR Pairing', 'token-verification', 'blocked');
        return { ok: false, message: data.error || 'Pairing verification failed.' };
      }
      await updateDoc(doc(db, 'mobile_devices', data.deviceId), {
        status: 'connected',
        lastActiveAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      await handleLogMobileActivity(
        data.deviceId,
        'QR Pairing Verified',
        `Android browser paired and connected for ${data.deviceName || data.deviceId}.`
      );
      await recordSecurityAudit('Mobile QR Pairing Verified', data.deviceId, 'allowed');
      return {
        ok: true,
        message: `Connected device "${data.deviceName || data.deviceId}" via signed QR pairing.`,
      };
    } catch {
      return { ok: false, message: 'Network error verifying pairing token.' };
    }
  };

  const handleSaveApkReport = async (result: ApkAnalysisResult) => {
    if (!firebaseUser) return;
    const id = `apk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const masvsSummary = `${result.masvsFindings.filter((f) => f.status !== 'Pass').length} flagged MASVS controls · ${result.thirdPartyLibraries.length} SDKs`;
    try {
      await setDoc(doc(db, 'apk_reports', id), {
        id,
        ownerId: firebaseUser.uid,
        fileName: result.fileName.slice(0, 160),
        sha256: result.sha256,
        packageName: result.packageName.slice(0, 160),
        versionName: result.versionName.slice(0, 80),
        permissionsCount: result.permissions.length,
        dangerousPermissionsCount: result.dangerousPermissions.length,
        debuggable: result.manifestFlags.debuggable,
        allowBackup: result.manifestFlags.allowBackup,
        usesCleartextTraffic: result.manifestFlags.usesCleartextTraffic,
        masvsSummary: masvsSummary.slice(0, 500),
        createdAt: serverTimestamp(),
      });
      await recordSecurityAudit('Static APK Analyzed', result.packageName, 'allowed');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `apk_reports/${id}`);
    }
  };

  const handleDeleteApkReport = async (reportId: string) => {
    try {
      await deleteDoc(doc(db, 'apk_reports', reportId));
      await recordSecurityAudit('APK Report Deleted', reportId, 'allowed');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `apk_reports/${reportId}`);
    }
  };

  const handleAddVerifiedAsset = async (asset: Omit<VerifiedAsset, 'id'>) => {
    if (!isAdminUnlocked) return;
    const id = `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'verified_assets', id), {
        ...asset,
        id,
        workspaceId: WORKSPACE_ID,
        updatedAt: serverTimestamp(),
      });
      await recordSecurityAudit('Verified Asset Added', asset.hostname, 'allowed');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `verified_assets/${id}`);
    }
  };

  const handleDeleteVerifiedAsset = async (id: string) => {
    if (!isAdminUnlocked) return;
    try {
      await deleteDoc(doc(db, 'verified_assets', id));
      await recordSecurityAudit('Verified Asset Removed', id, 'allowed');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `verified_assets/${id}`);
    }
  };

  const handleSaveNetworkEvidence = async (
    item: Omit<NetworkEvidenceSummary, 'id' | 'ownerId'>
  ) => {
    if (!firebaseUser) return;
    const id = `nev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'network_evidence', id), {
        ...item,
        id,
        ownerId: firebaseUser.uid,
        targetHost: item.targetHost.slice(0, 160),
        tlsProtocol: item.tlsProtocol.slice(0, 40),
        summary: item.summary.slice(0, 500),
        createdAt: serverTimestamp(),
      });
      await recordSecurityAudit(`Network Inspection (${item.kind})`, item.targetHost, 'allowed');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `network_evidence/${id}`);
    }
  };

  const handleDeleteNetworkEvidence = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'network_evidence', id));
      await recordSecurityAudit('Network Evidence Deleted', id, 'allowed');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `network_evidence/${id}`);
    }
  };

  const handleExportAccountData = () => {
    if (!userProfile) return;
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      profile: userProfile,
      mobileDevices: mobileDevices.filter((d) => d.ownerId === userProfile.uid),
      mobileLogs: mobileLogs.filter((l) => l.ownerId === userProfile.uid),
      apkReports: apkReports.filter((r) => r.ownerId === userProfile.uid),
      networkEvidence: networkEvidence.filter((e) => e.ownerId === userProfile.uid),
      securityAuditLogs: securityAuditLogs.filter((a) => a.actorUid === userProfile.uid),
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `sentinel-owasp-account-export-${userProfile.uid.slice(0, 8)}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccountAndData = async (): Promise<{ ok: boolean; error?: string }> => {
    if (!firebaseUser || !userProfile) {
      return { ok: false, error: 'No authenticated user session found.' };
    }
    const currentUid = firebaseUser.uid;
    try {
      const deletions: Promise<void>[] = [];
      for (const d of mobileDevices.filter((x) => x.ownerId === currentUid)) {
        deletions.push(deleteDoc(doc(db, 'mobile_devices', d.id)));
      }
      for (const l of mobileLogs.filter((x) => x.ownerId === currentUid)) {
        deletions.push(deleteDoc(doc(db, 'mobile_logs', l.id)));
      }
      for (const r of apkReports.filter((x) => x.ownerId === currentUid)) {
        deletions.push(deleteDoc(doc(db, 'apk_reports', r.id)));
      }
      for (const e of networkEvidence.filter((x) => x.ownerId === currentUid)) {
        deletions.push(deleteDoc(doc(db, 'network_evidence', e.id)));
      }
      for (const a of securityAuditLogs.filter((x) => x.actorUid === currentUid)) {
        deletions.push(deleteDoc(doc(db, 'security_audit_logs', a.id)));
      }
      deletions.push(deleteDoc(doc(db, 'users', currentUid)));
      await Promise.all(deletions);

      await deleteUser(firebaseUser);
      setUserProfile(null);
      setRoute('home');
      setActiveTab('overview');
      return { ok: true };
    } catch (error) {
      const msg =
        error instanceof Error && error.message.includes('requires-recent-login')
          ? 'Security check: Please sign out, sign back in with Google, and then confirm account deletion.'
          : error instanceof Error
          ? error.message
          : 'Account deletion failed.';
      return { ok: false, error: msg };
    }
  };

  const handleInspectCategory = (categoryId: string | null) => {
    if (categoryId) {
      const cat = OWASP_CATEGORIES.find((c) => c.id === categoryId);
      if (cat) {
        setSelectedCycle(cat.cycle);
      }
      setInspectedCategoryId(categoryId);
      setActiveTab('registry');
    } else {
      setInspectedCategoryId(null);
    }
  };

  const handleExportCsv = () => {
    const trackedCycle: OwaspCycleYear = selectedCycle === '2021' ? '2021' : '2025';
    const headers = [
      'System',
      'Owner',
      'Environment',
      'Criticality',
      'OWASP Cycle',
      'Category',
      'Status',
      'Target Date',
      'Notes',
    ];
    const rows = assessments
      .filter((a) => a.cycle === trackedCycle)
      .map((a) => {
        const sys = systems.find((s) => s.id === a.systemId);
        return [
          sys?.name ?? a.systemId,
          sys?.owner ?? '',
          sys?.environment ?? '',
          sys?.criticality ?? '',
          a.cycle,
          `${a.categoryShortCode}:${a.cycle}`,
          a.status,
          a.targetDate,
          `"${(a.notes || '').replace(/"/g, '""')}"`,
        ].join(',');
      });

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `sentinel-owasp-${trackedCycle}-compliance.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Show Home Page when route === 'home' or user is not signed in
  if (route === 'home' || !userProfile) {
    return (
      <HomeView
        userProfile={userProfile}
        authLoading={authLoading}
        authError={authError}
        onGoogleLogin={handleGoogleLogin}
        onGoogleRegister={handleGoogleRegister}
        onSignOut={handleSignOut}
        onEnterWorkspace={() => setRoute('workspace')}
        systems={systems}
        assessments={assessments}
        reports={reports}
        targets={targets}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />
    );
  }

  const openReportCount = reports.filter((r) => r.status !== 'Verified').length;

  const navItems: {
    key: WorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'registry', label: 'Top 10 Registry', icon: ShieldCheck },
    { key: 'systems', label: 'Systems Matrix', icon: Grid },
    { key: 'reports', label: 'Audit Reports', icon: FileWarning, count: openReportCount },
    { key: 'targets', label: 'Next Target', icon: Target, count: targets.length },
    { key: 'mobile_lab', label: 'Mobile Security Lab', icon: Smartphone, count: mobileDevices.length },
    { key: 'apk_analyzer', label: 'APK Analyzer', icon: FileCode2, count: apkReports.length },
    { key: 'network_lab', label: 'Mobile Network Lab', icon: GlobeLock, count: networkEvidence.length },
    { key: 'governance', label: 'Cloud & Governance', icon: Cloud },
    ...(isAdmin ? [{ key: 'users' as const, label: 'Users & Roles', icon: Users }] : []),
  ];

  const pageTitleMap: Record<WorkspaceTab, string> = {
    overview: 'Compliance Overview & 4-Year Evolution',
    registry: 'OWASP Top 10 Registry & Controls',
    systems: 'System Compliance Matrix',
    reports: 'Post-Report Findings & Mitigation Log',
    targets: 'Next Target Compliance Milestones',
    mobile_lab: 'Mobile Security Lab & Android Connectivity',
    apk_analyzer: 'Android APK Security Analyzer (MASVS / MASTG)',
    network_lab: 'Mobile Network Security & Evidence Lab',
    governance: 'Cloud Deployment, Audit Logs & Account Privacy',
    users: 'Admin User & Role Governance',
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="h-16 px-6 flex items-center border-b border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setRoute('home')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white font-display whitespace-nowrap text-left"
          >
            Sentinel OWASP
          </button>
        </div>

        <div className="px-4 pt-4 pb-2 border-b border-slate-100 dark:border-slate-800/80">
          <div className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
            {isAdmin
              ? isAdminUnlocked
                ? 'Admin Panel · Unlocked'
                : 'Admin Panel · Password Locked'
              : 'User Panel · Read-Only'}
          </div>
          <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
            {userProfile.displayName}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {userProfile.department}
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            onClick={() => setRoute('home')}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            Home &amp; Summary
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {darkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                  Light
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                  Dark
                </>
              )}
            </button>
            <button
              onClick={handleSignOut}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="text-base font-bold text-slate-900 dark:text-white font-display">
                Sentinel OWASP
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs">
              <div className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                {isAdmin ? 'Admin Panel' : 'User Panel (Read-Only)'}
              </div>
              <div className="font-medium text-slate-900 dark:text-white truncate">
                {userProfile.displayName}
              </div>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && (
                      <span className="font-mono text-xs">{item.count}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <button
                onClick={() => {
                  setRoute('home');
                  setMobileMenuOpen(false);
                }}
                className="w-full py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                Home &amp; Summary
              </button>
              <button
                onClick={handleSignOut}
                className="w-full py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {isAdmin ? 'Admin Panel' : 'User Panel'} / {pageTitleMap[activeTab]}
              </div>
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                {pageTitleMap[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isAdmin ? (
              isAdminUnlocked ? (
                <button
                  type="button"
                  onClick={handleLockAdminPanel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-lg hover:opacity-90 whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Admin Unlocked · Lock
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAdminUnlockModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  {!adminStatus.envConfigured && !adminStatus.hasClaimedPassword
                    ? 'Set Admin Password'
                    : 'Unlock Admin Panel'}
                </button>
              )
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mr-1">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Read-Only Access
              </span>
            )}
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-5">
          {/* Prompt Admin to unlock Admin Panel with Admin Password */}
          {isAdmin && !isAdminUnlocked && activeTab !== 'users' && (
            <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-amber-900 dark:text-amber-200">
                <strong>Admin Panel Locked:</strong> Enter your Admin Password to unlock write controls, user details management, and persistent database storage.
              </div>
              <button
                type="button"
                onClick={() => setShowAdminUnlockModal(true)}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                {!adminStatus.envConfigured && !adminStatus.hasClaimedPassword
                  ? 'Set Admin Password'
                  : 'Unlock Admin Panel'}
              </button>
            </div>
          )}

          {/* Prompt Admin to sync initial baseline records to Firestore if cloud is empty */}
          {isAdminUnlocked && !cloudSeeded && (
            <div className="bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-blue-900 dark:text-blue-200">
                <strong>Cloud Database Ready:</strong> Your Firestore workspace does not have baseline records yet. Sync the initial OWASP 2021/2025 systems, reports, and Next Targets so changes persist for all users.
              </div>
              <button
                onClick={handleSeedBaselineToFirestore}
                disabled={seeding}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                {seeding ? 'Syncing...' : 'Sync Baseline to Cloud'}
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              selectedCycle={selectedCycle}
              onSelectCycle={setSelectedCycle}
              systems={systems}
              assessments={assessments}
              reports={reports}
              onInspectCategory={handleInspectCategory}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'registry' && (
            <RegistryView
              isAdmin={isAdminUnlocked}
              selectedCycle={selectedCycle}
              onSelectCycle={setSelectedCycle}
              inspectedCategoryId={inspectedCategoryId}
              onInspectCategory={setInspectedCategoryId}
              systems={systems}
              assessments={assessments}
              onUpdateAssessment={handleUpdateAssessment}
              controlsMap={controlsMap}
              onToggleControl={handleToggleControl}
            />
          )}

          {activeTab === 'systems' && (
            <SystemsMatrixView
              isAdmin={isAdminUnlocked}
              selectedCycle={selectedCycle}
              systems={systems}
              assessments={assessments}
              onUpdateAssessment={handleUpdateAssessment}
              onAddSystem={handleAddSystem}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              isAdmin={isAdminUnlocked}
              reports={reports}
              systems={systems}
              onAddReport={handleAddReport}
              onUpdateReportStatus={handleUpdateReportStatus}
            />
          )}

          {activeTab === 'targets' && (
            <TargetsView
              targets={targets}
              isAdmin={isAdminUnlocked}
              onAddTarget={handleAddTarget}
              onUpdateTarget={handleUpdateTarget}
              onDeleteTarget={handleDeleteTarget}
            />
          )}

          {activeTab === 'mobile_lab' && (
            <MobileLabView
              uid={userProfile.uid}
              devices={mobileDevices}
              logs={mobileLogs}
              pairingStatusMessage={pairingStatusMessage}
              onRegisterDevice={handleRegisterMobileDevice}
              onUpdateDeviceStatus={handleUpdateMobileStatus}
              onDeleteDevice={handleDeleteMobileDevice}
              onLogActivity={handleLogMobileActivity}
              onVerifyPairingToken={handleVerifyPairingToken}
            />
          )}

          {activeTab === 'apk_analyzer' && (
            <ApkAnalyzerView
              reports={apkReports}
              onSaveApkReport={handleSaveApkReport}
              onDeleteApkReport={handleDeleteApkReport}
            />
          )}

          {activeTab === 'network_lab' && (
            <NetworkLabView
              isAdmin={isAdminUnlocked}
              verifiedAssets={verifiedAssets}
              evidenceList={networkEvidence}
              onAddVerifiedAsset={handleAddVerifiedAsset}
              onDeleteVerifiedAsset={handleDeleteVerifiedAsset}
              onSaveNetworkEvidence={handleSaveNetworkEvidence}
              onDeleteNetworkEvidence={handleDeleteNetworkEvidence}
            />
          )}

          {activeTab === 'governance' && (
            <GovernanceCloudView
              userProfile={userProfile}
              auditLogs={securityAuditLogs}
              onExportAccountData={handleExportAccountData}
              onDeleteAccountAndData={handleDeleteAccountAndData}
            />
          )}

          {activeTab === 'users' && isAdmin && (
            <UsersAdminView
              currentUser={userProfile}
              usersList={usersList}
              managedUsers={managedUsers}
              adminStatus={adminStatus}
              dbStats={dbStats}
              seeding={seeding}
              syncingDb={syncingDb}
              onClaimFirstRunPassword={handleClaimFirstRunPassword}
              onVerifyPassword={handleVerifyAdminPassword}
              onChangeAdminPassword={handleChangeAdminPassword}
              onLockAdminPanel={handleLockAdminPanel}
              onChangeUserRole={handleChangeUserRole}
              onUpdateWorkspaceUserDetails={handleUpdateWorkspaceUserDetails}
              onSaveManagedUser={handleSaveManagedUser}
              onDeleteManagedUser={handleDeleteManagedUser}
              onSeedBaselineToFirestore={handleSeedBaselineToFirestore}
              onSyncAllToDatabase={handleSyncAllToDatabase}
              onExportServerDatabase={handleExportServerDatabase}
            />
          )}
        </main>
      </div>

      {/* Admin Password Unlock / First-Run Claim Modal */}
      {isAdmin && showAdminUnlockModal && !isAdminUnlocked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div className="relative w-full max-w-lg">
            <button
              type="button"
              onClick={() => setShowAdminUnlockModal(false)}
              aria-label="Close Admin password prompt"
              className="absolute top-3 right-3 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
            <AdminPasswordGate
              status={adminStatus}
              onClaimFirstRunPassword={handleClaimFirstRunPassword}
              onVerifyPassword={handleVerifyAdminPassword}
            />
          </div>
        </div>
      )}
    </div>
  );
}
