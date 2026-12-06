import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lock,
  Mail,
  Send,
  Shield,
  Smartphone,
} from 'lucide-react';
import { CYBERSECURITY_QUIZ, PHISHING_EXAMPLES } from '../data/awarenessData';
import { CYCLE_METADATA, OWASP_CATEGORIES, OWASP_CYCLES } from '../data/owaspData';
import { OwaspCycleYear, PublicPageId } from '../types/owasp';

interface PublicPortalPagesProps {
  activePage: Exclude<PublicPageId, 'home'>;
  onNavigatePage: (page: PublicPageId) => void;
}

export const PublicPortalPages: React.FC<PublicPortalPagesProps> = ({
  activePage,
  onNavigatePage,
}) => {
  // Phishing inspector state
  const [revealedPhishIds, setRevealedPhishIds] = useState<string[]>([]);

  // Password analyzer state (sample-only educational checker)
  const [samplePhrase, setSamplePhrase] = useState('');

  // OWASP education cycle state
  const [eduCycle, setEduCycle] = useState<OwaspCycleYear>('2025');

  // Quiz state
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState('General Inquiry');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSending, setContactSending] = useState(false);
  const [contactReceipt, setContactReceipt] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);

  const toggleRevealPhish = (id: string) => {
    setRevealedPhishIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // Evaluate sample phrase characteristics purely in memory (never transmitted or stored)
  const evalPasswordSample = (val: string) => {
    const length = val.length;
    const hasUpper = /[A-Z]/.test(val);
    const hasLower = /[a-z]/.test(val);
    const hasDigit = /\d/.test(val);
    const hasSymbol = /[^A-Za-z0-9]/.test(val);
    const commonPatterns = ['password', '123456', 'qwerty', 'admin', 'welcome'].some((p) =>
      val.toLowerCase().includes(p)
    );
    let score = 0;
    if (length >= 12) score += 2;
    else if (length >= 8) score += 1;
    if (hasUpper && hasLower) score += 1;
    if (hasDigit) score += 1;
    if (hasSymbol) score += 1;
    if (commonPatterns) score = Math.max(0, score - 2);
    return { length, hasUpper, hasLower, hasDigit, hasSymbol, commonPatterns, score };
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactReceipt(null);
    setContactSending(true);
    try {
      const resp = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          topic: contactTopic,
          message: contactMessage,
        }),
      });
      const data = (await resp.json()) as { receiptId?: string; error?: string };
      if (!resp.ok) {
        setContactError(data.error || 'Unable to submit message.');
      } else {
        setContactReceipt(data.receiptId || 'RECEIVED');
        setContactName('');
        setContactEmail('');
        setContactMessage('');
      }
    } catch {
      setContactError('Network error submitting inquiry.');
    } finally {
      setContactSending(false);
    }
  };

  const quizScore = CYBERSECURITY_QUIZ.reduce(
    (acc, q) => (answers[q.id] === q.correctIndex ? acc + 1 : acc),
    0
  );

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-10 space-y-8">
      {activePage === 'about' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-mono text-blue-600 dark:text-blue-400 font-semibold">
              Public Documentation · About
            </div>
            <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
              About Sentinel OWASP
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Sentinel OWASP combines a public cybersecurity awareness curriculum with a private,
              role-governed compliance and mobile security testing workbench built around the 4-year
              OWASP Top 10 lifecycle (2013–2025) and OWASP MASVS/MASTG mobile standards.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                4-Year Standards Continuity
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Tracks how categories merge, rise, or emerge every 4 years so engineering teams never
                lose sight of historical controls while adopting 2025 requirements like A10
                Exceptional Conditions.
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Authorized Mobile Security Lab
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Pairs owned Android test devices via QR codes or local USB ADB bridges, inspects
                static APK manifests without executing untrusted binaries, and audits TLS/HAR traffic.
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Strict Public / Private Separation
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Educational awareness pages remain open to all visitors, while vulnerability
                evidence, APK reports, and compliance matrices require authenticated authorization.
              </p>
            </div>
          </div>
        </div>
      )}

      {activePage === 'awareness' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-mono text-blue-600 dark:text-blue-400 font-semibold">
              Public Curriculum · Hub
            </div>
            <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
              Cybersecurity Awareness Center
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Explore practical defensive guides covering phishing identification, credential hygiene,
              Android mobile hardening, web transport defenses, and OWASP Top 10 engineering principles.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { id: 'phishing' as const, title: 'Phishing Awareness', desc: 'Inspect real-world social engineering red flags with interactive email breakdowns.' },
              { id: 'password' as const, title: 'Password & Passkey Security', desc: 'Test sample passphrase strength locally and learn FIDO2/WebAuthn phishing resistance.' },
              { id: 'mobile_security' as const, title: 'Mobile Security (MASVS)', desc: 'Understand Android manifest hardening, permissions, and safe ADB debugging boundaries.' },
              { id: 'web_security' as const, title: 'Web Security Fundamentals', desc: 'Review HTTPS, HSTS, CSP, secure cookie attributes, and SSRF protections.' },
              { id: 'owasp_education' as const, title: 'OWASP Top 10 Education', desc: 'Explore every category across the 2013, 2017, 2021, and 2025 4-year cycles.' },
              { id: 'quiz' as const, title: 'Cybersecurity Quiz', desc: 'Validate your defensive knowledge across 10 interactive scenario questions.' },
            ].map((card) => (
              <button
                key={card.id}
                onClick={() => onNavigatePage(card.id)}
                className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 rounded-xl p-5 transition-colors"
              >
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {card.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  {card.desc}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {activePage === 'phishing' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-mono text-blue-600 dark:text-blue-400 font-semibold">
              Awareness Lab · Simulation
            </div>
            <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
              Phishing Awareness &amp; Red-Flag Inspector
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
              Review these simulated corporate phishing lures. Click &ldquo;Reveal Red Flags&rdquo; on
              each message to inspect social engineering and domain spoofing indicators. No credentials
              are ever requested or collected here.
            </p>
          </div>

          <div className="space-y-4">
            {PHISHING_EXAMPLES.map((ex) => {
              const revealed = revealedPhishIds.includes(ex.id);
              return (
                <div
                  key={ex.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="space-y-1">
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>From: {ex.sender}</span>
                      </div>
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                        {ex.subject}
                      </h2>
                    </div>
                    <button
                      onClick={() => toggleRevealPhish(ex.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0 self-start"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      {revealed ? 'Hide Red Flags' : 'Reveal Red Flags'}
                    </button>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-4 rounded-lg border border-slate-200/70 dark:border-slate-800">
                    {ex.body}
                  </p>

                  {revealed && (
                    <div className="space-y-2 pt-1">
                      <div className="text-xs font-semibold text-red-700 dark:text-red-400">
                        Identified Phishing Indicators:
                      </div>
                      <ul className="space-y-1.5">
                        {ex.redFlags.map((flag, i) => (
                          <li
                            key={i}
                            className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2"
                          >
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{flag}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activePage === 'password' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-mono text-blue-600 dark:text-blue-400 font-semibold">
              Credential Hygiene
            </div>
            <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
              Password &amp; Passkey Security
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
              Use long, unique passphrases stored in a reputable password manager and pair every
              important account with phishing-resistant MFA (WebAuthn/FIDO2 passkeys or hardware keys).
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 max-w-2xl">
            <div className="p-3 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Educational Sandbox Notice:</strong> Never type your real corporate or
                personal passwords into any online checker. Type a made-up example phrase below to
                inspect how character diversity and length affect strength locally in your browser.
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Example Passphrase (Evaluated Locally Only — Never Sent or Saved)
              </label>
              <input
                type="text"
                value={samplePhrase}
                onChange={(e) => setSamplePhrase(e.target.value)}
                placeholder="e.g. Correct-Horse-Battery-42!"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            {samplePhrase.length > 0 && (() => {
              const r = evalPasswordSample(samplePhrase);
              const label =
                r.score >= 4 ? 'Strong Example' : r.score >= 2 ? 'Moderate Example' : 'Weak Example';
              return (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Assessment: {label} ({r.length} characters)
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-slate-600 dark:text-slate-400">
                    <div>Length &ge; 12: {r.length >= 12 ? 'Yes' : 'No'}</div>
                    <div>Upper &amp; Lowercase: {r.hasUpper && r.hasLower ? 'Yes' : 'No'}</div>
                    <div>Digits included: {r.hasDigit ? 'Yes' : 'No'}</div>
                    <div>Symbols included: {r.hasSymbol ? 'Yes' : 'No'}</div>
                  </div>
                  {r.commonPatterns && (
                    <div className="text-red-600 dark:text-red-400">
                      Contains a predictable dictionary/keyboard pattern.
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {activePage === 'mobile_security' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-mono text-blue-600 dark:text-blue-400 font-semibold">
              OWASP MASVS / MASTG
            </div>
            <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
              Android &amp; Mobile Security
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Mobile applications operate on user-controlled hardware and untrusted Wi-Fi/cellular
              networks. Securing Android apps requires hardening manifest boundaries, encrypting
              sensitive storage via Android Keystore, and enforcing TLS verification.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Smartphone className="w-4 h-4 text-blue-600" aria-hidden="true" />
                <span>Manifest &amp; IPC Hardening</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Set <code>android:debuggable=&quot;false&quot;</code>, <code>android:allowBackup=&quot;false&quot;</code>,
                and restrict <code>android:exported=&quot;true&quot;</code> activities/services with
                signature-level permissions.
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Shield className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>Safe ADB &amp; Browser Testing Boundaries</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Browsers cannot directly inspect system internals due to OS sandboxing. Use authorized
                USB debugging with a local ADB bridge strictly on localhost—never expose ADB to the
                internet.
              </p>
            </div>
          </div>
        </div>
      )}

      {activePage === 'web_security' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-mono text-blue-600 dark:text-blue-400 font-semibold">
              HTTP &amp; Transport Hardening
            </div>
            <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
              Web Security Architecture
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Modern web defenses layer transport security (TLS 1.3 + HSTS), browser execution
              boundaries (CSP, X-Content-Type-Options), strict session cookies (HttpOnly, Secure,
              SameSite), and server-side SSRF &amp; authorization controls.
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {[
              ['Strict-Transport-Security', 'Forces browsers to connect exclusively via HTTPS, preventing SSL-stripping downgrades.'],
              ['Content-Security-Policy', 'Restricts script, style, and frame sources to mitigate Cross-Site Scripting (XSS) impact.'],
              ['HttpOnly + Secure + SameSite', 'Protects session cookies from JavaScript exfiltration, cleartext transit, and CSRF.'],
              ['SSRF DNS & IP Validation', 'Blocks server-side fetches targeting loopback, private RFC1918, or cloud metadata endpoints (169.254.169.254).'],
            ].map(([title, desc]) => (
              <div key={title} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                  {title}
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-300 max-w-xl">{desc}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activePage === 'owasp_education' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-mono text-blue-600 dark:text-blue-400 font-semibold">
                4-Year Standards Guide
              </div>
              <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
                OWASP Top 10 Education ({eduCycle})
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {CYCLE_METADATA[eduCycle].keyTheme}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start">
              {OWASP_CYCLES.map((yr) => (
                <button
                  key={yr}
                  onClick={() => setEduCycle(yr)}
                  className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors ${
                    eduCycle === yr
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {OWASP_CATEGORIES.filter((c) => c.cycle === eduCycle)
              .sort((a, b) => a.rank - b.rank)
              .map((cat) => (
                <div
                  key={cat.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2"
                >
                  <div className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
                    {cat.id} · {cat.rankDeltaLabel}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {cat.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {cat.summary}
                  </p>
                </div>
              ))}
          </div>
        </div>
      )}

      {activePage === 'quiz' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-mono text-blue-600 dark:text-blue-400 font-semibold">
                Knowledge Check
              </div>
              <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
                Cybersecurity &amp; OWASP Quiz
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Answer all 10 scenario questions covering OWASP 2025, phishing, mobile hardening, and responsible disclosure.
              </p>
            </div>
            {quizSubmitted && (
              <div className="font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                Score: {quizScore} / {CYBERSECURITY_QUIZ.length}
              </div>
            )}
          </div>

          <div className="space-y-4">
            {CYBERSECURITY_QUIZ.map((q, idx) => (
              <div
                key={q.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  Question {idx + 1} · {q.topic}
                </div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {q.question}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = answers[q.id] === optIdx;
                    const isCorrect = q.correctIndex === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() =>
                          !quizSubmitted && setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                        }
                        className={`text-left px-3.5 py-2.5 text-xs rounded-lg border transition-colors ${
                          quizSubmitted
                            ? isCorrect
                              ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-medium'
                              : selected
                              ? 'border-red-400 bg-red-50/70 dark:bg-red-950/40 text-red-900 dark:text-red-200'
                              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                            : selected
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 font-medium'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {quizSubmitted && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                    <strong>Explanation:</strong> {q.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {!quizSubmitted ? (
              <button
                onClick={() => setQuizSubmitted(true)}
                className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                Submit Quiz
              </button>
            ) : (
              <button
                onClick={() => {
                  setAnswers({});
                  setQuizSubmitted(false);
                }}
                className="px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Retake Quiz
              </button>
            )}
          </div>
        </div>
      )}

      {activePage === 'best_practices' && (
        <div className="space-y-5">
          <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
            Security Best Practices Checklist
          </h1>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {[
              'Enforce least-privilege RBAC and verify object ownership server-side on every endpoint.',
              'Keep secrets out of client bundles and source control; rotate KMS keys automatically.',
              'Generate CycloneDX/SPDX SBOMs and block known critical CVEs in CI/CD.',
              'Harden Android release builds (debuggable=false, allowBackup=false, strict Network Security Config).',
              'Validate public target scopes and block private/loopback IP ranges to eliminate SSRF.',
              'Design fail-closed error handling (A10:2025) so timeouts never bypass authorization.',
            ].map((item, idx) => (
              <div key={idx} className="p-4 flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activePage === 'bug_bounty' && (
        <div className="space-y-5">
          <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
            Bug Bounty Learning Guide
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
            Effective security research begins with strict scope discipline, non-destructive proof-of-concept
            verification, and clear remediation-focused reporting.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              ['01. Verify Scope First', 'Confirm exact in-scope domains, mobile package IDs, and excluded endpoints before sending any test traffic.'],
              ['02. Write Actionable Reports', 'Document affected OWASP/MASVS control, minimal reproduction steps, impact assessment, and recommended fix.'],
              ['03. Respect Rate & Privacy Limits', 'Avoid automated noisy scanners on production apps and never access or store other users’ personal records.'],
            ].map(([title, body]) => (
              <div key={title} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activePage === 'responsible_disclosure' && (
        <div className="space-y-5 max-w-3xl">
          <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
            Responsible &amp; Coordinated Disclosure Policy
          </h1>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              Sentinel OWASP supports coordinated vulnerability disclosure. Researchers acting in good
              faith within approved asset scope will receive timely acknowledgment and remediation tracking.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs">
              <li>Test only verified, explicitly authorized assets and owned mobile applications.</li>
              <li>Do not perform denial-of-service, spam, social engineering of staff, or arbitrary IP scanning.</li>
              <li>Report suspected vulnerabilities promptly through our Contact / VDP channel without public disclosure prior to fix verification.</li>
            </ul>
          </div>
        </div>
      )}

      {activePage === 'contact' && (
        <div className="space-y-5 max-w-xl">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
              Contact &amp; Disclosure Intake
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Submit general inquiries, awareness program questions, or coordinated vulnerability disclosures.
            </p>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            {contactError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                {contactError}
              </div>
            )}
            {contactReceipt && (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300">
                Message received. Reference ID: <span className="font-mono font-semibold">{contactReceipt}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Topic
              </label>
              <select
                value={contactTopic}
                onChange={(e) => setContactTopic(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="General Inquiry">General Inquiry</option>
                <option value="Responsible Disclosure">Responsible Disclosure</option>
                <option value="Cybersecurity Awareness">Cybersecurity Awareness</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Message
              </label>
              <textarea
                rows={4}
                required
                minLength={10}
                maxLength={2000}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={contactSending}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{contactSending ? 'Sending...' : 'Send Inquiry'}</span>
            </button>
          </form>
        </div>
      )}

      {activePage === 'privacy' && (
        <div className="space-y-4 max-w-3xl">
          <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
            Privacy Policy
          </h1>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              Public awareness pages, educational quizzes, and client-side example checkers collect no
              personal credentials or sensitive tracking profiles.
            </p>
            <p>
              Private workspace records—including registered mobile device metadata, static APK
              reports, and authorized network evidence—are isolated per authenticated account owner and
              workspace administrators via strict database security rules. Users can export their
              data or delete their account at any time from the Privacy &amp; Governance tab.
            </p>
          </div>
        </div>
      )}

      {activePage === 'terms' && (
        <div className="space-y-4 max-w-3xl">
          <h1 className="text-3xl font-bold font-display text-slate-900 dark:text-white">
            Terms and Conditions
          </h1>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              By accessing Sentinel OWASP private testing tools, you affirm that you hold explicit
              legal authorization to inspect every uploaded APK binary, HAR/Burp capture, Android test
              device, and target domain.
            </p>
            <p>
              Unauthorized scanning, testing of third-party infrastructure outside approved scope, or
              attempting to scan internal/private IP space is strictly prohibited and logged.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
