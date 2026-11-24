import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import net from 'net';
import { lookup as dnsLookup } from 'dns/promises';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const IMAGES_DIR = path.join(DATA_DIR, 'images');
const KEYS_FILE = path.join(DATA_DIR, 'keys.json');
const STATE_FILE = path.join(DATA_DIR, 'app_state.json');

function ensureDataDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(IMAGES_DIR)) {
    fs.mkdirSync(IMAGES_DIR, { recursive: true });
  }
}
ensureDataDirs();

const app = express();
app.set('trust proxy', 1);

const IMAGE_HEAVY_PATHS = new Set([
  '/api/generate-image',
  '/api/state',
]);

const heavyJsonParser = express.json({ limit: '25mb' });
const defaultJsonParser = express.json({ limit: '1mb' });

app.use((req, res, next) => {
  if (IMAGE_HEAVY_PATHS.has(req.path)) {
    return heavyJsonParser(req, res, next);
  }
  return defaultJsonParser(req, res, next);
});

// ============================================================================
// Sécurité : Rate Limiter en mémoire + Gate AUTH_TOKEN optionnel + Cookie HMAC
// ============================================================================
function createRateLimiter(options: { windowMs: number; max: number; message: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 5000) {
      for (const [k, v] of hits.entries()) {
        if (v.resetAt <= now) hits.delete(k);
      }
    }

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const current = hits.get(ip);
    if (!current || current.resetAt <= now) {
      hits.set(ip, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    current.count += 1;
    if (current.count > options.max) {
      return res.status(429).json({ error: options.message });
    }
    return next();
  };
}

const generalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 300,
  message: 'Trop de requêtes sur l’API. Veuillez patienter un instant.',
});

const sensitiveApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Limite de requêtes atteinte pour cette opération. Réessayez dans quelques secondes.',
});

const authLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Trop de tentatives de connexion. Réessayez dans quelques minutes.',
});

const AUTH_TOKEN = (process.env.AUTH_TOKEN || '').trim();
const SESSION_COOKIE_NAME = 'storyai_session';
const SESSION_SECRET = crypto
  .createHash('sha256')
  .update(AUTH_TOKEN || 'storyai-no-auth-fallback')
  .digest();

function timingSafeMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function signSessionCookie(ttlMs = 30 * 24 * 60 * 60 * 1000): string {
  const exp = String(Date.now() + ttlMs);
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(exp).digest('hex');
  return `${exp}.${sig}`;
}

function verifySessionCookie(cookieHeader?: string): boolean {
  if (!AUTH_TOKEN) return true;
  const cookies = parseCookies(cookieHeader);
  const raw = cookies[SESSION_COOKIE_NAME];
  if (!raw) return false;
  const dotIdx = raw.indexOf('.');
  if (dotIdx === -1) return false;
  const expStr = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(expStr).digest('hex');
  return timingSafeMatch(sig, expectedSig);
}

function isRequestHttps(req: Request): boolean {
  return req.secure || String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';
}

app.use('/api', generalApiLimiter);

app.get('/api/auth/status', (req, res) => {
  return res.json({
    authRequired: Boolean(AUTH_TOKEN),
    authenticated: verifySessionCookie(req.headers.cookie),
  });
});

app.post('/api/auth/login', authLoginLimiter, (req, res) => {
  if (!AUTH_TOKEN) {
    return res.json({ ok: true, authRequired: false, authenticated: true });
  }
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token || !timingSafeMatch(token, AUTH_TOKEN)) {
    return res.status(401).json({ error: 'Jeton d’accès invalide.' });
  }
  const signed = signSessionCookie();
  const flags = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(signed)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=2592000',
  ];
  if (isRequestHttps(req)) flags.push('Secure');
  res.setHeader('Set-Cookie', flags.join('; '));
  return res.json({ ok: true, authenticated: true });
});

app.post('/api/auth/logout', (req, res) => {
  const flags = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
  ];
  if (isRequestHttps(req)) flags.push('Secure');
  res.setHeader('Set-Cookie', flags.join('; '));
  return res.json({ ok: true });
});

// Protection globale de toutes les routes /api/* (hors /api/auth/* et /api/config-status)
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/auth/') || req.path === '/config-status') {
    return next();
  }
  if (!verifySessionCookie(req.headers.cookie)) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  return next();
});

// ============================================================================
// Protection SSRF pour les téléchargements d'images externes
// ============================================================================
function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map((p) => Number(p));
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

function isBlockedIpv4(ip: string): boolean {
  const num = ipv4ToInt(ip);
  const ranges: [number, number][] = [
    [0x00000000, 0x00ffffff], // 0.0.0.0/8
    [0x0a000000, 0x0affffff], // 10.0.0.0/8
    [0x64400000, 0x647fffff], // 100.64.0.0/10
    [0x7f000000, 0x7fffffff], // 127.0.0.0/8
    [0xa9fe0000, 0xa9feffff], // 169.254.0.0/16
    [0xac100000, 0xac1fffff], // 172.16.0.0/12
    [0xc0000000, 0xc00000ff], // 192.0.0.0/24
    [0xc0a80000, 0xc0a8ffff], // 192.168.0.0/16
    [0xc6120000, 0xc613ffff], // 198.18.0.0/15
    [0xe0000000, 0xffffffff], // Multicast & Reserved
  ];
  return ranges.some(([min, max]) => num >= min && num <= max);
}

function isBlockedIpAddress(ip: string): boolean {
  const trimmed = ip.trim().toLowerCase();
  if (net.isIPv4(trimmed)) return isBlockedIpv4(trimmed);
  if (!net.isIPv6(trimmed)) return true;

  if (trimmed === '::1' || trimmed === '::') return true;
  if (trimmed.startsWith('::ffff:')) {
    const v4 = trimmed.slice(7);
    if (net.isIPv4(v4)) return isBlockedIpv4(v4);
  }
  if (trimmed.startsWith('fc') || trimmed.startsWith('fd')) return true; // fc00::/7
  if (trimmed.startsWith('fe8') || trimmed.startsWith('fe9') || trimmed.startsWith('fea') || trimmed.startsWith('feb')) {
    return true; // fe80::/10
  }
  if (trimmed.startsWith('ff')) return true; // Multicast
  return false;
}

async function validateExternalEndpointUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL externe invalide.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Seules les URL HTTPS externes sont autorisées.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new Error('Hôte interne interdit.');
  }
  if (net.isIP(host)) {
    if (isBlockedIpAddress(host)) throw new Error('Adresse IP privée ou réservée interdite.');
    return parsed;
  }
  const records = await dnsLookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Impossible de résoudre le nom d’hôte externe.');
  }
  for (const rec of records) {
    if (isBlockedIpAddress(rec.address)) {
      throw new Error('Résolution DNS vers une adresse IP interne bloquée.');
    }
  }
  return parsed;
}

// ============================================================================
// Coffre-fort serveur des clés API (data/keys.json) — Jamais en localStorage
// ============================================================================
interface StoredKeys {
  openrouterKey?: string;
  groqKey?: string;
  nanogptKey?: string;
  geminiKey?: string;
}

function getStoredKeys(): StoredKeys {
  try {
    if (!fs.existsSync(KEYS_FILE)) return {};
    const raw = fs.readFileSync(KEYS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function saveStoredKeys(keys: StoredKeys) {
  ensureDataDirs();
  const clean: StoredKeys = {};
  if (keys.openrouterKey?.trim()) clean.openrouterKey = keys.openrouterKey.trim();
  if (keys.groqKey?.trim()) clean.groqKey = keys.groqKey.trim();
  if (keys.nanogptKey?.trim()) clean.nanogptKey = keys.nanogptKey.trim();
  if (keys.geminiKey?.trim()) clean.geminiKey = keys.geminiKey.trim();

  const tmpFile = `${KEYS_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tmpFile, JSON.stringify(clean, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpFile, KEYS_FILE);
  try {
    fs.chmodSync(KEYS_FILE, 0o600);
  } catch {
    // Ignore on platforms where chmod is unsupported
  }
}

function getKeyStatus() {
  const keys = getStoredKeys();
  return {
    hasOpenrouterKey: Boolean(keys.openrouterKey?.trim()),
    hasGroqKey: Boolean(keys.groqKey?.trim()),
    hasNanogptKey: Boolean(keys.nanogptKey?.trim()),
    hasGeminiKey: Boolean(keys.geminiKey?.trim()),
  };
}

function resolveApiKey(
  provider: 'openrouter' | 'groq' | 'nanogpt' | 'gemini',
  explicitKey?: string
): string {
  if (typeof explicitKey === 'string' && explicitKey.trim()) {
    return explicitKey.trim();
  }
  const stored = getStoredKeys();
  switch (provider) {
    case 'openrouter':
      return (stored.openrouterKey || '').trim();
    case 'groq':
      return (stored.groqKey || '').trim();
    case 'nanogpt':
      return (stored.nanogptKey || '').trim();
    case 'gemini':
      return (stored.geminiKey || '').trim();
  }
}

function getGeminiClient(explicitKey?: string): GoogleGenAI {
  const key = resolveApiKey('gemini', explicitKey);
  if (!key) {
    throw new Error('Aucune clé API Gemini configurée. Veuillez la saisir dans Clés & Réglages.');
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/config-status', (req, res) => {
  const authRequired = Boolean(AUTH_TOKEN);
  const authenticated = verifySessionCookie(req.headers.cookie);
  if (authRequired && !authenticated) {
    return res.json({ ok: true, authRequired: true, authenticated: false });
  }
  const status = getKeyStatus();
  const hasAnyKey =
    status.hasOpenrouterKey ||
    status.hasGroqKey ||
    status.hasNanogptKey ||
    status.hasGeminiKey;
  return res.json({
    ok: true,
    authRequired,
    authenticated: true,
    hasAnyKey,
    ...status,
  });
});

app.get('/api/keys', (_req, res) => {
  return res.json(getKeyStatus());
});

app.post('/api/keys', sensitiveApiLimiter, (req, res) => {
  try {
    const body = req.body || {};
    const current = getStoredKeys();
    const next: StoredKeys = { ...current };

    if (typeof body.openrouterKey === 'string' && body.openrouterKey.trim()) {
      next.openrouterKey = body.openrouterKey.trim();
    }
    if (typeof body.groqKey === 'string' && body.groqKey.trim()) {
      next.groqKey = body.groqKey.trim();
    }
    if (typeof body.nanogptKey === 'string' && body.nanogptKey.trim()) {
      next.nanogptKey = body.nanogptKey.trim();
    }
    if (typeof body.geminiKey === 'string' && body.geminiKey.trim()) {
      next.geminiKey = body.geminiKey.trim();
    }

    saveStoredKeys(next);
    return res.json({ ok: true, ...getKeyStatus() });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Impossible d’enregistrer les clés.' });
  }
});

app.delete('/api/keys/:provider', (req, res) => {
  try {
    const { provider } = req.params;
    const current = getStoredKeys();
    const next: StoredKeys = { ...current };

    if (provider === 'all') {
      saveStoredKeys({});
      return res.json({ ok: true, ...getKeyStatus() });
    }

    if (provider === 'openrouter') delete next.openrouterKey;
    else if (provider === 'groq') delete next.groqKey;
    else if (provider === 'nanogpt') delete next.nanogptKey;
    else if (provider === 'gemini') delete next.geminiKey;
    else return res.status(400).json({ error: 'Fournisseur inconnu.' });

    saveStoredKeys(next);
    return res.json({ ok: true, ...getKeyStatus() });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Impossible de supprimer la clé.' });
  }
});

// ============================================================================
// Stockage physique des images (data/images/) & état (data/app_state.json)
// ============================================================================
function saveBase64ToDisk(dataUrlOrB64: string, prefix = 'img'): string {
  ensureDataDirs();
  let mime = 'image/png';
  let b64 = dataUrlOrB64;

  const match = dataUrlOrB64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s);
  if (match) {
    mime = match[1].toLowerCase();
    b64 = match[2];
  }

  const ext = mime.includes('jpeg') || mime.includes('jpg')
    ? 'jpg'
    : mime.includes('webp')
    ? 'webp'
    : 'png';

  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'img';
  const filename = `${safePrefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const buffer = Buffer.from(b64, 'base64');
  fs.writeFileSync(path.join(IMAGES_DIR, filename), buffer);
  return `/api/images/${filename}`;
}

async function downloadRemoteImageToDisk(remoteUrl: string, prefix = 'img'): Promise<string> {
  const validatedUrl = await validateExternalEndpointUrl(remoteUrl);
  const response = await fetch(validatedUrl.toString(), { redirect: 'manual' });
  if (response.status >= 300 && response.status < 400) {
    const loc = response.headers.get('location');
    if (!loc) throw new Error('Redirection image invalide.');
    const nextUrl = new URL(loc, validatedUrl).toString();
    const revalidated = await validateExternalEndpointUrl(nextUrl);
    const followRes = await fetch(revalidated.toString(), { redirect: 'error' });
    if (!followRes.ok) throw new Error(`Échec téléchargement image (${followRes.status}).`);
    const ct = (followRes.headers.get('content-type') || 'image/png').split(';')[0].trim();
    const arrBuf = await followRes.arrayBuffer();
    if (arrBuf.byteLength > 20 * 1024 * 1024) throw new Error('Image distante trop volumineuse.');
    return saveBase64ToDisk(
      `data:${ct.startsWith('image/') ? ct : 'image/png'};base64,${Buffer.from(arrBuf).toString('base64')}`,
      prefix
    );
  }
  if (!response.ok) {
    throw new Error(`Échec téléchargement image (${response.status}).`);
  }
  const ct = (response.headers.get('content-type') || 'image/png').split(';')[0].trim();
  const arrBuf = await response.arrayBuffer();
  if (arrBuf.byteLength > 20 * 1024 * 1024) throw new Error('Image distante trop volumineuse.');
  return saveBase64ToDisk(
    `data:${ct.startsWith('image/') ? ct : 'image/png'};base64,${Buffer.from(arrBuf).toString('base64')}`,
    prefix
  );
}

function sanitizeStateSecrets(stateObj: any): any {
  if (!stateObj || typeof stateObj !== 'object') return stateObj;
  const copy: any = { ...stateObj };
  if (copy.settings && typeof copy.settings === 'object') {
    const {
      githubGistToken: _gt,
      githubGistId: _gi,
      githubAutoSync: _ga,
      lastCloudSyncAt: _gl,
      ...restSettings
    } = copy.settings;
    copy.settings = {
      ...restSettings,
      openrouterKey: '',
      groqKey: '',
      nanogptKey: '',
      geminiKey: '',
    };
  }
  if (Array.isArray(copy.groups)) {
    copy.groups = copy.groups.map((g: any) =>
      g && typeof g === 'object'
        ? {
            ...g,
            characterIds: Array.isArray(g.characterIds) ? g.characterIds.slice(0, 3) : [],
          }
        : g
    );
  }
  return copy;
}

function maybeSaveInlineUrl(url: any, prefix: string): any {
  if (typeof url === 'string' && url.startsWith('data:image/')) {
    try {
      return saveBase64ToDisk(url, prefix);
    } catch {
      return url;
    }
  }
  return url;
}

function cleanseStateBase64(stateObj: any): any {
  const clean = sanitizeStateSecrets(stateObj);
  if (!clean || typeof clean !== 'object') return clean;

  if (Array.isArray(clean.characters)) {
    clean.characters = clean.characters.map((c: any) =>
      c && typeof c === 'object' ? { ...c, avatarUrl: maybeSaveInlineUrl(c.avatarUrl, 'char') } : c
    );
  }
  if (Array.isArray(clean.personas)) {
    clean.personas = clean.personas.map((p: any) =>
      p && typeof p === 'object' ? { ...p, avatarUrl: maybeSaveInlineUrl(p.avatarUrl, 'persona') } : p
    );
  }
  if (Array.isArray(clean.groups)) {
    clean.groups = clean.groups.map((g: any) =>
      g && typeof g === 'object' ? { ...g, avatarUrl: maybeSaveInlineUrl(g.avatarUrl, 'group') } : g
    );
  }
  if (Array.isArray(clean.gallery)) {
    clean.gallery = clean.gallery.map((item: any) =>
      item && typeof item === 'object' ? { ...item, url: maybeSaveInlineUrl(item.url, 'scene') } : item
    );
  }
  if (Array.isArray(clean.chats)) {
    clean.chats = clean.chats.map((chat: any) => {
      if (!chat || typeof chat !== 'object') return chat;
      const nextSecretRooms =
        chat.secretRooms && typeof chat.secretRooms === 'object'
          ? Object.fromEntries(
              Object.entries(chat.secretRooms).map(([charId, room]: [string, any]) => {
                if (!room || typeof room !== 'object') return [charId, room];
                return [
                  charId,
                  {
                    ...room,
                    messages: Array.isArray(room.messages)
                      ? room.messages.map((m: any) =>
                          m && typeof m === 'object' && m.imageUrl
                            ? { ...m, imageUrl: maybeSaveInlineUrl(m.imageUrl, 'scene') }
                            : m
                        )
                      : [],
                  },
                ];
              })
            )
          : undefined;
      return {
        ...chat,
        messages: Array.isArray(chat.messages)
          ? chat.messages.map((m: any) =>
              m && typeof m === 'object' && m.imageUrl
                ? { ...m, imageUrl: maybeSaveInlineUrl(m.imageUrl, 'scene') }
                : m
            )
          : [],
        ...(nextSecretRooms ? { secretRooms: nextSecretRooms } : {}),
      };
    });
  }
  return clean;
}

app.use(
  '/api/images',
  express.static(IMAGES_DIR, {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  })
);

app.delete('/api/images/:filename', (req, res) => {
  try {
    const filename = path.basename(req.params.filename || '');
    if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return res.status(400).json({ error: 'Nom de fichier invalide.' });
    }
    const targetPath = path.join(IMAGES_DIR, filename);
    if (!targetPath.startsWith(IMAGES_DIR)) {
      return res.status(400).json({ error: 'Chemin interdit.' });
    }
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    return res.json({ ok: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Impossible de supprimer l’image.' });
  }
});

app.get('/api/state', (_req, res) => {
  try {
    if (!fs.existsSync(STATE_FILE)) {
      return res.json({ state: null });
    }
    const raw = fs.readFileSync(STATE_FILE, 'utf-8');
    const parsed = sanitizeStateSecrets(JSON.parse(raw));
    return res.json({ state: parsed });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erreur de lecture de l’état serveur.' });
  }
});

app.post('/api/state', (req, res) => {
  try {
    const payload = req.body?.state ?? req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ error: 'État invalide.' });
    }
    ensureDataDirs();
    const cleansed = cleanseStateBase64(payload);
    const tmpFile = `${STATE_FILE}.tmp.${process.pid}`;
    fs.writeFileSync(tmpFile, JSON.stringify(cleansed, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STATE_FILE);
    return res.json({ ok: true, state: cleansed });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Impossible de sauvegarder l’état serveur.' });
  }
});

app.post('/api/reset-state', (req, res) => {
  try {
    const mode = req.body?.mode === 'hard' ? 'hard' : 'soft';
    if (mode === 'hard') {
      if (fs.existsSync(STATE_FILE)) fs.unlinkSync(STATE_FILE);
      if (req.body?.clearKeys) {
        saveStoredKeys({});
      }
      if (fs.existsSync(IMAGES_DIR)) {
        for (const f of fs.readdirSync(IMAGES_DIR)) {
          try {
            fs.unlinkSync(path.join(IMAGES_DIR, f));
          } catch {
            // ignore
          }
        }
      }
    } else if (fs.existsSync(STATE_FILE)) {
      try {
        const current = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
        const next = {
          settings: sanitizeStateSecrets(current.settings || {}),
          personas: Array.isArray(current.personas) ? current.personas : undefined,
          globalThemeId: current.globalThemeId || 'studio',
        };
        fs.writeFileSync(STATE_FILE, JSON.stringify(next, null, 2), 'utf-8');
      } catch {
        fs.unlinkSync(STATE_FILE);
      }
    }
    return res.json({ ok: true, mode });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erreur lors de la réinitialisation serveur.' });
  }
});

// ============================================================================
// Appels LLM (OpenRouter, Groq, NanoGPT, Gemini) & résolution locale d'images
// ============================================================================
async function callTextModel(params: {
  provider: string;
  apiKey?: string;
  model?: string;
  messages: { role: string; content: string }[];
  systemInstruction?: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<string> {
  const { provider, apiKey, model, messages, systemInstruction, temperature, maxTokens } = params;

  if (provider === 'gemini') {
    const ai = getGeminiClient(apiKey);
    const geminiModel = model || 'gemini-4-hydrogen';
    const contents: any[] = [];
    let sysInst = systemInstruction || '';

    for (const m of messages) {
      if (m.role === 'system') {
        sysInst = (sysInst ? sysInst + '\n\n' : '') + m.content;
      } else if (m.role === 'user') {
        contents.push({ role: 'user', parts: [{ text: m.content }] });
      } else if (m.role === 'assistant') {
        contents.push({ role: 'model', parts: [{ text: m.content }] });
      }
    }

    if (contents.length === 0) {
      contents.push({ role: 'user', parts: [{ text: 'Commence.' }] });
    }

    const isGemini4 = geminiModel.startsWith('gemini-4');
    const config: any = {
      systemInstruction: sysInst || undefined,
    };
    if (!isGemini4 && temperature !== undefined) {
      config.temperature = temperature;
    }
    if (maxTokens && !isGemini4) {
      config.maxOutputTokens = maxTokens;
    }

    const response = await ai.models.generateContent({
      model: geminiModel,
      contents,
      config,
    });

    return response.text || '';
  }

  let endpoint = 'https://openrouter.ai/api/v1/chat/completions';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  let resolvedKey = '';
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://storyai.local';
    headers['X-Title'] = 'StoryAI Roleplay Studio';
    resolvedKey = resolveApiKey('openrouter', apiKey);
  } else if (provider === 'groq') {
    endpoint = 'https://api.groq.com/openai/v1/chat/completions';
    resolvedKey = resolveApiKey('groq', apiKey);
  } else if (provider === 'nanogpt') {
    endpoint = 'https://nano-gpt.com/api/v1/chat/completions';
    resolvedKey = resolveApiKey('nanogpt', apiKey);
  } else {
    throw new Error(`Fournisseur inconnu : ${provider}`);
  }

  if (!resolvedKey) {
    throw new Error(
      `La clé API pour ${provider} est manquante. Veuillez la configurer dans Clés & Réglages.`
    );
  }

  headers['Authorization'] = `Bearer ${resolvedKey}`;

  const systemParts: string[] = [];
  if (systemInstruction?.trim()) {
    systemParts.push(systemInstruction.trim());
  }
  const normalizedMessages: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of messages || []) {
    const content = typeof m?.content === 'string' ? m.content : String(m?.content || '');
    if (!content.trim()) continue;
    if (m.role === 'system') {
      systemParts.push(content);
      continue;
    }
    const role: 'user' | 'assistant' = m.role === 'assistant' ? 'assistant' : 'user';
    const prev = normalizedMessages[normalizedMessages.length - 1];
    if (prev && prev.role === role) {
      prev.content = `${prev.content}\n\n${content}`;
    } else {
      normalizedMessages.push({ role, content });
    }
  }

  if (
    normalizedMessages.length === 0 ||
    normalizedMessages[normalizedMessages.length - 1].role !== 'user'
  ) {
    normalizedMessages.push({
      role: 'user',
      content: 'Continue la scène naturellement en suivant les directives.',
    });
  }

  const formattedMessages: { role: string; content: string }[] = [];
  if (systemParts.length > 0) {
    formattedMessages.push({ role: 'system', content: systemParts.join('\n\n') });
  }
  formattedMessages.push(...normalizedMessages);

  const defaultModel =
    provider === 'groq'
      ? 'llama-3.3-70b-versatile'
      : provider === 'nanogpt'
      ? 'deepseek/deepseek-chat'
      : 'anthropic/claude-3.5-sonnet';

  const requestBody = JSON.stringify({
    model: model || defaultModel,
    messages: formattedMessages,
    temperature: temperature !== undefined ? temperature : 0.8,
    max_tokens: maxTokens || 1200,
  });

  let response: globalThis.Response | null = null;
  let errText = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: requestBody,
    });
    if (response.ok) break;
    errText = await response.text();
    const isTransient = response.status === 502 || response.status === 503 || response.status === 504;
    if (attempt === 0 && isTransient) {
      await new Promise((r) => setTimeout(r, 750));
      continue;
    }
    throw new Error(`Erreur API ${provider} (${response.status}) : ${errText}`);
  }

  if (!response || !response.ok) {
    throw new Error(`Erreur API ${provider} (${response?.status || 502}) : ${errText}`);
  }

  const data: any = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

function getMimeTypeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function resolveImageToInlineData(imageUrl: string): { data: string; mimeType: string } | null {
  if (!imageUrl || typeof imageUrl !== 'string') return null;

  if (imageUrl.startsWith('data:image/')) {
    const match = imageUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s);
    if (match) {
      return { mimeType: match[1], data: match[2] };
    }
  }

  if (imageUrl.startsWith('/api/images/')) {
    const safeName = path.basename(imageUrl.slice('/api/images/'.length).split('?')[0]);
    if (safeName && !safeName.includes('..')) {
      const filePath = path.join(IMAGES_DIR, safeName);
      if (filePath.startsWith(IMAGES_DIR) && fs.existsSync(filePath)) {
        const buffer = fs.readFileSync(filePath);
        return { mimeType: getMimeTypeFromFilename(safeName), data: buffer.toString('base64') };
      }
    }
  }

  if (imageUrl.startsWith('/src/assets/images/')) {
    const safeName = path.basename(imageUrl.split('?')[0]);
    const candidates = [
      path.join(__dirname, 'src', 'assets', 'images', safeName),
      path.join(__dirname, 'dist', 'src', 'assets', 'images', safeName),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        const buffer = fs.readFileSync(filePath);
        return { mimeType: getMimeTypeFromFilename(safeName), data: buffer.toString('base64') };
      }
    }
  }

  if (imageUrl.startsWith('/')) {
    const safeName = path.basename(imageUrl.split('?')[0]);
    const publicDir = path.join(__dirname, 'public');
    const candidate = path.join(publicDir, safeName);
    if (candidate.startsWith(publicDir) && fs.existsSync(candidate)) {
      const buffer = fs.readFileSync(candidate);
      return { mimeType: getMimeTypeFromFilename(safeName), data: buffer.toString('base64') };
    }
  }

  return null;
}

// Endpoint principal de complétion Chat
app.post('/api/chat', sensitiveApiLimiter, async (req, res) => {
  try {
    const { provider, apiKey, model, messages, systemInstruction, temperature, maxTokens } = req.body;
    if (!provider) {
      return res.status(400).json({ error: 'Le fournisseur est requis.' });
    }
    const text = await callTextModel({
      provider,
      apiKey,
      model,
      messages: messages || [],
      systemInstruction,
      temperature,
      maxTokens,
    });
    return res.json({ text });
  } catch (err: any) {
    console.error('Chat API Error:', err);
    return res.status(500).json({ error: err.message || 'Erreur serveur lors de la génération.' });
  }
});

// Compactage de mémoire statique à moyen terme (+ mise à jour simultanée des jauges si présentes)
app.post('/api/compact-memory', sensitiveApiLimiter, async (req, res) => {
  try {
    const {
      provider,
      apiKey,
      model,
      currentMemory,
      narrativeBase,
      messagesToCompact,
      gauges,
      maxGaugeStep,
    } = req.body;
    const effectiveProvider = provider || 'openrouter';
    const transcript = (messagesToCompact || [])
      .map((m: any) => `${m.senderName}: ${m.content}`)
      .join('\n');

    const activeGauges: any[] = Array.isArray(gauges) ? gauges : [];
    const stepCap =
      typeof maxGaugeStep === 'number' && Number.isFinite(maxGaugeStep)
        ? Math.max(2, Math.min(10, Math.round(maxGaugeStep)))
        : 6;

    const clampGaugeUpdates = (rawUpdates: any[]): any[] => {
      if (!Array.isArray(rawUpdates)) return [];
      return rawUpdates.map((upd: any) => {
        const refGauge = activeGauges.find((g) => g?.id === upd?.id);
        if (!refGauge || typeof upd?.value !== 'number' || !Number.isFinite(upd.value)) {
          return upd;
        }
        const currentVal = typeof refGauge.value === 'number' ? refGauge.value : 0;
        const clampedToStep = Math.max(
          currentVal - stepCap,
          Math.min(currentVal + stepCap, Math.round(upd.value))
        );
        return {
          ...upd,
          value: Math.max(0, Math.min(100, clampedToStep)),
        };
      });
    };

    if (activeGauges.length === 0) {
      const prompt = `Tu es un archiviste narratif expert en optimisation de mémoire pour jeu de rôle.
Résume et fusionne les nouveaux événements dans la mémoire statique à moyen terme en français.
Conserve UNIQUEMENT les faits marquants, relations établies, lieux actuels, objets clés, promesses et rebondissements importants.
Sois extrêmement concis (maximum 140 mots, phrases denses et factuelles).

Base narrative stricte (ne pas modifier, juste garder cohérence) :
${narrativeBase || 'Aucune'}

Mémoire existante :
${currentMemory || 'Début de l’histoire.'}

Nouveaux échanges à intégrer :
${transcript}`;

      const summary = await callTextModel({
        provider: effectiveProvider,
        apiKey,
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        maxTokens: 450,
      });

      return res.json({ summary: summary.trim(), gaugeUpdates: [] });
    }

    const gaugeSpec = activeGauges
      .map(
        (g) =>
          `- id="${g.id}", nom="${g.label}", valeur_actuelle=${g.value}/100${
            g.description ? `, règle="${g.description}"` : ''
          }`
      )
      .join('\n');

    const combinedInstruction = `Tu es un archiviste narratif et scénariste pour jeu de rôle.
En une seule réponse JSON valide, tu dois :
1. Mettre à jour la mémoire statique à moyen terme en français (max 140 mots, faits marquants, lieux, objets, relations).
2. Réévaluer prudemment chaque jauge narrative (entre 0 et 100) avec une progression LENTE et réaliste de campagne : en rythme normal, ajuste seulement de -3 à +4 points par bloc de messages (ou garde la même valeur si rien de décisif n’a évolué). Réserve ±${stepCap} points UNIQUEMENT aux bascules dramatiques majeures (aveu capital, trahison prouvée, confrontation directe). Ne fais JAMAIS de saut brutal de +15 ou +20.

Base narrative stricte :
${narrativeBase || 'Aucune'}

Mémoire existante :
${currentMemory || 'Début de l’histoire.'}

Jauges actives à réévaluer (reste proche de valeur_actuelle) :
${gaugeSpec}

Nouveaux échanges :
${transcript}

Réponds STRICTEMENT en JSON valide :
{"summary":"...", "gaugeUpdates":[{"id":"...", "value": 18, "reason":"courte justification en français (max 8 mots)"}]}`;

    if (effectiveProvider === 'gemini') {
      const ai = getGeminiClient(apiKey);
      const gemModel = model || 'gemini-4-hydrogen';
      const response = await ai.models.generateContent({
        model: gemModel,
        contents: combinedInstruction,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              gaugeUpdates: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    value: { type: Type.NUMBER },
                    reason: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });
      const parsed = JSON.parse(response.text || '{}');
      return res.json({
        summary: String(parsed.summary || currentMemory || '').trim(),
        gaugeUpdates: clampGaugeUpdates(parsed.gaugeUpdates),
      });
    }

    const raw = await callTextModel({
      provider: effectiveProvider,
      apiKey,
      model,
      messages: [{ role: 'user', content: combinedInstruction }],
      temperature: 0.25,
      maxTokens: 650,
    });
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        return res.json({
          summary: String(parsed.summary || currentMemory || '').trim(),
          gaugeUpdates: clampGaugeUpdates(parsed.gaugeUpdates),
        });
      } catch {
        // Fallback texte brut si JSON partiel
      }
    }
    return res.json({ summary: raw.trim(), gaugeUpdates: [] });
  } catch (err: any) {
    console.error('Memory Compact Error:', err);
    return res.status(500).json({ error: err.message || 'Échec du compactage mémoire.' });
  }
});

// Analyse des derniers messages + résumé mémoire en amont pour créer un prompt visuel + tags automatiques
app.post('/api/analyze-scene', sensitiveApiLimiter, async (req, res) => {
  try {
    const {
      provider,
      apiKey,
      model,
      recentMessages,
      characters,
      customHint,
      memorySummary,
      narrativeBase,
    } = req.body;

    const effectiveProvider = provider || 'openrouter';
    const charDescriptions = (characters || [])
      .slice(0, 3)
      .map(
        (c: any, idx: number) =>
          `- Picture ${idx + 1} — ${c.name} : ${c.visualTraits || c.shortDescription || 'Traits fidèles au portrait'}`
      )
      .join('\n');

    const transcript = (recentMessages || [])
      .slice(-3)
      .map((m: any) => `${m.senderName}: ${m.content}`)
      .join('\n\n');

    const hasMultipleRefs = Array.isArray(characters) && characters.length >= 2;
    const framingRules =
      Array.isArray(characters) && characters.length > 0
        ? `
RÈGLES STRICTES POUR LA PERSISTANCE DES VISAGES (OBLIGATOIRES) :
- Associe EXPLICITEMENT chaque personnage présent dans le prompt anglais à son numéro de portrait d'entrée et ses traits clés visage/cheveux (ex: "Ewan Cross (the man from Picture 1, salt-and-pepper slicked hair, chiseled face)", "Sarah Sinclair (the blonde woman from Picture 2, tight low bun)", "Clara Sinclair (the young blonde woman from Picture 3, delicate face, loose blonde waves)").
- ${
            hasMultipleRefs
              ? 'Cadrage OBLIGATOIRE en plan moyen / plan américain rapproché (medium shot, waist-up framing, characters grouped close enough so every face is large, sharp and detailed). ÉVITE absolument les plans très larges de pied qui rendent les visages minuscules.'
              : 'Cadrage moyen rapproché (waist-up or chest-up) avec visage net et détaillé.'
          }
- VISAGES VISIBLES OBLIGATOIRES : NE JAMAIS placer un personnage référencé de dos, face à un mur/fenêtre loin de la caméra, ou le visage caché dans l’ombre. Même si le texte dit qu’un personnage regarde ailleurs ou par la fenêtre, cadre-le en vue trois-quarts face ou tournant légèrement la tête avec un éclairage lisible sur son visage.
- N'utilise pas le tag "plan large" quand plusieurs portraits de référence sont actifs (préfère "plan moyen", "visages nets", "cadrage resserré").`
        : '';

    const instruction = `Tu es un directeur artistique et storyboarder pour un studio de roleplay visuel.
À partir du contexte de l'histoire (résumé en amont), des derniers messages de la scène et des personnages présents, génère :
1. Un prompt visuel précis en anglais (format optimal pour générateur d'images multimodal type Qwen-Image / Gemini) décrivant la scène actuelle, l'action en cours, les postures, les expressions, le décor cohérent avec le résumé en amont et l'éclairage cinématographique.${framingRules}
2. Entre 5 et 7 tags visuels automatiques en français (courts, 1-2 mots, ex: "plan moyen", "visages nets", "lumière dorée", "manoir nocturne", "tension dramatique").

Réponds STRICTEMENT en JSON valide avec exactement deux clés :
{"prompt": "...", "tags": ["tag1", "tag2", ...]}

Contexte / Résumé en amont :
${[narrativeBase, memorySummary].filter(Boolean).join(' — ') || 'Scène libre'}

Personnages présents (max 3, numérotés Picture 1..3) :
${charDescriptions || 'Personnage principal'}

Derniers messages :
${transcript || 'Scène d’ouverture'}

Indication utilisateur supplémentaire : ${customHint || 'Aucune'}`;

    if (effectiveProvider === 'gemini') {
      const ai = getGeminiClient(apiKey);
      const response = await ai.models.generateContent({
        model: model || 'gemini-4-hydrogen',
        contents: instruction,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              prompt: { type: Type.STRING },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });
      const parsed = JSON.parse(response.text || '{}');
      return res.json({
        prompt: parsed.prompt || '',
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      });
    }

    const rawText = await callTextModel({
      provider: effectiveProvider,
      apiKey,
      model,
      messages: [{ role: 'user', content: instruction }],
      temperature: 0.4,
      maxTokens: 750,
    });

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return res.json({
        prompt: parsed.prompt || rawText,
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      });
    }

    return res.json({
      prompt: rawText.trim(),
      tags: ['scène rp', 'illustration', 'ambiance'],
    });
  } catch (err: any) {
    console.error('Analyze Scene Error:', err);
    return res.status(500).json({ error: err.message || 'Impossible d’analyser la scène.' });
  }
});

// Génération de 3 choix d'actions / réponses suggérées façon RPG / Visual Novel
app.post('/api/suggest-actions', sensitiveApiLimiter, async (req, res) => {
  try {
    const {
      provider,
      apiKey,
      model,
      personaName,
      narrativeBase,
      memorySummary,
      recentMessages,
      gauges,
      characterNames,
    } = req.body;

    const effectiveProvider = provider || 'openrouter';
    const transcript = (recentMessages || [])
      .slice(-4)
      .map((m: any) => `${m.senderName}: ${m.content}`)
      .join('\n');

    const gaugeSummary =
      Array.isArray(gauges) && gauges.length > 0
        ? gauges.map((g: any) => `${g.label}: ${Math.round(g.value)}%`).join(', ')
        : 'Aucune';

    const prompt = `Tu es un maître du jeu pour un studio de Roleplay interactif.
Propose exactement 3 pistes de réponse courtes et immersives en français que le joueur (${personaName || 'Voyageur'}) peut jouer maintenant face à ${(characterNames || []).join(', ') || 'son interlocuteur'}.
Chaque piste doit avoir un ton différent :
1. "Audacieuse" (prise de risque, franchise, séduction directe ou confrontation)
2. "Prudente" (observation, tactique, retrait ou question habile)
3. "Dramatique" (révélation, geste fort ou bascule émotionnelle)

Règles :
- Chaque "text" doit être prêt à être envoyé dans un RP (entre 10 et 24 mots, combinant *action brève* et « dialogue court » si pertinent).
- Tiens compte des jauges actuelles (${gaugeSummary}) et du contexte récent.
- Réponds STRICTEMENT en JSON valide :
{"choices":[{"tone":"Audacieuse","text":"..."},{"tone":"Prudente","text":"..."},{"tone":"Dramatique","text":"..."}]}

Base narrative : ${narrativeBase || 'Libre'}
Mémoire récente : ${memorySummary || 'Début'}
Derniers échanges :
${transcript || 'Ouverture de la scène.'}`;

    if (effectiveProvider === 'gemini') {
      const ai = getGeminiClient(apiKey);
      const primaryModel = model || 'gemini-4-hydrogen';
      let response;
      try {
        response = await ai.models.generateContent({
          model: primaryModel,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                choices: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      tone: { type: Type.STRING },
                      text: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        });
      } catch (gemErr: any) {
        if (primaryModel !== 'gemini-3.1-flash-lite' && /503|UNAVAILABLE/i.test(String(gemErr?.message || ''))) {
          response = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  choices: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        tone: { type: Type.STRING },
                        text: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          });
        } else {
          throw gemErr;
        }
      }
      const parsed = JSON.parse(response.text || '{}');
      return res.json({
        choices: Array.isArray(parsed.choices) ? parsed.choices.slice(0, 3) : [],
      });
    }

    const rawText = await callTextModel({
      provider: effectiveProvider,
      apiKey,
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.8,
      maxTokens: 420,
    });
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed.choices)) {
        return res.json({ choices: parsed.choices.slice(0, 3) });
      }
    }

    return res.status(500).json({ error: 'Format de suggestions invalide.' });
  } catch (err: any) {
    console.error('Suggest Actions Error:', err);
    return res.status(500).json({ error: err.message || 'Impossible de générer les choix.' });
  }
});

// ============================================================================
// Générateur de Scénario One-Shot IA (Monde + Lorebooks -> Personnages -> Salon)
// ============================================================================
function extractJsonFromModelText(raw: string): any {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error('Réponse JSON du modèle incomplète ou invalide.');
  }
}

async function runScenarioJsonPrompt(params: {
  provider: string;
  apiKey?: string;
  model?: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<any> {
  const effectiveProvider = params.provider || 'openrouter';

  if (effectiveProvider === 'gemini') {
    const ai = getGeminiClient(params.apiKey);
    const primaryModel = params.model || 'gemini-4-hydrogen';
    const isGemini4 = primaryModel.startsWith('gemini-4');
    const config: any = { responseMimeType: 'application/json' };
    if (!isGemini4 && params.temperature !== undefined) {
      config.temperature = params.temperature;
    }
    const response = await ai.models.generateContent({
      model: primaryModel,
      contents: params.prompt,
      config,
    });
    return extractJsonFromModelText(response.text || '{}');
  }

  const rawText = await callTextModel({
    provider: effectiveProvider,
    apiKey: params.apiKey,
    model: params.model,
    messages: [{ role: 'user', content: params.prompt }],
    temperature: params.temperature ?? 0.72,
    maxTokens: params.maxTokens ?? 2600,
  });
  return extractJsonFromModelText(rawText);
}

const VALID_RELATION_SENTIMENTS = new Set([
  'ally',
  'romantic',
  'tension',
  'secret',
  'neutral',
]);

// Analyse en direct des fiches d'état des personnages (humeur, lieu, secrets, inventaire) & graphe relationnel
app.post('/api/analyze-character-states', sensitiveApiLimiter, async (req, res) => {
  try {
    const {
      provider,
      apiKey,
      model,
      personaName,
      narrativeBase,
      memorySummary,
      recentMessages,
      characters,
      secretSummaries,
      currentStates,
    } = req.body as {
      provider?: string;
      apiKey?: string;
      model?: string;
      personaName?: string;
      narrativeBase?: string;
      memorySummary?: string;
      recentMessages?: { senderName?: string; content?: string }[];
      characters?: { id: string; name: string; shortDescription?: string }[];
      secretSummaries?: Record<string, string>;
      currentStates?: Record<string, any>;
    };

    const cast = (Array.isArray(characters) ? characters : []).slice(0, 3);
    if (cast.length === 0) {
      return res.json({ states: [], relations: [] });
    }

    const validActorIds = new Set<string>(['__user__', ...cast.map((c) => c.id)]);
    const castSpec = cast
      .map((c) => {
        const prev = currentStates?.[c.id];
        const secretNote = secretSummaries?.[c.id]?.trim();
        return `- id="${c.id}" | nom="${c.name}" | rôle="${c.shortDescription || ''}"${
          prev?.location ? ` | dernier_lieu="${prev.location}"` : ''
        }${secretNote ? ` | notes_aparté_privé="${secretNote}"` : ''}`;
      })
      .join('\n');

    const transcript = (Array.isArray(recentMessages) ? recentMessages : [])
      .slice(-10)
      .map((m) => `${m.senderName || 'Inconnu'}: ${String(m.content || '').slice(0, 420)}`)
      .join('\n');

    const prompt = `Tu es un analyste narratif RPG en français.
Analyse l'état actuel des personnages et leurs relations dans cette histoire.

Joueur (Persona) : id="__user__", nom="${personaName || 'Voyageur'}"
Personnages du salon (STRICTEMENT ces IDs) :
${castSpec}

Base narrative : ${narrativeBase || 'Libre'}
Mémoire du salon principal : ${memorySummary || 'Début de l’histoire'}

Échanges récents du salon principal :
${transcript || 'Ouverture de la scène.'}

Règles strictes :
1. Pour CHAQUE personnage ci-dessus, produis son état en direct :
   - "characterId": ID exact parmi ceux listés
   - "attitudeTowardUser": 4 à 10 mots décrivant ce qu'il/elle ressent envers ${personaName || 'le joueur'}
   - "affinityScore": entier entre -100 (hostilité mortelle) et +100 (dévouement/amour total), 0 = neutre
   - "currentMood": 1 à 4 mots sur son humeur présente (ex: "Aux aguets", "Troublée", "Déterminé")
   - "location": lieu précis actuel (2 à 6 mots)
   - "discoveredSecrets": liste de 0 à 4 secrets/faits cachés connus de CE personnage uniquement (si notes_aparté_privé est présent pour un personnage, ne l'attribue QU'à lui/elle, jamais aux autres)
   - "inventory": liste de 0 à 5 objets, armes, documents ou indices actuellement sur lui/elle
2. Produis "relations" (entre 1 et 6 liens pertinents) entre "__user__" et les personnages, ainsi qu'entre les personnages eux-mêmes si pertinent :
   - "fromId": "__user__" ou un characterId exact
   - "toId": "__user__" ou un autre characterId exact (fromId !== toId)
   - "label": étiquette courte du lien (2 à 5 mots, ex: "Alliance fragile", "Attirance cachée", "Sœurs rivales")
   - "sentiment": "ally" | "romantic" | "tension" | "secret" | "neutral"
   - "strength": entier de 1 (faible) à 5 (intense)

Réponds STRICTEMENT en JSON valide sans texte autour :
{
  "states": [
    {
      "characterId": "...",
      "attitudeTowardUser": "...",
      "affinityScore": 25,
      "currentMood": "...",
      "location": "...",
      "discoveredSecrets": ["..."],
      "inventory": ["..."]
    }
  ],
  "relations": [
    {
      "fromId": "__user__",
      "toId": "...",
      "label": "...",
      "sentiment": "tension",
      "strength": 3
    }
  ]
}`;

    const parsed = await runScenarioJsonPrompt({
      provider: provider || 'openrouter',
      apiKey,
      model,
      prompt,
      temperature: 0.3,
      maxTokens: 1600,
    });

    const now = Date.now();
    const rawStates = Array.isArray(parsed?.states) ? parsed.states : [];
    const states = cast.map((c) => {
      const found =
        rawStates.find((s: any) => s?.characterId === c.id) ||
        rawStates.find(
          (s: any) =>
            typeof s?.name === 'string' && s.name.toLowerCase() === c.name.toLowerCase()
        ) ||
        {};
      const rawAffinity = Number(found.affinityScore);
      const affinityScore = Number.isFinite(rawAffinity)
        ? Math.max(-100, Math.min(100, Math.round(rawAffinity)))
        : 0;
      return {
        characterId: c.id,
        attitudeTowardUser: String(found.attitudeTowardUser || 'Observation prudente').trim(),
        affinityScore,
        currentMood: String(found.currentMood || 'Attentif').trim(),
        location: String(found.location || 'Scène principale').trim(),
        discoveredSecrets: Array.isArray(found.discoveredSecrets)
          ? found.discoveredSecrets
              .map((x: any) => String(x || '').trim())
              .filter(Boolean)
              .slice(0, 5)
          : [],
        inventory: Array.isArray(found.inventory)
          ? found.inventory
              .map((x: any) => String(x || '').trim())
              .filter(Boolean)
              .slice(0, 6)
          : [],
        updatedAt: now,
      };
    });

    const rawRelations = Array.isArray(parsed?.relations) ? parsed.relations : [];
    const relations = rawRelations
      .filter(
        (r: any) =>
          r &&
          validActorIds.has(String(r.fromId)) &&
          validActorIds.has(String(r.toId)) &&
          r.fromId !== r.toId &&
          String(r.label || '').trim().length > 0
      )
      .slice(0, 8)
      .map((r: any, idx: number) => {
        const sent = String(r.sentiment || 'neutral').toLowerCase();
        const rawStrength = Number(r.strength);
        return {
          id: `rel-${now}-${idx}`,
          fromId: String(r.fromId),
          toId: String(r.toId),
          label: String(r.label).trim().slice(0, 48),
          sentiment: VALID_RELATION_SENTIMENTS.has(sent) ? sent : 'neutral',
          strength: Number.isFinite(rawStrength)
            ? Math.max(1, Math.min(5, Math.round(rawStrength)))
            : 3,
        };
      });

    return res.json({ states, relations });
  } catch (err: any) {
    console.error('Analyze Character States Error:', err);
    return res.status(500).json({
      error: err.message || 'Impossible d’analyser les relations et l’état des personnages.',
    });
  }
});

const VALID_STORY_THEMES = new Set([
  'studio',
  'dark_world',
  'sensualite',
  'fantastique',
  'historique',
  'polar',
]);

const VALID_ACCENT_COLORS = ['emerald', 'copper', 'amber', 'sky', 'violet', 'rose'] as const;

// 1/3 — Architecte du Monde & Lorebooks + Narrateur
app.post('/api/scenario/generate-world', sensitiveApiLimiter, async (req, res) => {
  try {
    const {
      provider,
      apiKey,
      model,
      scenarioPitch,
      themeHint,
      characterBriefs,
    } = req.body as {
      provider?: string;
      apiKey?: string;
      model?: string;
      scenarioPitch?: string;
      themeHint?: string;
      characterBriefs?: { name?: string; personalityBrief?: string }[];
    };

    const pitch = (scenarioPitch || '').trim();
    if (!pitch) {
      return res.status(400).json({ error: 'Veuillez décrire votre idée de scénario.' });
    }

    const themeInstruction =
      themeHint && VALID_STORY_THEMES.has(themeHint)
        ? `L'utilisateur a choisi le thème visuel "${themeHint}" — respecte exactement cette atmosphère.`
        : `Choisis le meilleur "storyTheme" parmi : "studio", "dark_world", "sensualite", "fantastique", "historique", "polar".`;

    const actorHintText = Array.isArray(characterBriefs) && characterBriefs.length > 0
      ? characterBriefs
          .slice(0, 3)
          .map((c, idx) => {
            const parts = [
              c.name?.trim() ? `Nom: ${c.name.trim()}` : null,
              c.personalityBrief?.trim() ? `Rôle/Esprit: ${c.personalityBrief.trim().slice(0, 100)}` : null,
            ].filter(Boolean);
            return `- Personnage ${idx + 1}: ${parts.length > 0 ? parts.join(' | ') : 'libre'}`;
          })
          .join('\n')
      : 'Personnages libres adaptés au scénario.';

    const prompt = `Tu es un architecte d'univers et créateur de Lorebooks pour un studio de Roleplay narratif en français (style SillyTavern / JanitorAI).
À partir du pitch de scénario ci-dessous, conçois l'univers complet, ses règles narratives, les directives du Narrateur / Scénariste et 5 à 6 fiches Lorebook optimisées en tokens.

Pitch du scénario :
${pitch}

Consigne d'ambiance :
${themeInstruction}

Repères succincts sur les protagonistes prévus (pour la cohérence du lore) :
${actorHintText}

Règles strictes pour les Lorebooks :
- Rédige exactement 5 ou 6 entrées riches et concrètes (lieux clés, factions/organisations, technologie/magie/lois du lieu, menace ou secret central, usages locaux).
- La 1re entrée pose le cadre général avec "constant": true et "minMessages": 0.
- Les autres entrées ont "constant": false, un tableau "keys" de 4 à 7 mots-clés déclencheurs en minuscules (noms propres, lieux, concepts du RP) et un "minMessages" progressif (0, 0, 1, 2, 3).
- Tout le texte doit être en français fluide et évocateur.

Réponds STRICTEMENT en JSON valide sans texte autour :
{
  "worldName": "Nom court et mémorable du monde / lieu",
  "worldDescription": "Description générale de l'univers en 2-3 phrases.",
  "storyTheme": "studio|dark_world|sensualite|fantastique|historique|polar",
  "narrativeBase": "Cadre narratif et ton immuable du récit en 1-2 phrases.",
  "narratorName": "Nom du Narrateur (ex: Maître des Brumes)",
  "narratorDirectives": "Instructions au narrateur sur le décor, le suspense et le rythme (2 phrases, sans parler à la place des personnages).",
  "loreEntries": [
    {
      "title": "Titre de l'entrée",
      "keys": ["mot1", "mot2", "mot3", "mot4"],
      "content": "Contenu factuel et immersif de 40 à 75 mots.",
      "constant": true,
      "minMessages": 0,
      "scanDepth": 4
    }
  ]
}`;

    const parsed = await runScenarioJsonPrompt({
      provider: provider || 'openrouter',
      apiKey,
      model,
      prompt,
      temperature: 0.72,
      maxTokens: 2400,
    });

    const chosenTheme =
      themeHint && VALID_STORY_THEMES.has(themeHint)
        ? themeHint
        : VALID_STORY_THEMES.has(parsed.storyTheme)
        ? parsed.storyTheme
        : 'studio';

    const rawEntries = Array.isArray(parsed.loreEntries) ? parsed.loreEntries : [];
    const loreEntries = rawEntries.slice(0, 8).map((entry: any, idx: number) => ({
      id: `lore-gen-${Date.now()}-${idx}`,
      title: String(entry?.title || `Entrée ${idx + 1}`).trim(),
      keys: Array.isArray(entry?.keys)
        ? entry.keys.map((k: any) => String(k).trim().toLowerCase()).filter(Boolean)
        : ['univers'],
      content: String(entry?.content || '').trim(),
      constant: typeof entry?.constant === 'boolean' ? entry.constant : idx === 0,
      minMessages:
        typeof entry?.minMessages === 'number' ? Math.max(0, Math.round(entry.minMessages)) : idx > 2 ? 1 : 0,
      scanDepth:
        typeof entry?.scanDepth === 'number' ? Math.max(2, Math.min(8, Math.round(entry.scanDepth))) : 4,
    }));

    return res.json({
      world: {
        id: `world-gen-${Date.now()}`,
        name: String(parsed.worldName || 'Nouvel Univers').trim(),
        description: String(parsed.worldDescription || pitch).trim(),
        entries: loreEntries,
      },
      storyTheme: chosenTheme,
      narrativeBase: String(
        parsed.narrativeBase || 'Récit immersif et cohérent. Respect strict des personnalités et du décor.'
      ).trim(),
      narrator: {
        enabled: true,
        name: String(parsed.narratorName || 'Narrateur · Scénariste').trim(),
        directives: String(
          parsed.narratorDirectives ||
            "Décris l'atmosphère, les événements extérieurs et les tensions sans parler à la place du joueur ou des personnages."
        ).trim(),
        autoOrchestrate: true,
      },
    });
  } catch (err: any) {
    console.error('Generate World Error:', err);
    return res.status(500).json({ error: err.message || 'Impossible de générer le monde et les lorebooks.' });
  }
});

// 2/3 — Créateur de Casting (1 à 3 Personnages avec respect strict des fiches physiques & mentales)
app.post('/api/scenario/generate-cast', sensitiveApiLimiter, async (req, res) => {
  try {
    const {
      provider,
      apiKey,
      model,
      scenarioPitch,
      world,
      characterBriefs,
    } = req.body as {
      provider?: string;
      apiKey?: string;
      model?: string;
      scenarioPitch?: string;
      world?: { name?: string; description?: string; narrativeBase?: string; storyTheme?: string };
      characterBriefs?: { name?: string; physicalBrief?: string; personalityBrief?: string }[];
    };

    const briefs = Array.isArray(characterBriefs) && characterBriefs.length > 0
      ? characterBriefs.slice(0, 3)
      : [{ name: '', physicalBrief: '', personalityBrief: '' }];

    const briefInstructions = briefs
      .map((b, i) => {
        const nom = b.name?.trim() || 'À inventer (original et mémorable, cohérent avec l’univers)';
        const phys =
          b.physicalBrief?.trim() ||
          'À inventer (très détaillé visuellement et cohérent avec le monde)';
        const spirit =
          b.personalityBrief?.trim() ||
          'À inventer (tempérament affirmé, nuance psychologique, rôle actif dans l’intrigue)';
        return `PERSONNAGE ${i + 1} :
- Nom demandé : ${nom}
- Physique / Apparence demandée par l'utilisateur : ${phys}
- Esprit / Caractère / Rôle demandé par l'utilisateur : ${spirit}`;
      })
      .join('\n\n');

    const prompt = `Tu es un créateur de fiches de personnages de Roleplay haut de gamme (style JanitorAI).
Tu dois créer exactement ${briefs.length} personnage(s) distinct(s) parfaitement intégrés à l'univers ci-dessous.

UNIVERS DU SCÉNARIO :
- Monde : ${world?.name || 'Monde immersif'}
- Description : ${world?.description || scenarioPitch || ''}
- Ton / Base narrative : ${world?.narrativeBase || ''}
- Pitch initial : ${scenarioPitch || ''}

CAHIER DES CHARGES INDIVIDUEL POUR CHAQUE PERSONNAGE (IMPÉRATIF) :
Si l'utilisateur a précisé un nom, des traits physiques ou un esprit/caractère, TU DOIS LES RESPECTER FIDÈLEMENT et les développer au plus juste sans jamais les contredire !
${briefInstructions}

RÈGLES STRICTES DE RÉDACTION POUR CHAQUE FICHE :
1. "visualTraits" : UNIQUEMENT l'apparence physique concrète (âge apparent, visage, coiffure, couleur des yeux, morphologie, vêtements précis, signe distinctif, lumière/ambiance portrait). Aucun trait psychologique ici : ce champ sert directement au générateur d'images & de portraits !
2. "personality" : Fiche structurée multi-lignes :
   Nom : ...
   Âge : ...
   Apparence : ...
   Tempérament : ...
   Contexte & Motivations : ...
3. "shortDescription" : Accroche d'une phrase (max 18 mots).
4. "firstMessage" : Véritable scène d'ouverture immersive en français combinant *actions/didascalies entre astérisques* et « dialogues entre guillemets français » ancrée dans l'univers.
5. "exampleDialogues" : 2 courts échanges "{{user}} : ...\\n{{char}} : ..." illustrant sa façon unique de parler.
6. "tags" : 3 à 4 tags courts en français.

Réponds STRICTEMENT en JSON valide sans texte autour :
{
  "characters": [
    {
      "name": "...",
      "shortDescription": "...",
      "visualTraits": "...",
      "personality": "...",
      "firstMessage": "...",
      "exampleDialogues": "...",
      "tags": ["tag1", "tag2", "tag3"]
    }
  ]
}`;

    const parsed = await runScenarioJsonPrompt({
      provider: provider || 'openrouter',
      apiKey,
      model,
      prompt,
      temperature: 0.78,
      maxTokens: 3200,
    });

    const rawChars = Array.isArray(parsed.characters) ? parsed.characters : [];
    const now = Date.now();
    const characters = briefs.map((brief, idx) => {
      const c = rawChars[idx] || {};
      const resolvedName = String(brief.name?.trim() || c.name || `Protagoniste ${idx + 1}`).trim();
      return {
        id: `char-gen-${now}-${idx}`,
        name: resolvedName,
        shortDescription: String(c.shortDescription || `Acteur clé dans ${world?.name || 'ce récit'}.`).trim(),
        visualTraits: String(
          c.visualTraits || brief.physicalBrief || 'Portrait expressif, tenue détaillée adaptée à l’univers.'
        ).trim(),
        personality: String(
          c.personality ||
            `Nom : ${resolvedName}\nTempérament : ${brief.personalityBrief || 'Complexe et nuancé.'}`
        ).trim(),
        firstMessage: String(
          c.firstMessage ||
            `*${resolvedName} relève les yeux vers vous alors que la scène s’ouvre.* « Tu tombes à pic. On a peu de temps devant nous. »`
        ).trim(),
        exampleDialogues: String(
          c.exampleDialogues ||
            `{{user}} : Que se passe-t-il ici ?\n{{char}} : *${resolvedName} jette un regard prudent alentour.* « Plus qu’il n’y paraît. Reste sur tes gardes. »`
        ).trim(),
        avatarUrl: '',
        tags: Array.isArray(c.tags)
          ? c.tags.map((t: any) => String(t).trim()).filter(Boolean).slice(0, 5)
          : ['Roleplay'],
        accentColor: VALID_ACCENT_COLORS[idx % VALID_ACCENT_COLORS.length],
        createdAt: now - (briefs.length - idx) * 1000,
      };
    });

    return res.json({ characters });
  } catch (err: any) {
    console.error('Generate Cast Error:', err);
    return res.status(500).json({ error: err.message || 'Impossible de générer les fiches personnages.' });
  }
});

// 3/3 — Metteur en scène : Salon, Groupe, Jauges RPG, Paliers & Accroche Persona
app.post('/api/scenario/generate-salon', sensitiveApiLimiter, async (req, res) => {
  try {
    const {
      provider,
      apiKey,
      model,
      scenarioPitch,
      world,
      characters,
    } = req.body as {
      provider?: string;
      apiKey?: string;
      model?: string;
      scenarioPitch?: string;
      world?: { name?: string; description?: string; narrativeBase?: string };
      characters?: { name?: string; shortDescription?: string; personality?: string }[];
    };

    const castList = (Array.isArray(characters) ? characters : [])
      .slice(0, 3)
      .map((c, i) => `- ${i + 1}. ${c.name}: ${c.shortDescription || ''}`)
      .join('\n');

    const prompt = `Tu es le metteur en scène et game-designer RPG d'un salon de Roleplay en français.
À partir de l'univers et des personnages déjà générés, configure le salon prêt à jouer :
1. Un titre de salon évocateur ("salonTitle").
2. Si plusieurs personnages : un nom de groupe ("groupName") et sa description courte ("groupDescription").
3. Un résumé initial de situation ("memorySummary", 2 phrases max, exposant où se trouvent les personnages et l'enjeu immédiat).
4. Exactement 2 ou 3 jauges narratives ("gauges") adaptées à cette histoire (ex: Confiance, Tension, Influence, Mystère, Attirance...), démarrant TOUTES BAS entre 10 et 15 (pour laisser l’intrigue monter progressivement sur une longue partie de 60+ messages), chacune avec 3 mots-clés déclencheurs spécifiques (>= 4 lettres, en minuscules, en évitant les mots trop courants) et un palier dramatique à 75 ou 80.
5. Une fiche complète suggérée pour le Persona du joueur ("suggestedPersona") parfaitement adaptée à l'époque, au décor et aux enjeux de cette histoire (nom/alias cohérent, apparence physique, personnalité, courte histoire personnelle, position de départ et position finale), ainsi que les raccourcis "suggestedPersonaStart" et "suggestedPersonaEnd".

Univers :
${world?.name || ''} — ${world?.description || scenarioPitch || ''}
Ton : ${world?.narrativeBase || ''}

Personnages :
${castList || 'Personnage principal'}

Réponds STRICTEMENT en JSON valide sans texte autour :
{
  "salonTitle": "Titre du salon",
  "groupName": "Nom du groupe ou duo",
  "groupDescription": "Courte description du groupe",
  "memorySummary": "Situation initiale juste avant le premier tour.",
  "gauges": [
    {
      "label": "Nom de la jauge",
      "value": 12,
      "color": "emerald|copper|amber|sky|violet|rose",
      "description": "Ce que mesure cette jauge",
      "positiveKeywords": ["motcle1", "motcle2", "motcle3"],
      "negativeKeywords": ["motcle4", "motcle5"],
      "thresholdAt": 75,
      "thresholdDirection": "above",
      "thresholdDirective": "Directive secrète débloquée quand ce seuil est atteint.",
      "triggerNarrator": true
    }
  ],
  "suggestedPersona": {
    "name": "Prénom ou alias crédible pour cet univers",
    "physicalDescription": "Apparence physique, âge approximatif, silhouette et tenue adaptés à l'époque/décor",
    "personalityTraits": "Tempérament et caractère cohérents avec le scénario",
    "personalHistory": "Courte histoire personnelle (2 phrases) reliant le joueur à cet univers",
    "startPosition": "Situation de départ prête à jouer dès le 1er tour",
    "endPosition": "Objectif ultime ou dénouement recherché"
  },
  "suggestedPersonaStart": "Situation de départ prête à jouer dès le 1er tour",
  "suggestedPersonaEnd": "Objectif ultime ou dénouement recherché par votre personnage"
}`;

    const parsed = await runScenarioJsonPrompt({
      provider: provider || 'openrouter',
      apiKey,
      model,
      prompt,
      temperature: 0.7,
      maxTokens: 2100,
    });

    const now = Date.now();
    const rawGauges = Array.isArray(parsed.gauges) ? parsed.gauges.slice(0, 3) : [];
    const gauges = rawGauges.map((g: any, idx: number) => ({
      id: `gauge-gen-${now}-${idx}`,
      label: String(g?.label || `Jauge ${idx + 1}`).trim(),
      value: typeof g?.value === 'number' ? Math.max(5, Math.min(20, Math.round(g.value))) : 12,
      color: VALID_ACCENT_COLORS.includes(g?.color)
        ? g.color
        : VALID_ACCENT_COLORS[idx % VALID_ACCENT_COLORS.length],
      description: String(g?.description || '').trim(),
      positiveKeywords: Array.isArray(g?.positiveKeywords)
        ? g.positiveKeywords
            .map((k: any) => String(k).trim().toLowerCase())
            .filter((k: string) => k.length >= 3)
        : [],
      negativeKeywords: Array.isArray(g?.negativeKeywords)
        ? g.negativeKeywords
            .map((k: any) => String(k).trim().toLowerCase())
            .filter((k: string) => k.length >= 3)
        : [],
      thresholds: g?.thresholdDirective
        ? [
            {
              id: `th-gen-${now}-${idx}`,
              atValue:
                typeof g?.thresholdAt === 'number'
                  ? Math.max(10, Math.min(95, Math.round(g.thresholdAt)))
                  : 75,
              direction: g?.thresholdDirection === 'below' ? ('below' as const) : ('above' as const),
              directive: String(g.thresholdDirective).trim(),
              triggerNarrator: Boolean(g?.triggerNarrator),
              triggered: false,
            },
          ]
        : [],
    }));

    const sp = parsed.suggestedPersona && typeof parsed.suggestedPersona === 'object' ? parsed.suggestedPersona : {};
    const resolvedStart = String(sp.startPosition || parsed.suggestedPersonaStart || '').trim();
    const resolvedEnd = String(sp.endPosition || parsed.suggestedPersonaEnd || '').trim();

    return res.json({
      salonTitle: String(parsed.salonTitle || world?.name || 'Nouveau Salon').trim(),
      groupName: String(parsed.groupName || world?.name || 'Équipe du Récit').trim(),
      groupDescription: String(parsed.groupDescription || world?.description || '').trim(),
      memorySummary: String(parsed.memorySummary || `Début de l'aventure dans ${world?.name || 'ce monde'}.`).trim(),
      gauges,
      suggestedPersonaStart: resolvedStart,
      suggestedPersonaEnd: resolvedEnd,
      suggestedPersona: {
        name: String(sp.name || '').trim(),
        physicalDescription: String(sp.physicalDescription || '').trim(),
        personalityTraits: String(sp.personalityTraits || '').trim(),
        personalHistory: String(sp.personalHistory || '').trim(),
        startPosition: resolvedStart,
        endPosition: resolvedEnd,
      },
    });
  } catch (err: any) {
    console.error('Generate Salon Error:', err);
    return res.status(500).json({ error: err.message || 'Impossible de configurer le salon et les jauges.' });
  }
});

// Découverte & Test automatique des clés API + récupération des capacités réelles (LLM & Images)
app.post('/api/provider/models', sensitiveApiLimiter, async (req, res) => {
  try {
    const { provider, apiKey } = req.body as {
      provider: 'openrouter' | 'groq' | 'nanogpt' | 'gemini';
      apiKey?: string;
    };

    if (!provider) {
      return res.status(400).json({ valid: false, error: 'Fournisseur requis.' });
    }

    if (provider === 'gemini') {
      const trimmedGemKey = resolveApiKey('gemini', apiKey);
      const curatedGemText = [
        {
          id: 'gemini-4-hydrogen',
          name: 'Gemini 4 Hydrogen (Flash)',
          provider: 'gemini' as const,
          contextLength: 1000000,
          capabilities: { tools: true, vision: true, thinking: true },
          pricingTier: 'free' as const,
          priceNote: 'Standard · Rapide',
        },
        {
          id: 'gemini-4-argon',
          name: 'Gemini 4 Argon (Pro)',
          provider: 'gemini' as const,
          contextLength: 1000000,
          capabilities: { tools: true, vision: true, thinking: true },
          pricingTier: 'paid' as const,
          priceNote: 'Clé payante · Narration avancée',
        },
        {
          id: 'gemini-4-carbon',
          name: 'Gemini 4 Carbon (Raisonnement profond)',
          provider: 'gemini' as const,
          contextLength: 1000000,
          capabilities: { tools: true, vision: true, thinking: true },
          pricingTier: 'paid' as const,
          priceNote: 'Clé payante · Thinking avancé',
        },
        {
          id: 'gemini-3.1-flash-lite',
          name: 'Gemini 3.1 Flash Lite',
          provider: 'gemini' as const,
          contextLength: 1000000,
          capabilities: { tools: true, vision: true, thinking: false },
          pricingTier: 'free' as const,
          priceNote: 'Économique · Très rapide',
        },
      ];
      const curatedGemImages = [
        {
          id: 'gemini-3.1-flash-lite-image',
          name: 'Gemini 3.1 Flash Lite Image (Nano Banana)',
          provider: 'gemini' as const,
          supportsImageInput: true,
          maxReferenceImages: 3,
          pricingTier: 'paid' as const,
          priceNote: 'Clé Gemini · Rapide & Multimodal',
          description: 'Génération et édition avec jusqu’à 3 portraits de référence en entrée.',
        },
        {
          id: 'gemini-nano-banana-2.1',
          name: 'Gemini Nano Banana 2.1',
          provider: 'gemini' as const,
          supportsImageInput: true,
          maxReferenceImages: 3,
          pricingTier: 'paid' as const,
          priceNote: 'Clé Gemini · Haute résolution',
          description: 'Haute fidélité jusqu’à 4K avec persévérance jusqu’à 3 portraits.',
        },
        {
          id: 'gemini-3-pro-image',
          name: 'Gemini 3 Pro Image',
          provider: 'gemini' as const,
          supportsImageInput: true,
          maxReferenceImages: 3,
          pricingTier: 'paid' as const,
          priceNote: 'Clé Gemini · Qualité Studio',
          description: 'Rendu éditorial avancé et respect strict des références visuelles.',
        },
      ];

      if (!trimmedGemKey) {
        return res.status(400).json({
          valid: false,
          checkedAt: Date.now(),
          error: 'Aucune clé API Gemini configurée.',
          textModels: curatedGemText,
          imageModels: curatedGemImages,
        });
      }

      // Validation réelle auprès de Google Generative Language API
      const gemCheckRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?pageSize=50&key=${encodeURIComponent(
          trimmedGemKey
        )}`
      );
      if (!gemCheckRes.ok) {
        return res.status(401).json({
          valid: false,
          checkedAt: Date.now(),
          error: 'Clé API Gemini invalide ou refusée.',
          textModels: curatedGemText,
          imageModels: curatedGemImages,
        });
      }

      const gemListJson: any = await gemCheckRes.json().catch(() => ({ models: [] }));
      const remoteModels: any[] = Array.isArray(gemListJson.models) ? gemListJson.models : [];
      const seenText = new Set(curatedGemText.map((m) => m.id));
      const extraText = remoteModels
        .map((m) => String(m.name || '').replace(/^models\//, ''))
        .filter((id) => id && !seenText.has(id) && /gemini/i.test(id) && !/image|imagen|tts|embedding|aqa/i.test(id))
        .slice(0, 12)
        .map((id) => ({
          id,
          name: id,
          provider: 'gemini' as const,
          contextLength: 1000000,
          capabilities: { tools: true, vision: true, thinking: /2\.5|3|4|thinking|pro/i.test(id) },
          pricingTier: /flash/i.test(id) ? ('free' as const) : ('paid' as const),
          priceNote: 'Modèle Gemini découvert',
        }));

      return res.json({
        valid: true,
        checkedAt: Date.now(),
        balanceNote: 'Clé API Gemini vérifiée',
        textModels: [...curatedGemText, ...extraText],
        imageModels: curatedGemImages,
      });
    }

    const trimmedKey = resolveApiKey(provider, apiKey);
    if (!trimmedKey) {
      return res.status(400).json({ valid: false, error: 'Clé API vide.' });
    }

    if (provider === 'openrouter') {
      const authRes = await fetch('https://openrouter.ai/api/v1/auth/key', {
        headers: { Authorization: `Bearer ${trimmedKey}` },
      });
      if (!authRes.ok) {
        return res.status(401).json({
          valid: false,
          error: 'Clé OpenRouter invalide ou refusée.',
        });
      }
      const authJson: any = await authRes.json().catch(() => ({}));
      const authData = authJson?.data || {};
      const balanceNote =
        typeof authData.limit_remaining === 'number'
          ? `Solde restant : $${authData.limit_remaining.toFixed(2)}`
          : authData.is_free_tier
          ? 'Compte gratuit vérifié'
          : 'Clé OpenRouter valide';

      const [textRes, imgRes] = await Promise.all([
        fetch('https://openrouter.ai/api/v1/models', {
          headers: { Authorization: `Bearer ${trimmedKey}` },
        }),
        fetch('https://openrouter.ai/api/v1/models?output_modalities=image', {
          headers: { Authorization: `Bearer ${trimmedKey}` },
        }),
      ]);

      const textJson: any = textRes.ok ? await textRes.json() : { data: [] };
      const imgJson: any = imgRes.ok ? await imgRes.json() : { data: [] };

      const rawTextList: any[] = Array.isArray(textJson.data) ? textJson.data : [];
      const textModels = rawTextList
        .filter((m) => {
          const out = m.architecture?.output_modalities;
          return !Array.isArray(out) || out.includes('text');
        })
        .map((m) => {
          const supportedParams: string[] = Array.isArray(m.supported_parameters)
            ? m.supported_parameters
            : [];
          const inputMods: string[] = Array.isArray(m.architecture?.input_modalities)
            ? m.architecture.input_modalities
            : [];
          const isFree =
            Number(m.pricing?.prompt || 0) === 0 && Number(m.pricing?.completion || 0) === 0;
          return {
            id: m.id,
            name: m.name || m.id,
            provider: 'openrouter' as const,
            contextLength: m.context_length || undefined,
            capabilities: {
              tools: supportedParams.includes('tools'),
              vision: inputMods.includes('image'),
              thinking:
                supportedParams.includes('reasoning') ||
                supportedParams.includes('include_reasoning') ||
                /deepseek-r1|qwq|thinking|reasoning|\bo1\b|\bo3\b/i.test(m.id),
            },
            pricingTier: isFree ? ('free' as const) : ('paid' as const),
            priceNote: isFree ? 'Gratuit' : 'Payant (crédits)',
          };
        });

      const rawImgList: any[] = Array.isArray(imgJson.data) ? imgJson.data : [];
      const imageModels = rawImgList.map((m) => {
        const inputMods: string[] = Array.isArray(m.architecture?.input_modalities)
          ? m.architecture.input_modalities
          : [];
        const supportsImageInput = inputMods.includes('image');
        const isFree =
          Number(m.pricing?.image || 0) === 0 && Number(m.pricing?.prompt || 0) === 0;
        return {
          id: m.id,
          name: m.name || m.id,
          provider: 'openrouter' as const,
          supportsImageInput,
          maxReferenceImages: supportsImageInput ? 3 : 0,
          pricingTier: isFree ? ('free' as const) : ('paid' as const),
          priceNote: isFree ? 'Gratuit' : 'Payant (crédits)',
          description: supportsImageInput
            ? 'Accepte des portraits de référence en entrée + prompt.'
            : 'Génération à partir du prompt texte uniquement.',
        };
      });

      return res.json({
        valid: true,
        checkedAt: Date.now(),
        balanceNote,
        textModels,
        imageModels,
      });
    }

    if (provider === 'groq') {
      const groqRes = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${trimmedKey}` },
      });
      if (!groqRes.ok) {
        return res.status(401).json({
          valid: false,
          error: 'Clé Groq invalide ou expirée.',
        });
      }
      const groqJson: any = await groqRes.json();
      const rawList: any[] = Array.isArray(groqJson.data) ? groqJson.data : [];
      const textModels = rawList
        .filter((m) => m.active !== false && !/whisper|playai-tts|orpheus|distil-whisper/i.test(m.id))
        .map((m) => ({
          id: m.id,
          name: m.id,
          provider: 'groq' as const,
          contextLength: m.context_window || 131072,
          capabilities: {
            tools: !/guard/i.test(m.id),
            vision: /vision|llama-4|scout|maverick/i.test(m.id),
            thinking: /deepseek-r1|qwq|qwen3|gpt-oss/i.test(m.id),
          },
          pricingTier: 'free' as const,
          priceNote: 'Quota Groq · Ultra-rapide',
        }));

      return res.json({
        valid: true,
        checkedAt: Date.now(),
        balanceNote: `${textModels.length} modèles Groq actifs`,
        textModels,
        imageModels: [],
      });
    }

    if (provider === 'nanogpt') {
      const balRes = await fetch('https://nano-gpt.com/api/check-balance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': trimmedKey,
          Authorization: `Bearer ${trimmedKey}`,
        },
        body: JSON.stringify({}),
      });

      if (balRes.status === 401 || balRes.status === 403) {
        return res.status(401).json({
          valid: false,
          error: 'Clé API NanoGPT invalide ou refusée.',
        });
      }
      const balJson: any = balRes.ok ? await balRes.json().catch(() => ({})) : {};
      const balVal =
        typeof balJson.balance === 'number'
          ? balJson.balance
          : typeof balJson.usd_balance === 'number'
          ? balJson.usd_balance
          : null;
      const balanceNote =
        balVal !== null ? `Clé valide · Solde crédits : $${Number(balVal).toFixed(2)}` : 'Clé NanoGPT vérifiée';

      const nanoHeaders = {
        Authorization: `Bearer ${trimmedKey}`,
        'x-api-key': trimmedKey,
      };

      const [subModelsRes, allModelsRes, imgModelsRes1] = await Promise.all([
        fetch('https://nano-gpt.com/api/subscription/v1/models?detailed=true', {
          headers: nanoHeaders,
        }).catch(() => null),
        fetch('https://nano-gpt.com/api/v1/models?detailed=true', {
          headers: nanoHeaders,
        }).catch(() => null),
        fetch('https://nano-gpt.com/api/v1/images/models?detailed=true', {
          headers: nanoHeaders,
        }).catch(() => null),
      ]);

      let imgModelsRes = imgModelsRes1;
      if (!imgModelsRes || !imgModelsRes.ok) {
        imgModelsRes = await fetch('https://nano-gpt.com/api/v1/image-models?detailed=true', {
          headers: nanoHeaders,
        }).catch(() => null);
      }

      const subJson: any =
        subModelsRes && subModelsRes.ok ? await subModelsRes.json().catch(() => ({ data: [] })) : { data: [] };
      const allJson: any =
        allModelsRes && allModelsRes.ok ? await allModelsRes.json().catch(() => ({ data: [] })) : { data: [] };
      const imgJson: any =
        imgModelsRes && imgModelsRes.ok ? await imgModelsRes.json().catch(() => ({ data: [] })) : { data: [] };

      const extractList = (payload: any): any[] => {
        if (Array.isArray(payload)) return payload;
        if (Array.isArray(payload?.data)) return payload.data;
        if (Array.isArray(payload?.models)) return payload.models;
        return [];
      };

      const subList = extractList(subJson);
      const subIdSet = new Set<string>(subList.map((m: any) => m.id || m.model || '').filter(Boolean));
      const rawAllList = extractList(allJson).length > 0 ? extractList(allJson) : subList;

      const mergedMap = new Map<string, any>();
      for (const m of subList) {
        const id = m.id || m.model;
        if (id) mergedMap.set(id, { ...m, id, _inSub: true });
      }
      for (const m of rawAllList) {
        const id = m.id || m.model;
        if (!id) continue;
        const prev = mergedMap.get(id);
        mergedMap.set(id, { ...m, ...prev, id, _inSub: Boolean(prev?._inSub || subIdSet.has(id)) });
      }

      const textModels = Array.from(mergedMap.values())
        .filter((m) => {
          const idLower = String(m.id || '').toLowerCase();
          if (/whisper|tts|embedding|^hidream|^chroma|^z-image|^qwen-image|^flux|^sdxl/i.test(idLower)) {
            return false;
          }
          const outMods: string[] = Array.isArray(m.architecture?.output_modalities)
            ? m.architecture.output_modalities
            : [];
          if (outMods.length > 0 && !outMods.includes('text')) return false;
          return true;
        })
        .sort((a, b) => {
          const subDiff = Number(b._inSub) - Number(a._inSub);
          if (subDiff !== 0) return subDiff;
          return String(a.name || a.id).localeCompare(String(b.name || b.id));
        })
        .map((m) => {
          const inSub =
            Boolean(m._inSub) ||
            Boolean(m.subscription_included) ||
            Boolean(m.included_in_subscription) ||
            (Array.isArray(m.supported_service_tiers) && m.supported_service_tiers.includes('subscription'));
          const caps = m.capabilities || {};
          const params: string[] = Array.isArray(m.supported_parameters) ? m.supported_parameters : [];
          const inputMods: string[] = Array.isArray(m.input_modalities)
            ? m.input_modalities
            : Array.isArray(m.architecture?.input_modalities)
            ? m.architecture.input_modalities
            : [];
          const idAndName = `${m.id} ${m.name || ''}`;

          const hasTools =
            typeof caps.tools === 'boolean'
              ? caps.tools
              : typeof caps.tool_calling === 'boolean'
              ? caps.tool_calling
              : params.length > 0
              ? params.includes('tools')
              : !/r1-zero|base\b/i.test(idAndName);

          const hasVision =
            typeof caps.vision === 'boolean'
              ? caps.vision
              : inputMods.length > 0
              ? inputMods.includes('image')
              : /vision|\bvl\b|gpt-4|gpt-5|claude-3|claude-4|sonnet|opus|gemini|pixtral|llama-4|qwen.*vl|internvl/i.test(
                  idAndName
                );

          const hasThinking =
            typeof caps.reasoning === 'boolean'
              ? caps.reasoning
              : typeof caps.thinking === 'boolean'
              ? caps.thinking
              : params.includes('reasoning') ||
                params.includes('include_reasoning') ||
                /r1|reasoner|thinking|qwq|\bo1\b|\bo3\b|\bo4\b|sonnet-4|opus-4|deepseek-v3\.2|deepseek-v4/i.test(
                  idAndName
                );

          return {
            id: m.id,
            name: m.name || m.id,
            provider: 'nanogpt' as const,
            contextLength: m.context_length || m.max_context_length || undefined,
            capabilities: {
              tools: hasTools,
              vision: hasVision,
              thinking: hasThinking,
            },
            pricingTier: inSub ? ('subscription' as const) : ('paid' as const),
            priceNote: inSub ? 'Inclus abo Pro 12$' : 'Payant (crédits)',
          };
        });

      const rawImgList: any[] = Array.isArray(imgJson.data)
        ? imgJson.data
        : Array.isArray(imgJson.models)
        ? imgJson.models
        : [];

      const NANOGPT_SUBSCRIPTION_IMAGE_IDS = new Set([
        'hidream',
        'chroma',
        'z-image-turbo',
        'z-image',
        'qwen-image',
        'qwen-image-plus',
      ]);

      const curatedNanoImageModels = [
        {
          id: 'qwen-image',
          name: 'Qwen-Image (Inclus Abo Pro 12$)',
          provider: 'nanogpt' as const,
          supportsImageInput: true,
          maxReferenceImages: 3,
          pricingTier: 'subscription' as const,
          priceNote: 'Inclus abo Pro 12$',
          description: 'Modèle inclus abo Pro compatible persévérance des visages (jusqu’à 3 références).',
        },
        {
          id: 'hidream',
          name: 'HiDream (Inclus Abo Pro 12$)',
          provider: 'nanogpt' as const,
          supportsImageInput: false,
          maxReferenceImages: 0,
          pricingTier: 'subscription' as const,
          priceNote: 'Inclus abo Pro 12$',
          description: 'Modèle esthétique polyvalent inclus dans l’abonnement Pro. Prompt texte.',
        },
        {
          id: 'chroma',
          name: 'Chroma (Inclus Abo Pro 12$)',
          provider: 'nanogpt' as const,
          supportsImageInput: false,
          maxReferenceImages: 0,
          pricingTier: 'subscription' as const,
          priceNote: 'Inclus abo Pro 12$',
          description: 'Rendu artistique et éclairages riches inclus dans l’abonnement Pro.',
        },
        {
          id: 'z-image-turbo',
          name: 'Z-Image Turbo (Inclus Abo Pro 12$)',
          provider: 'nanogpt' as const,
          supportsImageInput: false,
          maxReferenceImages: 0,
          pricingTier: 'subscription' as const,
          priceNote: 'Inclus abo Pro 12$',
          description: 'Génération photoréaliste rapide incluse dans l’abonnement Pro.',
        },
      ];

      let imageModels = rawImgList.map((m) => {
        const id = m.id || m.model || m.slug;
        const lowerId = String(id || '').toLowerCase();
        const apiSubFlag =
          Boolean(m.subscription_included) ||
          Boolean(m.included_in_subscription) ||
          Boolean(m.subscription) ||
          (Array.isArray(m.supported_service_tiers) && m.supported_service_tiers.includes('subscription'));
        const isSubscription = apiSubFlag || NANOGPT_SUBSCRIPTION_IMAGE_IDS.has(lowerId);

        const caps = m.capabilities || {};
        const inputMods: string[] = Array.isArray(m.input_modalities) ? m.input_modalities : [];
        const supportsImageInput =
          Boolean(caps.image_input || caps.img2img || m.supports_image_input || m.img2img) ||
          inputMods.includes('image') ||
          /kontext|edit|qwen-image|seededit|gpt-image|nano-banana|gemini|flux-2|omni/i.test(lowerId);

        return {
          id,
          name: m.name || id,
          provider: 'nanogpt' as const,
          supportsImageInput,
          maxReferenceImages: supportsImageInput ? Math.min(3, Number(m.max_images) || 3) : 0,
          pricingTier: isSubscription ? ('subscription' as const) : ('paid' as const),
          priceNote: isSubscription ? 'Inclus abo Pro 12$' : 'Payant (crédits)',
          description:
            m.description ||
            (supportsImageInput
              ? 'Compatible persévérance : accepte jusqu’à 3 portraits en entrée + prompt.'
              : 'Génération par prompt texte uniquement.'),
        };
      });

      if (imageModels.length === 0) {
        imageModels = [
          ...curatedNanoImageModels,
          {
            id: 'flux-kontext-pro',
            name: 'FLUX Kontext Pro',
            provider: 'nanogpt' as const,
            supportsImageInput: true,
            maxReferenceImages: 3,
            pricingTier: 'paid' as const,
            priceNote: 'Payant (crédits)',
            description: 'Édition & persévérance haute fidélité à partir de portraits de référence.',
          },
          {
            id: 'flux-pro',
            name: 'FLUX.1 Pro',
            provider: 'nanogpt' as const,
            supportsImageInput: false,
            maxReferenceImages: 0,
            pricingTier: 'paid' as const,
            priceNote: 'Payant (crédits)',
            description: 'Photoréalisme cinématographique haute précision.',
          },
          {
            id: 'gpt-image-1',
            name: 'GPT Image 1',
            provider: 'nanogpt' as const,
            supportsImageInput: true,
            maxReferenceImages: 3,
            pricingTier: 'paid' as const,
            priceNote: 'Payant (crédits)',
            description: 'Multimodal : accepte plusieurs images de référence en entrée.',
          },
        ];
      } else {
        imageModels.sort((a, b) => {
          const scoreA = (a.pricingTier === 'subscription' ? 2 : 0) + (a.supportsImageInput ? 1 : 0);
          const scoreB = (b.pricingTier === 'subscription' ? 2 : 0) + (b.supportsImageInput ? 1 : 0);
          return scoreB - scoreA;
        });
      }

      return res.json({
        valid: true,
        checkedAt: Date.now(),
        balanceNote,
        textModels,
        imageModels,
      });
    }

    return res.status(400).json({ valid: false, error: `Fournisseur non pris en charge : ${provider}` });
  } catch (err: any) {
    console.error('Provider Models Discovery Error:', err);
    return res.status(500).json({
      valid: false,
      error: err.message || 'Impossible de contacter le fournisseur.',
    });
  }
});

// ============================================================================
// Génération d'image avec persévérance jusqu'à 3 visages + stockage physique PNG/JPG
// ============================================================================
function buildIdentityPreservationPrompt(
  basePrompt: string,
  tagsSuffix: string,
  resolvedRefs: { ref: { name: string; visualTraits?: string }; idx: number }[]
): string {
  if (resolvedRefs.length === 0) {
    return `${basePrompt}${tagsSuffix}. High detail cinematic illustration, no text overlays, no watermarks.`;
  }
  const refNotes = resolvedRefs.map((item, i) => {
    const cleanTraits = (item.ref.visualTraits || '').trim().slice(0, 180);
    return `Picture ${i + 1} is ${item.ref.name}${cleanTraits ? ` (${cleanTraits})` : ''}`;
  });
  if (resolvedRefs.length === 1) {
    return (
      `${refNotes[0]}. ` +
      `Keep the exact face, facial bone structure, eyes, hair color, hairstyle, and apparent age of the person from Picture 1, ` +
      `discarding the original portrait background and framing. ` +
      `Scene: ${basePrompt}${tagsSuffix}. Medium close-up / waist-up shot, face clearly lit and visible, cinematic realism, no text overlays.`
    );
  }
  return (
    `${refNotes.join('; ')}. ` +
    `IDENTITY LOCK: Strictly preserve each character's exact face, facial features, hair color, hairstyle, and apparent age from their matching Picture (${resolvedRefs
      .map((item, i) => `Picture ${i + 1} = ${item.ref.name}`)
      .join(', ')}). ` +
    `Discard all original studio backgrounds. Compose as a medium shot (waist-up / three-quarter distance) so every referenced face is large, sharp, well-lit, and seen from front or three-quarter view (never turned away from camera). ` +
    `Scene: ${basePrompt}${tagsSuffix}. Coherent unified lighting, high-detail cinematic realism, no text overlays.`
  );
}

function resolveNanoGptSize(modelId: string, aspectRatio: string): string {
  const lower = (modelId || '').toLowerCase();
  if (lower.includes('z-image')) {
    if (aspectRatio === '16:9') return '1280*720';
    if (aspectRatio === '4:3') return '1024*768';
    if (aspectRatio === '3:4') return '768*1024';
    return '1024*1024';
  }
  if (lower.includes('hidream')) {
    if (aspectRatio === '16:9') return '1344x768';
    if (aspectRatio === '4:3') return '1168x880';
    if (aspectRatio === '3:4') return '880x1168';
    return '1024x1024';
  }
  if (aspectRatio === '16:9') return '1344x768';
  if (aspectRatio === '4:3') return '1024x768';
  if (aspectRatio === '3:4') return '768x1024';
  return '1024x1024';
}

app.post('/api/generate-image', sensitiveApiLimiter, async (req, res) => {
  try {
    const {
      prompt,
      imageProvider,
      nanogptKey,
      nanogptImageModel,
      openrouterKey,
      openrouterImageModel,
      geminiKey,
      geminiImageModel,
      referenceImages,
      aspectRatio,
      styleTags,
    } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: 'Le prompt image est requis.' });
    }

    const tagsSuffix =
      Array.isArray(styleTags) && styleTags.length > 0
        ? `, visual atmosphere & style tags: ${styleTags.join(', ')}`
        : '';

    const refs: { name: string; url: string; visualTraits?: string }[] = Array.isArray(referenceImages)
      ? referenceImages.slice(0, 3)
      : [];

    const resolvedRefs = refs
      .map((ref, idx) => {
        const inline = resolveImageToInlineData(ref.url);
        return { ref, idx, inline };
      })
      .filter((item) => item.inline !== null);

    const effectiveImageProvider = imageProvider || 'nanogpt';

    // 1. Moteur NanoGPT Image (aligné AuraAI : /api/v1/images/generations + imageDataUrl + imageDataUrls)
    if (effectiveImageProvider === 'nanogpt') {
      const resolvedNanoKey = resolveApiKey('nanogpt', nanogptKey);
      if (!resolvedNanoKey) {
        return res.status(400).json({ error: 'La clé API NanoGPT est requise pour générer avec NanoGPT.' });
      }
      const selectedModel = (nanogptImageModel || 'qwen-image').trim();
      let fullPrompt = buildIdentityPreservationPrompt(prompt, tagsSuffix, resolvedRefs);
      if (/z-image/i.test(selectedModel) && fullPrompt.length > 1180) {
        fullPrompt = fullPrompt.slice(0, 1180);
      }

      const imageDataUrls = resolvedRefs.map(
        (r) => `data:${r.inline!.mimeType};base64,${r.inline!.data}`
      );
      const nanoBody: any = {
        model: selectedModel,
        prompt: fullPrompt,
        n: 1,
        size: resolveNanoGptSize(selectedModel, aspectRatio || '1:1'),
      };
      if (imageDataUrls.length === 1) {
        nanoBody.imageDataUrl = imageDataUrls[0];
      } else if (imageDataUrls.length >= 2) {
        nanoBody.imageDataUrls = imageDataUrls;
      }

      let nanoRes = await fetch('https://nano-gpt.com/api/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resolvedNanoKey}`,
          'x-api-key': resolvedNanoKey,
        },
        body: JSON.stringify(nanoBody),
      });

      // Fallback sans références uniquement si le modèle choisi n'accepte pas img2img (erreur 400/422)
      if (!nanoRes.ok && (nanoRes.status === 400 || nanoRes.status === 422) && imageDataUrls.length > 0) {
        delete nanoBody.imageDataUrl;
        delete nanoBody.imageDataUrls;
        nanoBody.prompt = `${prompt}${tagsSuffix}. High detail cinematic illustration.`;
        if (/z-image/i.test(selectedModel) && nanoBody.prompt.length > 1180) {
          nanoBody.prompt = nanoBody.prompt.slice(0, 1180);
        }
        nanoRes = await fetch('https://nano-gpt.com/api/v1/images/generations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resolvedNanoKey}`,
            'x-api-key': resolvedNanoKey,
          },
          body: JSON.stringify(nanoBody),
        });
      }

      if (!nanoRes.ok) {
        const errText = await nanoRes.text();
        return res.status(nanoRes.status).json({
          error: `Erreur NanoGPT Image (${nanoRes.status}) : ${errText}`,
        });
      }

      const nanoData = await nanoRes.json();
      const b64 = nanoData.data?.[0]?.b64_json;
      const remoteUrl = nanoData.data?.[0]?.url || nanoData.imageUrl;
      if (b64) {
        const localUrl = saveBase64ToDisk(`data:image/png;base64,${b64}`, 'nanogpt');
        return res.json({ imageUrl: localUrl });
      }
      if (remoteUrl) {
        if (typeof remoteUrl === 'string' && remoteUrl.startsWith('data:image/')) {
          return res.json({ imageUrl: saveBase64ToDisk(remoteUrl, 'nanogpt') });
        }
        const localUrl = await downloadRemoteImageToDisk(remoteUrl, 'nanogpt');
        return res.json({ imageUrl: localUrl });
      }
      return res.status(500).json({ error: 'NanoGPT n’a retourné aucune image.' });
    }

    // 2. Moteur OpenRouter Image
    if (effectiveImageProvider === 'openrouter') {
      const resolvedOrKey = resolveApiKey('openrouter', openrouterKey);
      if (!resolvedOrKey) {
        return res.status(400).json({ error: 'La clé API OpenRouter est requise pour ce moteur.' });
      }
      const contentParts: any[] = [];
      for (const item of resolvedRefs) {
        contentParts.push({
          type: 'image_url',
          image_url: {
            url: `data:${item.inline!.mimeType};base64,${item.inline!.data}`,
          },
        });
      }
      contentParts.push({
        type: 'text',
        text: buildIdentityPreservationPrompt(prompt, tagsSuffix, resolvedRefs),
      });

      const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resolvedOrKey}`,
          'HTTP-Referer': process.env.APP_URL || 'https://storyai.local',
          'X-Title': 'StoryAI Roleplay Studio',
        },
        body: JSON.stringify({
          model: openrouterImageModel || 'google/gemini-2.5-flash-image',
          modalities: ['image', 'text'],
          messages: [{ role: 'user', content: contentParts }],
        }),
      });

      if (!orRes.ok) {
        const errText = await orRes.text();
        return res.status(orRes.status).json({
          error: `Erreur OpenRouter Image (${orRes.status}) : ${errText}`,
        });
      }

      const orData: any = await orRes.json();
      const msg = orData.choices?.[0]?.message;
      const firstImage =
        msg?.images?.[0]?.image_url?.url ||
        msg?.images?.[0]?.url ||
        (typeof msg?.content === 'string' && msg.content.startsWith('data:image/') ? msg.content : null);

      if (firstImage) {
        if (firstImage.startsWith('data:image/')) {
          return res.json({ imageUrl: saveBase64ToDisk(firstImage, 'openrouter') });
        }
        const localUrl = await downloadRemoteImageToDisk(firstImage, 'openrouter');
        return res.json({ imageUrl: localUrl });
      }
      return res.status(500).json({ error: 'Aucune image retournée par le modèle OpenRouter sélectionné.' });
    }

    // 3. Moteur Gemini Multimodal avec persévérance jusqu'à 3 portraits de référence (clé utilisateur en coffre serveur)
    const ai = getGeminiClient(geminiKey);
    const parts: any[] = [];
    for (const item of resolvedRefs) {
      parts.push({ inlineData: item.inline });
    }
    const fullPrompt = buildIdentityPreservationPrompt(prompt, tagsSuffix, resolvedRefs);
    parts.push({ text: fullPrompt });

    const imgResponse = await ai.models.generateContent({
      model: geminiImageModel || 'gemini-3.1-flash-lite-image',
      contents: { parts },
      config: {
        imageConfig: {
          aspectRatio: aspectRatio || '1:1',
        },
      },
    });

    for (const part of imgResponse.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        const base64 = part.inlineData.data;
        const mime = part.inlineData.mimeType || 'image/jpeg';
        const localUrl = saveBase64ToDisk(`data:${mime};base64,${base64}`, 'gemini');
        return res.json({ imageUrl: localUrl });
      }
    }

    return res.status(500).json({ error: 'Aucune image retournée par le modèle.' });
  } catch (err: any) {
    console.error('Image Gen Error:', err);
    return res.status(500).json({ error: err.message || 'Échec de la génération d’image.' });
  }
});

// Middleware Vite en développement / fichiers statiques en production
if (process.env.NODE_ENV !== 'production') {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(__dirname, 'dist')));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`StoryAI server running on http://localhost:${PORT}`);
});
