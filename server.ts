import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { type FunctionDeclaration, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createClient, type Client as LibsqlClient } from '@libsql/client';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load local .env variables only if not already injected by Settings > Secrets
function loadLocalEnv() {
  const envPath = path.resolve(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore unreadable .env
  }
}
loadLocalEnv();

const PORT = Number(process.env.PORT) || 3000;
const MODEL_TEXT = 'gemini-4-hydrogen';

function resolveLocalSigningKey(): string {
  const envSecret = (process.env.AUTH_SECRET || '').trim();
  if (envSecret) return envSecret;

  const dataDir = path.resolve(__dirname, 'data');
  const keyFile = path.resolve(dataDir, '.auth-signing-key');
  try {
    if (fs.existsSync(keyFile)) {
      const existing = fs.readFileSync(keyFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(keyFile, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

let authSigningKey = resolveLocalSigningKey();

const keyCooldownUntil = new Map<string, number>();
let geminiRotationCursor = 0;

function getGeminiKeyPool(): string[] {
  const orderedKeys: string[] = [];
  const seen = new Set<string>();

  const pushKey = (raw: string | undefined) => {
    const cleaned = (raw || '').trim();
    if (!cleaned || seen.has(cleaned)) return;
    seen.add(cleaned);
    orderedKeys.push(cleaned);
  };

  pushKey(process.env.GEMINI_API_KEY);

  const listSources = [process.env.GEMINI_API_KEYS, process.env.GEMINI_FALLBACK_KEYS];
  for (const rawList of listSources) {
    if (!rawList) continue;
    for (const part of rawList.split(/[\s,;]+/)) {
      pushKey(part);
    }
  }

  const numberedNames = Object.keys(process.env)
    .filter((k) => /^(?:GEMINI|GOOGLE)_API_KEY(?:_\d+)?$/i.test(k) && k !== 'GEMINI_API_KEY')
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  for (const envName of numberedNames) {
    pushKey(process.env[envName]);
  }

  return orderedKeys;
}

function createGeminiClientForKey(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getGeminiClient(): GoogleGenAI | null {
  const pool = getGeminiKeyPool();
  if (pool.length === 0) return null;
  const now = Date.now();
  const healthy = pool.find((k) => (keyCooldownUntil.get(k) || 0) <= now) || pool[0];
  return createGeminiClientForKey(healthy);
}

function isRetryableGeminiKeyError(err: unknown): { retry: boolean; cooldownMs: number } {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  if (
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('invalid api key') ||
    msg.includes('permission_denied') ||
    msg.includes('401') ||
    msg.includes('403')
  ) {
    return { retry: true, cooldownMs: 10 * 60_000 };
  }
  if (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate') ||
    msg.includes('too many requests')
  ) {
    return { retry: true, cooldownMs: 60_000 };
  }
  if (
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('overloaded') ||
    msg.includes('unavailable') ||
    msg.includes('timeout') ||
    msg.includes('fetch failed')
  ) {
    return { retry: true, cooldownMs: 15_000 };
  }
  return { retry: false, cooldownMs: 0 };
}

async function callGeminiWithFailover<T>(
  runner: (ai: GoogleGenAI) => Promise<T>
): Promise<T> {
  const pool = getGeminiKeyPool();
  if (pool.length === 0) {
    throw new Error(
      'No Gemini API key configured. Add GEMINI_API_KEY or multiple keys in GEMINI_API_KEYS (or GEMINI_API_KEY_1, GEMINI_API_KEY_2...) in Settings > Secrets.'
    );
  }

  const now = Date.now();
  const rotated = pool.map((_, idx) => pool[(geminiRotationCursor + idx) % pool.length]);
  geminiRotationCursor = (geminiRotationCursor + 1) % pool.length;

  const healthy = rotated.filter((k) => (keyCooldownUntil.get(k) || 0) <= now);
  const cooling = rotated.filter((k) => (keyCooldownUntil.get(k) || 0) > now);
  const attemptOrder = [...healthy, ...cooling];

  let lastError: unknown;
  for (const key of attemptOrder) {
    try {
      const ai = createGeminiClientForKey(key);
      const result = await runner(ai);
      keyCooldownUntil.delete(key);
      return result;
    } catch (err) {
      lastError = err;
      const status = isRetryableGeminiKeyError(err);
      if (status.cooldownMs > 0) {
        keyCooldownUntil.set(key, Date.now() + status.cooldownMs);
      }
      if (!status.retry || attemptOrder.length === 1) {
        throw err;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('All configured Gemini API keys failed.');
}

function sanitizeShortText(input: unknown, maxLen = 4000): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeEmail(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input.trim().toLowerCase().slice(0, 254);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function normalizeUsername(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32);
}

function normalizePhone(input: unknown): string {
  if (typeof input !== 'string') return '';
  const cleaned = input.trim().replace(/[\s()-]/g, '');
  if (!cleaned) return '';
  const hasPlus = cleaned.startsWith('+');
  const digits = cleaned.replace(/\D/g, '').slice(0, 18);
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

function generateUserCode(): string {
  return `OE-${crypto.randomInt(100000, 999999)}`;
}

function parseProfileJson(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function sanitizeUserProfile(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const strKeys = [
    'institutionType',
    'institutionName',
    'classLevel',
    'groupStream',
    'boardName',
    'rollOrSection',
    'targetGpa',
    'examTerm',
    'studyGoal',
    'weakSubjects',
    'department',
    'designation',
    'primarySubject',
    'secondarySubjects',
    'experienceYears',
    'teachingBio',
    'country',
    'countryCode',
    'city',
    'streetAddress',
    'placeId',
    'timezone',
  ];
  for (const key of strKeys) {
    const val = sanitizeShortText(src[key], 240);
    if (val) out[key] = val;
  }
  if (Array.isArray(src.classesTaught)) {
    out.classesTaught = src.classesTaught
      .slice(0, 12)
      .map((item) => sanitizeShortText(item, 60))
      .filter(Boolean);
  }
  if (Array.isArray(src.favoriteSubjects)) {
    out.favoriteSubjects = src.favoriteSubjects
      .slice(0, 12)
      .map((item) => sanitizeShortText(item, 60))
      .filter(Boolean);
  }
  if (typeof src.dailyStudyHours === 'number' && Number.isFinite(src.dailyStudyHours)) {
    out.dailyStudyHours = Math.max(0.5, Math.min(16, Number(src.dailyStudyHours.toFixed(1))));
  }
  if (typeof src.weeklyStudyDays === 'number' && Number.isFinite(src.weeklyStudyDays)) {
    out.weeklyStudyDays = Math.max(1, Math.min(7, Math.round(src.weeklyStudyDays)));
  }
  if (typeof src.lat === 'number' && Number.isFinite(src.lat) && Math.abs(src.lat) <= 90) {
    out.lat = Number(src.lat.toFixed(4));
  }
  if (typeof src.lng === 'number' && Number.isFinite(src.lng) && Math.abs(src.lng) <= 180) {
    out.lng = Number(src.lng.toFixed(4));
  }
  if (typeof src.profileCompletionPct === 'number' && Number.isFinite(src.profileCompletionPct)) {
    out.profileCompletionPct = Math.max(0, Math.min(100, Math.round(src.profileCompletionPct)));
  }
  return out;
}

function resolveAppBaseUrl(req: Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  const rawHost =
    (typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '') ||
    (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
  const safeHost = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost)
    ? rawHost
    : `localhost:${PORT}`;
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(safeHost);
  const protoHeader =
    typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
      : '';
  const proto = protoHeader === 'http' || protoHeader === 'https'
    ? protoHeader
    : isLocal
      ? 'http'
      : 'https';
  return `${proto}://${safeHost}`;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

interface SessionPayload {
  sub: string;
  email: string;
  role: 'student' | 'teacher';
  iat: number;
  exp: number;
}

function signSessionToken(user: {
  id: string;
  email: string;
  role: 'student' | 'teacher';
}): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    iat: now,
    exp: now + 60 * 60 * 24 * 90,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', authSigningKey)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;
  try {
    const expectedSig = crypto
      .createHmac('sha256', authSigningKey)
      .update(payloadB64)
      .digest();
    const actualSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== actualSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed?.sub || !parsed?.email || !parsed?.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (parsed.role !== 'student' && parsed.role !== 'teacher') return null;
    return parsed;
  } catch {
    return null;
  }
}

interface VerifiedGoogleFirebaseUser {
  uid: string;
  email: string;
  name: string;
  picture?: string;
}

const FIREBASE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedFirebaseProjectId: string | null = null;
let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

function resolveAllowedFirebaseProjectIds(): string[] {
  const ids = new Set<string>(['open-exam-ai']);
  const envId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  if (envId) ids.add(envId);
  const extraId = (process.env.GOOGLE_LOGIN_FIREBASE_PROJECT_ID || '').trim();
  if (extraId) ids.add(extraId);
  try {
    ids.add(resolveFirebaseProjectId());
  } catch {
    // Primary config optional if open-exam-ai is used
  }
  return Array.from(ids);
}

function resolveFirebaseProjectId(): string {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  const envId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  if (envId) {
    cachedFirebaseProjectId = envId;
    return envId;
  }
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: unknown };
      if (typeof raw.projectId === 'string' && raw.projectId.trim()) {
        cachedFirebaseProjectId = raw.projectId.trim();
        return cachedFirebaseProjectId;
      }
    } catch {
      // Fall through to error
    }
  }
  return 'open-exam-ai';
}

async function fetchGoogleSecureTokenCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedGoogleCerts && now < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(FIREBASE_SECURETOKEN_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Unable to fetch Google public verification certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  cachedGoogleCerts = { certs, expiresAt: now + maxAgeMs };
  return certs;
}

async function verifyFirebaseGoogleIdToken(
  idToken: string
): Promise<VerifiedGoogleFirebaseUser> {
  const allowedProjectIds = resolveAllowedFirebaseProjectIds();
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Google authentication token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Could not parse Google authentication token.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported Google token signing algorithm.');
  }

  let certs = await fetchGoogleSecureTokenCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGoogleSecureTokenCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Google signing certificate not found for token key ID.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64, 'base64url');
  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error('Invalid Google ID token cryptographic signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Google sign-in session expired. Please try again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Google token issued-at timestamp is invalid.');
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    throw new Error('Google token auth timestamp is invalid.');
  }
  const tokenAud = typeof payload.aud === 'string' ? payload.aud.trim() : '';
  if (!tokenAud || !allowedProjectIds.includes(tokenAud)) {
    throw new Error('Google token audience does not match this application.');
  }
  if (payload.iss !== `https://securetoken.google.com/${tokenAud}`) {
    throw new Error('Google token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new Error('Google account subject identifier is missing.');
  }

  const email = normalizeEmail(payload.email);
  if (!isValidEmail(email) || payload.email_verified !== true) {
    throw new Error('Your Google account must have a verified email address.');
  }

  const name = sanitizeShortText(payload.name || email.split('@')[0], 80) || 'OpenExam User';
  const pictureRaw = typeof payload.picture === 'string' ? payload.picture.trim() : '';
  const picture =
    pictureRaw.startsWith('https://') && pictureRaw.length <= 512 ? pictureRaw : undefined;

  return {
    uid: payload.sub,
    email,
    name,
    picture,
  };
}

let cachedTurso: LibsqlClient | null = null;
let schemaReadyPromise: Promise<void> | null = null;

function getTursoClient(): LibsqlClient | null {
  const url = (process.env.TURSO_DATABASE_URL || '').trim();
  const authToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
  if (!cachedTurso) {
    if (url && authToken) {
      cachedTurso = createClient({ url, authToken });
    } else {
      const dataDir = path.resolve(__dirname, 'data');
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const localDbPath = path.resolve(dataDir, 'openexam.db');
      cachedTurso = createClient({ url: `file:${localDbPath}` });
    }
  }
  return cachedTurso;
}

async function ensureTursoSchema(): Promise<LibsqlClient | null> {
  const db = getTursoClient();
  if (!db) return null;
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await db.execute(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          user_code TEXT,
          username TEXT,
          phone TEXT,
          email TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('student', 'teacher')),
          password_hash TEXT NOT NULL,
          email_verified INTEGER NOT NULL DEFAULT 0,
          verify_token_hash TEXT,
          verify_otp_hash TEXT,
          verify_expires_at INTEGER,
          google_uid TEXT,
          avatar_url TEXT,
          auth_provider TEXT DEFAULT 'password',
          profile_json TEXT,
          created_at TEXT NOT NULL,
          last_login_at TEXT
        )
      `);

      // Safely add columns to pre-existing users tables without breaking live data
      const migrationColumns = [
        'ALTER TABLE users ADD COLUMN user_code TEXT',
        'ALTER TABLE users ADD COLUMN username TEXT',
        'ALTER TABLE users ADD COLUMN phone TEXT',
        'ALTER TABLE users ADD COLUMN profile_json TEXT',
        'ALTER TABLE users ADD COLUMN verify_otp_hash TEXT',
        'ALTER TABLE users ADD COLUMN google_uid TEXT',
        'ALTER TABLE users ADD COLUMN avatar_url TEXT',
        "ALTER TABLE users ADD COLUMN auth_provider TEXT DEFAULT 'password'",
      ];
      for (const ddl of migrationColumns) {
        try {
          await db.execute(ddl);
        } catch {
          // Column already exists
        }
      }

      await db.execute('CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)');
      await db.execute('CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone)');
      await db.execute('CREATE INDEX IF NOT EXISTS idx_users_user_code ON users(user_code)');
      await db.execute('CREATE INDEX IF NOT EXISTS idx_users_google_uid ON users(google_uid)');

      await db.execute(`
        CREATE TABLE IF NOT EXISTS user_workspaces (
          user_id TEXT PRIMARY KEY,
          data_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);
      await db.execute(`
        CREATE TABLE IF NOT EXISTS email_events_log (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          event_type TEXT NOT NULL,
          subject TEXT NOT NULL,
          sent_at TEXT NOT NULL
        )
      `);
      await db.execute(`
        CREATE TABLE IF NOT EXISTS classroom_code_directory (
          enrollment_code TEXT PRIMARY KEY,
          course_id TEXT NOT NULL,
          course_name TEXT NOT NULL,
          section TEXT,
          teacher_name TEXT,
          updated_at TEXT NOT NULL
        )
      `);
      await db.execute(`
        CREATE TABLE IF NOT EXISTS app_meta (
          meta_key TEXT PRIMARY KEY,
          meta_value TEXT NOT NULL
        )
      `);
      if (!(process.env.AUTH_SECRET || '').trim()) {
        try {
          const metaRes = await db.execute({
            sql: "SELECT meta_value FROM app_meta WHERE meta_key = 'auth_signing_key' LIMIT 1",
            args: [],
          });
          const existingRemoteKey = metaRes.rows[0]?.meta_value
            ? String(metaRes.rows[0].meta_value).trim()
            : '';
          if (existingRemoteKey.length >= 32) {
            authSigningKey = existingRemoteKey;
            try {
              const dataDir = path.resolve(__dirname, 'data');
              if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
              fs.writeFileSync(path.resolve(dataDir, '.auth-signing-key'), existingRemoteKey, {
                encoding: 'utf8',
                mode: 0o600,
              });
            } catch {
              // Ignore local cache write error
            }
          } else {
            await db.execute({
              sql: "INSERT OR IGNORE INTO app_meta (meta_key, meta_value) VALUES ('auth_signing_key', ?)",
              args: [authSigningKey],
            });
          }
        } catch {
          // Non-fatal fallback to local signing key
        }
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
  return db;
}

function resolveSmtpConfig() {
  const user = (process.env.SMTP_USERNAME || '').trim();
  const rawPass = (process.env.SMTP_PASSWORD || '').trim();
  const isGmailUser = /@(gmail|googlemail)\.com$/i.test(user);
  const explicitHost = (process.env.SMTP_HOST || '').trim();
  const host = explicitHost || (isGmailUser ? 'smtp.gmail.com' : '');
  const isGmail = isGmailUser || /gmail\.com$/i.test(host);
  // Gmail 16-character App Passwords are often copied with spaces (e.g. "abcd efgh ijkl mnop")
  const pass = isGmail ? rawPass.replace(/\s+/g, '') : rawPass;
  const rawPort = (process.env.SMTP_PORT || '').trim();
  const port = rawPort ? Number(rawPort) : isGmail ? 465 : 587;
  const rawFrom = (process.env.SMTP_FROM || '').trim();
  const fromEmail = rawFrom || user;
  return { host, port, user, pass, fromEmail, isGmail };
}

function getSmtpTransporter() {
  const { host, port, user, pass, isGmail } = resolveSmtpConfig();
  if (!host || !user || !pass) return null;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    ...(isGmail ? { tls: { minVersion: 'TLSv1.2' as const } } : {}),
    auth: { user, pass },
  });
}

async function sendAppEmail(opts: {
  to: string;
  subject: string;
  headline: string;
  intro: string;
  otpCode?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  detailLines?: string[];
  footerNote?: string;
}): Promise<{ sent: boolean; error?: string }> {
  const transporter = getSmtpTransporter();
  const { fromEmail, isGmail } = resolveSmtpConfig();
  if (!transporter) {
    return {
      sent: false,
      error:
        'SMTP credentials not configured. Add SMTP_USERNAME & SMTP_PASSWORD (Gmail 16-char App Password) in Secrets.',
    };
  }
  if (!fromEmail) {
    return { sent: false, error: 'SMTP_FROM or SMTP_USERNAME not configured.' };
  }

  const formattedFrom = fromEmail.includes('<')
    ? fromEmail
    : `OpenExam AI <${fromEmail}>`;

  const safeHeadline = escapeHtml(opts.headline);
  const safeIntro = escapeHtml(opts.intro);
  const safeOtpBlock = opts.otpCode
    ? `<div style="margin:20px 0;padding:18px 20px;border-radius:12px;background:#F0F9FF;border:1px solid #BAE6FD;text-align:center;">
         <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#0369A1;">6-Digit Verification Code</p>
         <p style="margin:0;font-size:30px;font-weight:800;letter-spacing:0.28em;color:#0F172A;font-family:'JetBrains Mono',Consolas,monospace;">${escapeHtml(opts.otpCode)}</p>
         <p style="margin:8px 0 0 0;font-size:12px;color:#475569;">Enter this code inside OpenExam AI or click the button below.</p>
       </div>`
    : '';
  const safeDetails = (opts.detailLines || [])
    .map((line) => `<li style="margin:6px 0;color:#334155;">${escapeHtml(line)}</li>`)
    .join('');
  const safeCta =
    opts.ctaLabel && opts.ctaUrl && /^https?:\/\//i.test(opts.ctaUrl)
      ? `<div style="margin:24px 0;">
           <a href="${escapeHtml(opts.ctaUrl)}" style="display:inline-block;background:#0284C7;color:#FFFFFF;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;font-size:14px;">
             ${escapeHtml(opts.ctaLabel)}
           </a>
         </div>
         <p style="font-size:12px;color:#64748B;word-break:break-all;">Or open this link: ${escapeHtml(opts.ctaUrl)}</p>`
      : '';
  const safeFooter = escapeHtml(
    opts.footerNote || 'OpenExam AI · RSIC Academic Operating System'
  );

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F6F9FF;padding:28px 16px;">
      <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;padding:28px;">
        <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#0284C7;">OpenExam AI</p>
        <h1 style="margin:0 0 12px 0;font-size:22px;color:#0F172A;">${safeHeadline}</h1>
        <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">${safeIntro}</p>
        ${safeOtpBlock}
        ${safeDetails ? `<ul style="padding-left:18px;margin:0 0 16px 0;font-size:14px;">${safeDetails}</ul>` : ''}
        ${safeCta}
        <hr style="border:none;border-top:1px solid #E2E8F0;margin:22px 0 14px 0;" />
        <p style="margin:0;font-size:12px;color:#64748B;">${safeFooter}</p>
      </div>
    </div>
  `;

  const textParts = [
    opts.headline,
    '',
    opts.intro,
    ...(opts.otpCode ? ['', `6-Digit Verification Code: ${opts.otpCode}`] : []),
    ...(opts.detailLines || []).map((d) => `- ${d}`),
    ...(opts.ctaUrl ? ['', `${opts.ctaLabel || 'Open link'}: ${opts.ctaUrl}`] : []),
    '',
    opts.footerNote || 'OpenExam AI · RSIC Academic Operating System',
  ];

  try {
    const info = await transporter.sendMail({
      from: formattedFrom,
      replyTo: fromEmail,
      to: opts.to,
      subject: opts.subject,
      text: textParts.join('\n'),
      html,
    });
    if (
      Array.isArray(info.rejected) &&
      info.rejected.length > 0 &&
      (!Array.isArray(info.accepted) || info.accepted.length === 0)
    ) {
      return {
        sent: false,
        error: 'Recipient address was rejected by the mail server.',
      };
    }
    return { sent: true };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'SMTP delivery failed.';
    if (
      isGmail &&
      /535|EAUTH|BadCredentials|Username and Password not accepted|Application-specific password/i.test(
        rawMsg
      )
    ) {
      return {
        sent: false,
        error:
          'Gmail rejected login: turn on 2-Step Verification on your Google Account and put a 16-character Gmail App Password in SMTP_PASSWORD.',
      };
    }
    return {
      sent: false,
      error: rawMsg,
    };
  }
}

interface AuthenticatedUser {
  id: string;
  userCode?: string;
  username?: string;
  phone?: string;
  email: string;
  name: string;
  role: 'student' | 'teacher';
  emailVerified: boolean;
  avatarUrl?: string;
  authProvider?: 'password' | 'google';
  profile?: Record<string, unknown> | null;
}

interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
}

async function requireVerifiedUser(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  try {
    const db = await ensureTursoSchema();
    if (!db) {
      res.status(503).json({ error: 'Database is not configured.' });
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
      return;
    }
    const result = await db.execute({
      sql: 'SELECT id, user_code, username, phone, email, name, role, email_verified, avatar_url, auth_provider, profile_json FROM users WHERE id = ? LIMIT 1',
      args: [payload.sub],
    });
    const row = result.rows[0];
    if (!row) {
      res.status(401).json({ error: 'Account no longer exists.' });
      return;
    }
    if (Number(row.email_verified) !== 1) {
      res.status(403).json({ error: 'Please verify your email address first.' });
      return;
    }
    req.authUser = {
      id: String(row.id),
      userCode: row.user_code ? String(row.user_code) : undefined,
      username: row.username ? String(row.username) : undefined,
      phone: row.phone ? String(row.phone) : undefined,
      email: String(row.email),
      name: String(row.name),
      role: row.role === 'teacher' ? 'teacher' : 'student',
      emailVerified: true,
      avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
      authProvider: row.auth_provider === 'google' ? 'google' : 'password',
      profile: parseProfileJson(row.profile_json),
    };
    next();
  } catch {
    res.status(500).json({ error: 'Unable to verify account session.' });
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // Initialize Turso schema non-blockingly at startup if configured
  ensureTursoSchema().catch((err) => {
    console.warn('Turso schema check deferred:', err instanceof Error ? err.message : err);
  });

  // Load curriculum data safely from workspace data/curriculum.json
  const curriculumPath = path.resolve(__dirname, 'data', 'curriculum.json');
  let cachedCurriculum: Record<string, unknown> | null = null;
  if (fs.existsSync(curriculumPath)) {
    try {
      cachedCurriculum = JSON.parse(fs.readFileSync(curriculumPath, 'utf8'));
    } catch {
      cachedCurriculum = null;
    }
  }

  app.get('/api/health', (_req, res) => {
    const smtp = resolveSmtpConfig();
    const keyPool = getGeminiKeyPool();
    const now = Date.now();
    const healthyKeyCount = keyPool.filter((k) => (keyCooldownUntil.get(k) || 0) <= now).length;
    res.json({
      status: 'ok',
      aiConfigured: keyPool.length > 0,
      aiKeyCount: keyPool.length,
      aiHealthyKeyCount: healthyKeyCount,
      agentName: 'OpenExam AI v2.4',
      tursoConfigured: Boolean(
        (process.env.TURSO_DATABASE_URL || '').trim() &&
          (process.env.TURSO_AUTH_TOKEN || '').trim()
      ),
      smtpConfigured: Boolean(smtp.host && smtp.user && smtp.pass),
      smtpProvider: smtp.host ? (smtp.isGmail ? 'gmail' : 'custom') : null,
      version: '2.4.0',
    });
  });

  // Rate limit map for verification email resends
  const resendCooldown = new Map<string, number>();

  // Auth: Sign Up (Multi-step Student or Teacher profile) + Email Verification Link via Brevo SMTP
  app.post('/api/auth/signup', async (req, res) => {
    const name = sanitizeShortText(req.body?.name, 80);
    const email = normalizeEmail(req.body?.email);
    const username = normalizeUsername(req.body?.username);
    const phone = normalizePhone(req.body?.phone);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role === 'teacher' ? 'teacher' : 'student';
    const profile = sanitizeUserProfile(req.body?.profile);
    const initialWorkspace =
      req.body?.workspace && typeof req.body.workspace === 'object'
        ? req.body.workspace
        : null;

    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (username && username.length < 3) {
      res.status(400).json({ error: 'Username must be at least 3 characters (letters, numbers, dot, underscore).' });
      return;
    }
    if (phone && phone.replace(/\D/g, '').length < 6) {
      res.status(400).json({ error: 'Please enter a valid phone number or leave it blank.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    try {
      const db = await ensureTursoSchema();
      if (!db) {
        res.status(503).json({
          error: 'Turso database credentials are not configured on the server.',
        });
        return;
      }

      const existing = await db.execute({
        sql: 'SELECT id, email_verified, user_code FROM users WHERE LOWER(email) = ? LIMIT 1',
        args: [email],
      });

      const currentRowId = existing.rows[0]?.id ? String(existing.rows[0].id) : '';
      if (existing.rows.length > 0 && Number(existing.rows[0].email_verified) === 1) {
        res.status(409).json({
          error: 'An account with this email is already verified. Please log in instead.',
        });
        return;
      }

      if (username) {
        const dupUser = await db.execute({
          sql: 'SELECT id, email_verified FROM users WHERE LOWER(username) = ? AND id != ? LIMIT 1',
          args: [username, currentRowId || '__none__'],
        });
        if (dupUser.rows.length > 0 && Number(dupUser.rows[0].email_verified) === 1) {
          res.status(409).json({ error: `Username "@${username}" is already taken. Try another one.` });
          return;
        }
      }

      if (phone) {
        const dupPhone = await db.execute({
          sql: 'SELECT id, email_verified FROM users WHERE phone = ? AND id != ? LIMIT 1',
          args: [phone, currentRowId || '__none__'],
        });
        if (dupPhone.rows.length > 0 && Number(dupPhone.rows[0].email_verified) === 1) {
          res.status(409).json({ error: 'This phone number is already linked to a verified account.' });
          return;
        }
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = sha256Hex(rawToken);
      const otpCode = String(crypto.randomInt(100000, 999999));
      const otpHash = sha256Hex(otpCode);
      const expiresAt = Date.now() + 1000 * 60 * 60 * 24;
      const passwordHash = hashPassword(password);
      const nowIso = new Date().toISOString();
      const profileJson = profile ? JSON.stringify(profile) : null;

      let userId = '';
      let userCode = existing.rows[0]?.user_code ? String(existing.rows[0].user_code) : generateUserCode();

      if (existing.rows.length > 0) {
        userId = String(existing.rows[0].id);
        await db.execute({
          sql: `UPDATE users
                SET name = ?, username = ?, phone = ?, user_code = ?, role = ?, password_hash = ?, profile_json = ?, verify_token_hash = ?, verify_otp_hash = ?, verify_expires_at = ?
                WHERE id = ?`,
          args: [
            name,
            username || null,
            phone || null,
            userCode,
            role,
            passwordHash,
            profileJson,
            tokenHash,
            otpHash,
            expiresAt,
            userId,
          ],
        });
      } else {
        userId = crypto.randomUUID();
        await db.execute({
          sql: `INSERT INTO users (id, user_code, username, phone, email, name, role, password_hash, email_verified, verify_token_hash, verify_otp_hash, verify_expires_at, profile_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
          args: [
            userId,
            userCode,
            username || null,
            phone || null,
            email,
            name,
            role,
            passwordHash,
            tokenHash,
            otpHash,
            expiresAt,
            profileJson,
            nowIso,
          ],
        });
      }

      if (initialWorkspace) {
        const serialized = JSON.stringify(initialWorkspace);
        if (serialized.length <= 2_500_000) {
          await db.execute({
            sql: `INSERT INTO user_workspaces (user_id, data_json, updated_at)
                  VALUES (?, ?, ?)
                  ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
            args: [userId, serialized, nowIso],
          });
        }
      }

      const baseUrl = resolveAppBaseUrl(req);
      const verifyUrl = `${baseUrl}/?verify_token=${rawToken}`;
      const roleLabel = role === 'teacher' ? 'Teacher / Sir' : 'Student';
      const institutionLabel =
        profile && typeof profile.institutionName === 'string' && profile.institutionName
          ? profile.institutionName
          : null;
      const locationLabel =
        profile && (profile.city || profile.country)
          ? [profile.city, profile.country].filter(Boolean).join(', ')
          : null;

      const mailResult = await sendAppEmail({
        to: email,
        subject: `Verify OpenExam AI (${userCode}) — Code ${otpCode}`,
        headline: `Welcome to OpenExam AI, ${name}!`,
        intro: `You registered as a ${roleLabel}. Enter the 6-digit verification code in OpenExam AI OR click the verification button below to activate your Turso Cloud account.`,
        otpCode,
        detailLines: [
          `OpenExam User ID: ${userCode}`,
          ...(username ? [`Username: @${username}`] : []),
          `Email: ${email}`,
          `Account Role: ${roleLabel}`,
          ...(institutionLabel ? [`Institution: ${institutionLabel}`] : []),
          ...(locationLabel ? [`Location: ${locationLabel}`] : []),
          'Code & link expire in 24 hours.',
        ],
        ctaLabel: 'Verify Email & Enter OpenExam AI',
        ctaUrl: verifyUrl,
      });

      if (!mailResult.sent) {
        res.status(502).json({
          error: `Account created, but email delivery failed (${mailResult.error}). Check your email address or retry Resend.`,
        });
        return;
      }

      res.status(201).json({
        requiresVerification: true,
        email,
        userCode,
        username: username || undefined,
        role,
        message: `Verification code & link sent to ${email} (User ID: ${userCode}). Enter the 6-digit code below or click the email link to activate!`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Signup failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Auth: Verify Email Link Token -> Activates User + Returns Verified Session & Workspace
  app.get('/api/auth/verify-email', async (req, res) => {
    const rawToken = sanitizeShortText(req.query?.token, 128);
    if (!/^[a-f0-9]{64}$/i.test(rawToken)) {
      res.status(400).json({ error: 'Invalid verification token format.' });
      return;
    }

    try {
      const db = await ensureTursoSchema();
      if (!db) {
        res.status(503).json({ error: 'Turso database is not configured.' });
        return;
      }

      const tokenHash = sha256Hex(rawToken);
      const result = await db.execute({
        sql: `SELECT id, user_code, username, phone, email, name, role, verify_expires_at, profile_json
              FROM users
              WHERE verify_token_hash = ?
              LIMIT 1`,
        args: [tokenHash],
      });

      const row = result.rows[0];
      if (!row) {
        res.status(400).json({
          error: 'This verification link is invalid or has already been used. Please log in or request a new link.',
        });
        return;
      }

      if (Number(row.verify_expires_at || 0) < Date.now()) {
        res.status(400).json({
          error: 'This verification link has expired. Please request a fresh verification email.',
        });
        return;
      }

      const userId = String(row.id);
      const userCode = row.user_code ? String(row.user_code) : undefined;
      const username = row.username ? String(row.username) : undefined;
      const phone = row.phone ? String(row.phone) : undefined;
      const email = String(row.email);
      const name = String(row.name);
      const role = row.role === 'teacher' ? 'teacher' : 'student';
      const profile = parseProfileJson(row.profile_json);
      const nowIso = new Date().toISOString();

      await db.execute({
        sql: `UPDATE users
              SET email_verified = 1, verify_token_hash = NULL, verify_otp_hash = NULL, verify_expires_at = NULL, last_login_at = ?
              WHERE id = ?`,
        args: [nowIso, userId],
      });

      const wsRes = await db.execute({
        sql: 'SELECT data_json FROM user_workspaces WHERE user_id = ? LIMIT 1',
        args: [userId],
      });
      let workspace: Record<string, unknown> | null = null;
      if (wsRes.rows[0]?.data_json) {
        try {
          workspace = JSON.parse(String(wsRes.rows[0].data_json)) as Record<string, unknown>;
        } catch {
          workspace = null;
        }
      }

      const token = signSessionToken({ id: userId, email, role });

      void sendAppEmail({
        to: email,
        subject: 'Your OpenExam AI account is verified!',
        headline: `Email verified — welcome aboard, ${name}`,
        intro: 'Your OpenExam AI cloud workspace is now active in Turso Database. Sign in anytime using your Email, Username, Phone, or User ID.',
        detailLines: [
          ...(userCode ? [`User ID: ${userCode}`] : []),
          ...(username ? [`Username: @${username}`] : []),
          `Active Role: ${role === 'teacher' ? 'Teacher / Sir' : 'Student'}`,
          `Verified At: ${new Date().toUTCString()}`,
        ],
      });

      res.json({
        verified: true,
        token,
        user: {
          id: userId,
          userCode,
          username,
          phone,
          email,
          name,
          role,
          emailVerified: true,
          profile,
        },
        workspace,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Email verification failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Auth: Verify 6-Digit Email Code directly inside Modal (no tab leaving needed!)
  app.post('/api/auth/verify-code', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const code = sanitizeShortText(req.body?.code, 16).replace(/\s+/g, '');

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide the email address you signed up with.' });
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Please enter the 6-digit verification code sent to your email.' });
      return;
    }

    try {
      const db = await ensureTursoSchema();
      if (!db) {
        res.status(503).json({ error: 'Turso database is not configured.' });
        return;
      }

      const result = await db.execute({
        sql: `SELECT id, user_code, username, phone, email, name, role, email_verified, verify_otp_hash, verify_expires_at, profile_json
              FROM users
              WHERE LOWER(email) = ?
              LIMIT 1`,
        args: [email],
      });

      const row = result.rows[0];
      if (!row) {
        res.status(404).json({ error: 'No pending account found for this email address.' });
        return;
      }
      if (Number(row.email_verified) === 1) {
        res.status(400).json({ error: 'This email is already verified! Please log in.' });
        return;
      }
      if (Number(row.verify_expires_at || 0) < Date.now()) {
        res.status(400).json({ error: 'Verification code expired. Please click Resend Code & Link.' });
        return;
      }

      const providedHash = sha256Hex(code);
      const expectedHash = row.verify_otp_hash ? String(row.verify_otp_hash) : '';
      if (!expectedHash || providedHash.length !== expectedHash.length) {
        res.status(400).json({ error: 'Invalid verification code. Please check your inbox or resend.' });
        return;
      }
      if (!crypto.timingSafeEqual(Buffer.from(providedHash, 'hex'), Buffer.from(expectedHash, 'hex'))) {
        res.status(400).json({ error: 'Incorrect 6-digit verification code. Please try again.' });
        return;
      }

      const userId = String(row.id);
      const userCode = row.user_code ? String(row.user_code) : undefined;
      const username = row.username ? String(row.username) : undefined;
      const phone = row.phone ? String(row.phone) : undefined;
      const name = String(row.name);
      const role = row.role === 'teacher' ? 'teacher' : 'student';
      const profile = parseProfileJson(row.profile_json);
      const nowIso = new Date().toISOString();

      await db.execute({
        sql: `UPDATE users
              SET email_verified = 1, verify_token_hash = NULL, verify_otp_hash = NULL, verify_expires_at = NULL, last_login_at = ?
              WHERE id = ?`,
        args: [nowIso, userId],
      });

      const wsRes = await db.execute({
        sql: 'SELECT data_json FROM user_workspaces WHERE user_id = ? LIMIT 1',
        args: [userId],
      });
      let workspace: Record<string, unknown> | null = null;
      if (wsRes.rows[0]?.data_json) {
        try {
          workspace = JSON.parse(String(wsRes.rows[0].data_json)) as Record<string, unknown>;
        } catch {
          workspace = null;
        }
      }

      const token = signSessionToken({ id: userId, email, role });

      void sendAppEmail({
        to: email,
        subject: 'Your OpenExam AI account is verified!',
        headline: `Email verified — welcome aboard, ${name}`,
        intro: 'Your OpenExam AI cloud workspace is now active in Turso Database. Sign in anytime using your Email, Username, Phone, or User ID.',
        detailLines: [
          ...(userCode ? [`User ID: ${userCode}`] : []),
          ...(username ? [`Username: @${username}`] : []),
          `Active Role: ${role === 'teacher' ? 'Teacher / Sir' : 'Student'}`,
          `Verified At: ${new Date().toUTCString()}`,
        ],
      });

      res.json({
        verified: true,
        token,
        user: {
          id: userId,
          userCode,
          username,
          phone,
          email,
          name,
          role,
          emailVerified: true,
          profile,
        },
        workspace,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Code verification failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Auth: Fix Typo in Pending Unverified Email & Send Fresh Code + Link
  app.post('/api/auth/change-pending-email', async (req, res) => {
    const oldEmail = normalizeEmail(req.body?.oldEmail);
    const newEmail = normalizeEmail(req.body?.newEmail);

    if (!isValidEmail(oldEmail) || !isValidEmail(newEmail)) {
      res.status(400).json({ error: 'Please enter a valid corrected email address.' });
      return;
    }

    try {
      const db = await ensureTursoSchema();
      if (!db) {
        res.status(503).json({ error: 'Turso database is not configured.' });
        return;
      }

      const conflict = await db.execute({
        sql: 'SELECT id, email_verified FROM users WHERE LOWER(email) = ? LIMIT 1',
        args: [newEmail],
      });
      if (conflict.rows.length > 0 && Number(conflict.rows[0].email_verified) === 1) {
        res.status(409).json({ error: 'That email address is already verified on another account.' });
        return;
      }

      const result = await db.execute({
        sql: 'SELECT id, name, user_code, email_verified FROM users WHERE LOWER(email) = ? LIMIT 1',
        args: [oldEmail],
      });
      const row = result.rows[0];
      if (!row) {
        res.status(404).json({ error: 'Pending account not found.' });
        return;
      }
      if (Number(row.email_verified) === 1) {
        res.status(400).json({ error: 'This account is already verified.' });
        return;
      }

      // Remove any stale unverified duplicate at newEmail before updating
      if (oldEmail !== newEmail && conflict.rows.length > 0) {
        await db.execute({
          sql: 'DELETE FROM users WHERE id = ? AND email_verified = 0',
          args: [String(conflict.rows[0].id)],
        });
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = sha256Hex(rawToken);
      const otpCode = String(crypto.randomInt(100000, 999999));
      const otpHash = sha256Hex(otpCode);
      const expiresAt = Date.now() + 1000 * 60 * 60 * 24;

      await db.execute({
        sql: 'UPDATE users SET email = ?, verify_token_hash = ?, verify_otp_hash = ?, verify_expires_at = ? WHERE id = ?',
        args: [newEmail, tokenHash, otpHash, expiresAt, String(row.id)],
      });

      const baseUrl = resolveAppBaseUrl(req);
      const verifyUrl = `${baseUrl}/?verify_token=${rawToken}`;
      const mailResult = await sendAppEmail({
        to: newEmail,
        subject: `Verify OpenExam AI (${String(row.user_code || 'Account')}) — Code ${otpCode}`,
        headline: `Verify your email, ${String(row.name)}`,
        intro: 'Use the 6-digit verification code below or click the button to confirm your email and sign in.',
        otpCode,
        ctaLabel: 'Verify Email & Enter OpenExam AI',
        ctaUrl: verifyUrl,
      });

      if (!mailResult.sent) {
        res.status(502).json({ error: mailResult.error || 'Failed to send email to corrected address.' });
        return;
      }

      res.json({
        updated: true,
        email: newEmail,
        message: `Updated email to ${newEmail} and sent a fresh 6-digit code & verification link!`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update pending email.';
      res.status(500).json({ error: msg });
    }
  });

  // Auth: Resend Verification Code & Link
  app.post('/api/auth/resend-verification', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const lastSent = resendCooldown.get(email) || 0;
    if (Date.now() - lastSent < 45_000) {
      res.status(429).json({
        error: 'Please wait 45 seconds before requesting another verification email.',
      });
      return;
    }

    try {
      const db = await ensureTursoSchema();
      if (!db) {
        res.status(503).json({ error: 'Turso database is not configured.' });
        return;
      }

      const result = await db.execute({
        sql: 'SELECT id, name, role, user_code, email_verified FROM users WHERE LOWER(email) = ? LIMIT 1',
        args: [email],
      });
      const row = result.rows[0];
      if (!row) {
        res.status(404).json({ error: 'No account found with this email. Please sign up first.' });
        return;
      }
      if (Number(row.email_verified) === 1) {
        res.status(400).json({ error: 'This email is already verified. Please log in.' });
        return;
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = sha256Hex(rawToken);
      const otpCode = String(crypto.randomInt(100000, 999999));
      const otpHash = sha256Hex(otpCode);
      const expiresAt = Date.now() + 1000 * 60 * 60 * 24;

      await db.execute({
        sql: 'UPDATE users SET verify_token_hash = ?, verify_otp_hash = ?, verify_expires_at = ? WHERE id = ?',
        args: [tokenHash, otpHash, expiresAt, String(row.id)],
      });

      const baseUrl = resolveAppBaseUrl(req);
      const verifyUrl = `${baseUrl}/?verify_token=${rawToken}`;
      const mailResult = await sendAppEmail({
        to: email,
        subject: `New OpenExam AI Verification Code — ${otpCode}`,
        headline: `Verify your email, ${String(row.name)}`,
        intro: 'Enter the 6-digit verification code below or click the button to confirm your email address and sign in to OpenExam AI.',
        otpCode,
        detailLines: row.user_code ? [`OpenExam User ID: ${String(row.user_code)}`] : undefined,
        ctaLabel: 'Verify Email Address',
        ctaUrl: verifyUrl,
      });

      if (!mailResult.sent) {
        res.status(502).json({ error: mailResult.error || 'Failed to send verification email.' });
        return;
      }

      resendCooldown.set(email, Date.now());
      res.json({ message: `A fresh 6-digit code & verification link was sent to ${email}.` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not resend verification email.';
      res.status(500).json({ error: msg });
    }
  });

  // Auth: Log In (Identifier: Email / Username / Phone / User ID + Password — auto-loads saved Student or Teacher role)
  app.post('/api/auth/login', async (req, res) => {
    const rawIdentifier = sanitizeShortText(
      req.body?.identifier ?? req.body?.email ?? '',
      160
    );
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawIdentifier || !password) {
      res.status(400).json({
        error: 'Please enter your User ID / Email / Phone / Username and password.',
      });
      return;
    }

    const lowerId = rawIdentifier.toLowerCase();
    const cleanUsername = normalizeUsername(rawIdentifier) || '__no_username__';
    const cleanPhone = normalizePhone(rawIdentifier) || '__no_phone__';
    const upperCode = rawIdentifier.toUpperCase();

    try {
      const db = await ensureTursoSchema();
      if (!db) {
        res.status(503).json({ error: 'Turso database is not configured.' });
        return;
      }

      const result = await db.execute({
        sql: `SELECT id, user_code, username, phone, email, name, role, password_hash, email_verified, profile_json
              FROM users
              WHERE LOWER(email) = ?
                 OR LOWER(username) = ?
                 OR phone = ?
                 OR UPPER(user_code) = ?
                 OR id = ?
              LIMIT 1`,
        args: [lowerId, cleanUsername, cleanPhone, upperCode, rawIdentifier],
      });
      const row = result.rows[0];
      if (!row || !verifyPassword(password, String(row.password_hash))) {
        res.status(401).json({ error: 'Incorrect ID / email / username / phone or password.' });
        return;
      }

      const email = String(row.email);
      if (Number(row.email_verified) !== 1) {
        res.status(403).json({
          requiresVerification: true,
          email,
          error: 'Your email is not verified yet. Please click the verification link sent to your inbox or resend it below.',
        });
        return;
      }

      const userId = String(row.id);
      const userCode = row.user_code ? String(row.user_code) : undefined;
      const username = row.username ? String(row.username) : undefined;
      const phone = row.phone ? String(row.phone) : undefined;
      const name = String(row.name);
      const savedRole: 'student' | 'teacher' = row.role === 'teacher' ? 'teacher' : 'student';
      const profile = parseProfileJson(row.profile_json);
      const nowIso = new Date().toISOString();

      await db.execute({
        sql: 'UPDATE users SET last_login_at = ? WHERE id = ?',
        args: [nowIso, userId],
      });

      const wsRes = await db.execute({
        sql: 'SELECT data_json FROM user_workspaces WHERE user_id = ? LIMIT 1',
        args: [userId],
      });
      let workspace: Record<string, unknown> | null = null;
      if (wsRes.rows[0]?.data_json) {
        try {
          workspace = JSON.parse(String(wsRes.rows[0].data_json)) as Record<string, unknown>;
        } catch {
          workspace = null;
        }
      }

      const token = signSessionToken({ id: userId, email, role: savedRole });

      void sendAppEmail({
        to: email,
        subject: 'OpenExam AI Sign-In Notification',
        headline: `Signed in as ${savedRole === 'teacher' ? 'Teacher' : 'Student'}`,
        intro: `Hi ${name}, a new login to your verified OpenExam AI account just occurred.`,
        detailLines: [
          ...(userCode ? [`User ID: ${userCode}`] : []),
          `Mode: ${savedRole === 'teacher' ? 'Teacher / Sir Portal' : 'Student Workspace'}`,
          `Time (UTC): ${new Date().toUTCString()}`,
        ],
        footerNote: 'If this was not you, change your password immediately.',
      });

      res.json({
        token,
        user: {
          id: userId,
          userCode,
          username,
          phone,
          email,
          name,
          role: savedRole,
          emailVerified: true,
          profile,
        },
        workspace,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Auth: Google Account Sign Up & Log In (Verifies Firebase Google ID Token RS256 signature)
  app.post('/api/auth/google', async (req, res) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const mode = req.body?.mode === 'signup' ? 'signup' : 'login';
    if (!idToken) {
      res.status(400).json({ error: 'Missing Google authentication token.' });
      return;
    }

    let googleUser: VerifiedGoogleFirebaseUser;
    try {
      googleUser = await verifyFirebaseGoogleIdToken(idToken);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Google token verification failed.',
      });
      return;
    }

    try {
      const db = await ensureTursoSchema();
      if (!db) {
        res.status(503).json({ error: 'Database is unavailable.' });
        return;
      }

      const existingRes = await db.execute({
        sql: `SELECT id, user_code, username, phone, email, name, role, email_verified, google_uid, avatar_url, auth_provider, profile_json
              FROM users
              WHERE google_uid = ? OR LOWER(email) = ?
              LIMIT 1`,
        args: [googleUser.uid, googleUser.email],
      });

      const nowIso = new Date().toISOString();
      const existingRow = existingRes.rows[0];

      if (existingRow) {
        const userId = String(existingRow.id);
        const userCode = existingRow.user_code ? String(existingRow.user_code) : generateUserCode();
        const username = existingRow.username ? String(existingRow.username) : undefined;
        const phone = existingRow.phone ? String(existingRow.phone) : undefined;
        const savedRole: 'student' | 'teacher' = existingRow.role === 'teacher' ? 'teacher' : 'student';
        const name = String(existingRow.name || googleUser.name);
        const avatarUrl = existingRow.avatar_url
          ? String(existingRow.avatar_url)
          : googleUser.picture;
        const profile = parseProfileJson(existingRow.profile_json);

        await db.execute({
          sql: `UPDATE users
                SET email_verified = 1,
                    user_code = COALESCE(user_code, ?),
                    google_uid = ?,
                    avatar_url = COALESCE(avatar_url, ?),
                    auth_provider = COALESCE(auth_provider, 'google'),
                    last_login_at = ?
                WHERE id = ?`,
          args: [userCode, googleUser.uid, googleUser.picture || null, nowIso, userId],
        });

        const wsRes = await db.execute({
          sql: 'SELECT data_json FROM user_workspaces WHERE user_id = ? LIMIT 1',
          args: [userId],
        });
        let workspace: Record<string, unknown> | null = null;
        if (wsRes.rows[0]?.data_json) {
          try {
            workspace = JSON.parse(String(wsRes.rows[0].data_json)) as Record<string, unknown>;
          } catch {
            workspace = null;
          }
        }

        const token = signSessionToken({ id: userId, email: googleUser.email, role: savedRole });

        void sendAppEmail({
          to: googleUser.email,
          subject: 'OpenExam AI Google Sign-In Notification',
          headline: `Signed in via Google (${savedRole === 'teacher' ? 'Teacher' : 'Student'})`,
          intro: `Hi ${name}, you signed in to your OpenExam AI account using your verified Google Account.`,
          detailLines: [
            `User ID: ${userCode}`,
            `Mode: ${savedRole === 'teacher' ? 'Teacher / Sir Portal' : 'Student Workspace'}`,
            `Time (UTC): ${new Date().toUTCString()}`,
          ],
          footerNote: 'If this was not you, review your connected Google Account security.',
        });

        res.json({
          isNewUser: false,
          token,
          user: {
            id: userId,
            userCode,
            username,
            phone,
            email: googleUser.email,
            name,
            role: savedRole,
            emailVerified: true,
            avatarUrl,
            authProvider: 'google',
            profile,
          },
          workspace,
        });
        return;
      }

      // Brand-new Google user attempting login without completing role/profile yet
      if (mode === 'login' && !req.body?.role) {
        res.json({
          needsProfileCompletion: true,
          googleProfile: {
            uid: googleUser.uid,
            email: googleUser.email,
            name: googleUser.name,
            picture: googleUser.picture,
          },
        });
        return;
      }

      // Complete Google Sign Up
      const role: 'student' | 'teacher' = req.body?.role === 'teacher' ? 'teacher' : 'student';
      const customName = sanitizeShortText(req.body?.name, 80) || googleUser.name;
      const username = normalizeUsername(req.body?.username);
      const phone = normalizePhone(req.body?.phone);
      const profile = sanitizeUserProfile(req.body?.profile);
      const initialWorkspace =
        req.body?.workspace && typeof req.body.workspace === 'object' && !Array.isArray(req.body.workspace)
          ? (req.body.workspace as Record<string, unknown>)
          : null;

      if (username && username.length < 3) {
        res.status(400).json({ error: 'Username must be at least 3 characters (letters, numbers, dot, underscore).' });
        return;
      }
      if (phone && phone.replace(/\D/g, '').length < 6) {
        res.status(400).json({ error: 'Please enter a valid phone number or leave it blank.' });
        return;
      }

      if (username) {
        const dupUser = await db.execute({
          sql: 'SELECT id, email_verified FROM users WHERE LOWER(username) = ? LIMIT 1',
          args: [username],
        });
        if (dupUser.rows.length > 0 && Number(dupUser.rows[0].email_verified) === 1) {
          res.status(409).json({ error: `Username "@${username}" is already taken. Try another one.` });
          return;
        }
      }

      if (phone) {
        const dupPhone = await db.execute({
          sql: 'SELECT id, email_verified FROM users WHERE phone = ? LIMIT 1',
          args: [phone],
        });
        if (dupPhone.rows.length > 0 && Number(dupPhone.rows[0].email_verified) === 1) {
          res.status(409).json({ error: 'This phone number is already linked to a verified account.' });
          return;
        }
      }

      const userId = crypto.randomUUID();
      const userCode = generateUserCode();
      const randomPasswordHash = hashPassword(crypto.randomBytes(24).toString('hex'));
      const profileJson = profile ? JSON.stringify(profile) : null;

      await db.execute({
        sql: `INSERT INTO users (
                id, user_code, username, phone, email, name, role, password_hash,
                email_verified, google_uid, avatar_url, auth_provider, profile_json, created_at, last_login_at
              )
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'google', ?, ?, ?)`,
        args: [
          userId,
          userCode,
          username || null,
          phone || null,
          googleUser.email,
          customName,
          role,
          randomPasswordHash,
          googleUser.uid,
          googleUser.picture || null,
          profileJson,
          nowIso,
          nowIso,
        ],
      });

      if (initialWorkspace) {
        const serialized = JSON.stringify(initialWorkspace);
        if (serialized.length <= 2_500_000) {
          await db.execute({
            sql: `INSERT INTO user_workspaces (user_id, data_json, updated_at)
                  VALUES (?, ?, ?)
                  ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
            args: [userId, serialized, nowIso],
          });
        }
      }

      const token = signSessionToken({ id: userId, email: googleUser.email, role });

      void sendAppEmail({
        to: googleUser.email,
        subject: `Welcome to OpenExam AI (${userCode})`,
        headline: `Your Google Account is now active, ${customName}!`,
        intro: `You created a verified ${role === 'teacher' ? 'Teacher / Sir' : 'Student'} OpenExam AI passport using Google Sign-In.`,
        detailLines: [
          `OpenExam User ID: ${userCode}`,
          ...(username ? [`Username: @${username}`] : []),
          `Role: ${role === 'teacher' ? 'Teacher / Sir Portal' : 'Student Workspace'}`,
        ],
      });

      res.json({
        isNewUser: true,
        token,
        user: {
          id: userId,
          userCode,
          username: username || undefined,
          phone: phone || undefined,
          email: googleUser.email,
          name: customName,
          role,
          emailVerified: true,
          avatarUrl: googleUser.picture,
          authProvider: 'google',
          profile,
        },
        workspace: initialWorkspace,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google authentication failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Auth: Current Verified User Session Check (returns refreshed sliding session token)
  app.get('/api/auth/me', requireVerifiedUser, (req: AuthedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const token = signSessionToken({
      id: req.authUser.id,
      email: req.authUser.email,
      role: req.authUser.role,
    });
    res.json({ user: req.authUser, token });
  });

  // Auth: Switch & Persist Role (Student / Teacher) in Turso
  app.patch('/api/auth/role', requireVerifiedUser, async (req: AuthedRequest, res) => {
    const role = req.body?.role === 'teacher' ? 'teacher' : 'student';
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const db = await ensureTursoSchema();
      if (!db) {
        res.status(503).json({ error: 'Turso database is not configured.' });
        return;
      }
      await db.execute({
        sql: 'UPDATE users SET role = ? WHERE id = ?',
        args: [role, req.authUser.id],
      });
      const token = signSessionToken({
        id: req.authUser.id,
        email: req.authUser.email,
        role,
      });
      res.json({
        token,
        user: { ...req.authUser, role },
      });
    } catch {
      res.status(500).json({ error: 'Could not update role.' });
    }
  });

  // Workspace Sync: Load User Data from Turso Database
  app.get('/api/workspace', requireVerifiedUser, async (req: AuthedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const db = await ensureTursoSchema();
      if (!db) {
        res.status(503).json({ error: 'Turso database is not configured.' });
        return;
      }
      const wsRes = await db.execute({
        sql: 'SELECT data_json, updated_at FROM user_workspaces WHERE user_id = ? LIMIT 1',
        args: [req.authUser.id],
      });
      let workspace: Record<string, unknown> | null = null;
      if (wsRes.rows[0]?.data_json) {
        try {
          workspace = JSON.parse(String(wsRes.rows[0].data_json)) as Record<string, unknown>;
        } catch {
          workspace = null;
        }
      }
      res.json({
        workspace,
        updatedAt: wsRes.rows[0]?.updated_at ? String(wsRes.rows[0].updated_at) : null,
      });
    } catch {
      res.status(500).json({ error: 'Could not load cloud workspace.' });
    }
  });

  // Workspace Sync: Save User Data to Turso Database
  app.put('/api/workspace', requireVerifiedUser, async (req: AuthedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const workspace = req.body?.workspace;
    if (!workspace || typeof workspace !== 'object' || Array.isArray(workspace)) {
      res.status(400).json({ error: 'Invalid workspace payload.' });
      return;
    }
    const serialized = JSON.stringify(workspace);
    if (serialized.length > 2_500_000) {
      res.status(413).json({ error: 'Workspace payload exceeds maximum sync size.' });
      return;
    }

    try {
      const db = await ensureTursoSchema();
      if (!db) {
        res.status(503).json({ error: 'Turso database is not configured.' });
        return;
      }
      const nowIso = new Date().toISOString();
      await db.execute({
        sql: `INSERT INTO user_workspaces (user_id, data_json, updated_at)
              VALUES (?, ?, ?)
              ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
        args: [req.authUser.id, serialized, nowIso],
      });
      res.json({ saved: true, updatedAt: nowIso });
    } catch {
      res.status(500).json({ error: 'Could not save cloud workspace.' });
    }
  });

  // Important Event Email Dispatch (Exam Results, Syllabus Plan, Teacher Grading, Cloud Backup)
  const importantEmailCooldown = new Map<string, number>();
  app.post('/api/workspace/important-email', requireVerifiedUser, async (req: AuthedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const eventType = sanitizeShortText(req.body?.eventType || 'milestone', 40);
    const title = sanitizeShortText(req.body?.title || 'OpenExam AI Update', 140);
    const summary = sanitizeShortText(req.body?.summary || '', 1200);
    const details = Array.isArray(req.body?.details)
      ? req.body.details.slice(0, 6).map((d: unknown) => sanitizeShortText(d, 200)).filter(Boolean)
      : [];

    const cooldownKey = `${req.authUser.id}:${eventType}`;
    const lastSent = importantEmailCooldown.get(cooldownKey) || 0;
    if (Date.now() - lastSent < 10_000) {
      res.json({ sent: false, skipped: true });
      return;
    }

    const mailResult = await sendAppEmail({
      to: req.authUser.email,
      subject: `OpenExam AI · ${title}`,
      headline: title,
      intro: summary || `Important activity recorded in your OpenExam AI ${req.authUser.role} account.`,
      detailLines: [
        `Account: ${req.authUser.name} (${req.authUser.role === 'teacher' ? 'Teacher' : 'Student'})`,
        ...details,
      ],
    });

    if (mailResult.sent) {
      importantEmailCooldown.set(cooldownKey, Date.now());
      try {
        const db = await ensureTursoSchema();
        if (db) {
          await db.execute({
            sql: 'INSERT INTO email_events_log (id, user_id, event_type, subject, sent_at) VALUES (?, ?, ?, ?, ?)',
            args: [crypto.randomUUID(), req.authUser.id, eventType, title, new Date().toISOString()],
          });
        }
      } catch {
        // Non-fatal log error
      }
    }

    res.json({ sent: mailResult.sent, error: mailResult.error });
  });

  app.get('/api/curriculum', (_req, res) => {
    if (!cachedCurriculum) {
      res.status(404).json({ error: 'Curriculum catalog not found.' });
      return;
    }
    res.json({ curriculum: cachedCurriculum });
  });

  // Contextual AI Study Tutor (supports study plan, mood & weak topic context)
  app.post('/api/ai/ask', async (req, res) => {
    const question = sanitizeShortText(req.body?.question, 3000);
    const mode = sanitizeShortText(req.body?.mode || 'explain', 32);
    const subject = sanitizeShortText(req.body?.subject || 'General Study', 120);
    const mood = sanitizeShortText(req.body?.mood || '', 40);
    const upcomingExam = sanitizeShortText(req.body?.upcomingExam || '', 160);
    const language = sanitizeShortText(req.body?.language || 'bilingual', 32);

    if (!question) {
      res.status(400).json({ error: 'Please enter a question or topic to explore.' });
      return;
    }

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    const systemInstruction = [
      'You are OpenExam AI, a calm, accurate, student-friendly academic tutor & oral viva coach.',
      'Follow a 3-part coaching rhythm when helpful: 1) Spot the core concept/snag, 2) Connect clearly step-by-step, 3) Give one concrete next study move.',
      'Support all 20 languages naturally according to the preferred reply language hint.',
      mode === 'viva'
        ? 'You are acting as a live Oral Viva Board Examiner. Ask 1 sharp verbal exam question at a time, OR if the student answered a question, score their answer cleanly out of 10 (e.g. Score: 8/10), explain 1 missing detail, and ask the next follow-up viva question.'
        : mode === 'mcq_only'
          ? 'Focus on crisp exam-point takeaways and 1 quick practice check.'
          : mode === 'solve'
            ? 'Show clear step-by-step derivation and highlight where students commonly lose marks (ক/খ/গ/ঘ or calculation slips).'
            : 'Keep explanations encouraging, concise, well-structured, and under 280 words.',
      `Context -> Subject: ${subject}${upcomingExam ? ` | Next exam: ${upcomingExam}` : ''}${mood ? ` | Student mood today: ${mood} (adjust tone gently if Rough or Low)` : ''}. Preferred reply language hint: ${language}.`,
    ].join('\n');

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: question,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      res.json({
        answer: response.text ?? '',
        model: MODEL_TEXT,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI request failed.';
      res.status(502).json({ error: message });
    }
  });

  // Multimodal Question Paper / Handwritten Mistake Image Analyzer
  app.post('/api/ai/analyze-image', async (req, res) => {
    const imageBase64 = sanitizeShortText(req.body?.imageBase64, 8_000_000);
    const mimeType = sanitizeShortText(req.body?.mimeType || 'image/png', 64);
    const languageName = sanitizeShortText(req.body?.languageName || 'English', 40);
    const prompt = sanitizeShortText(
      req.body?.prompt || 'Extract the question(s) from this image, solve step-by-step, and identify likely mistake traps.',
      1500
    );

    const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!imageBase64 || !allowedMime.includes(mimeType)) {
      res.status(400).json({ error: 'Please provide a valid PNG, JPEG, WEBP, or GIF image.' });
      return;
    }

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: imageBase64,
                },
              },
              {
                text: `${prompt}\n\nProvide (reply naturally in ${languageName}):\n1. Extracted Question / Topic\n2. Clear Solution\n3. Common Lost-Mark Trap & How to Avoid It`,
              },
            ],
          },
        })
      );

      res.json({
        answer: response.text ?? '',
        model: MODEL_TEXT,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Image analysis failed.';
      res.status(502).json({ error: message });
    }
  });

  // Structured MCQ Generator
  app.post('/api/ai/generate-mcqs', async (req, res) => {
    const classLevel = sanitizeShortText(req.body?.classLevel || 'Class 9-10 (SSC)', 80);
    const subject = sanitizeShortText(req.body?.subject || 'Physics', 120);
    const topic = sanitizeShortText(req.body?.topic || 'Core Concepts', 200);
    const count = Math.max(3, Math.min(10, Number(req.body?.count) || 5));
    const languageName = sanitizeShortText(req.body?.languageName || 'English', 40);

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `Generate ${count} high-quality exam MCQ questions for ${classLevel}, Subject: "${subject}", Topic: "${topic}". Match board exam rigor with clear distractors and concise explanations.`,
          config: {
            systemInstruction:
              `If the subject is a Bengali subject (বাংলা), write the questions and options in clean বাংলা; otherwise write naturally in ${languageName}.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING },
                  optionA: { type: Type.STRING },
                  optionB: { type: Type.STRING },
                  optionC: { type: Type.STRING },
                  optionD: { type: Type.STRING },
                  correctOption: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  mistakeType: { type: Type.STRING },
                },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '[]').trim());
      res.json({ questions: Array.isArray(parsed) ? parsed : [] });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not generate MCQs.';
      res.status(502).json({ error: message });
    }
  });

  // OpenExam AI Realistic Study Plan Generator
  app.post('/api/ai/rescue-plan', async (req, res) => {
    const subject = sanitizeShortText(req.body?.subject || 'SSC Physics', 120);
    const hoursAvailable = Math.max(1, Math.min(8, Number(req.body?.hoursAvailable) || 2));
    const daysUntilExam = Math.max(1, Math.min(60, Number(req.body?.daysUntilExam) || 5));
    const weakTopics = Array.isArray(req.body?.weakTopics)
      ? req.body.weakTopics.slice(0, 8).map((t: unknown) => sanitizeShortText(t, 80)).join(', ')
      : '';
    const mood = sanitizeShortText(req.body?.mood || 'Okay', 40);
    const languageName = sanitizeShortText(req.body?.languageName || 'English', 40);

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `Build a realistic adaptive study rescue schedule for today (${hoursAvailable} hour(s) available) with ${daysUntilExam} day(s) until ${subject} exam. Weak topics: ${weakTopics || 'Core review'}. Student mood: ${mood}. Write task titles in ${languageName}.`,
          config: {
            systemInstruction:
              `Include real short breaks and practical study moves (Focus, Practice, Review, Rest). Write titles in ${languageName} and return crisp JSON blocks.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timeSlot: { type: Type.STRING },
                  title: { type: Type.STRING },
                  tag: { type: Type.STRING },
                  minutes: { type: Type.INTEGER },
                },
              },
            },
          },
        })
      );

      const blocks = JSON.parse((response.text ?? '[]').trim());
      res.json({ blocks: Array.isArray(blocks) ? blocks : [] });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Rescue plan generation failed.';
      res.status(502).json({ error: message });
    }
  });

  // Teacher Sector: Multimodal OMR / Handwritten MCQ Khata Scanner
  app.post('/api/teacher/scan-khata', async (req, res) => {
    const imageBase64 = sanitizeShortText(req.body?.imageBase64, 8_000_000);
    const mimeType = sanitizeShortText(req.body?.mimeType || 'image/png', 64);
    const totalQuestions = Math.max(5, Math.min(100, Number(req.body?.totalQuestions) || 20));

    const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!imageBase64 || !allowedMime.includes(mimeType)) {
      res.status(400).json({ error: 'Please upload a valid PNG, JPEG, WEBP, or GIF khata photo.' });
      return;
    }

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: imageBase64,
                },
              },
              {
                text: `Read this student MCQ answer sheet / OMR khata photo carefully for questions 1 to ${totalQuestions}. Extract the student name and roll number if visible. For each question number 1..${totalQuestions}, extract the marked choice normalized to "A", "B", "C", "D", or "NONE" if blank/unclear. Convert Bengali bubble/letter choices automatically: ক -> A, খ -> B, গ -> C, ঘ -> D.`,
              },
            ],
          },
          config: {
            systemInstruction:
              'You are an ultra-accurate exam OMR & handwritten answer-sheet reader for Bangladeshi and international teachers. Normalize all choices strictly to "A", "B", "C", "D", or "NONE".',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                studentName: { type: Type.STRING },
                rollNumber: { type: Type.STRING },
                answers: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      questionNumber: { type: Type.INTEGER },
                      option: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        studentName: typeof parsed?.studentName === 'string' ? parsed.studentName : '',
        rollNumber: typeof parsed?.rollNumber === 'string' ? parsed.rollNumber : '',
        answers: Array.isArray(parsed?.answers) ? parsed.answers : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Khata scan failed.';
      res.status(502).json({ error: message });
    }
  });

  // Teacher Sector: Structured MCQ + Creative (ক খ গ ঘ) Paper & Rubric Builder
  app.post('/api/teacher/generate-paper', async (req, res) => {
    const classLevel = sanitizeShortText(req.body?.classLevel || 'Class 9-10 (SSC)', 80);
    const subject = sanitizeShortText(req.body?.subject || 'Physics', 120);
    const topic = sanitizeShortText(req.body?.topic || 'Core Chapter', 220);
    const mcqCount = Math.max(3, Math.min(25, Number(req.body?.mcqCount) || 10));
    const creativeCount = Math.max(1, Math.min(4, Number(req.body?.creativeCount) || 2));

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `Create a teacher-ready exam paper for ${classLevel}, Subject: "${subject}", Topic: "${topic}". Include ${mcqCount} board-standard MCQs (correctOption strictly one of "A", "B", "C", "D") and ${creativeCount} structured creative (সৃজনশীল) questions with stem, ka (1 mark), kha (2 marks), ga (3 marks), gha (4 marks), and a concise examiner rubricHint.`,
          config: {
            systemInstruction:
              'If the subject is a Bengali subject (বাংলা), write the full paper in clean বাংলা; otherwise match the subject language cleanly with authentic exam formatting.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                mcqs: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      prompt: { type: Type.STRING },
                      optionA: { type: Type.STRING },
                      optionB: { type: Type.STRING },
                      optionC: { type: Type.STRING },
                      optionD: { type: Type.STRING },
                      correctOption: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                    },
                  },
                },
                creativeQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      stem: { type: Type.STRING },
                      ka: { type: Type.STRING },
                      kha: { type: Type.STRING },
                      ga: { type: Type.STRING },
                      gha: { type: Type.STRING },
                      rubricHint: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        title: typeof parsed?.title === 'string' ? parsed.title : `${subject} — ${topic}`,
        mcqs: Array.isArray(parsed?.mcqs) ? parsed.mcqs : [],
        creativeQuestions: Array.isArray(parsed?.creativeQuestions) ? parsed.creativeQuestions : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Exam paper generation failed.';
      res.status(502).json({ error: message });
    }
  });

  // Student AI: Syllabus & Exam Routine Photo/Text Analyzer + Pre-Exam Suggestions
  app.post('/api/student/analyze-syllabus-routine', async (req, res) => {
    const examTerm = sanitizeShortText(req.body?.examTerm || 'Half-Yearly', 60);
    const classLevel = sanitizeShortText(req.body?.classLevel || 'Class 9-10 (SSC)', 80);
    const syllabusText = sanitizeShortText(req.body?.syllabusText || '', 6000);
    const routineText = sanitizeShortText(req.body?.routineText || '', 4000);
    const syllabusImageBase64 = sanitizeShortText(req.body?.syllabusImageBase64 || '', 8_000_000);
    const syllabusMimeType = sanitizeShortText(req.body?.syllabusMimeType || 'image/png', 64);
    const routineImageBase64 = sanitizeShortText(req.body?.routineImageBase64 || '', 8_000_000);
    const routineMimeType = sanitizeShortText(req.body?.routineMimeType || 'image/png', 64);
    const languageName = sanitizeShortText(req.body?.languageName || 'English', 40);

    if (!syllabusText && !syllabusImageBase64 && !routineText && !routineImageBase64) {
      res.status(400).json({ error: 'Please provide syllabus or exam routine text or photo.' });
      return;
    }

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
    const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (syllabusImageBase64 && allowedMime.includes(syllabusMimeType)) {
      parts.push({ inlineData: { mimeType: syllabusMimeType, data: syllabusImageBase64 } });
    }
    if (routineImageBase64 && allowedMime.includes(routineMimeType)) {
      parts.push({ inlineData: { mimeType: routineMimeType, data: routineImageBase64 } });
    }
    parts.push({
      text: `Analyze this ${examTerm} Syllabus & Exam Routine for ${classLevel}.\nSyllabus notes: ${syllabusText || '(see attached image)'}\nExam routine notes: ${routineText || '(see attached image)'}\n\nProduce:\n1. Extracted exam dates & subjects\n2. Today's exact daily study target ("What to study today")\n3. High-priority Pre-Exam Suggestions (most important chapters, probable board/school questions, and key formulas/topics)\n4. Actionable daily study tasks.\nWrite all content naturally in ${languageName}.`,
    });

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: { parts },
          config: {
            systemInstruction: `You are an academic exam strategist. Reply in ${languageName}. Return crisp, structured JSON matching the schema.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                todayTargetSummary: { type: Type.STRING },
                subjects: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      subject: { type: Type.STRING },
                      examDate: { type: Type.STRING },
                      chapters: { type: Type.ARRAY, items: { type: Type.STRING } },
                      importantSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                  },
                },
                dailyTasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      subject: { type: Type.STRING },
                      timeSlot: { type: Type.STRING },
                      minutes: { type: Type.INTEGER },
                    },
                  },
                },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        todayTargetSummary: parsed?.todayTargetSummary || '',
        subjects: Array.isArray(parsed?.subjects) ? parsed.subjects : [],
        dailyTasks: Array.isArray(parsed?.dailyTasks) ? parsed.dailyTasks : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Syllabus analysis failed.';
      res.status(502).json({ error: message });
    }
  });

  // Student AI: Adaptive Missed-Day Coach (asks reason & redistributes missed study)
  app.post('/api/student/recover-missed', async (req, res) => {
    const reason = sanitizeShortText(req.body?.reason || 'Felt tired or had heavy homework', 500);
    const missedTasks = Array.isArray(req.body?.missedTasks)
      ? req.body.missedTasks.slice(0, 12).map((t: unknown) => sanitizeShortText(t, 120))
      : [];
    const languageName = sanitizeShortText(req.body?.languageName || 'English', 40);

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `A student could not finish their study tasks today. Reason given: "${reason}". Missed tasks: ${missedTasks.join('; ') || 'Daily revision'}.\nRespond warmly like a supportive coach in ${languageName}: validate their reason briefly and redistribute these missed topics gently across Tomorrow and Day After Tomorrow in realistic short blocks.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                coachMessage: { type: Type.STRING },
                rescheduledBlocks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      dayOffset: { type: Type.INTEGER },
                      subject: { type: Type.STRING },
                      title: { type: Type.STRING },
                      timeSlot: { type: Type.STRING },
                      minutes: { type: Type.INTEGER },
                    },
                  },
                },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        coachMessage: parsed?.coachMessage || '',
        rescheduledBlocks: Array.isArray(parsed?.rescheduledBlocks) ? parsed.rescheduledBlocks : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not reschedule missed work.';
      res.status(502).json({ error: message });
    }
  });

  // Student AI: Class Khata / Board Photo -> Smart Study Notes, Homework & Pre-Exam Suggestions
  app.post('/api/student/khata-to-notes', async (req, res) => {
    const imageBase64 = sanitizeShortText(req.body?.imageBase64 || '', 8_000_000);
    const mimeType = sanitizeShortText(req.body?.mimeType || 'image/png', 64);
    const subject = sanitizeShortText(req.body?.subject || 'General Study', 120);
    const extraText = sanitizeShortText(req.body?.extraText || '', 2500);
    const languageName = sanitizeShortText(req.body?.languageName || 'English', 40);

    const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if ((!imageBase64 || !allowedMime.includes(mimeType)) && !extraText) {
      res.status(400).json({ error: 'Upload a class notebook/board photo or enter notes.' });
      return;
    }

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
    if (imageBase64 && allowedMime.includes(mimeType)) {
      parts.push({ inlineData: { mimeType, data: imageBase64 } });
    }
    parts.push({
      text: `Subject: ${subject}. Extra note: ${extraText}\nTurn this class lesson into clean structured study notes, extract any homework tasks mentioned, and give 3–5 pre-exam suggestions (important board questions / concepts likely to appear in exams). Reply naturally in ${languageName}.`,
    });

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summaryBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                keyFormulasOrTerms: { type: Type.ARRAY, items: { type: Type.STRING } },
                homeworkTasks: { type: Type.ARRAY, items: { type: Type.STRING } },
                examSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        title: parsed?.title || `${subject} Smart Note`,
        summaryBullets: Array.isArray(parsed?.summaryBullets) ? parsed.summaryBullets : [],
        keyFormulasOrTerms: Array.isArray(parsed?.keyFormulasOrTerms) ? parsed.keyFormulasOrTerms : [],
        homeworkTasks: Array.isArray(parsed?.homeworkTasks) ? parsed.homeworkTasks : [],
        examSuggestions: Array.isArray(parsed?.examSuggestions) ? parsed.examSuggestions : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Class note conversion failed.';
      res.status(502).json({ error: message });
    }
  });

  // Teacher AI: Full Exam Khata Photo Grader (MCQ + Srijonshil Written + Result Sheet)
  app.post('/api/teacher/grade-full-khata', async (req, res) => {
    const imageBase64 = sanitizeShortText(req.body?.imageBase64 || '', 8_000_000);
    const mimeType = sanitizeShortText(req.body?.mimeType || 'image/png', 64);
    const subject = sanitizeShortText(req.body?.subject || 'General Subject', 120);
    const maxMarks = Math.max(10, Math.min(100, Number(req.body?.maxMarks) || 50));
    const languageName = sanitizeShortText(req.body?.languageName || 'English', 40);

    const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!imageBase64 || !allowedMime.includes(mimeType)) {
      res.status(400).json({ error: 'Please upload a valid PNG, JPEG, WEBP, or GIF khata photo.' });
      return;
    }

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: {
            parts: [
              { inlineData: { mimeType, data: imageBase64 } },
              {
                text: `You are grading a full student exam script (MCQ + Creative/Srijonshil ক/খ/গ/ঘ or written answers) for "${subject}" out of ${maxMarks} marks. Extract studentName and rollNumber if visible, evaluate each visible question/part fairly, compute total scoredMarks, percentage, letterGrade (A+, A, A-, B, C, D, F), and concise constructive teacherFeedback in ${languageName}.`,
              },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                studentName: { type: Type.STRING },
                rollNumber: { type: Type.STRING },
                mcqScoreText: { type: Type.STRING },
                creativeScoreText: { type: Type.STRING },
                scoredMarks: { type: Type.NUMBER },
                maxMarks: { type: Type.NUMBER },
                percentage: { type: Type.INTEGER },
                letterGrade: { type: Type.STRING },
                breakdown: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      questionLabel: { type: Type.STRING },
                      awarded: { type: Type.NUMBER },
                      outOf: { type: Type.NUMBER },
                      remark: { type: Type.STRING },
                    },
                  },
                },
                teacherFeedback: { type: Type.STRING },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Full khata evaluation failed.';
      res.status(502).json({ error: message });
    }
  });

  // Teacher AI: Tuition / School Fee Ledger Photo Parser
  app.post('/api/teacher/parse-fees', async (req, res) => {
    const imageBase64 = sanitizeShortText(req.body?.imageBase64 || '', 8_000_000);
    const mimeType = sanitizeShortText(req.body?.mimeType || 'image/png', 64);
    const rawNote = sanitizeShortText(req.body?.rawNote || '', 3000);

    const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if ((!imageBase64 || !allowedMime.includes(mimeType)) && !rawNote) {
      res.status(400).json({ error: 'Upload a fee register photo or enter fee text.' });
      return;
    }

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
    if (imageBase64 && allowedMime.includes(mimeType)) {
      parts.push({ inlineData: { mimeType, data: imageBase64 } });
    }
    parts.push({
      text: `Extract student tuition/school fee payment records from this register photo or note: "${rawNote}". Return structured rows with studentName, rollNumber, month, amountPaid (number), dueAmount (number), paidDate, status ("Paid" | "Partial" | "Due").`,
    });

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  studentName: { type: Type.STRING },
                  rollNumber: { type: Type.STRING },
                  month: { type: Type.STRING },
                  amountPaid: { type: Type.NUMBER },
                  dueAmount: { type: Type.NUMBER },
                  paidDate: { type: Type.STRING },
                  status: { type: Type.STRING },
                },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '[]').trim());
      res.json({ entries: Array.isArray(parsed) ? parsed : [] });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Fee ledger extraction failed.';
      res.status(502).json({ error: message });
    }
  });

  // Teacher AI: Classroom Lecture & Presentation Slide Deck Builder
  app.post('/api/teacher/generate-presentation', async (req, res) => {
    const classLevel = sanitizeShortText(req.body?.classLevel || 'Class 9-10 (SSC)', 80);
    const subject = sanitizeShortText(req.body?.subject || 'Physics', 120);
    const topic = sanitizeShortText(req.body?.topic || 'Laws of Motion', 200);
    const languageName = sanitizeShortText(req.body?.languageName || 'English', 40);

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `Design a 6-slide classroom teaching presentation for a teacher instructing ${classLevel}, Subject: "${subject}", Topic: "${topic}". Write all slide titles, bullet points, board/diagram hints, class check questions, and speaker notes naturally in ${languageName}.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                deckTitle: { type: Type.STRING },
                slides: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      slideNumber: { type: Type.INTEGER },
                      title: { type: Type.STRING },
                      bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                      boardVisualHint: { type: Type.STRING },
                      classQuestion: { type: Type.STRING },
                      speakerNote: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        deckTitle: parsed?.deckTitle || `${subject} — ${topic}`,
        slides: Array.isArray(parsed?.slides) ? parsed.slides : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Presentation generation failed.';
      res.status(502).json({ error: message });
    }
  });

  // Student AI: Live Srijonshil (ক·খ·গ·ঘ) Creative Rubric Evaluator & Lost-Mark Mirror
  app.post('/api/student/evaluate-srijonshil', async (req, res) => {
    const subject = sanitizeShortText(req.body?.subject || 'Physics', 120);
    const stem = sanitizeShortText(req.body?.stem || '', 2000);
    const ansKa = sanitizeShortText(req.body?.ansKa || '', 1200);
    const ansKha = sanitizeShortText(req.body?.ansKha || '', 1600);
    const ansGa = sanitizeShortText(req.body?.ansGa || '', 2200);
    const ansGha = sanitizeShortText(req.body?.ansGha || '', 2600);
    const languageName = sanitizeShortText(req.body?.languageName || 'English', 40);

    if (!ansKa && !ansKha && !ansGa && !ansGha) {
      res.status(400).json({ error: 'Please write at least one answer part (ক, খ, গ, or ঘ) to evaluate.' });
      return;
    }

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await callGeminiWithFailover((ai) =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `Evaluate this student's Srijonshil (Creative) exam response for "${subject}".
Stem: ${stem || 'Standard board creative problem'}
Student Answers:
ক (Knowledge, max 1): ${ansKa || '(Blank)'}
খ (Comprehension, max 2): ${ansKha || '(Blank)'}
গ (Application, max 3): ${ansGa || '(Blank)'}
ঘ (Higher Order, max 4): ${ansGha || '(Blank)'}

Score strictly per NCTB/Board Srijonshil rubric (ক:0-1, খ:0-2, গ:0-3, ঘ:0-4), pinpoint the exact reason any fractional mark was lost, and give 1 crisp actionable repairTip per part. Reply naturally in ${languageName}.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                totalScored: { type: Type.NUMBER },
                buckets: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      part: { type: Type.STRING },
                      labelEn: { type: Type.STRING },
                      maxMarks: { type: Type.INTEGER },
                      scoredMarks: { type: Type.INTEGER },
                      diagnostic: { type: Type.STRING },
                      repairTip: { type: Type.STRING },
                    },
                  },
                },
                topFixSummary: { type: Type.STRING },
              },
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        totalScored: Number(parsed?.totalScored) || 0,
        buckets: Array.isArray(parsed?.buckets) ? parsed.buckets : [],
        topFixSummary: typeof parsed?.topFixSummary === 'string' ? parsed.topFixSummary : '',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Srijonshil evaluation failed.';
      res.status(502).json({ error: message });
    }
  });

  // ==================== YOUTUBE CHAPTER CLASSROOM & SUGGESTIONS ====================
  interface YouTubeClassVideo {
    videoId: string;
    title: string;
    channelName: string;
    channelVerified: boolean;
    duration: string;
    durationSeconds: number;
    views: string;
    publishedTime: string;
    thumbnail: string;
    embedUrl: string;
    watchUrl: string;
    isOneShot: boolean;
  }

  function parseDurationToSeconds(text: string): number {
    if (!text) return 0;
    const parts = text.trim().split(':').map((n) => Number(n));
    if (parts.some((n) => Number.isNaN(n))) return 0;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] || 0;
  }

  function formatIsoDuration(iso: string): { label: string; seconds: number } {
    const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
    if (!match) return { label: '', seconds: 0 };
    const h = Number(match[1] || 0);
    const m = Number(match[2] || 0);
    const s = Number(match[3] || 0);
    const total = h * 3600 + m * 60 + s;
    const pad = (n: number) => String(n).padStart(2, '0');
    const label = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
    return { label, seconds: total };
  }

  function extractYtInitialData(html: string): unknown {
    const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = '];
    for (const marker of markers) {
      const idx = html.indexOf(marker);
      if (idx === -1) continue;
      const start = html.indexOf('{', idx + marker.length);
      if (start === -1) continue;
      let depth = 0;
      let inStr = false;
      let escaped = false;
      for (let i = start; i < html.length; i++) {
        const ch = html[i];
        if (escaped) {
          escaped = false;
          continue;
        }
        if (ch === '\\' && inStr) {
          escaped = true;
          continue;
        }
        if (ch === '"') {
          inStr = !inStr;
          continue;
        }
        if (!inStr) {
          if (ch === '{') depth++;
          else if (ch === '}') {
            depth--;
            if (depth === 0) {
              try {
                return JSON.parse(html.slice(start, i + 1));
              } catch {
                break;
              }
            }
          }
        }
      }
    }
    return null;
  }

  function collectYouTubeVideoRenderers(node: unknown, out: YouTubeClassVideo[], seen: Set<string>) {
    if (!node || typeof node !== 'object' || out.length >= 24) return;
    if (Array.isArray(node)) {
      for (const item of node) collectYouTubeVideoRenderers(item, out, seen);
      return;
    }
    const obj = node as Record<string, unknown>;
    const vr = obj.videoRenderer as Record<string, unknown> | undefined;
    if (vr && typeof vr.videoId === 'string' && !seen.has(vr.videoId)) {
      const videoId = vr.videoId;
      const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
      const title =
        titleObj?.runs?.map((r) => r.text || '').join('') || titleObj?.simpleText || '';
      const ownerObj = (vr.ownerText || vr.longBylineText || vr.shortBylineText) as
        | { runs?: Array<{ text?: string }> }
        | undefined;
      const channelName = ownerObj?.runs?.[0]?.text || 'YouTube Educator';
      const lengthObj = vr.lengthText as { simpleText?: string } | undefined;
      const duration = lengthObj?.simpleText || '';
      const durationSeconds = parseDurationToSeconds(duration);
      const viewObj = (vr.shortViewCountText || vr.viewCountText) as
        | { simpleText?: string; runs?: Array<{ text?: string }> }
        | undefined;
      const views =
        viewObj?.simpleText || viewObj?.runs?.map((r) => r.text || '').join('') || '';
      const pubObj = vr.publishedTimeText as { simpleText?: string } | undefined;
      const publishedTime = pubObj?.simpleText || '';
      const badges = Array.isArray(vr.ownerBadges) ? vr.ownerBadges : [];
      const channelVerified = badges.length > 0;
      const thumbArr = (vr.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)?.thumbnails;
      const rawThumb = thumbArr?.[thumbArr.length - 1]?.url || '';
      const thumbnail = rawThumb.startsWith('http')
        ? rawThumb
        : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      if (title && videoId.length === 11) {
        seen.add(videoId);
        out.push({
          videoId,
          title,
          channelName,
          channelVerified,
          duration: duration || 'Class',
          durationSeconds,
          views,
          publishedTime,
          thumbnail,
          embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`,
          watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
          isOneShot: /one\s*shot|oneshot|full\s*chapter|complete|সম্পূর্ণ/i.test(title),
        });
      }
      return;
    }

    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') {
        collectYouTubeVideoRenderers(val, out, seen);
      }
    }
  }

  async function searchYouTubeClasses(query: string): Promise<{
    videos: YouTubeClassVideo[];
    source: 'youtube-data-api' | 'youtube-search' | 'youtube-innertube';
  }> {
    const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();
    if (apiKey) {
      const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
      searchUrl.searchParams.set('part', 'snippet');
      searchUrl.searchParams.set('type', 'video');
      searchUrl.searchParams.set('videoEmbeddable', 'true');
      searchUrl.searchParams.set('maxResults', '12');
      searchUrl.searchParams.set('q', query);
      searchUrl.searchParams.set('key', apiKey);

      const sRes = await fetch(searchUrl.toString());
      if (sRes.ok) {
        const sJson = (await sRes.json()) as {
          items?: Array<{
            id?: { videoId?: string };
            snippet?: {
              title?: string;
              channelTitle?: string;
              publishedAt?: string;
              thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
            };
          }>;
        };
        const ids = (sJson.items || [])
          .map((it) => it.id?.videoId)
          .filter((id): id is string => Boolean(id));
        if (ids.length > 0) {
          const statsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
          statsUrl.searchParams.set('part', 'contentDetails,statistics,snippet');
          statsUrl.searchParams.set('id', ids.join(','));
          statsUrl.searchParams.set('key', apiKey);
          const vRes = await fetch(statsUrl.toString());
          const vJson = vRes.ok
            ? ((await vRes.json()) as {
                items?: Array<{
                  id: string;
                  snippet?: {
                    title?: string;
                    channelTitle?: string;
                    publishedAt?: string;
                    thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
                  };
                  contentDetails?: { duration?: string };
                  statistics?: { viewCount?: string };
                }>;
              })
            : { items: [] };

          const videos: YouTubeClassVideo[] = (vJson.items || []).map((item) => {
            const dur = formatIsoDuration(item.contentDetails?.duration || '');
            const viewsNum = Number(item.statistics?.viewCount || 0);
            const views =
              viewsNum >= 1_000_000
                ? `${(viewsNum / 1_000_000).toFixed(1)}M views`
                : viewsNum >= 1_000
                  ? `${Math.round(viewsNum / 1_000)}K views`
                  : viewsNum > 0
                    ? `${viewsNum} views`
                    : '';
            const title = item.snippet?.title || 'Class Lecture';
            return {
              videoId: item.id,
              title,
              channelName: item.snippet?.channelTitle || 'YouTube Educator',
              channelVerified: true,
              duration: dur.label || 'Class',
              durationSeconds: dur.seconds,
              views,
              publishedTime: item.snippet?.publishedAt?.slice(0, 10) || '',
              thumbnail:
                item.snippet?.thumbnails?.high?.url ||
                item.snippet?.thumbnails?.medium?.url ||
                `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
              embedUrl: `https://www.youtube.com/embed/${item.id}?rel=0&modestbranding=1`,
              watchUrl: `https://www.youtube.com/watch?v=${item.id}`,
              isOneShot: /one\s*shot|oneshot|full\s*chapter|complete|সম্পূর্ণ/i.test(title),
            };
          });
          if (videos.length > 0) {
            return { videos, source: 'youtube-data-api' };
          }
        }
      }
    }

    // Tier 2: Real YouTube search page (Videos filter sp=EgIQAQ%3D%3D)
    const searchPageUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%253D%253D`;
    const htmlRes = await fetch(searchPageUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8',
      },
    });
    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const initialData = extractYtInitialData(html);
      if (initialData) {
        const collected: YouTubeClassVideo[] = [];
        collectYouTubeVideoRenderers(initialData, collected, new Set<string>());
        if (collected.length > 0) {
          return { videos: collected, source: 'youtube-search' };
        }
      }
    }

    // Tier 3: YouTube Innertube browse/search endpoint
    const innertubeRes = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20240726.00.00',
            hl: 'en',
            gl: 'BD',
          },
        },
        query,
        params: 'EgIQAQ%3D%3D',
      }),
    });
    if (innertubeRes.ok) {
      const json = await innertubeRes.json();
      const collected: YouTubeClassVideo[] = [];
      collectYouTubeVideoRenderers(json, collected, new Set<string>());
      if (collected.length > 0) {
        return { videos: collected, source: 'youtube-innertube' };
      }
    }

    throw new Error('Could not reach YouTube search right now. Check server outbound connectivity.');
  }

  function cleanCurriculumLabel(raw: string): string {
    return raw
      .replace(/Class\s*9[–-]10\s*\(SSC\)/i, 'SSC')
      .replace(/Class\s*8\s*\(JSC\)/i, 'Class 8')
      .replace(/HSC\s*\/\s*A-Level/i, 'HSC')
      .replace(/[()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  app.post('/api/youtube/chapter-classes', async (req, res) => {
    const classLevel = sanitizeShortText(req.body?.classLevel || 'Class 9–10 (SSC)', 80);
    const subject = sanitizeShortText(req.body?.subject || 'Physics', 120);
    const chapter = sanitizeShortText(req.body?.chapter || '', 160);
    const customQuery = sanitizeShortText(req.body?.customQuery || '', 180);
    const filter = sanitizeShortText(req.body?.filter || 'all', 24);
    const languageName = sanitizeShortText(req.body?.languageName || 'English', 40);

    if (!chapter && !customQuery && !subject) {
      res.status(400).json({ error: 'Please specify a chapter or topic to search YouTube classes.' });
      return;
    }

    const cleanClass = cleanCurriculumLabel(classLevel);
    const cleanSubject = cleanCurriculumLabel(subject);
    const cleanChapter = cleanCurriculumLabel(chapter);

    let searchQuery = customQuery || [cleanClass, cleanSubject, cleanChapter].filter(Boolean).join(' ');
    if (!customQuery) {
      if (filter === 'oneshot') searchQuery += ' one shot full chapter class';
      else if (filter === 'bangla') searchQuery += ' bangla lecture class';
      else if (filter === 'english') searchQuery += ' full lecture explained';
      else searchQuery += ' full class lecture';
    }

    const hasAi = getGeminiKeyPool().length > 0;

    const [ytOutcome, aiOutcome] = await Promise.allSettled([
      searchYouTubeClasses(searchQuery),
      hasAi
        ? callGeminiWithFailover((ai) =>
            ai.models.generateContent({
              model: MODEL_TEXT,
              contents: `A student in ${classLevel} is studying Subject: "${subject}", Chapter: "${chapter || subject}".
Generate concise, high-impact chapter suggestions in ${languageName}:
1. chapterOverview: 2 crisp sentences explaining what this chapter teaches and its exam weight.
2. keyConcepts: 4-5 core topics, laws, or formulas students must master in this chapter.
3. examSuggestions: 3-5 high-probability board/school MCQ traps or Creative (সৃজনশীল) exam question suggestions for this chapter.
4. studyChecklist: 3 practical steps to master this chapter while watching a YouTube lecture.
5. recommendedQueries: 3 short YouTube search queries (mixing Bangla & English if helpful) that uncover the best lectures for this exact chapter.`,
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    chapterOverview: { type: Type.STRING },
                    keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                    examSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    studyChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
                    recommendedQueries: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
            })
          )
        : Promise.resolve(null),
    ]);

    if (ytOutcome.status === 'rejected') {
      res.status(502).json({
        error:
          ytOutcome.reason instanceof Error
            ? ytOutcome.reason.message
            : 'Failed to load YouTube classes.',
      });
      return;
    }

    // Rank full lectures (>= 4 min) ahead of ultra-short clips while preserving relevance
    const rawVideos = ytOutcome.value.videos;
    const rankedVideos = [...rawVideos]
      .sort((a, b) => {
        const score = (v: YouTubeClassVideo) => {
          let s = 0;
          if (v.durationSeconds >= 300) s += 4;
          else if (v.durationSeconds > 0 && v.durationSeconds < 90) s -= 4;
          if (v.isOneShot) s += 2;
          if (v.channelVerified) s += 1;
          return s;
        };
        return score(b) - score(a);
      })
      .slice(0, 10);

    let suggestions: {
      chapterOverview: string;
      keyConcepts: string[];
      examSuggestions: string[];
      studyChecklist: string[];
      recommendedQueries: string[];
    } | null = null;

    if (aiOutcome.status === 'fulfilled' && aiOutcome.value?.text) {
      try {
        const parsed = JSON.parse(aiOutcome.value.text.trim());
        suggestions = {
          chapterOverview: typeof parsed?.chapterOverview === 'string' ? parsed.chapterOverview : '',
          keyConcepts: Array.isArray(parsed?.keyConcepts) ? parsed.keyConcepts : [],
          examSuggestions: Array.isArray(parsed?.examSuggestions) ? parsed.examSuggestions : [],
          studyChecklist: Array.isArray(parsed?.studyChecklist) ? parsed.studyChecklist : [],
          recommendedQueries: Array.isArray(parsed?.recommendedQueries) ? parsed.recommendedQueries : [],
        };
      } catch {
        suggestions = null;
      }
    }

    res.json({
      query: searchQuery,
      source: ytOutcome.value.source,
      videos: rankedVideos,
      aiConfigured: hasAi,
      suggestions,
    });
  });

  // ==================== OPENEXAM AI v2.4 — ULTRA-FAST ALL-ACCESS WORKSPACE AGENT ====================
  interface AgentMapLocationPayload {
    lat: number;
    lng: number;
    cityName: string;
    countryName: string;
    regionLabel?: string;
    timezone?: string;
    streetAddress?: string;
    zoomMode: 'idle' | 'country' | 'city';
    zoom: number;
    label: string;
  }

  const FAST_GEO_FALLBACKS: Array<{
    keys: string[];
    cityName: string;
    countryName: string;
    regionLabel: string;
    timezone: string;
    lat: number;
    lng: number;
    zoomMode: 'country' | 'city';
  }> = [
    { keys: ['dhaka', 'ঢাকা', 'buet', 'dhaka university', 'notre dame', 'viqarunnisa'], cityName: 'Dhaka', countryName: 'Bangladesh', regionLabel: 'Dhaka Division', timezone: 'UTC+6', lat: 23.8103, lng: 90.4125, zoomMode: 'city' },
    { keys: ['chattogram', 'chittagong', 'চট্টগ্রাম'], cityName: 'Chattogram', countryName: 'Bangladesh', regionLabel: 'Chattogram Division', timezone: 'UTC+6', lat: 22.3569, lng: 91.7832, zoomMode: 'city' },
    { keys: ['rajshahi', 'রাজশাহী'], cityName: 'Rajshahi', countryName: 'Bangladesh', regionLabel: 'Rajshahi Division', timezone: 'UTC+6', lat: 24.3745, lng: 88.6042, zoomMode: 'city' },
    { keys: ['sylhet', 'সিলেট', 'sust'], cityName: 'Sylhet', countryName: 'Bangladesh', regionLabel: 'Sylhet Division', timezone: 'UTC+6', lat: 24.8949, lng: 91.8687, zoomMode: 'city' },
    { keys: ['khulna', 'খুলনা', 'kuet'], cityName: 'Khulna', countryName: 'Bangladesh', regionLabel: 'Khulna Division', timezone: 'UTC+6', lat: 22.8456, lng: 89.5403, zoomMode: 'city' },
    { keys: ['rangpur', 'রংপুর'], cityName: 'Rangpur', countryName: 'Bangladesh', regionLabel: 'Rangpur Division', timezone: 'UTC+6', lat: 25.7439, lng: 89.2752, zoomMode: 'city' },
    { keys: ['mymensingh', 'ময়মনসিংহ', 'bau'], cityName: 'Mymensingh', countryName: 'Bangladesh', regionLabel: 'Mymensingh Division', timezone: 'UTC+6', lat: 24.7471, lng: 90.4203, zoomMode: 'city' },
    { keys: ['cumilla', 'comilla', 'কুমিল্লা'], cityName: 'Cumilla', countryName: 'Bangladesh', regionLabel: 'Chattogram Division', timezone: 'UTC+6', lat: 23.4607, lng: 91.1809, zoomMode: 'city' },
    { keys: ['gazipur', 'গাজীপুর', 'duet', 'iut', 'rani bilashmoni'], cityName: 'Gazipur', countryName: 'Bangladesh', regionLabel: 'Dhaka Division', timezone: 'UTC+6', lat: 23.9999, lng: 90.4203, zoomMode: 'city' },
    { keys: ['barishal', 'barisal', 'বরিশাল'], cityName: 'Barishal', countryName: 'Bangladesh', regionLabel: 'Barishal Division', timezone: 'UTC+6', lat: 22.701, lng: 90.3535, zoomMode: 'city' },
    { keys: ['bangladesh', 'বাংলাদেশ'], cityName: 'Dhaka', countryName: 'Bangladesh', regionLabel: 'Dhaka Division', timezone: 'UTC+6', lat: 23.685, lng: 90.3563, zoomMode: 'country' },
    { keys: ['kolkata', 'কলকাতা'], cityName: 'Kolkata', countryName: 'India', regionLabel: 'West Bengal', timezone: 'UTC+5:30', lat: 22.5726, lng: 88.3639, zoomMode: 'city' },
    { keys: ['delhi', 'new delhi'], cityName: 'New Delhi', countryName: 'India', regionLabel: 'Delhi NCR', timezone: 'UTC+5:30', lat: 28.6139, lng: 77.209, zoomMode: 'city' },
    { keys: ['london', 'uk', 'england'], cityName: 'London', countryName: 'United Kingdom', regionLabel: 'Greater London', timezone: 'UTC+0', lat: 51.5072, lng: -0.1276, zoomMode: 'city' },
    { keys: ['oxford'], cityName: 'Oxford', countryName: 'United Kingdom', regionLabel: 'Oxfordshire', timezone: 'UTC+0', lat: 51.752, lng: -1.2577, zoomMode: 'city' },
    { keys: ['cambridge'], cityName: 'Cambridge', countryName: 'United Kingdom', regionLabel: 'Cambridgeshire', timezone: 'UTC+0', lat: 52.2053, lng: 0.1218, zoomMode: 'city' },
    { keys: ['new york', 'nyc'], cityName: 'New York', countryName: 'United States', regionLabel: 'New York', timezone: 'UTC-5', lat: 40.7128, lng: -74.006, zoomMode: 'city' },
    { keys: ['boston', 'mit', 'harvard'], cityName: 'Boston', countryName: 'United States', regionLabel: 'Massachusetts', timezone: 'UTC-5', lat: 42.3601, lng: -71.0589, zoomMode: 'city' },
    { keys: ['san francisco', 'stanford', 'silicon valley'], cityName: 'San Francisco', countryName: 'United States', regionLabel: 'California', timezone: 'UTC-8', lat: 37.7749, lng: -122.4194, zoomMode: 'city' },
    { keys: ['tokyo', 'japan'], cityName: 'Tokyo', countryName: 'Japan', regionLabel: 'Kanto', timezone: 'UTC+9', lat: 35.6762, lng: 139.6503, zoomMode: 'city' },
    { keys: ['singapore'], cityName: 'Singapore', countryName: 'Singapore', regionLabel: 'Central Region', timezone: 'UTC+8', lat: 1.3521, lng: 103.8198, zoomMode: 'city' },
    { keys: ['dubai', 'uae'], cityName: 'Dubai', countryName: 'United Arab Emirates', regionLabel: 'Dubai Emirate', timezone: 'UTC+4', lat: 25.2048, lng: 55.2708, zoomMode: 'city' },
    { keys: ['riyadh', 'saudi'], cityName: 'Riyadh', countryName: 'Saudi Arabia', regionLabel: 'Riyadh Province', timezone: 'UTC+3', lat: 24.7136, lng: 46.6753, zoomMode: 'city' },
    { keys: ['paris', 'france'], cityName: 'Paris', countryName: 'France', regionLabel: 'Île-de-France', timezone: 'UTC+1', lat: 48.8566, lng: 2.3522, zoomMode: 'city' },
    { keys: ['berlin', 'germany'], cityName: 'Berlin', countryName: 'Germany', regionLabel: 'Berlin', timezone: 'UTC+1', lat: 52.52, lng: 13.405, zoomMode: 'city' },
    { keys: ['toronto', 'canada'], cityName: 'Toronto', countryName: 'Canada', regionLabel: 'Ontario', timezone: 'UTC-5', lat: 43.6532, lng: -79.3832, zoomMode: 'city' },
    { keys: ['sydney', 'australia'], cityName: 'Sydney', countryName: 'Australia', regionLabel: 'New South Wales', timezone: 'UTC+10', lat: -33.8688, lng: 151.2093, zoomMode: 'city' },
    { keys: ['seoul', 'korea'], cityName: 'Seoul', countryName: 'South Korea', regionLabel: 'Capital Region', timezone: 'UTC+9', lat: 37.5665, lng: 126.978, zoomMode: 'city' },
  ];

  async function resolveApiFreeMapLocation(args: Record<string, unknown>): Promise<AgentMapLocationPayload> {
    const query = sanitizeShortText(args.query || args.streetAddress || '', 180);
    const cityArg = sanitizeShortText(args.cityName || '', 80);
    const countryArg = sanitizeShortText(args.countryName || '', 80);
    const numLat = typeof args.lat === 'number' && Number.isFinite(args.lat) ? args.lat : null;
    const numLng = typeof args.lng === 'number' && Number.isFinite(args.lng) ? args.lng : null;
    const requestedZoomMode =
      args.zoomMode === 'idle' || args.zoomMode === 'country' || args.zoomMode === 'city'
        ? args.zoomMode
        : 'city';

    if (numLat !== null && numLng !== null) {
      const label = query || cityArg || countryArg || 'Selected Location';
      return {
        lat: numLat,
        lng: numLng,
        cityName: cityArg || label,
        countryName: countryArg || 'World',
        streetAddress: query || undefined,
        zoomMode: requestedZoomMode,
        zoom: requestedZoomMode === 'country' ? 6 : requestedZoomMode === 'idle' ? 2 : 13,
        label,
      };
    }

    const searchPhrase = [query, cityArg, countryArg].filter(Boolean).join(', ').trim() || 'Dhaka, Bangladesh';
    const lower = searchPhrase.toLowerCase();

    // Try fast OpenStreetMap Nominatim free geocoding first (no API key needed, short 2.6s timeout)
    try {
      const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q=${encodeURIComponent(
        searchPhrase
      )}`;
      const geoRes = await fetch(nominatimUrl, {
        headers: {
          'User-Agent': 'OpenExamAI-v2.4/1.0',
          'Accept-Language': 'en',
        },
        signal: AbortSignal.timeout(2600),
      });
      if (geoRes.ok) {
        const items = (await geoRes.json()) as Array<{
          lat?: string;
          lon?: string;
          display_name?: string;
          name?: string;
          address?: {
            city?: string;
            town?: string;
            village?: string;
            state?: string;
            country?: string;
          };
        }>;
        if (Array.isArray(items) && items[0]?.lat && items[0]?.lon) {
          const hit = items[0];
          const lat = Number(hit.lat);
          const lng = Number(hit.lon);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            const addr = hit.address || {};
            const resolvedCity =
              cityArg || addr.city || addr.town || addr.village || hit.name || query || 'Location';
            const resolvedCountry = countryArg || addr.country || 'World';
            return {
              lat,
              lng,
              cityName: resolvedCity,
              countryName: resolvedCountry,
              regionLabel: addr.state || undefined,
              streetAddress: hit.display_name || searchPhrase,
              zoomMode: requestedZoomMode,
              zoom: requestedZoomMode === 'country' ? 6 : requestedZoomMode === 'idle' ? 2 : 14,
              label: hit.name || resolvedCity,
            };
          }
        }
      }
    } catch {
      // Instant fallback to built-in coordinates when offline or rate-limited
    }

    const localMatch = FAST_GEO_FALLBACKS.find((item) =>
      item.keys.some((k) => lower.includes(k))
    );
    if (localMatch) {
      return {
        lat: localMatch.lat,
        lng: localMatch.lng,
        cityName: cityArg || localMatch.cityName,
        countryName: countryArg || localMatch.countryName,
        regionLabel: localMatch.regionLabel,
        timezone: localMatch.timezone,
        streetAddress: query || `${localMatch.cityName}, ${localMatch.countryName}`,
        zoomMode: localMatch.zoomMode,
        zoom: localMatch.zoomMode === 'country' ? 6 : 13,
        label: query || localMatch.cityName,
      };
    }

    return {
      lat: 23.8103,
      lng: 90.4125,
      cityName: cityArg || 'Dhaka',
      countryName: countryArg || 'Bangladesh',
      regionLabel: 'Dhaka Division',
      timezone: 'UTC+6',
      streetAddress: query || 'Dhaka, Bangladesh',
      zoomMode: 'city',
      zoom: 12,
      label: query || 'Dhaka, Bangladesh',
    };
  }

  const OPENEXAM_AGENT_TOOLS: FunctionDeclaration[] = [
    {
      name: 'manage_calendar_task',
      description:
        'Add, reschedule, complete, delete, or clear study tasks on the user calendar.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: {
            type: Type.STRING,
            description: '"add" | "reschedule" | "complete" | "delete" | "clear_day"',
          },
          dateIso: {
            type: Type.STRING,
            description: 'Target YYYY-MM-DD date.',
          },
          targetQuery: {
            type: Type.STRING,
            description: 'Keyword to match an existing task.',
          },
          title: { type: Type.STRING, description: 'Study task title.' },
          subject: { type: Type.STRING, description: 'Academic subject name.' },
          timeSlot: { type: Type.STRING, description: 'Time slot e.g. "17:00 – 17:45".' },
          minutes: { type: Type.INTEGER, description: 'Duration in minutes (15-180).' },
          tag: { type: Type.STRING, description: '"Focus" | "Practice" | "Review" | "Rest" | "Plan"' },
          priority: { type: Type.STRING, description: '"high" | "normal" | "gentle"' },
        },
        required: ['action'],
      },
    },
    {
      name: 'manage_exam_countdown',
      description: 'Add or remove an exam event countdown on the exam calendar.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: '"add" or "remove"' },
          title: { type: Type.STRING, description: 'Exam title.' },
          subject: { type: Type.STRING, description: 'Subject name.' },
          examDate: { type: Type.STRING, description: 'Date in YYYY-MM-DD format.' },
          syllabusTopics: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['action', 'title'],
      },
    },
    {
      name: 'manage_homework',
      description: 'Add, mark done, or remove a school homework item.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: '"add", "complete", or "delete"' },
          title: { type: Type.STRING },
          subject: { type: Type.STRING },
          dueDate: { type: Type.STRING, description: 'YYYY-MM-DD date.' },
        },
        required: ['action', 'title'],
      },
    },
    {
      name: 'manage_alarm',
      description: 'Create, toggle, or delete a ringing study, wakeup, school, or teacher alarm.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: '"add", "toggle", or "delete"' },
          label: { type: Type.STRING },
          time24: { type: Type.STRING, description: '24-hour time e.g. "06:00".' },
          kind: { type: Type.STRING, description: '"wakeup" | "school" | "study" | "teacher-khata"' },
        },
        required: ['action', 'label'],
      },
    },
    {
      name: 'save_smart_note',
      description: 'Save chapter summary notes, formulas, homework, and pre-exam suggestions to Smart Notes.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          title: { type: Type.STRING },
          summaryBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
          keyFormulasOrTerms: { type: Type.ARRAY, items: { type: Type.STRING } },
          examSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          homeworkTasks: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['subject', 'title', 'summaryBullets'],
      },
    },
    {
      name: 'update_syllabus_plan',
      description: 'Update the syllabus roadmap, daily target, chapters, and pre-exam suggestions.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          term: { type: Type.STRING, description: '"Half-Yearly" | "Annual" | "Pre-Test / Board"' },
          todayTargetSummary: { type: Type.STRING },
          subjects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                subject: { type: Type.STRING },
                examDate: { type: Type.STRING },
                chapters: { type: Type.ARRAY, items: { type: Type.STRING } },
                importantSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
          },
        },
        required: ['todayTargetSummary'],
      },
    },
    {
      name: 'find_youtube_classes',
      description:
        'Search real YouTube educational class videos for a chapter/subject and embed them in chat.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          chapter: { type: Type.STRING },
          filter: { type: Type.STRING, description: '"all" | "oneshot" | "bangla" | "english"' },
        },
        required: ['subject', 'chapter'],
      },
    },
    {
      name: 'open_location_map',
      description:
        'Open an interactive 3D Earth + Street Map inside chat for any school, university, campus, city, landmark, or country (works free with no Map API key required). Use whenever user asks about a place, location, map, campus, directions, or geography.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'Place, school, university, landmark, or street e.g. "Dhaka University" or "Gazipur".',
          },
          cityName: { type: Type.STRING },
          countryName: { type: Type.STRING },
          lat: { type: Type.NUMBER },
          lng: { type: Type.NUMBER },
          zoomMode: { type: Type.STRING, description: '"idle" | "country" | "city"' },
        },
        required: ['query'],
      },
    },
    {
      name: 'wellbeing_and_focus_action',
      description: 'Log mood check-in, save journal reflection, block a distracting site, or start Focus Shield.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: '"log_mood" | "add_journal" | "block_website" | "start_focus"' },
          mood: { type: Type.STRING, description: '"Great" | "Good" | "Okay" | "Low" | "Rough"' },
          energy: { type: Type.INTEGER, description: '1 to 5' },
          note: { type: Type.STRING },
          domain: { type: Type.STRING },
          subject: { type: Type.STRING },
        },
        required: ['action'],
      },
    },
    {
      name: 'manage_app_preferences',
      description:
        'Change UI theme (light/dark), switch any of the 20 interface languages, update daily study goal minutes, open onboarding, or replay fullscreen intro.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          theme: { type: Type.STRING, description: '"light" | "dark"' },
          language: {
            type: Type.STRING,
            description: 'One of: en, bn, ar, hi, es, fr, de, ja, ko, zh, pt, ur, tr, ru, it, id, ms, ta, th, vi',
          },
          dailyTargetMinutes: { type: Type.INTEGER, description: 'Minutes per day (30 to 480).' },
          openOnboarding: { type: Type.BOOLEAN },
          replayIntro: { type: Type.BOOLEAN },
        },
      },
    },
    {
      name: 'teacher_workspace_action',
      description: 'Add student tuition fee record, teacher lesson plan, or pending khata grading batch.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: '"add_fee" | "add_lesson_plan" | "add_pending_batch"' },
          studentName: { type: Type.STRING },
          month: { type: Type.STRING },
          amountPaid: { type: Type.NUMBER },
          dueAmount: { type: Type.NUMBER },
          subject: { type: Type.STRING },
          topic: { type: Type.STRING },
          classLevel: { type: Type.STRING },
          batchTitle: { type: Type.STRING },
          countLeft: { type: Type.INTEGER },
        },
        required: ['action'],
      },
    },
    {
      name: 'navigate_to_section',
      description: 'Jump directly to any OpenExam AI feature page or sub-tab.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          section: {
            type: Type.STRING,
            description:
              'One of: "overview", "planner", "ai", "exams", "classroom", "focus", "wellbeing", "community", "leaderboard", "profile", "teacher-grader", "teacher-analytics", "teacher-papers", "teacher-school", "teacher-suite"',
          },
          subHint: {
            type: Type.STRING,
            description:
              'Optional sub-tab: planner ("syllabus"|"notes"|"alarms"|"schedule"|"youtube"), exams ("exam"|"mirror"|"lab"|"mistakes")',
          },
        },
        required: ['section'],
      },
    },
  ];

  function buildAgentPayload(reqBody: Record<string, unknown>) {
    const message = sanitizeShortText(reqBody?.message || '', 3000);
    const imageBase64 = sanitizeShortText(reqBody?.imageBase64 || '', 8_000_000);
    const mimeType = sanitizeShortText(reqBody?.mimeType || 'image/png', 64);
    const historyRaw = Array.isArray(reqBody?.history) ? reqBody.history.slice(-8) : [];
    const ctx = (reqBody?.context && typeof reqBody.context === 'object' ? reqBody.context : {}) as Record<
      string,
      unknown
    >;

    const role = ctx.role === 'teacher' ? 'teacher' : 'student';
    const languageName = sanitizeShortText(ctx.languageName || 'English', 40);
    const studentName = sanitizeShortText(ctx.studentName || 'Learner', 60);
    const classLevel = sanitizeShortText(ctx.classLevel || 'Class 9–10 (SSC)', 60);
    const todayIso = sanitizeShortText(ctx.todayIso || new Date().toISOString().slice(0, 10), 20);
    const tomorrowIso = sanitizeShortText(
      ctx.tomorrowIso || new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      20
    );
    const latestMood = sanitizeShortText(ctx.latestMood || 'Okay', 30);
    const activeSection = sanitizeShortText(ctx.activeSection || 'overview', 40);

    const systemInstruction = [
      'You are OpenExam AI v2.4, an ultra-fast all-access workspace agent inside OpenExam AI.',
      `User: ${studentName} | Role: ${role} | Class: ${classLevel} | Section: ${activeSection} | Mood: ${latestMood} | Today: ${todayIso} | Tomorrow: ${tomorrowIso}.`,
      `Reply crisply and helpfully in the user's language (default ${languageName}; supports Bangla, Banglish & 20 languages).`,
      `Snapshot -> Tasks: ${sanitizeShortText(ctx.tasksSummary || 'None', 700)} | Exams: ${sanitizeShortText(
        ctx.examsSummary || 'None',
        350
      )} | Homework: ${sanitizeShortText(ctx.homeworkSummary || 'None', 350)} | Alarms: ${sanitizeShortText(
        ctx.alarmsSummary || 'None',
        250
      )} | Syllabus: ${sanitizeShortText(ctx.syllabusSummaryText || 'None', 350)}`,
      'SKILLS & RULES:',
      '- Call matching tool(s) immediately (calendar, exams, homework, alarms, smart notes, syllabus, YouTube classes, 3D Earth & Street Map via open_location_map, focus/wellbeing, theme/language via manage_app_preferences, teacher tools, or navigation).',
      '- Batch multiple tool calls together in one hop when requested.',
      '- Keep answers fast, clear, and practical without filler.',
    ].join('\n');

    const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
    for (const item of historyRaw) {
      if (!item || typeof item !== 'object') continue;
      const r = (item as { role?: string }).role === 'assistant' ? 'model' : 'user';
      const txt = sanitizeShortText((item as { text?: string }).text || '', 1200);
      if (txt) {
        contents.push({ role: r, parts: [{ text: txt }] });
      }
    }

    const userParts: Array<Record<string, unknown>> = [];
    const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (imageBase64 && allowedMime.includes(mimeType)) {
      userParts.push({ inlineData: { mimeType, data: imageBase64 } });
    }
    userParts.push({
      text: message || 'Analyze this attached photo and help me organize notes/suggestions/schedule.',
    });
    contents.push({ role: 'user', parts: userParts });

    return { message, imageBase64, classLevel, systemInstruction, contents };
  }

  async function executeAgentToolCalls(
    fnCalls: Array<{ id?: string; name?: string; args?: unknown }>,
    classLevel: string,
    clientActions: Array<{ name: string; args: Record<string, unknown> }>,
    videosOut: YouTubeClassVideo[],
    mapsOut: AgentMapLocationPayload[]
  ): Promise<Array<Record<string, unknown>>> {
    return Promise.all(
      fnCalls.map(async (call) => {
        const callName = call.name || '';
        const args = (call.args && typeof call.args === 'object' ? call.args : {}) as Record<string, unknown>;

        if (callName === 'find_youtube_classes') {
          const subj = sanitizeShortText(args.subject || 'Physics', 100);
          const chap = sanitizeShortText(args.chapter || '', 140);
          const flt = sanitizeShortText(args.filter || 'all', 20);
          const q = [
            cleanCurriculumLabel(classLevel),
            cleanCurriculumLabel(subj),
            cleanCurriculumLabel(chap),
            flt === 'oneshot' ? 'one shot full chapter' : flt === 'bangla' ? 'bangla lecture' : 'full class lecture',
          ]
            .filter(Boolean)
            .join(' ');
          try {
            const yt = await searchYouTubeClasses(q);
            const slice = yt.videos.slice(0, 6);
            videosOut.push(...slice);
            return {
              functionResponse: {
                id: call.id,
                name: callName,
                response: {
                  found: slice.length,
                  topVideos: slice.slice(0, 4).map((v) => ({
                    title: v.title,
                    channel: v.channelName,
                    duration: v.duration,
                    views: v.views,
                  })),
                },
              },
            };
          } catch (ytErr) {
            return {
              functionResponse: {
                id: call.id,
                name: callName,
                response: {
                  error: ytErr instanceof Error ? ytErr.message : 'YouTube search failed',
                },
              },
            };
          }
        }

        if (callName === 'open_location_map') {
          const loc = await resolveApiFreeMapLocation(args);
          mapsOut.push(loc);
          return {
            functionResponse: {
              id: call.id,
              name: callName,
              response: {
                ok: true,
                renderedMapInChat: true,
                ...loc,
              },
            },
          };
        }

        clientActions.push({ name: callName, args });
        return {
          functionResponse: {
            id: call.id,
            name: callName,
            response: { ok: true, executedInWorkspace: true, tool: callName },
          },
        };
      })
    );
  }

  // Ultra-Fast Streaming SSE Endpoint for OpenExam AI v2.4
  app.post('/api/ai/agent/stream', async (req, res) => {
    const payload = buildAgentPayload((req.body || {}) as Record<string, unknown>);
    if (!payload.message && !payload.imageBase64) {
      res.status(400).json({ error: 'Please write a message or attach an image for OpenExam AI v2.4.' });
      return;
    }
    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({
        error:
          'Gemini API key pool is empty. Add GEMINI_API_KEY or GEMINI_API_KEYS in Settings > Secrets.',
      });
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const emit = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const clientActions: Array<{ name: string; args: Record<string, unknown> }> = [];
    const foundVideos: YouTubeClassVideo[] = [];
    const foundMaps: AgentMapLocationPayload[] = [];
    let fullReply = '';

    try {
      emit('status', { text: 'Connecting OpenExam AI v2.4...' });
      let currentContents = [...payload.contents];

      for (let hop = 0; hop < 3; hop++) {
        const stream = await callGeminiWithFailover((ai) =>
          ai.models.generateContentStream({
            model: MODEL_TEXT,
            contents: currentContents as never,
            config: {
              systemInstruction: payload.systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              tools: [{ functionDeclarations: OPENEXAM_AGENT_TOOLS }],
            },
          })
        );

        const hopFnCalls: Array<{ id?: string; name?: string; args?: unknown }> = [];
        const modelParts: Array<Record<string, unknown>> = [];
        let hopText = '';

        for await (const chunk of stream) {
          const candParts = chunk.candidates?.[0]?.content?.parts;
          if (Array.isArray(candParts)) {
            for (const part of candParts) {
              if (part && typeof part === 'object') {
                modelParts.push(part as Record<string, unknown>);
              }
            }
          }
          if (Array.isArray(chunk.functionCalls) && chunk.functionCalls.length > 0) {
            hopFnCalls.push(...chunk.functionCalls);
          }
          const delta = typeof chunk.text === 'string' ? chunk.text : '';
          if (delta) {
            hopText += delta;
            fullReply += delta;
            emit('chunk', { text: delta });
          }
        }

        if (hopFnCalls.length === 0) {
          break;
        }

        const toolLabels = hopFnCalls
          .map((c) => c.name || 'tool')
          .slice(0, 3)
          .join(', ');
        emit('status', { text: `Running ${toolLabels}...` });

        const prevActionsLen = clientActions.length;
        const prevVideosLen = foundVideos.length;
        const prevMapsLen = foundMaps.length;

        const responseParts = await executeAgentToolCalls(
          hopFnCalls,
          payload.classLevel,
          clientActions,
          foundVideos,
          foundMaps
        );

        if (clientActions.length > prevActionsLen) {
          emit('actions', { actions: clientActions.slice(prevActionsLen) });
        }
        if (foundVideos.length > prevVideosLen) {
          emit('videos', { videos: foundVideos.slice(0, 6) });
        }
        if (foundMaps.length > prevMapsLen) {
          emit('maps', { maps: foundMaps });
        }

        const safeModelParts =
          modelParts.length > 0
            ? modelParts
            : hopFnCalls.map((fc) => ({
                functionCall: { name: fc.name, args: fc.args || {} },
              }));

        currentContents = [
          ...currentContents,
          { role: 'model', parts: safeModelParts },
          { role: 'user', parts: responseParts },
        ];

        if (!hopText && hop === 2) break;
      }

      if (!fullReply.trim()) {
        const fallbackText =
          clientActions.length > 0 || foundVideos.length > 0 || foundMaps.length > 0
            ? `Done! OpenExam AI v2.4 updated ${clientActions.length} action(s)${
                foundVideos.length > 0 ? `, loaded ${foundVideos.length} YT class(es)` : ''
              }${foundMaps.length > 0 ? `, opened interactive map` : ''}.`
            : 'Ready! Ask me anything to learn, schedule, map, or organize.';
        fullReply = fallbackText;
        emit('chunk', { text: fallbackText });
      }

      emit('done', {
        agent: 'OpenExam AI v2.4',
        reply: fullReply.trim(),
        actions: clientActions,
        videos: foundVideos.slice(0, 6),
        maps: foundMaps,
        model: MODEL_TEXT,
      });
      res.end();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OpenExam AI v2.4 stream failed.';
      emit('error', { error: msg });
      res.end();
    }
  });

  app.post('/api/ai/agent', async (req, res) => {
    const payload = buildAgentPayload((req.body || {}) as Record<string, unknown>);

    if (!payload.message && !payload.imageBase64) {
      res.status(400).json({ error: 'Please write a message or attach an image for OpenExam AI v2.4.' });
      return;
    }

    if (getGeminiKeyPool().length === 0) {
      res.status(503).json({
        error:
          'Gemini API key pool is empty. Add GEMINI_API_KEY or GEMINI_API_KEYS (or GEMINI_API_KEY_1, GEMINI_API_KEY_2...) in Settings > Secrets.',
      });
      return;
    }

    const clientActions: Array<{ name: string; args: Record<string, unknown> }> = [];
    const foundVideos: YouTubeClassVideo[] = [];
    const foundMaps: AgentMapLocationPayload[] = [];

    try {
      let currentContents = [...payload.contents];
      let finalReply = '';

      for (let hop = 0; hop < 3; hop++) {
        const response = await callGeminiWithFailover((ai) =>
          ai.models.generateContent({
            model: MODEL_TEXT,
            contents: currentContents as never,
            config: {
              systemInstruction: payload.systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              tools: [{ functionDeclarations: OPENEXAM_AGENT_TOOLS }],
            },
          })
        );

        const fnCalls = response.functionCalls;
        if (!fnCalls || fnCalls.length === 0) {
          finalReply = (response.text || '').trim();
          break;
        }

        const previousContent = response.candidates?.[0]?.content;
        const responseParts = await executeAgentToolCalls(
          fnCalls,
          payload.classLevel,
          clientActions,
          foundVideos,
          foundMaps
        );

        if (previousContent) {
          currentContents = [
            ...currentContents,
            previousContent as { role: 'user' | 'model'; parts: Array<Record<string, unknown>> },
            { role: 'user', parts: responseParts },
          ];
        } else {
          finalReply = (response.text || '').trim();
          break;
        }
      }

      if (!finalReply) {
        finalReply =
          clientActions.length > 0 || foundVideos.length > 0 || foundMaps.length > 0
            ? `Done! OpenExam AI v2.4 updated ${clientActions.length} workspace action(s)${
                foundVideos.length > 0 ? `, loaded ${foundVideos.length} YouTube class(es)` : ''
              }${foundMaps.length > 0 ? `, and opened interactive map view` : ''}.`
            : 'Ready to help! Tell me what you want to learn, schedule, map, or change.';
      }

      res.json({
        agent: 'OpenExam AI v2.4',
        reply: finalReply,
        actions: clientActions,
        videos: foundVideos.slice(0, 6),
        maps: foundMaps,
        model: MODEL_TEXT,
        keyPoolSize: getGeminiKeyPool().length,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OpenExam AI v2.4 request failed.';
      res.status(502).json({ error: msg });
    }
  });

  // Live Competitive Leaderboard Store (server JSON + instant updates)
  const leaderboardPath = path.resolve(__dirname, 'data', 'leaderboard.json');
  const defaultLeaders = [
    {
      id: 'lb-1',
      name: 'Nusrat Jahan',
      classLevel: 'Class 9–10 (SSC)',
      school: 'RSIC Science Squad',
      todayMinutes: 165,
      weeklyMinutes: 940,
      streakDays: 14,
      topicsDoneToday: 5,
      accuracyPct: 92,
      xp: 1840,
      role: 'student',
    },
    {
      id: 'lb-2',
      name: 'Rafiq Islam',
      classLevel: 'Class 9–10 (SSC)',
      school: 'Dhaka Residential',
      todayMinutes: 130,
      weeklyMinutes: 790,
      streakDays: 9,
      topicsDoneToday: 4,
      accuracyPct: 86,
      xp: 1520,
      role: 'student',
    },
    {
      id: 'lb-3',
      name: 'Tahmid Kibria',
      classLevel: 'Team Leader · RSIC',
      school: 'Rani Bilashmoni Science Club',
      todayMinutes: 115,
      weeklyMinutes: 740,
      streakDays: 18,
      topicsDoneToday: 4,
      accuracyPct: 95,
      xp: 1490,
      role: 'student',
    },
    {
      id: 'lb-4',
      name: 'Arafat Hossain',
      classLevel: 'HSC / A-Level',
      school: 'Notre Dame Study Circle',
      todayMinutes: 85,
      weeklyMinutes: 560,
      streakDays: 6,
      topicsDoneToday: 3,
      accuracyPct: 79,
      xp: 1120,
      role: 'student',
    },
  ];

  const readLeaderboard = () => {
    try {
      if (fs.existsSync(leaderboardPath)) {
        const raw = JSON.parse(fs.readFileSync(leaderboardPath, 'utf8'));
        if (Array.isArray(raw)) return raw;
      }
    } catch {
      // fall through to default
    }
    return defaultLeaders;
  };

  const writeLeaderboard = (items: unknown[]) => {
    try {
      fs.mkdirSync(path.dirname(leaderboardPath), { recursive: true });
      fs.writeFileSync(leaderboardPath, JSON.stringify(items, null, 2), 'utf8');
    } catch {
      // ignore readonly fs issues
    }
  };

  app.get('/api/leaderboard', (_req, res) => {
    const entries = readLeaderboard().sort((a, b) => (b.xp || 0) - (a.xp || 0));
    res.json({ entries });
  });

  app.post('/api/leaderboard/sync', (req, res) => {
    const id = sanitizeShortText(req.body?.id || 'local-user', 80);
    const name = sanitizeShortText(req.body?.name || 'Student', 80);
    const classLevel = sanitizeShortText(req.body?.classLevel || 'Class 9–10 (SSC)', 80);
    const school = sanitizeShortText(req.body?.school || 'OpenExam Academy', 100);
    const todayMinutes = Math.max(0, Math.min(1440, Number(req.body?.todayMinutes) || 0));
    const weeklyMinutes = Math.max(todayMinutes, Math.min(10080, Number(req.body?.weeklyMinutes) || todayMinutes));
    const streakDays = Math.max(1, Math.min(365, Number(req.body?.streakDays) || 1));
    const topicsDoneToday = Math.max(0, Math.min(50, Number(req.body?.topicsDoneToday) || 0));
    const accuracyPct = Math.max(0, Math.min(100, Number(req.body?.accuracyPct) || 75));
    const xp = Math.max(0, Number(req.body?.xp) || todayMinutes * 8 + topicsDoneToday * 40);

    const list = readLeaderboard();
    const updated = {
      id,
      name,
      classLevel,
      school,
      todayMinutes,
      weeklyMinutes,
      streakDays,
      topicsDoneToday,
      accuracyPct,
      xp,
      role: 'student',
    };
    const idx = list.findIndex((x: { id: string }) => x.id === id);
    if (idx >= 0) {
      list[idx] = updated;
    } else {
      list.push(updated);
    }
    list.sort((a: { xp: number }, b: { xp: number }) => (b.xp || 0) - (a.xp || 0));
    writeLeaderboard(list);
    res.json({ entries: list });
  });

  // Google Classroom Join-Code Directory (maps enrollmentCode -> courseId for instant student join)
  const classroomDirectoryMemory = new Map<
    string,
    {
      enrollmentCode: string;
      courseId: string;
      courseName: string;
      section?: string;
      teacherName?: string;
      updatedAt: string;
    }
  >();

  app.get('/api/classroom/directory', async (req, res) => {
    const code = sanitizeShortText(String(req.query.code || ''), 40);
    if (!code) {
      return res.status(400).json({ error: 'Class join code is required.' });
    }
    const lowerCode = code.toLowerCase();
    try {
      const db = await ensureTursoSchema();
      if (db) {
        const result = await db.execute({
          sql: `SELECT enrollment_code, course_id, course_name, section, teacher_name
                FROM classroom_code_directory
                WHERE LOWER(enrollment_code) = ? LIMIT 1`,
          args: [lowerCode],
        });
        const row = result.rows[0] as
          | {
              enrollment_code?: string;
              course_id?: string;
              course_name?: string;
              section?: string | null;
              teacher_name?: string | null;
            }
          | undefined;
        if (row?.course_id) {
          return res.json({
            entry: {
              enrollmentCode: String(row.enrollment_code || code),
              courseId: String(row.course_id),
              courseName: String(row.course_name || 'Google Classroom'),
              section: row.section ? String(row.section) : undefined,
              teacherName: row.teacher_name ? String(row.teacher_name) : undefined,
            },
          });
        }
      }
    } catch {
      // Fallback to in-memory cache
    }

    const memHit = classroomDirectoryMemory.get(lowerCode) || null;
    return res.json({ entry: memHit });
  });

  app.post('/api/classroom/directory', async (req, res) => {
    const enrollmentCode = sanitizeShortText(req.body?.enrollmentCode, 40);
    const courseId = sanitizeShortText(req.body?.courseId, 80);
    const courseName = sanitizeShortText(req.body?.courseName || 'Google Classroom', 160);
    const section = sanitizeShortText(req.body?.section || '', 120);
    const teacherName = sanitizeShortText(req.body?.teacherName || '', 120);

    if (!enrollmentCode || !courseId) {
      return res.status(400).json({ error: 'enrollmentCode and courseId are required.' });
    }

    const updatedAt = new Date().toISOString();
    classroomDirectoryMemory.set(enrollmentCode.toLowerCase(), {
      enrollmentCode,
      courseId,
      courseName,
      section: section || undefined,
      teacherName: teacherName || undefined,
      updatedAt,
    });

    try {
      const db = await ensureTursoSchema();
      if (db) {
        await db.execute({
          sql: `INSERT INTO classroom_code_directory (enrollment_code, course_id, course_name, section, teacher_name, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(enrollment_code) DO UPDATE SET
                  course_id = excluded.course_id,
                  course_name = excluded.course_name,
                  section = excluded.section,
                  teacher_name = excluded.teacher_name,
                  updated_at = excluded.updated_at`,
          args: [enrollmentCode, courseId, courseName, section || null, teacherName || null, updatedAt],
        });
      }
    } catch {
      // Memory map remains populated
    }

    return res.json({ ok: true });
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware vs static production serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`OpenExam AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start OpenExam AI server:', err);
  process.exit(1);
});
