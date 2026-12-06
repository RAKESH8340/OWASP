# Sentinel OWASP — Public Cloud Deployment Guide

This guide covers deploying **Sentinel OWASP** cleanly to public cloud infrastructure with HTTPS enforcement, strict access controls, SSRF mitigation, rate limiting, and audit logging.

---

## 1. Recommended Production Architecture

- **Frontend Hosting**: Vercel (Static Vite SPA build from `dist/`) or unified Cloud Run container serving `dist/` via `server.ts`.
- **Backend API**: Node.js Express server (`server.ts`, listening on port `3000` / `$PORT`) or Supabase Edge Functions for API endpoints (`/api/mobile/*`, `/api/apk/analyze`, `/api/network/*`, `/api/public/contact`).
- **Database & Auth**:
  - Active default: **Firebase Authentication + Cloud Firestore** governed by `/firestore.rules` (owner-scoped + Admin RBAC).
  - Optional PostgreSQL migration target: **Supabase Auth + Supabase PostgreSQL + Row-Level Security (RLS) + Private Supabase Storage** (schema blueprint below).
- **Custom Domain & Edge TLS**: Managed HTTPS via Vercel / Cloud Run / Cloudflare with HSTS enabled (`Strict-Transport-Security: max-age=31536000; includeSubDomains`).

---

## 2. Environment Variables (Server-Side Secrets Only)

Never commit `.env` files or place private secrets into `VITE_*` variables. Configure the following in your Vercel / Cloud Run / Railway / Supabase dashboard:

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | Backend | Set to `production` |
| `PORT` | Backend | Listening port (`3000` default) |
| `APP_URL` | Backend | Public HTTPS origin, e.g. `https://sentinel.yourdomain.com` |
| `ALLOWED_ORIGINS` | Backend | Comma-separated CORS allowlist, e.g. `https://sentinel.yourdomain.com` |
| `PAIRING_SECRET` | Backend Secret | 64-char hex HMAC key (`openssl rand -hex 32`) for QR pairing tokens |
| `GEMINI_API_KEY` | Backend Secret | Optional server-side API key if enabling AI workflows |

---

## 3. Deploying Frontend & Backend

### Option A: Unified Node.js Deployment (Cloud Run / Render / Fly.io / Railway)

1. Build the Vite frontend bundle:
   ```bash
   npm ci
   npm run build
   ```
2. Start the production Express + static SPA server:
   ```bash
   NODE_ENV=production npm start
   ```
   (`package.json` runs `node server.ts` natively on Node.js v22+.)

### Option B: Split Frontend (Vercel) + Backend API

1. **Deploy API (`server.ts`)** to Cloud Run or Render on `https://api.yourdomain.com`.
2. **Deploy Frontend** to Vercel (`Build Command: npm run build`, `Output Directory: dist`).
3. Configure `vercel.json` rewrites so `/api/*` proxies securely to `https://api.yourdomain.com/api/*`, and set `ALLOWED_ORIGINS=https://sentinel.yourdomain.com` on the backend.

---

## 4. Custom Domain, DNS & HTTPS Setup

Configure DNS records at your registrar (Cloudflare, Route 53, or Namecheap):

| Type | Name | Target / Value | Purpose |
| :--- | :--- | :--- | :--- |
| `A` | `@` | `76.76.21.21` (or Cloud Run IP) | Apex domain to HTTPS edge |
| `CNAME` | `www` | `cname.vercel-dns.com` | Subdomain routing |
| `CNAME` | `api` | `<your-api-host>` | Backend API subdomain |
| `CAA` | `@` | `0 issue "letsencrypt.org"` | Restrict TLS certificate issuance |
| `TXT` | `_dmarc` | `v=DMARC1; p=reject; rua=mailto:security@yourdomain.com` | Email spoofing protection |

Enable **Always Use HTTPS** and **TLS 1.2+ minimum** at your CDN/edge proxy.

---

## 5. Database Security, RLS & Backups

### Active Firestore Configuration
Deploy `/firestore.rules` before accepting public traffic:
- All collections default to deny.
- Private lab records (`/mobile_devices`, `/mobile_logs`, `/apk_reports`, `/network_evidence`) are strictly isolated to `ownerId == request.auth.uid` (or verified Admins).
- `/verified_assets`, `/systems`, `/assessments`, `/reports`, `/controls`, and `/targets` allow writes exclusively from verified Admin users.
- Enable **Cloud Firestore Point-in-Time Recovery (PITR)** and daily scheduled exports to a GCS bucket in Google Cloud Console.

### Optional Supabase PostgreSQL RLS Blueprint
If deploying on Supabase PostgreSQL, enforce Row-Level Security on every private table:
```sql
ALTER TABLE mobile_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner isolation" ON mobile_devices
  FOR ALL USING (auth.uid() = owner_id);

ALTER TABLE apk_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner read/delete" ON apk_reports
  FOR ALL USING (auth.uid() = owner_id);
```
Enable automated daily Point-in-Time Recovery backups in Supabase Database Settings.

---

## 6. Security Hardening & Monitoring Verification

`server.ts` enforces:
- **Security Headers**: `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`.
- **Rate Limiting & Concurrency**: Sliding-window per-UID & per-IP limits on `/api/public/contact`, `/api/mobile/pairing-token`, `/api/apk/analyze`, and `/api/network/inspect` (max 2 concurrent checks per user).
- **SSRF Guard**: DNS resolution inspection blocking raw IP literals, localhost, `.internal`, `.local`, loopback, link-local metadata (`169.254.169.254`), RFC 1918, and IPv6 ULA ranges, with `redirect: 'manual'`.
- **Static-Only APK Inspection**: Memory-bounded (`22 MB`) ZIP/AXML scanning without executing untrusted binaries.

### Production Smoke Tests
Run after deployment:
```bash
# 1. Verify health endpoint & security headers
curl -i https://sentinel.yourdomain.com/api/health

# 2. Confirm unauthenticated private API access is rejected (expect HTTP 401)
curl -i -X POST https://sentinel.yourdomain.com/api/network/inspect \
  -H "Content-Type: application/json" \
  -d '{"targetUrl":"https://owasp.org","authorized":true}'

# 3. Confirm CORS rejects untrusted origins (expect HTTP 403)
curl -i -H "Origin: https://untrusted-site.example" \
  https://sentinel.yourdomain.com/api/health
```
