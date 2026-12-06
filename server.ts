import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import JSZip from 'jszip';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

// Initialize Firebase Admin ONLY for ID token verification (no IAM required)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const PAIRING_SECRET =
  process.env.PAIRING_SECRET && process.env.PAIRING_SECRET.length >= 16
    ? process.env.PAIRING_SECRET
    : crypto.randomBytes(32).toString('hex');

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// ==================== SQLITE SERVER DATABASE ====================
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbFilePath = path.join(dataDir, 'sentinel.db');
const sqliteDb = new DatabaseSync(dbFilePath);
sqliteDb.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    updated_by_email TEXT,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS managed_users (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    department TEXT NOT NULL,
    job_title TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
    phone TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Suspended', 'Pending')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS compliance_snapshots (
    id TEXT PRIMARY KEY,
    record_type TEXT NOT NULL,
    title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

function hashPasswordScrypt(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPasswordScrypt(password: string, salt: string, expectedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyEnvAdminPassword(candidate: string, configured: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

function getAdminCredentialRow():
  | { id: number; password_hash: string; salt: string; updated_by_email: string | null; updated_at: string }
  | undefined {
  return sqliteDb
    .prepare('SELECT id, password_hash, salt, updated_by_email, updated_at FROM admin_credentials WHERE id = 1')
    .get() as
    | { id: number; password_hash: string; salt: string; updated_by_email: string | null; updated_at: string }
    | undefined;
}

function signAdminSessionToken(uid: string, email: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + 2 * 60 * 60 * 1000; // 2 hours
  const payload = Buffer.from(
    JSON.stringify({
      uid,
      email,
      exp: expiresAt,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', PAIRING_SECRET).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminSessionToken(token: string, expectedUid: string): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', PAIRING_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid: string;
      exp: number;
    };
    if (!decoded || decoded.uid !== expectedUid || Date.now() > decoded.exp) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// ==================== RATE LIMITING & CONCURRENCY ====================
interface RateBucket {
  count: number;
  resetAt: number;
}
const rateMap = new Map<string, RateBucket>();
const activeInspections = new Map<string, number>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateMap.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

// ==================== SSRF PROTECTION HELPERS ====================
function isPrivateOrReservedIPv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 127) return true; // Loopback 127.0.0.0/8
  if (a === 169 && b === 254) return true; // Link-local / Metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast & Reserved
  return false;
}

function isPrivateOrReservedIP(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (net.isIPv4(normalized)) {
    return isPrivateOrReservedIPv4(normalized);
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('::ffff:')) {
      const v4Part = normalized.replace('::ffff:', '');
      if (net.isIPv4(v4Part)) return isPrivateOrReservedIPv4(v4Part);
    }
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (normalized.startsWith('ff')) return true; // Multicast
    return false;
  }
  return true;
}

async function validatePublicTargetUrl(rawUrl: string): Promise<{ url: URL; resolvedIp: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid target URL format.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http: and https: protocols are permitted.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Embedded URL credentials are not permitted.');
  }

  const host = parsed.hostname.toLowerCase();
  const blockedHosts = ['localhost', 'localhost.localdomain', 'metadata.google.internal'];
  if (
    blockedHosts.includes(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Scanning localhost or internal hostnames is prohibited.');
  }

  // Block direct IP literals to prevent IP-based internal scanning
  if (net.isIP(host) !== 0) {
    throw new Error('Scanning arbitrary raw IP addresses is prohibited. Provide a verified domain name.');
  }

  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Target domain could not be resolved via public DNS.');
  }

  for (const rec of records) {
    if (isPrivateOrReservedIP(rec.address)) {
      throw new Error('Target domain resolves to a private or reserved network address (blocked by SSRF guard).');
    }
  }

  return { url: parsed, resolvedIp: records[0].address };
}

// ==================== STATIC APK / AXML PARSER ====================
function extractStringsFromBuffer(buf: Buffer): string[] {
  const found = new Set<string>();

  // Extract ASCII printable strings (length >= 4)
  let asciiRun = '';
  for (let i = 0; i < buf.length; i++) {
    const ch = buf[i];
    if (ch >= 32 && ch <= 126) {
      asciiRun += String.fromCharCode(ch);
    } else {
      if (asciiRun.length >= 4) found.add(asciiRun);
      asciiRun = '';
    }
  }
  if (asciiRun.length >= 4) found.add(asciiRun);

  // Extract UTF-16LE strings (common in Android binary AXML string pool)
  let utf16Run = '';
  for (let i = 0; i + 1 < buf.length; i += 2) {
    const lo = buf[i];
    const hi = buf[i + 1];
    if (hi === 0 && lo >= 32 && lo <= 126) {
      utf16Run += String.fromCharCode(lo);
    } else {
      if (utf16Run.length >= 4) found.add(utf16Run);
      utf16Run = '';
    }
  }
  if (utf16Run.length >= 4) found.add(utf16Run);

  return Array.from(found);
}

interface AuthedRequest extends Request {
  uid?: string;
  userEmail?: string;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication token required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.uid = decoded.uid;
    req.userEmail = decoded.email;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function requireAdminUnlocked(req: AuthedRequest, res: Response, next: NextFunction) {
  const adminToken = req.headers['x-admin-token'];
  if (typeof adminToken !== 'string' || !req.uid || !verifyAdminSessionToken(adminToken, req.uid)) {
    res.status(403).json({ error: 'Admin password unlock required to access or modify Admin Panel data.' });
    return;
  }
  next();
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (IS_PROD || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Strict CORS allowlist
  const configuredOrigins = new Set<string>(
    [
      process.env.APP_URL,
      ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]
      .map((s) => (s || '').trim())
      .filter(Boolean)
  );

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const hostOrigin = `${req.protocol}://${req.get('host')}`;
      if (configuredOrigins.has(origin) || origin === hostOrigin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Token');
      } else {
        res.status(403).json({ error: 'Origin not permitted by CORS policy.' });
        return;
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '30mb' }));

  // ==================== PUBLIC API ====================
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.post('/api/public/contact', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`contact:${ip}`, 5, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many contact submissions. Please try again later.' });
      return;
    }

    const { name, email, topic, message } = req.body as {
      name?: unknown;
      email?: unknown;
      topic?: unknown;
      message?: unknown;
    };

    if (
      typeof name !== 'string' ||
      name.trim().length < 2 ||
      name.trim().length > 100 ||
      typeof email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof message !== 'string' ||
      message.trim().length < 10 ||
      message.trim().length > 2000
    ) {
      res.status(400).json({ error: 'Please provide a valid name, email, and message (10–2000 chars).' });
      return;
    }

    const receiptId = `MSG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    res.status(201).json({
      receiptId,
      topic: typeof topic === 'string' ? topic.slice(0, 60) : 'General',
      receivedAt: new Date().toISOString(),
    });
  });

  // ==================== ADMIN PASSWORD & DATABASE API ====================
  app.get('/api/admin/status', requireAuth, (req: AuthedRequest, res) => {
    const envPass = (process.env.ADMIN_PASSWORD || '').trim();
    const envConfigured = envPass.length > 0;
    const row = getAdminCredentialRow();
    const adminToken = typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : '';
    const unlocked = Boolean(req.uid && adminToken && verifyAdminSessionToken(adminToken, req.uid));
    res.json({
      envConfigured,
      hasClaimedPassword: Boolean(row),
      unlocked,
    });
  });

  app.post('/api/admin/bootstrap-password', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.uid!;
    if (!checkRateLimit(`admin-boot:${uid}`, 5, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many setup attempts. Wait before retrying.' });
      return;
    }

    const envPass = (process.env.ADMIN_PASSWORD || '').trim();
    const existing = getAdminCredentialRow();
    if (envPass.length > 0 || existing) {
      res.status(409).json({ error: 'Admin password has already been configured. Sign in with the existing password.' });
      return;
    }

    const { password } = req.body as { password?: unknown };
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be between 8 and 128 characters.' });
      return;
    }

    const { hash, salt } = hashPasswordScrypt(password);
    const nowIso = new Date().toISOString();
    try {
      sqliteDb
        .prepare(
          'INSERT INTO admin_credentials (id, password_hash, salt, updated_by_email, updated_at) VALUES (1, ?, ?, ?, ?)'
        )
        .run(hash, salt, req.userEmail || uid, nowIso);
    } catch {
      res.status(409).json({ error: 'Admin password was already claimed.' });
      return;
    }

    const session = signAdminSessionToken(uid, req.userEmail || '');
    res.status(201).json({ adminToken: session.token, expiresAt: session.expiresAt });
  });

  app.post('/api/admin/verify-password', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.uid!;
    if (!checkRateLimit(`admin-login:${uid}`, 8, 5 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many password attempts. Please wait 5 minutes.' });
      return;
    }

    const { password } = req.body as { password?: unknown };
    if (typeof password !== 'string' || password.length === 0 || password.length > 128) {
      res.status(400).json({ error: 'Enter a valid Admin Password.' });
      return;
    }

    const envPass = (process.env.ADMIN_PASSWORD || '').trim();
    if (envPass.length > 0) {
      if (!verifyEnvAdminPassword(password, envPass)) {
        res.status(403).json({ error: 'Incorrect Admin Password.' });
        return;
      }
    } else {
      const row = getAdminCredentialRow();
      if (!row) {
        res.status(409).json({ error: 'No Admin Password has been claimed yet. Complete first-run setup.' });
        return;
      }
      if (!verifyPasswordScrypt(password, row.salt, row.password_hash)) {
        res.status(403).json({ error: 'Incorrect Admin Password.' });
        return;
      }
    }

    const session = signAdminSessionToken(uid, req.userEmail || '');
    res.json({ adminToken: session.token, expiresAt: session.expiresAt });
  });

  app.post('/api/admin/change-password', requireAuth, requireAdminUnlocked, (req: AuthedRequest, res) => {
    const envPass = (process.env.ADMIN_PASSWORD || '').trim();
    if (envPass.length > 0) {
      res.status(400).json({
        error: 'ADMIN_PASSWORD is managed by your environment secrets and overrides stored passwords.',
      });
      return;
    }

    const { currentPassword, newPassword } = req.body as {
      currentPassword?: unknown;
      newPassword?: unknown;
    };
    if (
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string' ||
      newPassword.length < 8 ||
      newPassword.length > 128
    ) {
      res.status(400).json({ error: 'Provide your current password and a new password (8–128 characters).' });
      return;
    }

    const row = getAdminCredentialRow();
    if (!row || !verifyPasswordScrypt(currentPassword, row.salt, row.password_hash)) {
      res.status(403).json({ error: 'Current Admin Password is incorrect.' });
      return;
    }

    const { hash, salt } = hashPasswordScrypt(newPassword);
    sqliteDb
      .prepare('UPDATE admin_credentials SET password_hash = ?, salt = ?, updated_by_email = ?, updated_at = ? WHERE id = 1')
      .run(hash, salt, req.userEmail || req.uid!, new Date().toISOString());

    res.json({ updated: true });
  });

  app.get('/api/admin/db/summary', requireAuth, requireAdminUnlocked, (_req, res) => {
    const usersCount = (sqliteDb.prepare('SELECT COUNT(*) as c FROM managed_users').get() as { c: number }).c;
    const snapshotsCount = (
      sqliteDb.prepare('SELECT COUNT(*) as c FROM compliance_snapshots').get() as { c: number }
    ).c;
    const credRow = getAdminCredentialRow();
    res.json({
      managedUsersCount: usersCount,
      complianceSnapshotsCount: snapshotsCount,
      adminCredentialClaimed: Boolean(credRow),
      databasePath: 'data/sentinel.db (SQLite WAL)',
    });
  });

  app.get('/api/admin/db/users', requireAuth, requireAdminUnlocked, (_req, res) => {
    const rows = sqliteDb
      .prepare(
        `SELECT id, display_name as displayName, email, department, job_title as jobTitle,
                role, phone, status, notes, created_at as createdAt, updated_at as updatedAt
         FROM managed_users ORDER BY updated_at DESC LIMIT 250`
      )
      .all();
    res.json({ users: rows });
  });

  app.post('/api/admin/db/users', requireAuth, requireAdminUnlocked, (req, res) => {
    const body = req.body as {
      id?: unknown;
      displayName?: unknown;
      email?: unknown;
      department?: unknown;
      jobTitle?: unknown;
      role?: unknown;
      phone?: unknown;
      status?: unknown;
      notes?: unknown;
    };

    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const department = typeof body.department === 'string' ? body.department.trim() : '';
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : '';
    const role = body.role === 'admin' ? 'admin' : 'user';
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : '';
    const status =
      body.status === 'Suspended' || body.status === 'Pending' ? body.status : 'Active';
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';

    if (
      displayName.length < 2 ||
      displayName.length > 80 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      department.length < 1 ||
      jobTitle.length < 1
    ) {
      res.status(400).json({ error: 'Valid display name, email, department, and job title are required.' });
      return;
    }

    const id =
      typeof body.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(body.id)
        ? body.id
        : `usr_${crypto.randomBytes(6).toString('hex')}`;
    const nowIso = new Date().toISOString();

    sqliteDb
      .prepare(
        `INSERT INTO managed_users (id, display_name, email, department, job_title, role, phone, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           display_name = excluded.display_name,
           department = excluded.department,
           job_title = excluded.job_title,
           role = excluded.role,
           phone = excluded.phone,
           status = excluded.status,
           notes = excluded.notes,
           updated_at = excluded.updated_at`
      )
      .run(id, displayName, email, department.slice(0, 80), jobTitle.slice(0, 80), role, phone, status, notes, nowIso, nowIso);

    const saved = sqliteDb
      .prepare(
        `SELECT id, display_name as displayName, email, department, job_title as jobTitle,
                role, phone, status, notes, created_at as createdAt, updated_at as updatedAt
         FROM managed_users WHERE email = ?`
      )
      .get(email);
    res.status(201).json({ user: saved });
  });

  app.put('/api/admin/db/users/:id', requireAuth, requireAdminUnlocked, (req, res) => {
    const userId = req.params.id;
    if (!userId || !/^[a-zA-Z0-9_-]{3,128}$/.test(userId)) {
      res.status(400).json({ error: 'Invalid user record ID.' });
      return;
    }

    const existing = sqliteDb.prepare('SELECT id FROM managed_users WHERE id = ?').get(userId);
    if (!existing) {
      res.status(404).json({ error: 'User record not found in database.' });
      return;
    }

    const body = req.body as {
      displayName?: unknown;
      email?: unknown;
      department?: unknown;
      jobTitle?: unknown;
      role?: unknown;
      phone?: unknown;
      status?: unknown;
      notes?: unknown;
    };

    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const department = typeof body.department === 'string' ? body.department.trim() : '';
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : '';
    const role = body.role === 'admin' ? 'admin' : 'user';
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : '';
    const status =
      body.status === 'Suspended' || body.status === 'Pending' ? body.status : 'Active';
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';

    if (
      displayName.length < 2 ||
      displayName.length > 80 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      department.length < 1 ||
      jobTitle.length < 1
    ) {
      res.status(400).json({ error: 'Valid display name, email, department, and job title are required.' });
      return;
    }

    const nowIso = new Date().toISOString();
    sqliteDb
      .prepare(
        `UPDATE managed_users
         SET display_name = ?, email = ?, department = ?, job_title = ?, role = ?, phone = ?, status = ?, notes = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(displayName, email, department.slice(0, 80), jobTitle.slice(0, 80), role, phone, status, notes, nowIso, userId);

    const updated = sqliteDb
      .prepare(
        `SELECT id, display_name as displayName, email, department, job_title as jobTitle,
                role, phone, status, notes, created_at as createdAt, updated_at as updatedAt
         FROM managed_users WHERE id = ?`
      )
      .get(userId);
    res.json({ user: updated });
  });

  app.delete('/api/admin/db/users/:id', requireAuth, requireAdminUnlocked, (req, res) => {
    const userId = req.params.id;
    if (!userId || !/^[a-zA-Z0-9_-]{3,128}$/.test(userId)) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    sqliteDb.prepare('DELETE FROM managed_users WHERE id = ?').run(userId);
    res.json({ deleted: true });
  });

  app.post('/api/admin/db/sync-compliance', requireAuth, requireAdminUnlocked, (req: AuthedRequest, res) => {
    const { systems, reports, targets, workspaceUsers } = req.body as {
      systems?: unknown[];
      reports?: unknown[];
      targets?: unknown[];
      workspaceUsers?: Array<{
        uid?: string;
        displayName?: string;
        email?: string;
        department?: string;
        jobTitle?: string;
        role?: string;
      }>;
    };

    const nowIso = new Date().toISOString();
    const actor = req.userEmail || req.uid || 'admin';

    const insertSnapshot = sqliteDb.prepare(
      `INSERT INTO compliance_snapshots (id, record_type, title, payload_json, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         payload_json = excluded.payload_json,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    );

    if (Array.isArray(systems)) {
      insertSnapshot.run(
        'snap_systems',
        'systems',
        `Monitored Systems (${systems.length})`,
        JSON.stringify(systems.slice(0, 200)),
        actor,
        nowIso
      );
    }
    if (Array.isArray(reports)) {
      insertSnapshot.run(
        'snap_reports',
        'reports',
        `Audit Findings (${reports.length})`,
        JSON.stringify(reports.slice(0, 300)),
        actor,
        nowIso
      );
    }
    if (Array.isArray(targets)) {
      insertSnapshot.run(
        'snap_targets',
        'targets',
        `Next Targets (${targets.length})`,
        JSON.stringify(targets.slice(0, 200)),
        actor,
        nowIso
      );
    }

    if (Array.isArray(workspaceUsers)) {
      const upsertUser = sqliteDb.prepare(
        `INSERT INTO managed_users (id, display_name, email, department, job_title, role, phone, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, '', 'Active', 'Synced from workspace account', ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           display_name = excluded.display_name,
           department = excluded.department,
           job_title = excluded.job_title,
           role = excluded.role,
           updated_at = excluded.updated_at`
      );
      for (const u of workspaceUsers.slice(0, 200)) {
        if (u.uid && u.email && u.displayName) {
          upsertUser.run(
            u.uid.slice(0, 80),
            u.displayName.slice(0, 80),
            u.email.toLowerCase().slice(0, 120),
            (u.department || 'Security').slice(0, 80),
            (u.jobTitle || 'Reviewer').slice(0, 80),
            u.role === 'admin' ? 'admin' : 'user',
            nowIso,
            nowIso
          );
        }
      }
    }

    res.json({ syncedAt: nowIso });
  });

  app.get('/api/admin/db/export', requireAuth, requireAdminUnlocked, (_req, res) => {
    const users = sqliteDb
      .prepare(
        `SELECT id, display_name as displayName, email, department, job_title as jobTitle,
                role, phone, status, notes, created_at as createdAt, updated_at as updatedAt
         FROM managed_users ORDER BY updated_at DESC`
      )
      .all();
    const snapshots = sqliteDb
      .prepare('SELECT id, record_type as recordType, title, payload_json as payloadJson, updated_by as updatedBy, updated_at as updatedAt FROM compliance_snapshots')
      .all();
    res.json({
      exportedAt: new Date().toISOString(),
      database: 'data/sentinel.db',
      users,
      snapshots,
    });
  });

  // ==================== MODULE 1: MOBILE PAIRING TOKENS ====================
  app.post('/api/mobile/pairing-token', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.uid!;
    if (!checkRateLimit(`pair:${uid}`, 20, 60 * 1000)) {
      res.status(429).json({ error: 'Pairing rate limit exceeded.' });
      return;
    }

    const { deviceId, deviceName } = req.body as { deviceId?: string; deviceName?: string };
    if (!deviceId || typeof deviceId !== 'string' || deviceId.length > 128) {
      res.status(400).json({ error: 'Valid deviceId required.' });
      return;
    }

    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 min TTL
    const payload = Buffer.from(
      JSON.stringify({
        uid,
        deviceId,
        deviceName: (deviceName || 'Android Device').slice(0, 80),
        expiresAt,
        nonce: crypto.randomBytes(8).toString('hex'),
      })
    ).toString('base64url');

    const sig = crypto.createHmac('sha256', PAIRING_SECRET).update(payload).digest('base64url');
    const token = `${payload}.${sig}`;

    res.json({ token, expiresAt });
  });

  app.post('/api/mobile/verify-pairing', requireAuth, (req: AuthedRequest, res) => {
    const { token } = req.body as { token?: string };
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      res.status(400).json({ error: 'Invalid pairing token format.' });
      return;
    }

    const [payload, sig] = token.split('.');
    const expectedSig = crypto
      .createHmac('sha256', PAIRING_SECRET)
      .update(payload)
      .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(403).json({ error: 'Pairing token signature verification failed.' });
      return;
    }

    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid: string;
      deviceId: string;
      deviceName: string;
      expiresAt: number;
    };

    if (Date.now() > decoded.expiresAt) {
      res.status(410).json({ error: 'Pairing token has expired. Generate a new QR code.' });
      return;
    }

    if (decoded.uid !== req.uid) {
      res.status(403).json({ error: 'Pairing token belongs to a different user account.' });
      return;
    }

    res.json({ verified: true, deviceId: decoded.deviceId, deviceName: decoded.deviceName });
  });

  // ==================== MODULE 2: STATIC APK SECURITY ANALYSIS ====================
  app.post('/api/apk/analyze', requireAuth, async (req: AuthedRequest, res) => {
    const uid = req.uid!;
    if (!checkRateLimit(`apk:${uid}`, 10, 60 * 1000)) {
      res.status(429).json({ error: 'APK analysis rate limit reached. Wait 1 minute.' });
      return;
    }

    const { fileName, fileBase64, authorizedOwner } = req.body as {
      fileName?: string;
      fileBase64?: string;
      authorizedOwner?: boolean;
    };

    if (!authorizedOwner) {
      res.status(403).json({
        error: 'Explicit authorization confirmation is required before analyzing an APK.',
      });
      return;
    }

    if (!fileName || !fileBase64 || typeof fileName !== 'string' || typeof fileBase64 !== 'string') {
      res.status(400).json({ error: 'APK file payload and filename are required.' });
      return;
    }

    const safeFileName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const rawBuffer = Buffer.from(fileBase64, 'base64');

    // Limit to 22 MB decoded
    if (rawBuffer.length === 0 || rawBuffer.length > 22 * 1024 * 1024) {
      res.status(413).json({ error: 'File must be between 1 byte and 22 MB.' });
      return;
    }

    const isZipApk =
      rawBuffer.length >= 4 &&
      rawBuffer[0] === 0x50 &&
      rawBuffer[1] === 0x4b &&
      rawBuffer[2] === 0x03 &&
      rawBuffer[3] === 0x04;

    const isPlainXmlManifest =
      rawBuffer.slice(0, 100).toString('utf-8').trimStart().startsWith('<');

    if (!isZipApk && !isPlainXmlManifest) {
      res.status(400).json({
        error: 'Invalid file format. Upload a valid Android .apk archive or AndroidManifest.xml.',
      });
      return;
    }

    try {
      const sha256 = crypto.createHash('sha256').update(rawBuffer).digest('hex');
      let manifestStrings: string[] = [];
      let manifestRawText = '';
      let networkSecurityConfigText = '';
      const nativeLibs: string[] = [];
      const dexFiles: string[] = [];
      const thirdPartyIndicators = new Set<string>();
      const secretIndicators: { type: string; location: string; maskedSample: string }[] = [];
      const insecureStorageIndicators: string[] = [];
      let hasSigningCert = false;
      let totalEntries = 0;

      if (isZipApk) {
        const zip = await JSZip.loadAsync(rawBuffer);
        const entries = Object.values(zip.files);
        totalEntries = entries.length;

        const manifestEntry = zip.file('AndroidManifest.xml');
        if (!manifestEntry) {
          res.status(400).json({ error: 'Archive does not contain AndroidManifest.xml.' });
          return;
        }
        const manifestBuf = await manifestEntry.async('nodebuffer');
        manifestRawText = manifestBuf.toString('utf-8');
        manifestStrings = extractStringsFromBuffer(manifestBuf);

        for (const entry of entries) {
          const name = entry.name;
          if (name.startsWith('META-INF/') && (name.endsWith('.RSA') || name.endsWith('.DSA') || name.endsWith('.EC'))) {
            hasSigningCert = true;
          }
          if (name.startsWith('lib/') && name.endsWith('.so')) {
            nativeLibs.push(name);
          }
          if (/^classes\d*\.dex$/.test(name)) {
            dexFiles.push(name);
          }
          if (name.includes('network_security_config') && name.endsWith('.xml')) {
            const nscBuf = await entry.async('nodebuffer');
            networkSecurityConfigText = extractStringsFromBuffer(nscBuf).join(' ');
          }
        }

        // Inspect up to 8 MB of DEX / XML config files safely in memory for SDKs & secret indicators
        let inspectedBytes = 0;
        const maxInspectBytes = 8 * 1024 * 1024;
        for (const entry of entries) {
          if (entry.dir) continue;
          const n = entry.name;
          if (
            n.endsWith('.dex') ||
            n.endsWith('.xml') ||
            n.endsWith('.json') ||
            n.endsWith('.properties')
          ) {
            if (inspectedBytes > maxInspectBytes) break;
            const buf = await entry.async('nodebuffer');
            inspectedBytes += buf.length;
            const text = buf.toString('latin1');

            const sdkSignatures: [string, string][] = [
              ['okhttp3', 'OkHttp3 HTTP Client'],
              ['retrofit2', 'Retrofit2 REST Client'],
              ['com/google/firebase', 'Firebase SDK'],
              ['com/facebook', 'Meta / Facebook SDK'],
              ['io/realm', 'Realm Mobile Database'],
              ['androidx/security', 'AndroidX Security Crypto'],
              ['com/scottyab/rootbeer', 'RootBeer Integrity Check'],
              ['org/apache/cordova', 'Apache Cordova Hybrid'],
              ['com/facebook/react', 'React Native Runtime'],
              ['io/flutter', 'Flutter Engine'],
              ['com/squareup/picasso', 'Picasso Image Loader'],
              ['com/bumptech/glide', 'Glide Image Loader'],
            ];
            for (const [sig, label] of sdkSignatures) {
              if (text.includes(sig)) thirdPartyIndicators.add(label);
            }

            if (text.includes('MODE_WORLD_READABLE') || text.includes('MODE_WORLD_WRITEABLE')) {
              insecureStorageIndicators.push(`World-readable/writable storage flag referenced in ${n}`);
            }
            if (text.includes('SQLiteDatabase') && !text.includes('SQLCipher')) {
              insecureStorageIndicators.push(`Unencrypted SQLiteDatabase API referenced in ${n}`);
            }
            if (text.includes('SharedPreferences') && !text.includes('EncryptedSharedPreferences')) {
              insecureStorageIndicators.push(`Standard SharedPreferences referenced in ${n} (verify no sensitive tokens stored unencrypted)`);
            }

            const secretPatterns: [RegExp, string][] = [
              [/AIza[0-9A-Za-z\-_]{35}/g, 'Google API Key Pattern'],
              [/AKIA[0-9A-Z]{16}/g, 'AWS Access Key ID Pattern'],
              [/http:\/\/(?!schemas\.android\.com|www\.w3\.org)[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, 'Hardcoded Cleartext HTTP URL'],
            ];
            for (const [regex, type] of secretPatterns) {
              const matches = text.match(regex);
              if (matches) {
                for (const m of matches.slice(0, 2)) {
                  const masked =
                    m.length > 10 ? `${m.slice(0, 6)}...${m.slice(-4)}` : `${m.slice(0, 4)}...`;
                  if (secretIndicators.length < 15) {
                    secretIndicators.push({ type, location: n, maskedSample: masked });
                  }
                }
              }
            }
          }
        }
      } else {
        manifestRawText = rawBuffer.toString('utf-8');
        manifestStrings = extractStringsFromBuffer(rawBuffer);
      }

      // Parse permissions & package metadata from manifest strings
      const permissions = Array.from(
        new Set(manifestStrings.filter((s) => s.startsWith('android.permission.')))
      ).slice(0, 50);

      const dangerousPermissions = permissions.filter((p) =>
        [
          'READ_SMS',
          'RECEIVE_SMS',
          'READ_CONTACTS',
          'ACCESS_FINE_LOCATION',
          'ACCESS_BACKGROUND_LOCATION',
          'CAMERA',
          'RECORD_AUDIO',
          'READ_EXTERNAL_STORAGE',
          'WRITE_EXTERNAL_STORAGE',
          'REQUEST_INSTALL_PACKAGES',
          'READ_PHONE_STATE',
        ].some((d) => p.endsWith(d))
      );

      // Extract package name candidate (reverse DNS pattern like com.company.app)
      const xmlPkgMatch = manifestRawText.match(/package="([a-zA-Z0-9_.]+)"/);
      const axmlPkgCandidate = manifestStrings.find(
        (s) =>
          /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){2,}$/.test(s) &&
          !s.startsWith('android.') &&
          !s.startsWith('com.android.') &&
          !s.startsWith('androidx.')
      );
      const packageName = xmlPkgMatch?.[1] || axmlPkgCandidate || safeFileName.replace(/\.apk$/i, '');

      const versionMatch = manifestRawText.match(/versionName="([^"]+)"/);
      const versionString =
        versionMatch?.[1] ||
        manifestStrings.find((s) => /^\d+\.\d+(\.\d+)?/.test(s)) ||
        'Detected in binary manifest';

      const debuggable =
        manifestRawText.includes('android:debuggable="true"') ||
        manifestStrings.includes('debuggable');
      const allowBackup =
        manifestRawText.includes('android:allowBackup="true"') ||
        (!manifestRawText.includes('android:allowBackup="false"') &&
          manifestStrings.includes('allowBackup'));
      const usesCleartextTraffic =
        manifestRawText.includes('android:usesCleartextTraffic="true"') ||
        networkSecurityConfigText.includes('cleartextTrafficPermitted') ||
        manifestStrings.includes('usesCleartextTraffic');
      const hasNetworkSecurityConfig =
        Boolean(networkSecurityConfigText) ||
        manifestRawText.includes('networkSecurityConfig') ||
        manifestStrings.includes('networkSecurityConfig');

      const exportedComponents = Array.from(
        new Set(
          manifestStrings.filter(
            (s) =>
              (s.includes('Activity') || s.includes('Service') || s.includes('Receiver') || s.includes('Provider')) &&
              s.includes('.') &&
              s.length < 120
          )
        )
      ).slice(0, 20);

      // Build OWASP MASVS / MASTG Findings
      const masvsFindings: {
        masvsId: string;
        mastgRef: string;
        title: string;
        severity: 'Critical' | 'High' | 'Medium' | 'Low' | 'Info';
        status: 'Fail' | 'Warning' | 'Pass';
        recommendation: string;
      }[] = [];

      masvsFindings.push({
        masvsId: 'MASVS-CODE-2',
        mastgRef: 'MASTG-TEST-0039',
        title: 'Debuggable Flag Inspection',
        severity: debuggable ? 'High' : 'Info',
        status: debuggable ? 'Warning' : 'Pass',
        recommendation: debuggable
          ? 'Verify android:debuggable="false" in release builds to prevent runtime JDWP attachment.'
          : 'No debuggable indicator flagged in manifest.',
      });

      masvsFindings.push({
        masvsId: 'MASVS-STORAGE-2',
        mastgRef: 'MASTG-TEST-0009',
        title: 'Android Auto-Backup Configuration',
        severity: allowBackup ? 'Medium' : 'Info',
        status: allowBackup ? 'Warning' : 'Pass',
        recommendation: allowBackup
          ? 'Set android:allowBackup="false" or configure strict backup_rules.xml excluding credentials and databases.'
          : 'Backup risk mitigated.',
      });

      masvsFindings.push({
        masvsId: 'MASVS-NETWORK-1',
        mastgRef: 'MASTG-TEST-0019',
        title: 'Cleartext Traffic & Network Security Config',
        severity: usesCleartextTraffic ? 'High' : 'Info',
        status: usesCleartextTraffic || !hasNetworkSecurityConfig ? 'Warning' : 'Pass',
        recommendation: usesCleartextTraffic
          ? 'Disable usesCleartextTraffic and enforce TLS 1.2+ with a strict network_security_config.xml.'
          : 'Define explicit network_security_config.xml with cleartextTrafficPermitted="false" and certificate pinning where appropriate.',
      });

      masvsFindings.push({
        masvsId: 'MASVS-PLATFORM-1',
        mastgRef: 'MASTG-TEST-0029',
        title: 'Permissions & Exported IPC Surfaces',
        severity: dangerousPermissions.length >= 4 ? 'Medium' : 'Info',
        status: dangerousPermissions.length > 0 ? 'Warning' : 'Pass',
        recommendation: `Review ${permissions.length} total permissions (${dangerousPermissions.length} sensitive) and verify android:exported components enforce signature permissions.`,
      });

      if (secretIndicators.length > 0) {
        masvsFindings.push({
          masvsId: 'MASVS-STORAGE-1',
          mastgRef: 'MASTG-TEST-0001',
          title: 'Hardcoded Secret / Cleartext URL Indicators',
          severity: 'High',
          status: 'Fail',
          recommendation:
            'Remove embedded API keys and cleartext HTTP URLs from client binaries; retrieve dynamic tokens from authenticated backend sessions.',
        });
      }

      if (insecureStorageIndicators.length > 0) {
        masvsFindings.push({
          masvsId: 'MASVS-STORAGE-1',
          mastgRef: 'MASTG-TEST-0002',
          title: 'Local Storage Encryption Indicators',
          severity: 'Medium',
          status: 'Warning',
          recommendation:
            'Migrate sensitive preferences and SQLite records to EncryptedSharedPreferences / SQLCipher backed by Android Keystore.',
        });
      }

      res.json({
        fileName: safeFileName,
        fileSizeBytes: rawBuffer.length,
        sha256,
        analyzedAt: new Date().toISOString(),
        packageName,
        versionName: versionString,
        totalArchiveEntries: totalEntries,
        hasSigningCert,
        permissions,
        dangerousPermissions,
        exportedComponents,
        manifestFlags: {
          debuggable,
          allowBackup,
          usesCleartextTraffic,
          hasNetworkSecurityConfig,
        },
        insecureStorageIndicators: Array.from(new Set(insecureStorageIndicators)).slice(0, 10),
        secretIndicators,
        thirdPartyLibraries: Array.from(thirdPartyIndicators),
        nativeLibraries: nativeLibs.slice(0, 20),
        dexFiles,
        masvsFindings,
      });
    } catch {
      res.status(400).json({
        error: 'Failed to statically parse archive. Ensure the file is an uncorrupted .apk or AndroidManifest.xml.',
      });
    }
  });

  // ==================== MODULE 3: MOBILE NETWORK SECURITY ====================
  app.post('/api/network/inspect', requireAuth, async (req: AuthedRequest, res) => {
    const uid = req.uid!;
    if (!checkRateLimit(`net:${uid}`, 12, 60 * 1000)) {
      res.status(429).json({ error: 'Network inspection rate limit exceeded (max 12/min).' });
      return;
    }

    const currentActive = activeInspections.get(uid) || 0;
    if (currentActive >= 2) {
      res.status(429).json({ error: 'Concurrent scan limit reached (max 2 active checks).' });
      return;
    }

    const { targetUrl, authorized } = req.body as {
      targetUrl?: string;
      authorized?: boolean;
    };

    if (!authorized) {
      res.status(403).json({
        error: 'Explicit authorization attestation is required before inspecting a target endpoint.',
      });
      return;
    }

    if (!targetUrl || typeof targetUrl !== 'string' || targetUrl.length > 300) {
      res.status(400).json({ error: 'Valid targetUrl is required.' });
      return;
    }

    activeInspections.set(uid, currentActive + 1);
    try {
      const { url, resolvedIp } = await validatePublicTargetUrl(targetUrl.trim());

      // Check TLS certificate if HTTPS
      let tlsInfo: {
        protocol: string | null;
        cipher: string | null;
        subjectCN: string | null;
        issuerCN: string | null;
        validTo: string | null;
        authorized: boolean;
      } | null = null;

      if (url.protocol === 'https:') {
        const port = url.port ? Number(url.port) : 443;
        tlsInfo = await new Promise((resolve) => {
          const socket = tls.connect(
            {
              host: resolvedIp,
              port,
              servername: url.hostname,
              timeout: 5000,
              rejectUnauthorized: false,
            },
            () => {
              const cert = socket.getPeerCertificate();
              const cipher = socket.getCipher();
              resolve({
                protocol: socket.getProtocol(),
                cipher: cipher ? `${cipher.name} (${cipher.version})` : null,
                subjectCN: (cert?.subject as { CN?: string } | undefined)?.CN ?? null,
                issuerCN: (cert?.issuer as { CN?: string } | undefined)?.CN ?? null,
                validTo: cert?.valid_to ?? null,
                authorized: socket.authorized,
              });
              socket.end();
            }
          );
          socket.on('error', () => {
            resolve(null);
          });
          socket.on('timeout', () => {
            socket.destroy();
            resolve(null);
          });
        });
      }

      // Fetch HTTP headers without following arbitrary redirects (blocks redirect-based SSRF)
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const response = await fetch(url.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Sentinel-OWASP-Authorized-Header-Auditor/1.0',
        },
      });
      clearTimeout(timer);

      const headerKeys = [
        'strict-transport-security',
        'content-security-policy',
        'x-content-type-options',
        'x-frame-options',
        'referrer-policy',
        'permissions-policy',
        'access-control-allow-origin',
        'cache-control',
      ];
      const headers: Record<string, string | null> = {};
      for (const k of headerKeys) {
        headers[k] = response.headers.get(k);
      }

      const rawSetCookies =
        typeof response.headers.getSetCookie === 'function'
          ? response.headers.getSetCookie()
          : response.headers.get('set-cookie')
          ? [response.headers.get('set-cookie')!]
          : [];

      const cookieAudit = rawSetCookies.map((cookieStr) => {
        const name = cookieStr.split('=')[0]?.trim() || 'cookie';
        const lower = cookieStr.toLowerCase();
        return {
          name,
          httpOnly: lower.includes('httponly'),
          secure: lower.includes('secure'),
          sameSite: lower.includes('samesite=strict')
            ? 'Strict'
            : lower.includes('samesite=lax')
            ? 'Lax'
            : lower.includes('samesite=none')
            ? 'None'
            : 'Missing',
        };
      });

      res.json({
        targetUrl: url.toString(),
        hostname: url.hostname,
        statusCode: response.status,
        tlsInfo,
        headers,
        cookieAudit,
        inspectedAt: new Date().toISOString(),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Network inspection failed.';
      res.status(400).json({ error: msg });
    } finally {
      activeInspections.set(uid, Math.max(0, (activeInspections.get(uid) || 1) - 1));
    }
  });

  app.post('/api/network/parse-capture', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.uid!;
    if (!checkRateLimit(`capture:${uid}`, 15, 60 * 1000)) {
      res.status(429).json({ error: 'Capture parsing rate limit exceeded.' });
      return;
    }

    const { format, content, authorized } = req.body as {
      format?: 'har' | 'burp';
      content?: string;
      authorized?: boolean;
    };

    if (!authorized) {
      res.status(403).json({ error: 'Authorization confirmation required to parse captures.' });
      return;
    }

    if (!content || typeof content !== 'string' || content.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Capture file content must be under 10 MB.' });
      return;
    }

    try {
      const endpoints: {
        method: string;
        url: string;
        status: number;
        protocol: string;
        issues: string[];
      }[] = [];

      if (format === 'har') {
        const har = JSON.parse(content) as {
          log?: {
            entries?: Array<{
              request?: {
                method?: string;
                url?: string;
                headers?: Array<{ name: string; value: string }>;
              };
              response?: {
                status?: number;
                headers?: Array<{ name: string; value: string }>;
              };
            }>;
          };
        };

        const entries = har.log?.entries ?? [];
        for (const entry of entries.slice(0, 200)) {
          const reqUrl = entry.request?.url || '';
          const method = entry.request?.method || 'GET';
          const status = entry.response?.status ?? 0;
          const issues: string[] = [];

          let protocol = 'unknown';
          try {
            const u = new URL(reqUrl);
            protocol = u.protocol.replace(':', '');
            if (u.protocol === 'http:') {
              issues.push('Cleartext HTTP transport (MASVS-NETWORK-1)');
            }
            if (/(token|key|secret|password|jwt)=/i.test(u.search)) {
              issues.push('Sensitive credential parameter in query string');
            }
          } catch {
            // Skip URL issues if malformed
          }

          const respHeaders = entry.response?.headers ?? [];
          for (const h of respHeaders) {
            if (h.name.toLowerCase() === 'set-cookie') {
              const v = h.value.toLowerCase();
              if (!v.includes('httponly') || !v.includes('secure')) {
                issues.push('Cookie missing HttpOnly or Secure attribute');
              }
            }
          }

          endpoints.push({ method, url: reqUrl.split('?')[0], status, protocol, issues });
        }
      } else {
        // Safe non-executing Burp XML <item> scanner (immune to XXE)
        const itemMatches = content.match(/<item>[\s\S]*?<\/item>/g) ?? [];
        for (const block of itemMatches.slice(0, 200)) {
          const urlMatch = block.match(/<url><!\[CDATA\[(.*?)\]\]><\/url>|<url>(.*?)<\/url>/);
          const methodMatch = block.match(/<method>(.*?)<\/method>/);
          const statusMatch = block.match(/<status>(\d+)<\/status>/);
          const rawUrl = (urlMatch?.[1] || urlMatch?.[2] || '').trim();
          const method = (methodMatch?.[1] || 'GET').trim();
          const status = Number(statusMatch?.[1] || 0);
          const issues: string[] = [];
          let protocol = 'unknown';
          if (rawUrl.startsWith('http://')) {
            protocol = 'http';
            issues.push('Cleartext HTTP transport (MASVS-NETWORK-1)');
          } else if (rawUrl.startsWith('https://')) {
            protocol = 'https';
          }
          if (/(token|key|secret|password)=/i.test(rawUrl)) {
            issues.push('Sensitive query token detected');
          }
          if (rawUrl) {
            endpoints.push({ method, url: rawUrl.split('?')[0], status, protocol, issues });
          }
        }
      }

      const cleartextCount = endpoints.filter((e) => e.protocol === 'http').length;
      const issueCount = endpoints.reduce((acc, e) => acc + e.issues.length, 0);

      res.json({
        format,
        totalRequests: endpoints.length,
        cleartextCount,
        issueCount,
        endpoints,
        parsedAt: new Date().toISOString(),
      });
    } catch {
      res.status(400).json({ error: 'Unable to parse capture file. Verify valid HAR JSON or Burp XML.' });
    }
  });

  // Mount Vite in dev, or serve static dist/ in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sentinel OWASP server listening on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
