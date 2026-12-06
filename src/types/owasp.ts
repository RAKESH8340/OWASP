export type OwaspCycleYear = '2013' | '2017' | '2021' | '2025';

export type ComplianceStatus = 'mitigated' | 'in_progress' | 'non_compliant' | 'not_applicable';

export type FindingSeverity = 'Critical' | 'High' | 'Medium' | 'Low';

export type FindingStatus = 'Open' | 'In Remediation' | 'Verified';

export type UserRole = 'admin' | 'user';

export type TargetStatus = 'Planned' | 'In Progress' | 'Achieved';

export type AppRoute = 'home' | 'workspace';

export type PublicPageId =
  | 'home'
  | 'about'
  | 'awareness'
  | 'phishing'
  | 'password'
  | 'mobile_security'
  | 'web_security'
  | 'owasp_education'
  | 'quiz'
  | 'best_practices'
  | 'bug_bounty'
  | 'responsible_disclosure'
  | 'contact'
  | 'privacy'
  | 'terms';

export type WorkspaceTab =
  | 'overview'
  | 'registry'
  | 'systems'
  | 'reports'
  | 'targets'
  | 'mobile_lab'
  | 'apk_analyzer'
  | 'network_lab'
  | 'governance'
  | 'users';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  department: string;
  jobTitle: string;
  role: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MitigationControl {
  id: string;
  label: string;
  completed: boolean;
}

export interface OwaspCategory {
  id: string;
  shortCode: string;
  cycle: OwaspCycleYear;
  rank: number;
  title: string;
  familyKey: string;
  rankDeltaLabel: string;
  cweCount: number;
  mappedCwes: string[];
  incidenceRate: string;
  summary: string;
  cycleChangeNote: string;
  mitigationGuidance: string[];
}

export interface RiskTrajectory {
  familyKey: string;
  label: string;
  color: string;
  ranks: Record<OwaspCycleYear, number | null>;
  codes: Record<OwaspCycleYear, string | null>;
  current2025Id: string;
}

export interface MonitoredSystem {
  id: string;
  name: string;
  owner: string;
  environment: 'Production' | 'Staging' | 'Internal';
  criticality: 'Tier 1' | 'Tier 2' | 'Tier 3';
  lastAuditDate: string;
  repoOrEndpoint: string;
}

export interface SystemAssessment {
  systemId: string;
  categoryShortCode: string;
  cycle: OwaspCycleYear;
  status: ComplianceStatus;
  assignee: string;
  targetDate: string;
  notes: string;
}

export interface AuditReportFinding {
  id: string;
  reportTitle: string;
  reportSource: string;
  reportedDate: string;
  systemId: string;
  owaspId: string;
  severity: FindingSeverity;
  status: FindingStatus;
  summary: string;
  mitigationPlan: string;
  owner: string;
  dueDate: string;
}

export interface NextTarget {
  id: string;
  title: string;
  owaspRef: string;
  targetCycle: string;
  targetScore: number;
  currentScore: number;
  dueDate: string;
  owner: string;
  status: TargetStatus;
  description: string;
}

export interface MobileDevice {
  id: string;
  ownerId: string;
  deviceName: string;
  model: string;
  androidVersion: string;
  connectionMethod: 'browser_qr' | 'adb_bridge';
  status: 'paired' | 'connected' | 'disconnected' | 'revoked';
  permissionGranted: boolean;
  lastActiveAt: string;
}

export interface MobileActivityLog {
  id: string;
  ownerId: string;
  deviceId: string;
  action: string;
  details: string;
  createdAt?: unknown;
}

export interface MasvsFinding {
  masvsId: string;
  mastgRef: string;
  title: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low' | 'Info';
  status: 'Fail' | 'Warning' | 'Pass';
  recommendation: string;
}

export interface ApkAnalysisResult {
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  analyzedAt: string;
  packageName: string;
  versionName: string;
  totalArchiveEntries: number;
  hasSigningCert: boolean;
  permissions: string[];
  dangerousPermissions: string[];
  exportedComponents: string[];
  manifestFlags: {
    debuggable: boolean;
    allowBackup: boolean;
    usesCleartextTraffic: boolean;
    hasNetworkSecurityConfig: boolean;
  };
  insecureStorageIndicators: string[];
  secretIndicators: { type: string; location: string; maskedSample: string }[];
  thirdPartyLibraries: string[];
  nativeLibraries: string[];
  dexFiles: string[];
  masvsFindings: MasvsFinding[];
}

export interface ApkReportSummary {
  id: string;
  ownerId: string;
  fileName: string;
  sha256: string;
  packageName: string;
  versionName: string;
  permissionsCount: number;
  dangerousPermissionsCount: number;
  debuggable: boolean;
  allowBackup: boolean;
  usesCleartextTraffic: boolean;
  masvsSummary: string;
}

export interface NetworkInspectionResult {
  targetUrl: string;
  hostname: string;
  statusCode: number;
  tlsInfo: {
    protocol: string | null;
    cipher: string | null;
    subjectCN: string | null;
    issuerCN: string | null;
    validTo: string | null;
    authorized: boolean;
  } | null;
  headers: Record<string, string | null>;
  cookieAudit: {
    name: string;
    httpOnly: boolean;
    secure: boolean;
    sameSite: string;
  }[];
  inspectedAt: string;
}

export interface CaptureParseResult {
  format: 'har' | 'burp';
  totalRequests: number;
  cleartextCount: number;
  issueCount: number;
  endpoints: {
    method: string;
    url: string;
    status: number;
    protocol: string;
    issues: string[];
  }[];
  parsedAt: string;
}

export interface NetworkEvidenceSummary {
  id: string;
  ownerId: string;
  kind: 'tls_header' | 'har_capture' | 'burp_import';
  targetHost: string;
  statusCode: number;
  tlsProtocol: string;
  issueCount: number;
  summary: string;
}

export interface VerifiedAsset {
  id: string;
  hostname: string;
  environment: 'Production' | 'Staging' | 'Sandbox';
  owner: string;
  authorizedBy: string;
}

export interface SecurityAuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  resource: string;
  outcome: 'allowed' | 'blocked';
}

export interface ManagedUserRecord {
  id: string;
  displayName: string;
  email: string;
  department: string;
  jobTitle: string;
  role: UserRole;
  phone: string;
  status: 'Active' | 'Suspended' | 'Pending';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPasswordStatus {
  envConfigured: boolean;
  hasClaimedPassword: boolean;
  unlocked: boolean;
}

export interface DatabaseSummaryStats {
  managedUsersCount: number;
  complianceSnapshotsCount: number;
  adminCredentialClaimed: boolean;
  databasePath: string;
}

