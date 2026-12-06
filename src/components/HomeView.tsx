import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  Target,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { PUBLIC_PAGE_LINKS } from '../data/awarenessData';
import {
  AuditReportFinding,
  MonitoredSystem,
  NextTarget,
  PublicPageId,
  SystemAssessment,
  UserProfile,
} from '../types/owasp';
import { PublicPortalPages } from './PublicPortalPages';

interface HomeViewProps {
  userProfile: UserProfile | null;
  authLoading: boolean;
  authError: string | null;
  onGoogleLogin: () => Promise<void>;
  onGoogleRegister: (details: {
    displayName: string;
    department: string;
    jobTitle: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onEnterWorkspace: () => void;
  systems: MonitoredSystem[];
  assessments: SystemAssessment[];
  reports: AuditReportFinding[];
  targets: NextTarget[];
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  userProfile,
  authLoading,
  authError,
  onGoogleLogin,
  onGoogleRegister,
  onSignOut,
  onEnterWorkspace,
  systems,
  assessments,
  reports,
  targets,
  darkMode,
  onToggleDarkMode,
}) => {
  const [activePublicPage, setActivePublicPage] = useState<PublicPageId>('home');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [department, setDepartment] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [localValidationError, setLocalValidationError] = useState<string | null>(null);

  const applicable2025 = assessments.filter(
    (a) => a.cycle === '2025' && a.status !== 'not_applicable'
  );
  const mitigated2025 = applicable2025.filter((a) => a.status === 'mitigated').length;
  const compliancePct =
    applicable2025.length > 0
      ? Math.round((mitigated2025 / applicable2025.length) * 100)
      : 0;
  const openFindingsCount = reports.filter((r) => r.status !== 'Verified').length;

  const navigatePublic = (page: PublicPageId) => {
    setActivePublicPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalValidationError(null);
    if (!displayName.trim() || !department.trim() || !jobTitle.trim()) {
      setLocalValidationError('Please complete your full name, department, and role title.');
      return;
    }
    await onGoogleRegister({
      displayName: displayName.trim(),
      department: department.trim(),
      jobTitle: jobTitle.trim(),
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => navigatePublic('home')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white font-display whitespace-nowrap shrink-0"
          >
            Sentinel OWASP
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => navigatePublic('home')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activePublicPage === 'home' ? 'text-blue-600 dark:text-blue-400 font-semibold' : ''
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => navigatePublic('awareness')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activePublicPage === 'awareness' ? 'text-blue-600 dark:text-blue-400 font-semibold' : ''
              }`}
            >
              Awareness
            </button>
            <button
              type="button"
              onClick={() => navigatePublic('owasp_education')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activePublicPage === 'owasp_education' ? 'text-blue-600 dark:text-blue-400 font-semibold' : ''
              }`}
            >
              OWASP Guide
            </button>
            <button
              type="button"
              onClick={() => navigatePublic('quiz')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activePublicPage === 'quiz' ? 'text-blue-600 dark:text-blue-400 font-semibold' : ''
              }`}
            >
              Quiz
            </button>
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {darkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            {userProfile ? (
              <button
                onClick={onEnterWorkspace}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {userProfile.role === 'admin' ? 'Open Admin Panel' : 'Open User Panel'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActivePublicPage('home');
                  setTimeout(() => {
                    document.getElementById('auth-portal')?.scrollIntoView({ behavior: 'smooth' });
                  }, 50);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Sign In / Register
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {activePublicPage !== 'home' ? (
          <PublicPortalPages
            activePage={activePublicPage}
            onNavigatePage={navigatePublic}
          />
        ) : (
          <>
            {/* Hero + Integrated Login / Register Portal */}
            <section className="max-w-[1440px] mx-auto px-6 py-12 lg:py-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
                {/* Left Hero Column */}
                <div className="lg:col-span-7 flex flex-col justify-between space-y-8">
                  <div className="space-y-5">
                    <div className="text-xs font-mono text-blue-600 dark:text-blue-400 font-semibold">
                      OWASP Top 10 Governance · 2013 / 2017 / 2021 / 2025 Cycles
                    </div>
                    <h1
                      className="font-display font-bold tracking-tight text-slate-900 dark:text-white max-w-2xl"
                      style={{
                        fontSize: 'clamp(2.15rem, 3.6vw, 3.35rem)',
                        lineHeight: 1.12,
                        textWrap: 'balance',
                      }}
                    >
                      Track every 4-year OWASP shift and verify mitigation across all systems.
                    </h1>
                    <p className="text-base text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                      Sentinel OWASP pairs a public cybersecurity awareness curriculum with a
                      private researcher workspace for 4-year OWASP tracking, Android Mobile
                      Security Lab, static APK MASVS analysis, and authorized network auditing.
                    </p>
                  </div>

                  {/* Quantitative Proof Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {compliancePct}%
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        2025 Baseline Posture
                      </div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {systems.length}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Monitored Systems
                      </div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {openFindingsCount}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Open Report Findings
                      </div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        2029
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Next 4-Year Cycle Target
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Login & Register Portal */}
                <div
                  id="auth-portal"
                  className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between"
                >
                  {userProfile ? (
                    <div className="space-y-6 my-auto">
                      <div className="space-y-1.5">
                        <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                          Authenticated Session ·{' '}
                          {userProfile.role === 'admin' ? 'Admin Panel' : 'User Panel'}
                        </div>
                        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                          Welcome, {userProfile.displayName}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {userProfile.email} · {userProfile.department} · {userProfile.jobTitle}
                        </p>
                      </div>

                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {userProfile.role === 'admin' ? (
                          <div className="flex items-start gap-2.5">
                            <ShieldCheck
                              className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              <strong>Administrator Access Active:</strong> Full write access to
                              compliance matrices, Mobile Lab, APK &amp; Network Security, Next
                              Targets, and user role governance.
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-start gap-2.5">
                            <Lock
                              className="w-4 h-4 text-slate-500 mt-0.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              <strong>Standard User Access:</strong> Read-only access to shared OWASP
                              matrices, reports, and Next Targets, plus private researcher access to
                              your own Mobile Lab &amp; authorized scans.
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3">
                        <button
                          onClick={onEnterWorkspace}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                        >
                          <span>
                            {userProfile.role === 'admin'
                              ? 'Enter Admin Panel'
                              : 'Enter User Panel'}
                          </span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          onClick={onSignOut}
                          className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
                        >
                          Sign Out
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="flex items-center justify-between gap-3">
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                          {authMode === 'login'
                            ? 'Researcher & Admin Sign In'
                            : 'Register Security Account'}
                        </h2>
                        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                          <button
                            type="button"
                            onClick={() => {
                              setAuthMode('login');
                              setLocalValidationError(null);
                            }}
                            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                              authMode === 'login'
                                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Login
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAuthMode('register');
                              setLocalValidationError(null);
                            }}
                            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                              authMode === 'register'
                                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Register
                          </button>
                        </div>
                      </div>

                      {(authError || localValidationError) && (
                        <div
                          role="alert"
                          className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
                        >
                          {localValidationError || authError}
                        </div>
                      )}

                      {authMode === 'login' ? (
                        <div className="space-y-4">
                          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                            Sign in with your verified Google account to access the private
                            compliance dashboard, Android Mobile Security Lab, APK Analyzer, and
                            authorized network testing tools.
                          </p>

                          <button
                            type="button"
                            disabled={authLoading}
                            onClick={onGoogleLogin}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
                          >
                            <LogIn className="w-4 h-4" aria-hidden="true" />
                            <span>{authLoading ? 'Signing in...' : 'Sign In with Google'}</span>
                          </button>

                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                            New to Sentinel OWASP? Switch to{' '}
                            <button
                              type="button"
                              onClick={() => setAuthMode('register')}
                              className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                            >
                              Register
                            </button>{' '}
                            to enroll your profile.
                          </div>
                        </div>
                      ) : (
                        <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                              Full Name
                            </label>
                            <input
                              type="text"
                              required
                              maxLength={80}
                              value={displayName}
                              onChange={(e) => setDisplayName(e.target.value)}
                              placeholder="e.g. Jordan Patel"
                              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Department / Team
                              </label>
                              <input
                                type="text"
                                required
                                maxLength={80}
                                value={department}
                                onChange={(e) => setDepartment(e.target.value)}
                                placeholder="e.g. Platform Security"
                                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Job Title
                              </label>
                              <input
                                type="text"
                                required
                                maxLength={80}
                                value={jobTitle}
                                onChange={(e) => setJobTitle(e.target.value)}
                                placeholder="e.g. Staff Engineer"
                                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                              />
                            </div>
                          </div>

                          <button
                            type="submit"
                            disabled={authLoading}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
                          >
                            <UserPlus className="w-4 h-4" aria-hidden="true" />
                            <span>
                              {authLoading ? 'Creating account...' : 'Register with Google'}
                            </span>
                          </button>

                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                            New accounts receive standard User Panel access by default. Shared
                            compliance &amp; asset scope modifications require Admin privileges.
                          </p>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Executive Summary Section */}
            <section
              id="summary"
              className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60"
            >
              <div className="max-w-[1440px] mx-auto px-6 py-12 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                      Executive Summary: 4-Year OWASP Cycle Shifts
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                      Key changes tracked from the latest OWASP Top 10:2025 publication relative to
                      2021, 2017, and 2013.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigatePublic('owasp_education')}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap self-start sm:self-auto"
                  >
                    Explore full OWASP Education Hub
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60">
                    <div className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
                      A01:2025 · Rank #1
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5">
                      Broken Access Control &amp; SSRF
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                      Retains #1 overall position and absorbs Server-Side Request Forgery (A10:2021)
                      into unified access and egress policies.
                    </p>
                  </div>

                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60">
                    <div className="text-xs font-mono font-semibold text-red-600 dark:text-red-400">
                      A02:2025 · +3 Rank Surge
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5">
                      Security Misconfiguration
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                      Climbed from #5 in 2021 to #2 in 2025 driven by cloud IAM sprawl, container
                      defaults, and exposed service consoles.
                    </p>
                  </div>

                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60">
                    <div className="text-xs font-mono font-semibold text-amber-600 dark:text-amber-400">
                      A03:2025 · Expanded Scope
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5">
                      Software Supply Chain Failures
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                      Expanded from Vulnerable Components (#6 in 2021) to #3, covering SBOMs,
                      transitive CVEs, and CI/CD build provenance.
                    </p>
                  </div>

                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60">
                    <div className="text-xs font-mono font-semibold text-rose-600 dark:text-rose-400">
                      A10:2025 · New Category
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5">
                      Mishandling of Exceptional Conditions
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                      Newly added in 2025 to eliminate fail-open error states, unhandled async
                      boundaries, and verbose exception leakage.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Next Target Roadmap Section */}
            <section id="next-target" className="border-t border-slate-200 dark:border-slate-800">
              <div className="max-w-[1440px] mx-auto px-6 py-12 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                      Next Target: Upcoming Remediation &amp; 2029 Cycle Milestones
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                      Active quarterly mitigation targets and long-range readiness benchmarks across
                      all systems.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    Target modifications restricted to Admin
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {targets.map((tgt) => {
                    const progressWidth = Math.min(
                      100,
                      Math.round((tgt.currentScore / Math.max(1, tgt.targetScore)) * 100)
                    );
                    return (
                      <div
                        key={tgt.id}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-3 text-xs font-mono text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-blue-600 dark:text-blue-400">
                            {tgt.owaspRef} · {tgt.targetCycle}
                          </span>
                          <span>
                            {tgt.status} · Due {tgt.dueDate}
                          </span>
                        </div>

                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                          {tgt.title}
                        </h3>

                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {tgt.description}
                        </p>

                        <div className="pt-1">
                          <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
                            <span className="text-slate-600 dark:text-slate-400">
                              Current: {tgt.currentScore}%
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              Goal: {tgt.targetScore}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${
                                tgt.status === 'Achieved'
                                  ? 'bg-emerald-600'
                                  : 'bg-blue-600 dark:bg-blue-500'
                              }`}
                              style={{ width: `${progressWidth}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Admin Panel vs User Panel Role Governance */}
            <section
              id="panels"
              className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60"
            >
              <div className="max-w-[1440px] mx-auto px-6 py-12">
                <div className="mb-6">
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                    Public Awareness &amp; Role-Governed Private Panels
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Every sensitive evidence record and compliance write is guarded by Firebase
                    authentication and hardened Firestore security rules.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/60 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <UserCheck className="w-4 h-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                      <span>User Panel · Read-Only Compliance + Private Lab</span>
                    </div>
                    <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 pt-1">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                        Inspect 2013–2025 OWASP evolution, systems posture, and Next Targets
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                        Pair owned Android devices &amp; run authorized static APK / HAR checks
                      </li>
                      <li className="flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        Shared compliance matrices, verified assets, and targets are read-only
                      </li>
                    </ul>
                  </div>

                  <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/60 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                      <span>Admin Panel · Full Modification &amp; Scope Governance</span>
                    </div>
                    <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 pt-1">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                        Modify system OWASP assessments, audit reports, and Next Targets
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                        Approve Verified Assets scope for mobile network inspections
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                        Manage registered researcher roles and cloud baseline sync
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Public 15-Page Directory Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 py-10 px-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-[1440px] mx-auto space-y-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
            {(['Core', 'Topics', 'Practice', 'Legal'] as const).map((group) => (
              <div key={group} className="space-y-2.5">
                <div className="font-semibold text-slate-900 dark:text-white">{group}</div>
                <ul className="space-y-1.5">
                  {PUBLIC_PAGE_LINKS.filter((l) => l.group === group).map((link) => (
                    <li key={link.id}>
                      <button
                        type="button"
                        onClick={() => navigatePublic(link.id)}
                        className={`hover:text-blue-600 dark:hover:text-blue-400 transition-colors text-left ${
                          activePublicPage === link.id
                            ? 'text-blue-600 dark:text-blue-400 font-medium'
                            : ''
                        }`}
                      >
                        {link.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span>Sentinel OWASP · Public Cybersecurity Awareness &amp; Private Compliance Platform</span>
            <span>Standards Covered: OWASP Top 10 (2013–2025) · OWASP MASVS / MASTG</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
