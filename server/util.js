'use strict';
/**
 * PDP BOOM - shared helpers (time in Asia/Tashkent, ids, rounding).
 */

const crypto = require('node:crypto');

const TZ = 'Asia/Tashkent';

const partsFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/** Calendar/time parts of an instant, evaluated in Asia/Tashkent (UTC+5, no DST). */
function tashkentParts(ms = Date.now()) {
  const out = {};
  for (const part of partsFmt.formatToParts(new Date(ms))) {
    if (part.type !== 'literal') out[part.type] = part.value;
  }
  let hour = Number(out.hour);
  if (hour === 24) hour = 0; // some ICU builds return 24 for midnight
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour,
    minute: Number(out.minute),
    second: Number(out.second),
  };
}

/** "YYYY-MM-DD" for the current (or given) Uzbekistan calendar day. */
function tashkentDay(ms = Date.now()) {
  const p = tashkentParts(ms);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** "HH:mm" Uzbekistan time. */
function tashkentClock(ms = Date.now()) {
  const p = tashkentParts(ms);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/** Offset of Asia/Tashkent from UTC in minutes (always +300 today, computed safely). */
function tashkentOffsetMinutes(ms = Date.now()) {
  const p = tashkentParts(ms);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

/** Instant of the next 00:00 Asia/Tashkent strictly after `ms`. */
function nextTashkentMidnight(ms = Date.now()) {
  const p = tashkentParts(ms);
  const offset = tashkentOffsetMinutes(ms);
  const localMidnight = Date.UTC(p.year, p.month - 1, p.day) - offset * 60000;
  return localMidnight + 24 * 60 * 60 * 1000;
}

/** ISO-8601 string with the +05:00 offset, for readable storage/logs. */
function tashkentIso(ms = Date.now()) {
  const p = tashkentParts(ms);
  const off = tashkentOffsetMinutes(ms);
  const sign = off >= 0 ? '+' : '-';
  const abs = Math.abs(off);
  return (
    `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}` +
    `T${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}:${String(p.second).padStart(2, '0')}` +
    `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`
  );
}

/** Sortable id: prefix + time + randomness. */
function uid(prefix) {
  const t = Date.now().toString(36).toUpperCase();
  const r = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${t}${r}`;
}

function token() {
  return crypto.randomBytes(32).toString('base64url');
}

/** Round half away from zero to `digits` decimals (money-friendly). */
function round(value, digits = 2) {
  if (!Number.isFinite(value)) return 0;
  const f = 10 ** digits;
  return Math.sign(value) * Math.round(Math.abs(value) * f + Number.EPSILON) / f;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toInt(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.trunc(n);
}

/** Safe JSON parse with fallback. */
function parseJson(text, fallback) {
  if (text === null || text === undefined) return fallback;
  if (typeof text === 'object') return text;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

module.exports = {
  TZ,
  tashkentParts,
  tashkentDay,
  tashkentClock,
  tashkentOffsetMinutes,
  nextTashkentMidnight,
  tashkentIso,
  uid,
  token,
  round,
  clamp,
  toInt,
  parseJson,
};
