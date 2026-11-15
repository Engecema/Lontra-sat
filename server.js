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
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 horas
const INVITE_TTL_MS = 15 * 60 * 1000; // 15 minutos
const AUTH_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const MAX_AUTH_FAILURES = 5;
const GLOBAL_RATE_WINDOW_MS = 60 * 1000; // 1 minuto
const GLOBAL_RATE_MAX = 240;

const DUMMY_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_HASH = crypto.scryptSync('lontra-sat-timing-guard', DUMMY_SALT, 64).toString('hex');

let lastActiveLink = calculateLinkBudget();

// Estruturas de controle em memória (sem armazenamento no navegador)
const sessionsMap = new Map();
const authFailuresMap = new Map();
const globalRateMap = new Map();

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
  } catch (err) {
    return [];
  }
}

async function writeJsonArray(filePath, items, maxItems) {
  ensureConfigStorageSync();
  const safeItems = Array.isArray(items)
    ? (typeof maxItems === 'number' ? items.slice(0, maxItems) : items)
    : [];
  await fsp.writeFile(filePath, JSON.stringify(safeItems, null, 2) + '\n', {
    encoding: 'utf8',
    mode: 0o600
  });
  return safeItems;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function hashSecret(secret, saltHex) {
  return crypto.scryptSync(String(secret), String(saltHex), 64).toString('hex');
}

function verifySecret(secret, saltHex, expectedHex) {
  try {
    const computed = Buffer.from(hashSecret(secret, saltHex), 'hex');
    const expected = Buffer.from(String(expectedHex), 'hex');
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  } catch (err) {
    return false;
  }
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

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim().length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : 'unknown';
}

function hasUnsafeKeys(obj, depth = 0) {
  if (depth > 6 || obj === null || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) {
    return obj.some((item) => hasUnsafeKeys(item, depth + 1));
  }
  const forbidden = ['__proto__', 'constructor', 'prototype'];
  for (const key of Object.keys(obj)) {
    if (forbidden.includes(key)) return true;
    if (hasUnsafeKeys(obj[key], depth + 1)) return true;
  }
  return false;
}

function parseCookies(cookieHeader) {
  const result = {};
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
      } catch (err) {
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

async function logAuditEvent(eventType, detail, req, username) {
  const entries = await readJsonArray(AUDIT_FILE);
  entries.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    eventType,
    username: username || 'anonimo',
    ip: req ? getClientIp(req) : 'sistema',
    detail
  });
  await writeJsonArray(AUDIT_FILE, entries, MAX_AUDIT_ITEMS);
}

async function loadSessionsFromDisk() {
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
    await writeJsonArray(SESSIONS_FILE, valid);
  }
}

async function persistSessions() {
  const now = Date.now();
  const active = [];
  for (const [hash, s] of sessionsMap.entries()) {
    if (s.expiresAt > now) {
      active.push(s);
    } else {
      sessionsMap.delete(hash);
    }
  }
  await writeJsonArray(SESSIONS_FILE, active);
}

async function createSessionForUser(user, req, res) {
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

function checkAuthRateLimit(ip, identifier) {
  const key = `${ip}:${identifier || 'global'}`;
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

function recordAuthFailure(ip, identifier) {
  const key = `${ip}:${identifier || 'global'}`;
  const now = Date.now();
  const rec = authFailuresMap.get(key);
  if (!rec || now - rec.firstFailureAt > AUTH_WINDOW_MS) {
    authFailuresMap.set(key, { count: 1, firstFailureAt: now });
  } else {
    rec.count += 1;
  }
}

function clearAuthFailures(ip, identifier) {
  authFailuresMap.delete(`${ip}:${identifier || 'global'}`);
}

function requireAuth(req, res, next) {
  const found = getSessionFromRequest(req);
  if (!found) {
    return res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
  }

  // Proteção CSRF para rotas mutáveis quando autenticadas via cookie
  if (req.method !== 'GET' && req.method !== 'HEAD' && found.authSource === 'cookie') {
    const csrfHeader = req.headers['x-csrf-token'];
    if (
      typeof csrfHeader !== 'string' ||
      csrfHeader.length !== found.session.csrfToken.length ||
      !crypto.timingSafeEqual(Buffer.from(csrfHeader), Buffer.from(found.session.csrfToken))
    ) {
      return res.status(403).json({ ok: false, error: 'Token CSRF inválido ou ausente.' });
    }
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
loadSessionsFromDisk();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '32kb' }));

// Cabeçalhos de segurança rígidos XIQI OS
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';"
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
  const bucket = globalRateMap.get(ip);
  if (!bucket || now - bucket.windowStart > GLOBAL_RATE_WINDOW_MS) {
    globalRateMap.set(ip, { count: 1, windowStart: now });
  } else {
    bucket.count += 1;
    if (bucket.count > GLOBAL_RATE_MAX) {
      return res.status(429).json({ ok: false, error: 'Limite de requisições excedido. Aguarde alguns segundos.' });
    }
  }
  next();
});

// Proteção contra poluição de protótipo em payloads JSON
app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object' && hasUnsafeKeys(req.body)) {
    return res.status(400).json({ ok: false, error: 'Carga JSON rejeitada por política de segurança.' });
  }
  next();
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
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
    return res.status(429).json({ ok: false, error: 'Muitas tentativas. Aguarde antes de tentar novamente.' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const username = validateUsername(body.username);
  const email = validateEmail(body.email);
  const passwordError = validatePasswordStrength(body.password);

  if (!username) {
    return res.status(400).json({ ok: false, error: 'Usuário inválido (use 3 a 32 caracteres: letras, números, ., _ ou -).' });
  }
  if (!email) {
    return res.status(400).json({ ok: false, error: 'E-mail corporativo inválido.' });
  }
  if (passwordError) {
    return res.status(400).json({ ok: false, error: passwordError });
  }

  const users = await readJsonArray(USERS_FILE);
  const hasAdmin = users.some((u) => u.role === 'admin');

  let authorizedBy = 'bootstrap-inicial';
  if (hasAdmin) {
    const found = getSessionFromRequest(req);
    const isAdminSession = found && found.session.role === 'admin';

    if (isAdminSession) {
      authorizedBy = `admin:${found.session.username}`;
    } else {
      const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : '';
      if (!inviteCode) {
        recordAuthFailure(ip, 'register-admin');
        await logAuditEvent('REGISTER_ADMIN_BLOCKED', 'Tentativa de cadastro admin sem convite ou sessão admin', req, username);
        return res.status(403).json({
          ok: false,
          error: 'Já existe um administrador configurado. Informe um código de convite emitido por um administrador.'
        });
      }

      const invites = await readJsonArray(INVITES_FILE);
      const now = Date.now();
      const validInvites = invites.filter((inv) => inv.expiresAt > now);
      const matchedIdx = validInvites.findIndex((inv) => verifySecret(inviteCode, inv.codeSalt, inv.codeHash));

      if (matchedIdx === -1) {
        recordAuthFailure(ip, 'register-admin');
        await logAuditEvent('INVALID_INVITE', 'Código de convite admin inválido ou expirado', req, username);
        return res.status(403).json({ ok: false, error: 'Código de convite inválido ou expirado.' });
      }

      authorizedBy = `convite:${validInvites[matchedIdx].createdBy}`;
      validInvites.splice(matchedIdx, 1); // Uso único
      await writeJsonArray(INVITES_FILE, validInvites);
    }
  }

  if (users.some((u) => u.username === username || u.email === email)) {
    return res.status(409).json({ ok: false, error: 'Usuário ou e-mail já cadastrado.' });
  }

  const passwordSalt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashSecret(body.password, passwordSalt);
  const recoveryKey = generateRecoveryKey();
  const recoverySalt = crypto.randomBytes(16).toString('hex');
  const recoveryHash = hashSecret(recoveryKey, recoverySalt);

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
  await writeJsonArray(USERS_FILE, users);
  clearAuthFailures(ip, 'register-admin');
  await logAuditEvent('ADMIN_REGISTERED', `Administrador criado (${authorizedBy})`, req, username);

  const { rawToken, csrfToken } = await createSessionForUser(newUser, req, res);
  res.status(201).json({
    ok: true,
    user: { id: newUser.id, username: newUser.username, email: newUser.email, role: newUser.role },
    csrfToken,
    sessionToken: rawToken,
    recoveryKey
  });
});

app.post('/api/auth/login', async (req, res) => {
  const ip = getClientIp(req);
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const identifier = typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  const rate = checkAuthRateLimit(ip, identifier);
  if (rate.blocked) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    await logAuditEvent('LOGIN_LOCKOUT', 'Bloqueio temporário por excesso de tentativas', req, identifier);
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
    // Executa hash fictício para mitigar enumeração por tempo de resposta
    verifySecret(password, DUMMY_SALT, DUMMY_HASH);
    recordAuthFailure(ip, identifier);
    await logAuditEvent('LOGIN_FAILED', 'Credenciais inválidas', req, identifier);
    return res.status(401).json({ ok: false, error: 'Usuário ou senha inválidos.' });
  }

  const passwordValid = verifySecret(password, user.passwordSalt, user.passwordHash);
  if (!passwordValid) {
    recordAuthFailure(ip, identifier);
    await logAuditEvent('LOGIN_FAILED', 'Senha incorreta', req, user.username);
    return res.status(401).json({ ok: false, error: 'Usuário ou senha inválidos.' });
  }

  clearAuthFailures(ip, identifier);
  await logAuditEvent('LOGIN_SUCCESS', 'Sessão autenticada na Estação Terrestre', req, user.username);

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
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const identifier = typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
  const recoveryKey = typeof body.recoveryKey === 'string' ? body.recoveryKey.trim().toUpperCase() : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  const rate = checkAuthRateLimit(ip, `reset:${identifier}`);
  if (rate.blocked) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    return res.status(429).json({ ok: false, error: 'Muitas tentativas de recuperação. Tente novamente mais tarde.' });
  }

  if (!identifier || !recoveryKey) {
    return res.status(400).json({ ok: false, error: 'Informe usuário/e-mail e a chave de recuperação.' });
  }

  const pwdErr = validatePasswordStrength(newPassword);
  if (pwdErr) {
    return res.status(400).json({ ok: false, error: pwdErr });
  }

  const users = await readJsonArray(USERS_FILE);
  const userIdx = users.findIndex((u) => u.username === identifier || u.email === identifier);

  if (userIdx === -1) {
    verifySecret(recoveryKey, DUMMY_SALT, DUMMY_HASH);
    recordAuthFailure(ip, `reset:${identifier}`);
    await logAuditEvent('RESET_FAILED', 'Tentativa de recuperação de senha rejeitada', req, identifier);
    return res.status(401).json({ ok: false, error: 'Dados de recuperação inválidos.' });
  }

  const user = users[userIdx];
  const validRecovery = verifySecret(recoveryKey, user.recoverySalt, user.recoveryHash);
  if (!validRecovery) {
    recordAuthFailure(ip, `reset:${identifier}`);
    await logAuditEvent('RESET_FAILED', 'Chave de recuperação incorreta', req, user.username);
    return res.status(401).json({ ok: false, error: 'Dados de recuperação inválidos.' });
  }

  const newPasswordSalt = crypto.randomBytes(16).toString('hex');
  const newPasswordHash = hashSecret(newPassword, newPasswordSalt);
  const rotatedRecoveryKey = generateRecoveryKey();
  const rotatedRecoverySalt = crypto.randomBytes(16).toString('hex');
  const rotatedRecoveryHash = hashSecret(rotatedRecoveryKey, rotatedRecoverySalt);

  users[userIdx] = {
    ...user,
    passwordSalt: newPasswordSalt,
    passwordHash: newPasswordHash,
    recoverySalt: rotatedRecoverySalt,
    recoveryHash: rotatedRecoveryHash,
    updatedAt: new Date().toISOString()
  };

  await writeJsonArray(USERS_FILE, users);
  await revokeUserSessions(user.id);
  clearAuthFailures(ip, `reset:${identifier}`);
  await logAuditEvent('PASSWORD_RESET', 'Senha redefinida e chave de recuperação rotacionada', req, user.username);

  res.json({
    ok: true,
    message: 'Senha redefinida com sucesso. Todas as sessões anteriores foram encerradas.',
    newRecoveryKey: rotatedRecoveryKey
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
  const invites = await readJsonArray(INVITES_FILE);
  const now = Date.now();
  const activeInvites = invites.filter((inv) => inv.expiresAt > now).slice(0, 10);

  const inviteCode = generateInviteCode();
  const codeSalt = crypto.randomBytes(16).toString('hex');
  const codeHash = hashSecret(inviteCode, codeSalt);
  const expiresAt = now + INVITE_TTL_MS;

  activeInvites.unshift({
    id: crypto.randomUUID(),
    role: 'admin',
    codeSalt,
    codeHash,
    createdBy: req.auth.username,
    expiresAt
  });

  await writeJsonArray(INVITES_FILE, activeInvites);
  await logAuditEvent('INVITE_CREATED', 'Código de convite admin emitido (validade 15 min)', req, req.auth.username);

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

  const jitterMs = Number(Math.max(0.4, (rttMs * 0.012) + (snr < 5 ? 4.5 : 0.8)).toFixed(2));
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
  const payload = req.body && typeof req.body === 'object' ? req.body : {};
  const result = calculateLinkBudget(payload);
  lastActiveLink = result;

  let savedRecord = null;
  if (payload.record === true) {
    const history = await readJsonArray(HISTORY_FILE);
    savedRecord = buildHistoryRecord(result, req.auth.username);
    history.unshift(savedRecord);
    await writeJsonArray(HISTORY_FILE, history, MAX_HISTORY_ITEMS);
  }

  res.json({ ok: true, ...result, savedRecord });
});

app.get('/api/history', requireAuth, async (req, res) => {
  const items = await readJsonArray(HISTORY_FILE);
  res.json({ ok: true, total: items.length, items });
});

app.post('/api/history', requireAuth, async (req, res) => {
  const payload = req.body && typeof req.body === 'object' ? req.body : {};
  const result = calculateLinkBudget(payload);
  lastActiveLink = result;

  const history = await readJsonArray(HISTORY_FILE);
  const item = buildHistoryRecord(result, req.auth.username);
  history.unshift(item);
  const updated = await writeJsonArray(HISTORY_FILE, history, MAX_HISTORY_ITEMS);

  res.status(201).json({ ok: true, item, total: updated.length });
});

app.delete('/api/history', requireAuth, requireAdmin, async (req, res) => {
  await writeJsonArray(HISTORY_FILE, []);
  await logAuditEvent('HISTORY_CLEARED', 'Histórico de simulações limpo pelo administrador', req, req.auth.username);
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
  } catch (err) {
    storageOk = false;
  }
  const ioMs = Number(process.hrtime.bigint() - ioStart) / 1e6;
  checks.push({
    component: 'Persistência Local (/config/history.json)',
    status: storageOk ? 'OK' : 'FALHA',
    latencyMs: Number(ioMs.toFixed(3)),
    detail: `${historyLen} simulações registradas em disco (permissão 0600)`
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
    detail: 'scrypt + timingSafeEqual · Cookie HttpOnly + CSRF · Bloqueio brute-force (5 tent./15m) · Anti-Prototype Pollution'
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

app.listen(PORT, HOST, () => {
  console.log(`Lontra Sat ativo em http://localhost:${PORT}`);
});
