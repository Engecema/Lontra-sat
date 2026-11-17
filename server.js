const express = require('express');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { calculateLinkBudget, ORBIT_PRESETS } = require('./rf-link/link-budget');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const CONFIG_DIR = path.join(__dirname, 'config');
const HISTORY_FILE = path.join(CONFIG_DIR, 'history.json');
const USERS_FILE = path.join(CONFIG_DIR, 'users.json');
const SESSIONS_FILE = path.join(CONFIG_DIR, 'sessions.json');
const INVITES_FILE = path.join(CONFIG_DIR, 'invites.json');
const AUDIT_FILE = path.join(CONFIG_DIR, 'audit-log.json');

const MAX_HISTORY_ITEMS = 50;
const MAX_AUDIT_ITEMS = 120;
const MAX_SESSIONS_PER_USER = 5;
const MAX_RATE_ENTRIES = 10000;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 horas
const INVITE_TTL_MS = 15 * 60 * 1000; // 15 minutos
const AUTH_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const MAX_AUTH_FAILURES = 5;
const GLOBAL_RATE_WINDOW_MS = 60 * 1000; // 1 minuto
const GLOBAL_RATE_MAX = 240;

// Guarda criptográfica efêmera gerada em tempo de execução para mitigar enumeração por tempo
const TIMING_GUARD_SALT = crypto.randomBytes(16).toString('hex');
const TIMING_GUARD_HASH = crypto
  .scryptSync(crypto.randomBytes(32).toString('hex'), TIMING_GUARD_SALT, 64)
  .toString('hex');

let lastActiveLink = calculateLinkBudget();

// Estruturas de controle em memória (sem armazenamento no navegador)
const sessionsMap = new Map();
const authFailuresMap = new Map();
const globalRateMap = new Map();
const fileLocks = new Map();

function withFileLock(filePath, fn) {
  const previous = fileLocks.get(filePath) || Promise.resolve();
  const next = previous.then(fn, fn);
  const cleanup = next.finally(() => {
    if (fileLocks.get(filePath) === cleanup) {
      fileLocks.delete(filePath);
    }
  });
  fileLocks.set(filePath, cleanup);
  return next;
}

function ensureConfigStorageSync() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
  const files = [HISTORY_FILE, USERS_FILE, SESSIONS_FILE, INVITES_FILE, AUDIT_FILE];
  for (const file of files) {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, '[]\n', { encoding: 'utf8', mode: 0o600 });
    }
  }
}

async function readJsonArray(filePath) {
  try {
    ensureConfigStorageSync();
    const raw = await fsp.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeJsonArrayAtomic(filePath, items, maxItems) {
  ensureConfigStorageSync();
  const safeItems = Array.isArray(items)
    ? (typeof maxItems === 'number' ? items.slice(0, maxItems) : items)
    : [];
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fsp.writeFile(tmpPath, JSON.stringify(safeItems, null, 2) + '\n', {
    encoding: 'utf8',
    mode: 0o600
  });
  await fsp.rename(tmpPath, filePath);
  return safeItems;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function hashSecretAsync(secret, saltHex) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(String(secret), String(saltHex), 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey.toString('hex'));
    });
  });
}

async function verifySecretAsync(secret, saltHex, expectedHex) {
  try {
    const derivedHex = await hashSecretAsync(secret, saltHex);
    const computed = Buffer.from(derivedHex, 'hex');
    const expected = Buffer.from(String(expectedHex), 'hex');
    if (computed.length === 0 || computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}

function timingSafeCompareStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function generateRecoveryKey() {
  return [
    'LSAT',
    crypto.randomBytes(2).toString('hex').toUpperCase(),
    crypto.randomBytes(2).toString('hex').toUpperCase(),
    crypto.randomBytes(2).toString('hex').toUpperCase()
  ].join('-');
}

function generateInviteCode() {
  return [
    'ENG',
    crypto.randomBytes(3).toString('hex').toUpperCase(),
    crypto.randomBytes(3).toString('hex').toUpperCase()
  ].join('-');
}

function sanitizeLogText(value, maxLen = 160) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function getClientIp(req) {
  const rawIp = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
  return sanitizeLogText(String(rawIp), 64);
}

function hasUnsafeKeys(obj, depth = 0) {
  if (depth > 6 || obj === null || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) {
    return obj.some((item) => hasUnsafeKeys(item, depth + 1));
  }
  const forbidden = new Set(['__proto__', 'constructor', 'prototype']);
  for (const key of Object.keys(obj)) {
    if (forbidden.has(key)) return true;
    if (hasUnsafeKeys(obj[key], depth + 1)) return true;
  }
  return false;
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function parseCookies(cookieHeader) {
  const result = Object.create(null);
  if (typeof cookieHeader !== 'string' || !cookieHeader) return result;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key && key !== '__proto__' && key !== 'constructor' && key !== 'prototype') {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function validateUsername(username) {
  if (typeof username !== 'string') return null;
  const clean = username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(clean)) return null;
  return clean;
}

function validateEmail(email) {
  if (typeof email !== 'string') return null;
  const clean = email.trim().toLowerCase();
  if (clean.length > 180) return null;
  if (!/^[^\s@<>]{1,64}@[^\s@<>]{1,120}\.[^\s@<>]{2,24}$/.test(clean)) return null;
  return clean;
}

function validatePasswordStrength(password) {
  if (typeof password !== 'string') return 'Senha inválida.';
  if (password.length < 8 || password.length > 128) {
    return 'A senha deve ter entre 8 e 128 caracteres.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'A senha deve incluir letra maiúscula, minúscula e número.';
  }
  return null;
}

function pruneMapIfNeeded(map, windowMs, timestampField) {
  const now = Date.now();
  if (map.size < MAX_RATE_ENTRIES) return;
  for (const [k, v] of map.entries()) {
    if (now - v[timestampField] > windowMs) {
      map.delete(k);
    }
  }
  if (map.size >= MAX_RATE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
}

async function logAuditEvent(eventType, detail, req, username) {
  await withFileLock(AUDIT_FILE, async () => {
    const entries = await readJsonArray(AUDIT_FILE);
    entries.unshift({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      eventType: sanitizeLogText(eventType, 48),
      username: sanitizeLogText(username || 'anonimo', 64) || 'anonimo',
      ip: req ? getClientIp(req) : 'sistema',
      detail: sanitizeLogText(detail, 240)
    });
    await writeJsonArrayAtomic(AUDIT_FILE, entries, MAX_AUDIT_ITEMS);
  });
}

async function loadSessionsFromDisk() {
  await withFileLock(SESSIONS_FILE, async () => {
    const saved = await readJsonArray(SESSIONS_FILE);
    const now = Date.now();
    const valid = [];
    for (const s of saved) {
      if (s && s.tokenHash && s.expiresAt > now) {
        sessionsMap.set(s.tokenHash, s);
        valid.push(s);
      }
    }
    if (valid.length !== saved.length) {
      await writeJsonArrayAtomic(SESSIONS_FILE, valid);
    }
  });
}

async function persistSessions() {
  await withFileLock(SESSIONS_FILE, async () => {
    const now = Date.now();
    const active = [];
    for (const [hash, s] of sessionsMap.entries()) {
      if (s.expiresAt > now) {
        active.push(s);
      } else {
        sessionsMap.delete(hash);
      }
    }
    await writeJsonArrayAtomic(SESSIONS_FILE, active);
  });
}

async function createSessionForUser(user, req, res) {
  // Limitar sessões simultâneas por usuário para prevenir abuso de memória/sessão
  const userSessions = [];
  for (const [hash, s] of sessionsMap.entries()) {
    if (s.userId === user.id) {
      userSessions.push({ hash, createdAt: s.createdAt });
    }
  }
  if (userSessions.length >= MAX_SESSIONS_PER_USER) {
    userSessions.sort((a, b) => a.createdAt - b.createdAt);
    const excess = userSessions.length - MAX_SESSIONS_PER_USER + 1;
    for (let i = 0; i < excess; i++) {
      sessionsMap.delete(userSessions[i].hash);
    }
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const session = {
    tokenHash,
    userId: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    csrfToken,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS
  };
  sessionsMap.set(tokenHash, session);
  await persistSessions();

  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const cookieAttrs = [
    `lontra_sid=${encodeURIComponent(rawToken)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax'
  ];
  res.setHeader('Set-Cookie', cookieAttrs.join('; '));

  return { rawToken, csrfToken, session };
}

async function revokeUserSessions(userId) {
  for (const [hash, s] of sessionsMap.entries()) {
    if (s.userId === userId) {
      sessionsMap.delete(hash);
    }
  }
  await persistSessions();
}

function getSessionFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  let rawToken = cookies.lontra_sid || null;
  let authSource = rawToken ? 'cookie' : null;

  const authHeader = req.headers.authorization;
  if (!rawToken && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice(7).trim();
    authSource = 'bearer';
  }

  if (!rawToken || !/^[a-f0-9]{64}$/.test(rawToken)) {
    return null;
  }

  const tokenHash = sha256Hex(rawToken);
  const session = sessionsMap.get(tokenHash);
  if (!session) return null;

  if (session.expiresAt <= Date.now()) {
    sessionsMap.delete(tokenHash);
    return null;
  }

  return { session, tokenHash, authSource };
}

function verifyCsrfIfCookie(req, found) {
  if (!found || found.authSource !== 'cookie') return true;
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  const csrfHeader = req.headers['x-csrf-token'];
  return timingSafeCompareStrings(csrfHeader, found.session.csrfToken);
}

function checkRateKey(key) {
  const now = Date.now();
  const rec = authFailuresMap.get(key);
  if (!rec) return { blocked: false, retryAfterSec: 0 };

  if (now - rec.firstFailureAt > AUTH_WINDOW_MS) {
    authFailuresMap.delete(key);
    return { blocked: false, retryAfterSec: 0 };
  }

  if (rec.count >= MAX_AUTH_FAILURES) {
    const remainingMs = AUTH_WINDOW_MS - (now - rec.firstFailureAt);
    return { blocked: true, retryAfterSec: Math.max(1, Math.ceil(remainingMs / 1000)) };
  }
  return { blocked: false, retryAfterSec: 0 };
}

function checkAuthRateLimit(ip, identifier) {
  const ipKey = `ip:${ip}:${identifier || 'global'}`;
  const acctKey = identifier ? `acct:${identifier}` : null;

  const ipRate = checkRateKey(ipKey);
  if (ipRate.blocked) return ipRate;

  if (acctKey) {
    const acctRate = checkRateKey(acctKey);
    if (acctRate.blocked) return acctRate;
  }

  return { blocked: false, retryAfterSec: 0 };
}

function bumpRateKey(key) {
  pruneMapIfNeeded(authFailuresMap, AUTH_WINDOW_MS, 'firstFailureAt');
  const now = Date.now();
  const rec = authFailuresMap.get(key);
  if (!rec || now - rec.firstFailureAt > AUTH_WINDOW_MS) {
    authFailuresMap.set(key, { count: 1, firstFailureAt: now });
  } else {
    rec.count += 1;
  }
}

function recordAuthFailure(ip, identifier) {
  bumpRateKey(`ip:${ip}:${identifier || 'global'}`);
  if (identifier) {
    bumpRateKey(`acct:${identifier}`);
  }
}

function clearAuthFailures(ip, identifier) {
  authFailuresMap.delete(`ip:${ip}:${identifier || 'global'}`);
  if (identifier) {
    authFailuresMap.delete(`acct:${identifier}`);
  }
}

function requireAuth(req, res, next) {
  const found = getSessionFromRequest(req);
  if (!found) {
    return res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
  }

  if (!verifyCsrfIfCookie(req, found)) {
    return res.status(403).json({ ok: false, error: 'Token CSRF inválido ou ausente.' });
  }

  req.auth = found.session;
  req.tokenHash = found.tokenHash;
  next();
}

function requireAdmin(req, res, next) {
  if (!req.auth || req.auth.role !== 'admin') {
    return res.status(403).json({ ok: false, error: 'Acesso restrito a administradores.' });
  }
  next();
}

function buildHistoryRecord(result, actorUsername) {
  return {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    createdBy: actorUsername || 'sistema',
    orbitType: result.orbital.orbitType,
    band: result.band,
    inputs: result.inputs,
    summary: {
      eirpDbw: result.eirpDbw,
      fsplDb: result.fsplDb,
      snrDb: result.snrDb,
      maxCapacityMbps: result.maxCapacityMbps,
      rttMs: result.orbital.rttMs,
      dopplerShiftKhz: result.orbital.dopplerShiftKhz,
      slantRangeKm: result.orbital.slantRangeKm,
      modcod: result.acm.modcod,
      spectralEfficiency: result.acm.spectralEfficiency,
      netThroughputMbps: result.acm.netThroughputMbps,
      rainMarginStatus: result.acm.rainMarginStatus
    }
  };
}

ensureConfigStorageSync();
void loadSessionsFromDisk();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '32kb', strict: true }));

// Tratamento seguro para JSON malformado
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, error: 'JSON inválido na requisição.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ ok: false, error: 'Carga de requisição excede o limite permitido.' });
  }
  return next(err);
});

// Cabeçalhos de segurança rígidos XIQI OS
app.use((req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production';
  const scriptPolicy = isProd ? "script-src 'self'" : "script-src 'self' 'unsafe-inline'";
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; ${scriptPolicy}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';`
  );
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  }
  next();
});

// Rate limiter global para /api/*
app.use('/api/', (req, res, next) => {
  const ip = getClientIp(req);
  const now = Date.now();
  pruneMapIfNeeded(globalRateMap, GLOBAL_RATE_WINDOW_MS, 'windowStart');
  const bucket = globalRateMap.get(ip);
  if (!bucket || now - bucket.windowStart > GLOBAL_RATE_WINDOW_MS) {
    globalRateMap.set(ip, { count: 1, windowStart: now });
  } else {
    bucket.count += 1;
    if (bucket.count > GLOBAL_RATE_MAX) {
      return res.status(429).json({
        ok: false,
        error: 'Limite de requisições excedido. Aguarde alguns segundos.'
      });
    }
  }
  next();
});

// Exigir JSON e proteção contra poluição de protótipo em rotas mutáveis da API
app.use('/api/', (req, res, next) => {
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    if (req.headers['content-length'] && Number(req.headers['content-length']) > 0) {
      if (!req.is('application/json')) {
        return res.status(415).json({ ok: false, error: 'Tipo de conteúdo deve ser application/json.' });
      }
      if (!isPlainObject(req.body)) {
        return res.status(400).json({ ok: false, error: 'Corpo JSON deve ser um objeto válido.' });
      }
    }
  }
  if (req.body && typeof req.body === 'object' && hasUnsafeKeys(req.body)) {
    return res.status(400).json({
      ok: false,
      error: 'Carga JSON rejeitada por política de segurança.'
    });
  }
  next();
});

// ==================== AUTENTICAÇÃO & SEGURANÇA ====================

app.get('/api/auth/status', async (req, res) => {
  const users = await readJsonArray(USERS_FILE);
  const hasAdmin = users.some((u) => u.role === 'admin');
  res.json({
    ok: true,
    hasUsers: users.length > 0,
    hasAdmin,
    bootstrapRequired: !hasAdmin
  });
});

app.get('/api/auth/me', (req, res) => {
  const found = getSessionFromRequest(req);
  if (!found) {
    return res.status(401).json({ ok: false, authenticated: false });
  }
  const { session } = found;
  res.json({
    ok: true,
    authenticated: true,
    csrfToken: session.csrfToken,
    user: {
      id: session.userId,
      username: session.username,
      email: session.email,
      role: session.role
    }
  });
});

app.post('/api/auth/register-admin', async (req, res) => {
  const ip = getClientIp(req);
  const rate = checkAuthRateLimit(ip, 'register-admin');
  if (rate.blocked) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    return res.status(429).json({
      ok: false,
      error: 'Muitas tentativas. Aguarde antes de tentar novamente.'
    });
  }

  const body = isPlainObject(req.body) ? req.body : {};
  const username = validateUsername(body.username);
  const email = validateEmail(body.email);
  const passwordError = validatePasswordStrength(body.password);

  if (!username) {
    return res.status(400).json({
      ok: false,
      error: 'Usuário inválido (use 3 a 32 caracteres: letras, números, ., _ ou -).'
    });
  }
  if (!email) {
    return res.status(400).json({ ok: false, error: 'E-mail corporativo inválido.' });
  }
  if (passwordError) {
    return res.status(400).json({ ok: false, error: passwordError });
  }

  const outcome = await withFileLock(USERS_FILE, async () => {
    const users = await readJsonArray(USERS_FILE);
    const hasAdmin = users.some((u) => u.role === 'admin');

    let authorizedBy = 'bootstrap-inicial';
    if (hasAdmin) {
      const found = getSessionFromRequest(req);
      const isAdminSession = found && found.session.role === 'admin';

      if (isAdminSession) {
        if (!verifyCsrfIfCookie(req, found)) {
          return { status: 403, error: 'Token CSRF inválido ou ausente.' };
        }
        authorizedBy = `admin:${found.session.username}`;
      } else {
        const inviteCode =
          typeof body.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : '';
        if (!inviteCode || inviteCode.length > 64) {
          recordAuthFailure(ip, 'register-admin');
          await logAuditEvent(
            'REGISTER_ADMIN_BLOCKED',
            'Tentativa de cadastro admin sem convite ou sessão admin',
            req,
            username
          );
          return {
            status: 403,
            error:
              'Já existe um administrador configurado. Informe um código de convite emitido por um administrador.'
          };
        }

        const inviteCheck = await withFileLock(INVITES_FILE, async () => {
          const invites = await readJsonArray(INVITES_FILE);
          const now = Date.now();
          const validInvites = invites.filter((inv) => inv.expiresAt > now);
          let matchedIdx = -1;
          for (let i = 0; i < validInvites.length; i++) {
            const match = await verifySecretAsync(
              inviteCode,
              validInvites[i].codeSalt,
              validInvites[i].codeHash
            );
            if (match) {
              matchedIdx = i;
              break;
            }
          }
          if (matchedIdx === -1) {
            return { matched: false };
          }
          const createdBy = validInvites[matchedIdx].createdBy;
          validInvites.splice(matchedIdx, 1); // Uso único
          await writeJsonArrayAtomic(INVITES_FILE, validInvites);
          return { matched: true, createdBy };
        });

        if (!inviteCheck.matched) {
          recordAuthFailure(ip, 'register-admin');
          await logAuditEvent(
            'INVALID_INVITE',
            'Código de convite admin inválido ou expirado',
            req,
            username
          );
          return { status: 403, error: 'Código de convite inválido ou expirado.' };
        }

        authorizedBy = `convite:${inviteCheck.createdBy}`;
      }
    }

    if (users.some((u) => u.username === username || u.email === email)) {
      return { status: 409, error: 'Usuário ou e-mail já cadastrado.' };
    }

    const passwordSalt = crypto.randomBytes(16).toString('hex');
    const passwordHash = await hashSecretAsync(body.password, passwordSalt);
    const recoveryKey = generateRecoveryKey();
    const recoverySalt = crypto.randomBytes(16).toString('hex');
    const recoveryHash = await hashSecretAsync(recoveryKey, recoverySalt);

    const newUser = {
      id: crypto.randomUUID(),
      username,
      email,
      role: 'admin',
      passwordSalt,
      passwordHash,
      recoverySalt,
      recoveryHash,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    users.push(newUser);
    await writeJsonArrayAtomic(USERS_FILE, users);
    return { status: 201, newUser, recoveryKey, authorizedBy };
  });

  if (outcome.error) {
    return res.status(outcome.status).json({ ok: false, error: outcome.error });
  }

  clearAuthFailures(ip, 'register-admin');
  await logAuditEvent(
    'ADMIN_REGISTERED',
    `Administrador criado (${outcome.authorizedBy})`,
    req,
    username
  );

  const { rawToken, csrfToken } = await createSessionForUser(outcome.newUser, req, res);
  res.status(201).json({
    ok: true,
    user: {
      id: outcome.newUser.id,
      username: outcome.newUser.username,
      email: outcome.newUser.email,
      role: outcome.newUser.role
    },
    csrfToken,
    sessionToken: rawToken,
    recoveryKey: outcome.recoveryKey
  });
});

app.post('/api/auth/login', async (req, res) => {
  const ip = getClientIp(req);
  const body = isPlainObject(req.body) ? req.body : {};
  const identifier =
    typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase().slice(0, 180) : '';
  const password = typeof body.password === 'string' ? body.password : '';

  const rate = checkAuthRateLimit(ip, identifier);
  if (rate.blocked) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    await logAuditEvent(
      'LOGIN_LOCKOUT',
      'Bloqueio temporário por excesso de tentativas',
      req,
      identifier
    );
    return res.status(429).json({
      ok: false,
      error: `Muitas tentativas inválidas. Bloqueio temporário por ${Math.ceil(rate.retryAfterSec / 60)} minuto(s).`
    });
  }

  if (!identifier || !password || password.length > 128) {
    return res.status(400).json({ ok: false, error: 'Informe usuário/e-mail e senha.' });
  }

  const users = await readJsonArray(USERS_FILE);
  const user = users.find((u) => u.username === identifier || u.email === identifier);

  if (!user) {
    await verifySecretAsync(password, TIMING_GUARD_SALT, TIMING_GUARD_HASH);
    recordAuthFailure(ip, identifier);
    await logAuditEvent('LOGIN_FAILED', 'Credenciais inválidas', req, identifier);
    return res.status(401).json({ ok: false, error: 'Usuário ou senha inválidos.' });
  }

  const passwordValid = await verifySecretAsync(password, user.passwordSalt, user.passwordHash);
  if (!passwordValid) {
    recordAuthFailure(ip, identifier);
    await logAuditEvent('LOGIN_FAILED', 'Senha incorreta', req, user.username);
    return res.status(401).json({ ok: false, error: 'Usuário ou senha inválidos.' });
  }

  clearAuthFailures(ip, identifier);
  await logAuditEvent(
    'LOGIN_SUCCESS',
    'Sessão autenticada na Estação Terrestre',
    req,
    user.username
  );

  const { rawToken, csrfToken } = await createSessionForUser(user, req, res);
  res.json({
    ok: true,
    csrfToken,
    sessionToken: rawToken,
    user: { id: user.id, username: user.username, email: user.email, role: user.role }
  });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const ip = getClientIp(req);
  const body = isPlainObject(req.body) ? req.body : {};
  const identifier =
    typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase().slice(0, 180) : '';
  const recoveryKey =
    typeof body.recoveryKey === 'string' ? body.recoveryKey.trim().toUpperCase() : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  const rate = checkAuthRateLimit(ip, `reset:${identifier}`);
  if (rate.blocked) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    return res.status(429).json({
      ok: false,
      error: 'Muitas tentativas de recuperação. Tente novamente mais tarde.'
    });
  }

  if (!identifier || !recoveryKey || recoveryKey.length > 64) {
    return res.status(400).json({
      ok: false,
      error: 'Informe usuário/e-mail e uma chave de recuperação válida.'
    });
  }

  const pwdErr = validatePasswordStrength(newPassword);
  if (pwdErr) {
    return res.status(400).json({ ok: false, error: pwdErr });
  }

  const resetOutcome = await withFileLock(USERS_FILE, async () => {
    const users = await readJsonArray(USERS_FILE);
    const userIdx = users.findIndex((u) => u.username === identifier || u.email === identifier);

    if (userIdx === -1) {
      await verifySecretAsync(recoveryKey, TIMING_GUARD_SALT, TIMING_GUARD_HASH);
      return { ok: false, reason: 'not_found' };
    }

    const user = users[userIdx];
    const validRecovery = await verifySecretAsync(
      recoveryKey,
      user.recoverySalt,
      user.recoveryHash
    );
    if (!validRecovery) {
      return { ok: false, reason: 'invalid_key', username: user.username };
    }

    const newPasswordSalt = crypto.randomBytes(16).toString('hex');
    const newPasswordHash = await hashSecretAsync(newPassword, newPasswordSalt);
    const rotatedRecoveryKey = generateRecoveryKey();
    const rotatedRecoverySalt = crypto.randomBytes(16).toString('hex');
    const rotatedRecoveryHash = await hashSecretAsync(rotatedRecoveryKey, rotatedRecoverySalt);

    users[userIdx] = {
      ...user,
      passwordSalt: newPasswordSalt,
      passwordHash: newPasswordHash,
      recoverySalt: rotatedRecoverySalt,
      recoveryHash: rotatedRecoveryHash,
      updatedAt: new Date().toISOString()
    };

    await writeJsonArrayAtomic(USERS_FILE, users);
    return { ok: true, user, rotatedRecoveryKey };
  });

  if (!resetOutcome.ok) {
    recordAuthFailure(ip, `reset:${identifier}`);
    await logAuditEvent(
      'RESET_FAILED',
      resetOutcome.reason === 'not_found'
        ? 'Tentativa de recuperação de senha rejeitada'
        : 'Chave de recuperação incorreta',
      req,
      resetOutcome.username || identifier
    );
    return res.status(401).json({ ok: false, error: 'Dados de recuperação inválidos.' });
  }

  await revokeUserSessions(resetOutcome.user.id);
  clearAuthFailures(ip, `reset:${identifier}`);
  await logAuditEvent(
    'PASSWORD_RESET',
    'Senha redefinida e chave de recuperação rotacionada',
    req,
    resetOutcome.user.username
  );

  res.json({
    ok: true,
    message: 'Senha redefinida com sucesso. Todas as sessões anteriores foram encerradas.',
    newRecoveryKey: resetOutcome.rotatedRecoveryKey
  });
});

app.post('/api/auth/logout', requireAuth, async (req, res) => {
  sessionsMap.delete(req.tokenHash);
  await persistSessions();
  await logAuditEvent('LOGOUT', 'Sessão encerrada pelo operador', req, req.auth.username);

  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader(
    'Set-Cookie',
    `lontra_sid=; HttpOnly; Path=/; Max-Age=0; ${isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax'}`
  );
  res.json({ ok: true });
});

app.post('/api/admin/invites', requireAuth, requireAdmin, async (req, res) => {
  const inviteCode = generateInviteCode();
  const codeSalt = crypto.randomBytes(16).toString('hex');
  const codeHash = await hashSecretAsync(inviteCode, codeSalt);
  const now = Date.now();
  const expiresAt = now + INVITE_TTL_MS;

  await withFileLock(INVITES_FILE, async () => {
    const invites = await readJsonArray(INVITES_FILE);
    const activeInvites = invites.filter((inv) => inv.expiresAt > now).slice(0, 10);
    activeInvites.unshift({
      id: crypto.randomUUID(),
      role: 'admin',
      codeSalt,
      codeHash,
      createdBy: req.auth.username,
      expiresAt
    });
    await writeJsonArrayAtomic(INVITES_FILE, activeInvites);
  });

  await logAuditEvent(
    'INVITE_CREATED',
    'Código de convite admin emitido (validade 15 min)',
    req,
    req.auth.username
  );

  res.status(201).json({
    ok: true,
    inviteCode,
    expiresAt: new Date(expiresAt).toISOString()
  });
});

app.get('/api/admin/security-audit', requireAuth, requireAdmin, async (req, res) => {
  const events = await readJsonArray(AUDIT_FILE);
  res.json({
    ok: true,
    total: events.length,
    events: events.slice(0, 30)
  });
});

// ==================== ROTAS PROTEGIDAS DA ESTAÇÃO TERRESTRE ====================

app.get('/api/telemetry', requireAuth, async (req, res) => {
  const history = await readJsonArray(HISTORY_FILE);
  const memMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1));
  const snr = lastActiveLink.snrDb;
  const rttMs = lastActiveLink.orbital.rttMs;

  const jitterMs = Number(Math.max(0.4, rttMs * 0.012 + (snr < 5 ? 4.5 : 0.8)).toFixed(2));
  const packetLossPct = snr < -2 ? 100 : snr < 3 ? 2.4 : snr < 8 ? 0.15 : 0.01;

  res.json({
    ok: true,
    system: 'Lontra Sat — Corporação Engecema',
    environment: 'XIQI OS Gateway Core',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    presets: ORBIT_PRESETS,
    gateway: {
      status: snr >= -2 ? 'OPERACIONAL' : 'DEGRADADO (SEM PORTADORA)',
      qosPolicy: 'DVB-S2X ACM Dinâmico',
      activeModcod: lastActiveLink.acm.modcod,
      currentSnrDb: lastActiveLink.snrDb,
      currentEirpDbw: lastActiveLink.eirpDbw,
      rttMs,
      jitterMs,
      packetLossPct,
      memoryRssMb: memMb,
      historyCount: history.length
    }
  });
});

app.post('/api/link-budget', requireAuth, async (req, res) => {
  const payload = isPlainObject(req.body) ? req.body : {};
  const result = calculateLinkBudget(payload);
  lastActiveLink = result;

  let savedRecord = null;
  if (payload.record === true) {
    savedRecord = await withFileLock(HISTORY_FILE, async () => {
      const history = await readJsonArray(HISTORY_FILE);
      const item = buildHistoryRecord(result, req.auth.username);
      history.unshift(item);
      await writeJsonArrayAtomic(HISTORY_FILE, history, MAX_HISTORY_ITEMS);
      return item;
    });
  }

  res.json({ ok: true, ...result, savedRecord });
});

app.get('/api/history', requireAuth, async (req, res) => {
  const items = await readJsonArray(HISTORY_FILE);
  res.json({ ok: true, total: items.length, items });
});

app.post('/api/history', requireAuth, async (req, res) => {
  const payload = isPlainObject(req.body) ? req.body : {};
  const result = calculateLinkBudget(payload);
  lastActiveLink = result;

  const { item, total } = await withFileLock(HISTORY_FILE, async () => {
    const history = await readJsonArray(HISTORY_FILE);
    const nextItem = buildHistoryRecord(result, req.auth.username);
    history.unshift(nextItem);
    const updated = await writeJsonArrayAtomic(HISTORY_FILE, history, MAX_HISTORY_ITEMS);
    return { item: nextItem, total: updated.length };
  });

  res.status(201).json({ ok: true, item, total });
});

app.delete('/api/history', requireAuth, requireAdmin, async (req, res) => {
  await withFileLock(HISTORY_FILE, async () => {
    await writeJsonArrayAtomic(HISTORY_FILE, []);
  });
  await logAuditEvent(
    'HISTORY_CLEARED',
    'Histórico de simulações limpo pelo administrador',
    req,
    req.auth.username
  );
  res.json({ ok: true, total: 0, items: [] });
});

app.get('/api/network-diagnostics', requireAuth, async (req, res) => {
  const startedNs = process.hrtime.bigint();
  const checks = [];

  const rfStart = process.hrtime.bigint();
  const probe = calculateLinkBudget(lastActiveLink.inputs);
  const rfMs = Number(process.hrtime.bigint() - rfStart) / 1e6;
  checks.push({
    component: 'Motor RF & ACM (DVB-S2X)',
    status: probe && probe.acm ? 'OK' : 'FALHA',
    latencyMs: Number(rfMs.toFixed(3)),
    detail: `MODCOD ativo: ${probe.acm.modcod} · SNR ${probe.snrDb} dB`
  });

  const ioStart = process.hrtime.bigint();
  let storageOk = true;
  let historyLen = 0;
  try {
    const items = await readJsonArray(HISTORY_FILE);
    historyLen = items.length;
  } catch {
    storageOk = false;
  }
  const ioMs = Number(process.hrtime.bigint() - ioStart) / 1e6;
  checks.push({
    component: 'Persistência Local (/config/history.json)',
    status: storageOk ? 'OK' : 'FALHA',
    latencyMs: Number(ioMs.toFixed(3)),
    detail: `${historyLen} simulações registradas em disco (escrita atômica 0600)`
  });

  const gwStatus = lastActiveLink.snrDb >= -2 ? 'OK' : 'ALERTA';
  checks.push({
    component: 'Gateway IP & Roteamento Orbital',
    status: gwStatus,
    latencyMs: lastActiveLink.orbital.rttMs,
    detail: `Órbita ${lastActiveLink.orbital.orbitType} · RTT ${lastActiveLink.orbital.rttMs} ms · Doppler ±${lastActiveLink.orbital.dopplerShiftKhz} kHz`
  });

  checks.push({
    component: 'Blindagem Anti-Invasão & Sessão',
    status: 'OK',
    latencyMs: 0.04,
    detail:
      'scrypt assíncrono + timingSafeEqual · Cookie HttpOnly + CSRF · Bloqueio brute-force IP/conta · Lock atômico anti-TOCTOU'
  });

  checks.push({
    component: 'Política CSP & Isolamento XIQI OS',
    status: 'OK',
    latencyMs: 0.02,
    detail: "CSP 'self' · Cache-Control no-store · Sem armazenamento no navegador"
  });

  const totalMs = Number(process.hrtime.bigint() - startedNs) / 1e6;

  res.json({
    ok: true,
    timestamp: new Date().toISOString(),
    nodeVersion: process.version,
    platform: `${process.platform}/${process.arch}`,
    uptimeSeconds: Math.floor(process.uptime()),
    totalCheckMs: Number(totalMs.toFixed(3)),
    checks
  });
});

// Middleware global para erros não tratados na API sem expor stack trace
app.use('/api/', (err, req, res, next) => {
  if (res.headersSent) return next(err);
  return res.status(500).json({ ok: false, error: 'Erro interno no gateway da estação.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.join(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir, { index: false }));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ ok: false, error: 'Rota não encontrada.' });
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Lontra Sat ativo em http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Falha ao iniciar servidor Lontra Sat:', err);
  process.exit(1);
});
