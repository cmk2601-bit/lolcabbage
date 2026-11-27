import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const OWNER_ADMIN_EMAIL = 'cmk2601@gmail.com';
const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
};

const DATA_DIR = path.resolve(__dirname, '.data');
const PASSCODE_FILE = path.join(DATA_DIR, 'admin-passcode.json');

interface SavedPasscodeRecord {
  salt: string;
  hash: string;
}

interface AdminSession {
  uid: string;
  expiresAt: number;
}

const adminSessions = new Map<string, AdminSession>();

let inMemoryPasscodeRecord: SavedPasscodeRecord | null = null;

function loadSavedPasscode(): SavedPasscodeRecord | null {
  if (inMemoryPasscodeRecord) return inMemoryPasscodeRecord;
  try {
    if (!fs.existsSync(PASSCODE_FILE)) return null;
    const raw = JSON.parse(
      fs.readFileSync(PASSCODE_FILE, 'utf8')
    ) as Partial<SavedPasscodeRecord>;
    if (typeof raw.salt === 'string' && typeof raw.hash === 'string') {
      inMemoryPasscodeRecord = { salt: raw.salt, hash: raw.hash };
      return inMemoryPasscodeRecord;
    }
  } catch {
    // Ignore read errors
  }
  return null;
}

function savePasscodeRecord(record: SavedPasscodeRecord): void {
  inMemoryPasscodeRecord = record;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PASSCODE_FILE, JSON.stringify(record), 'utf8');
  } catch {
    // Keep in-memory if filesystem write fails
  }
}

function hashPasscode(passcode: string, saltHex?: string): SavedPasscodeRecord {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function timingSafeMatchString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getEnvAdminPasscode(): string {
  return process.env.ADMIN_MODE_PASSCODE?.trim() || '';
}

function verifyPasscodeAgainstServer(candidate: string): boolean {
  const envPass = getEnvAdminPasscode();
  if (envPass) {
    const salt = 'env-passcode-check';
    const expected = crypto.scryptSync(envPass, salt, 64).toString('hex');
    const actual = crypto.scryptSync(candidate, salt, 64).toString('hex');
    return timingSafeMatchString(actual, expected);
  }
  const saved = loadSavedPasscode();
  if (!saved) return false;
  const candidateHash = crypto.scryptSync(candidate, saved.salt, 64).toString('hex');
  return timingSafeMatchString(candidateHash, saved.hash);
}

function signSessionId(sessionId: string): string {
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sessionId)
    .digest('base64url');
  return `${sessionId}.${sig}`;
}

function verifySignedToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [sessionId, sig] = parts;
  if (!sessionId || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sessionId)
    .digest('base64url');
  if (!timingSafeMatchString(sig, expectedSig)) return null;
  return sessionId;
}

// Cache Google's Firebase securetoken public x509 certificates
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Firebase 인증 공개키를 가져오지 못했습니다.');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(
  req: Request
): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  const segments = idToken.split('.');
  if (segments.length !== 3) return null;

  try {
    const header = JSON.parse(
      Buffer.from(segments[0], 'base64url').toString('utf8')
    ) as { alg?: string; kid?: string };
    const payload = JSON.parse(
      Buffer.from(segments[1], 'base64url').toString('utf8')
    ) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== firebaseConfig.projectId ||
      payload.iss !==
        `https://securetoken.google.com/${firebaseConfig.projectId}` ||
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec
    ) {
      return null;
    }

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${segments[0]}.${segments[1]}`);
    verifier.end();
    const validSig = verifier.verify(
      cert,
      Buffer.from(segments[2], 'base64url')
    );
    if (!validSig) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      emailVerified: payload.email_verified === true,
    };
  } catch {
    return null;
  }
}

function isOwnerAdminUser(user: VerifiedFirebaseUser | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email.toLowerCase() === OWNER_ADMIN_EMAIL
  );
}

function cleanupExpiredEntries(): void {
  const now = Date.now();
  for (const [k, v] of adminSessions.entries()) {
    if (now > v.expiresAt) adminSessions.delete(k);
  }
}

async function startServer() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // ===========================================================================
  // Admin Mode Passcode Verification (Owner Admin Account Only)
  // ===========================================================================
  app.get('/api/admin/passcode/status', async (req: Request, res: Response) => {
    cleanupExpiredEntries();
    const user = await verifyFirebaseIdToken(req);
    if (!isOwnerAdminUser(user)) {
      res.status(403).json({ error: '지정된 관리자 계정만 접근할 수 있습니다.' });
      return;
    }

    const envPass = getEnvAdminPasscode();
    const saved = loadSavedPasscode();
    const adminToken =
      typeof req.headers['x-admin-session'] === 'string'
        ? req.headers['x-admin-session']
        : '';
    const sessionId = adminToken ? verifySignedToken(adminToken) : null;
    const session = sessionId ? adminSessions.get(sessionId) : null;
    const unlocked = Boolean(
      session && user && session.uid === user.uid && Date.now() <= session.expiresAt
    );

    res.json({
      configured: Boolean(envPass || saved),
      viaEnv: Boolean(envPass),
      unlocked,
    });
  });

  app.post('/api/admin/passcode/setup', async (req: Request, res: Response) => {
    cleanupExpiredEntries();
    const user = await verifyFirebaseIdToken(req);
    if (!isOwnerAdminUser(user) || !user) {
      res.status(403).json({ error: '지정된 관리자 계정만 설정할 수 있습니다.' });
      return;
    }

    if (getEnvAdminPasscode() || loadSavedPasscode()) {
      res.status(409).json({
        error: '이미 관리자 비밀번호가 설정되어 있습니다.',
      });
      return;
    }

    const passcode =
      typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({
        error: '비밀번호는 4자 이상 64자 이하로 입력해주세요.',
      });
      return;
    }

    const record = hashPasscode(passcode);
    savePasscodeRecord(record);

    const sessionId = crypto.randomBytes(24).toString('hex');
    adminSessions.set(sessionId, {
      uid: user.uid,
      expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
    });

    res.json({
      ok: true,
      adminSessionToken: signSessionId(sessionId),
    });
  });

  app.post('/api/admin/passcode/verify', async (req: Request, res: Response) => {
    cleanupExpiredEntries();
    const user = await verifyFirebaseIdToken(req);
    if (!isOwnerAdminUser(user) || !user) {
      res.status(403).json({ error: '지정된 관리자 계정만 사용할 수 있습니다.' });
      return;
    }

    const passcode =
      typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: '관리자 비밀번호를 입력해주세요.' });
      return;
    }

    if (!getEnvAdminPasscode() && !loadSavedPasscode()) {
      res.status(400).json({
        error: '관리자 비밀번호가 아직 설정되지 않았습니다.',
        needsSetup: true,
      });
      return;
    }

    if (!verifyPasscodeAgainstServer(passcode)) {
      res.status(403).json({ error: '관리자 비밀번호가 일치하지 않습니다.' });
      return;
    }

    const sessionId = crypto.randomBytes(24).toString('hex');
    adminSessions.set(sessionId, {
      uid: user.uid,
      expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
    });

    res.json({
      ok: true,
      adminSessionToken: signSessionId(sessionId),
    });
  });

  app.post('/api/admin/passcode/logout', (req: Request, res: Response) => {
    const adminToken =
      typeof req.headers['x-admin-session'] === 'string'
        ? req.headers['x-admin-session']
        : '';
    const sessionId = adminToken ? verifySignedToken(adminToken) : null;
    if (sessionId) {
      adminSessions.delete(sessionId);
    }
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
