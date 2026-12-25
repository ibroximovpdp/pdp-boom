'use strict';
/**
 * PDP BOOM - tiny .env reader + central config.
 * Zero dependencies: we parse the file ourselves so `npm install` is optional.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

/** Parse a .env file into a plain object. Missing file -> {}. */
function parseEnvFile(file) {
  const out = {};
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return out;
  }
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length > 1) ||
      (value.startsWith("'") && value.endsWith("'") && value.length > 1)
    ) {
      value = value.slice(1, -1);
    }
    if (key) out[key] = value;
  }
  return out;
}

// .env values never override real process environment variables.
const fileEnv = parseEnvFile(path.join(ROOT, '.env'));
for (const [key, value] of Object.entries(fileEnv)) {
  if (process.env[key] === undefined) process.env[key] = value;
}

function num(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function str(name, fallback) {
  const raw = process.env[name];
  return raw === undefined || raw === '' ? fallback : raw;
}

function bool(name, fallback) {
  const raw = String(process.env[name] ?? '').trim().toLowerCase();
  if (!raw) return fallback;
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}

const GROQ_API_KEY = str('GROQ_API_KEY', '').trim();

/**
 * Heuristic: official Groq keys start with "gsk_". Anything else is almost
 * certainly a placeholder, so we skip network calls instead of waiting for a
 * guaranteed 401 on every request. Override with AI_FORCE=1.
 */
function keyLooksReal(key) {
  return /^gsk_[A-Za-z0-9_-]{20,}$/.test(key);
}

const AI_FORCE = bool('AI_FORCE', false);
const AI_KEY_PRESENT = GROQ_API_KEY.length > 0;
const AI_KEY_SHAPE_OK = keyLooksReal(GROQ_API_KEY);
const AI_ENABLED = AI_KEY_PRESENT && (AI_KEY_SHAPE_OK || AI_FORCE);

const config = {
  ROOT,
  PORT: num('PORT', 4321),
  HOST: str('HOST', '127.0.0.1'),
  CORS_ORIGIN: str('CORS_ORIGIN', ''),

  /* ------------------------------------------------------------------ Groq AI
   * The AI provider is Groq (https://console.groq.com/docs). Its API is
   * OpenAI-compatible:  POST {GROQ_BASE_URL}/chat/completions
   * The key is read here and used only by server/ai.js.
   */
  GROQ_API_KEY,
  GROQ_BASE_URL: str('GROQ_BASE_URL', 'https://api.groq.com/openai/v1').replace(/\/+$/, ''),
  // Empty means "auto-detect from GET /models" - the safest default because
  // Groq retires models regularly and a stale hardcoded id would 404.
  GROQ_MODEL: str('GROQ_MODEL', '').trim(),
  GROQ_MODEL_CANDIDATES: str(
    'GROQ_MODEL_CANDIDATES',
    [
      // Current Groq chat models first (verified available), then ids that may
      // exist on other accounts/regions. Availability is re-checked at runtime.
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'qwen/qwen3.8-27b',
      'allam-2-7b',
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'gemma2-9b-it',
    ].join(','),
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  AI_TIMEOUT_MS: Math.max(2000, num('AI_TIMEOUT_MS', 20000)),
  AI_MAX_TOKENS: Math.max(64, Math.min(4000, num('AI_MAX_TOKENS', 600))),
  AI_FORCE,
  AI_ENABLED,
  AI_KEY_PRESENT,
  AI_KEY_SHAPE_OK,

  HOUSE_EDGE: Math.min(0.5, Math.max(0, num('HOUSE_EDGE', 0.02))),
  STARTING_BALANCE: Math.max(0, Math.floor(num('STARTING_BALANCE', 1000))),
  DAILY_BONUS: Math.max(1, Math.floor(num('DAILY_BONUS', 100))),
  MIN_STAKE: Math.max(1, Math.floor(num('MIN_STAKE', 10))),
  WITHDRAW_MIN_BALANCE: Math.max(0, Math.floor(num('WITHDRAW_MIN_BALANCE', 500))),

  DATA_DIR: path.resolve(ROOT, str('DATA_DIR', 'data')),
  SEED_DEMO_LEADERBOARD: bool('SEED_DEMO_LEADERBOARD', true),

  PUBLIC_DIR: path.join(ROOT, 'public'),
  TIMEZONE: 'Asia/Tashkent',
  APP_NAME: 'PDP BOOM',
  APP_CREATOR: 'Abdumalik Ibroximov',
  VERSION: '1.0.0',

  // AI provider metadata (safe to show in the UI - never contains the key).
  AI_PROVIDER: 'groq',
  AI_PROVIDER_LABEL: 'Groq',
  AI_DOCS_URL: 'https://console.groq.com/docs',
  AI_KEYS_URL: 'https://console.groq.com/keys',
};

/** Never log the key itself - only its shape and configuration state. */
config.aiStatus = () => {
  const base = {
    provider: config.AI_PROVIDER,
    providerLabel: config.AI_PROVIDER_LABEL,
    keyPresent: AI_KEY_PRESENT,
    keyFormatOk: AI_KEY_SHAPE_OK,
    model: config.GROQ_MODEL || null, // null => auto-detect at runtime
    modelIsAuto: !config.GROQ_MODEL,
    baseUrl: config.GROQ_BASE_URL,
  };
  if (!AI_KEY_PRESENT) return { ...base, enabled: false, reason: 'missing_key' };
  if (!AI_KEY_SHAPE_OK && !AI_FORCE) return { ...base, enabled: false, reason: 'key_format' };
  return { ...base, enabled: true, reason: 'ok' };
};

module.exports = config;
