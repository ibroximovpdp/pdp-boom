'use strict';
/** PDP BOOM - minimal HTTP helpers (no framework, no dependencies). */

const fs = require('node:fs');
const path = require('node:path');
const config = require('./env');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=(), payment=()',
  // No inline scripts: every <script> is a file served from this origin.
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
};

/**
 * Optional CORS. The recommended setup serves the frontend from this same
 * server (no CORS needed). If you host the UI elsewhere, list its origin in
 * CORS_ORIGIN in .env and these headers are added for that origin only -
 * never as a wildcard with credentials.
 */
function corsHeaders(req) {
  const allowList = String(config.CORS_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!allowList.length) return null;
  const origin = req.headers.origin;
  if (!origin) return null;
  const star = allowList.includes('*');
  if (!star && !allowList.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': star ? '*' : origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    ...(star ? {} : { 'Access-Control-Allow-Credentials': 'true' }),
    Vary: 'Origin',
  };
}

/** Attach CORS to every response of this request. Returns true for preflight. */
function applyCors(req, res) {
  const headers = corsHeaders(req);
  if (headers) {
    res._cors = headers;
    for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Content-Length': 0, ...(headers || {}) });
    res.end();
    return true;
  }
  return false;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS,
    ...(res._cors || {}),
  });
  res.end(body);
}

function sendError(res, status, code, detail) {
  sendJson(res, status, { ok: false, error: { code, detail: detail ?? null } });
}

function readJsonBody(req, limitBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(Object.assign(new Error('BODY_TOO_LARGE'), { code: 'BODY_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(Object.assign(new Error('BAD_JSON'), { code: 'BAD_JSON' }));
          return;
        }
        resolve(parsed);
      } catch {
        reject(Object.assign(new Error('BAD_JSON'), { code: 'BAD_JSON' }));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

function setCookie(res, name, value, { maxAge = 31536000, httpOnly = true, sameSite = 'Lax', path: cookiePath = '/' } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${cookiePath}`, `Max-Age=${maxAge}`, `SameSite=${sameSite}`];
  if (httpOnly) parts.push('HttpOnly');
  const existing = res.getHeader('Set-Cookie');
  const cookie = parts.join('; ');
  if (existing) {
    res.setHeader('Set-Cookie', Array.isArray(existing) ? [...existing, cookie] : [existing, cookie]);
  } else {
    res.setHeader('Set-Cookie', cookie);
  }
}

/** Static file server with traversal protection. */
function serveStatic(req, res, rootDir, urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath.split('?')[0]);
  } catch {
    sendError(res, 400, 'BAD_REQUEST');
    return true;
  }
  if (rel.includes('\0')) {
    sendError(res, 400, 'BAD_REQUEST');
    return true;
  }
  if (rel === '/' || rel === '') rel = '/index.html';
  const safeRel = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(rootDir, safeRel);
  const rootResolved = path.resolve(rootDir);

  if (filePath !== rootResolved && !filePath.startsWith(rootResolved + path.sep)) {
    sendError(res, 403, 'FORBIDDEN');
    return true;
  }

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (stat.isDirectory()) return false;

  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  // Revalidate every asset with an ETag: edits are picked up immediately and
  // unchanged files still answer 304, so nothing is re-downloaded.
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const headers = {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    ETag: etag,
    'Last-Modified': new Date(stat.mtimeMs).toUTCString(),
    ...SECURITY_HEADERS,
    ...(res._cors || {}),
  };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { 'Cache-Control': 'no-cache', ETag: etag, ...SECURITY_HEADERS });
    res.end();
    return true;
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  fs.createReadStream(filePath).pipe(res);
  return true;
}

/** Small in-memory rate limiter (per key) - protects the AI proxy. */
function createRateLimiter({ windowMs = 60000, max = 30 } = {}) {
  const hits = new Map();
  return function limit(key) {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now - entry.start > windowMs) {
      hits.set(key, { start: now, count: 1 });
      return { allowed: true, remaining: max - 1 };
    }
    entry.count += 1;
    if (entry.count > max) {
      return { allowed: false, remaining: 0, retryAfterMs: windowMs - (now - entry.start) };
    }
    return { allowed: true, remaining: max - entry.count };
  };
}

module.exports = {
  MIME,
  SECURITY_HEADERS,
  applyCors,
  corsHeaders,
  sendJson,
  sendError,
  readJsonBody,
  parseCookies,
  setCookie,
  serveStatic,
  createRateLimiter,
};
