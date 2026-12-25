'use strict';
/**
 * PDP BOOM - storage layer.
 *
 * Primary driver: `node:sqlite` (built into Node >= 22.5) -> a real SQLite file.
 * Fallback driver: a small JSON document store (Node 18/20 without node:sqlite)
 * with an identical API, so the app runs on any modern Node without npm install.
 *
 * The API is deliberately tiny and table-oriented; all domain logic lives in
 * repo.js. Values are bound with prepared statements (no string interpolation
 * of user data), which keeps SQLite writes injection-safe.
 */

const fs = require('node:fs');
const path = require('node:path');
const config = require('./env');

let DatabaseSync = null;
let sqliteLoadError = null;
try {
  // eslint-disable-next-line global-require
  ({ DatabaseSync } = require('node:sqlite'));
} catch (err) {
  sqliteLoadError = err;
  DatabaseSync = null;
}

const TABLES = ['players', 'transactions', 'rounds', 'achievements'];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  balance INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  daily_last_day TEXT,
  daily_last_claim_at INTEGER,
  daily_streak INTEGER NOT NULL DEFAULT 0,
  daily_total_claims INTEGER NOT NULL DEFAULT 0,
  distinct_bonus_days INTEGER NOT NULL DEFAULT 0,
  rounds_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  best_multiplier REAL NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  total_staked INTEGER NOT NULL DEFAULT 0,
  total_returned INTEGER NOT NULL DEFAULT 0,
  total_bonus INTEGER NOT NULL DEFAULT 0,
  total_rewarded INTEGER NOT NULL DEFAULT 0,
  total_lost INTEGER NOT NULL DEFAULT 0,
  total_withdrawn INTEGER NOT NULL DEFAULT 0,
  ai_used INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_players_token ON players(token);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  prev_balance INTEGER NOT NULL,
  new_balance INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  created_at INTEGER NOT NULL,
  day TEXT NOT NULL,
  round_id TEXT,
  note TEXT
);
CREATE INDEX IF NOT EXISTS idx_tx_player ON transactions(player_id, created_at);

CREATE TABLE IF NOT EXISTS rounds (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  cells INTEGER NOT NULL,
  bombs INTEGER NOT NULL,
  stake INTEGER NOT NULL,
  safe_revealed INTEGER NOT NULL DEFAULT 0,
  revealed TEXT NOT NULL DEFAULT '[]',
  bombs_json TEXT NOT NULL,
  multiplier REAL NOT NULL DEFAULT 1,
  payout INTEGER NOT NULL DEFAULT 0,
  net INTEGER NOT NULL DEFAULT 0,
  result TEXT NOT NULL DEFAULT 'active',
  status TEXT NOT NULL DEFAULT 'active',
  house_edge REAL NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  comment TEXT
);
CREATE INDEX IF NOT EXISTS idx_rounds_player ON rounds(player_id, started_at);

CREATE TABLE IF NOT EXISTS achievements (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  achievement_id TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_ach_player ON achievements(player_id);
`;

/** SQLite cannot bind booleans/undefined - normalise everything. */
function bind(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number' && !Number.isFinite(value)) return 0;
  return value;
}

function ident(name) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) throw new Error(`Unsafe identifier: ${name}`);
  return name;
}

function ensureDir(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
}

/* -------------------------------------------------------------------------- */
/* SQLite driver                                                               */
/* -------------------------------------------------------------------------- */

function createSqliteDriver(file) {
  ensureDir(file);
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);

  const cache = new Map();
  const stmt = (sql) => {
    let s = cache.get(sql);
    if (!s) {
      s = db.prepare(sql);
      cache.set(sql, s);
    }
    return s;
  };

  return {
    driver: 'sqlite',
    label: 'SQLite (node:sqlite)',
    file,
    all(table) {
      return stmt(`SELECT * FROM ${ident(table)}`).all();
    },
    get(table, id) {
      return stmt(`SELECT * FROM ${ident(table)} WHERE id = ?`).get(id) ?? null;
    },
    getBy(table, column, value) {
      return stmt(`SELECT * FROM ${ident(table)} WHERE ${ident(column)} = ?`).get(bind(value)) ?? null;
    },
    insert(table, obj) {
      const keys = Object.keys(obj);
      const cols = keys.map(ident).join(', ');
      const marks = keys.map(() => '?').join(', ');
      const values = keys.map((k) => bind(obj[k]));
      stmt(`INSERT OR REPLACE INTO ${ident(table)} (${cols}) VALUES (${marks})`).run(...values);
      return obj;
    },
    update(table, id, patch) {
      const keys = Object.keys(patch);
      if (!keys.length) return;
      const sets = keys.map((k) => `${ident(k)} = ?`).join(', ');
      const values = keys.map((k) => bind(patch[k]));
      stmt(`UPDATE ${ident(table)} SET ${sets} WHERE id = ?`).run(...values, id);
    },
    remove(table, id) {
      stmt(`DELETE FROM ${ident(table)} WHERE id = ?`).run(id);
    },
    count(table) {
      const row = stmt(`SELECT COUNT(*) AS n FROM ${ident(table)}`).get();
      return Number(row?.n ?? 0);
    },
    flush() {},
    reset() {
      for (const t of TABLES) db.exec(`DELETE FROM ${ident(t)};`);
    },
    close() {
      try {
        cache.clear();
        db.close();
      } catch {
        /* already closed */
      }
    },
    raw: db,
  };
}

/* -------------------------------------------------------------------------- */
/* JSON driver (fallback for Node < 22.5)                                      */
/* -------------------------------------------------------------------------- */

function createJsonDriver(file) {
  ensureDir(file);
  let doc = {};
  try {
    doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    doc = {};
  }
  for (const t of TABLES) if (!Array.isArray(doc[t])) doc[t] = [];

  let timer = null;
  const persistNow = () => {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(doc));
    fs.renameSync(tmp, file);
  };
  const schedule = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try {
        persistNow();
      } catch (err) {
        console.error('[pdp-boom] JSON store write failed:', err.message);
      }
    }, 150);
    if (typeof timer.unref === 'function') timer.unref();
  };

  return {
    driver: 'json',
    label: 'JSON document store (fallback)',
    file,
    all(table) {
      return doc[ident(table)].slice();
    },
    get(table, id) {
      return doc[ident(table)].find((r) => r.id === id) ?? null;
    },
    getBy(table, column, value) {
      return doc[ident(table)].find((r) => r[column] === bind(value)) ?? null;
    },
    insert(table, obj) {
      const rows = doc[ident(table)];
      const copy = { ...obj };
      for (const k of Object.keys(copy)) copy[k] = bind(copy[k]);
      const idx = rows.findIndex((r) => r.id === copy.id);
      if (idx >= 0) rows[idx] = copy;
      else rows.push(copy);
      schedule();
      return copy;
    },
    update(table, id, patch) {
      const rows = doc[ident(table)];
      const idx = rows.findIndex((r) => r.id === id);
      if (idx < 0) return;
      for (const [k, v] of Object.entries(patch)) rows[idx][k] = bind(v);
      schedule();
    },
    remove(table, id) {
      const rows = doc[ident(table)];
      const idx = rows.findIndex((r) => r.id === id);
      if (idx >= 0) rows.splice(idx, 1);
      schedule();
    },
    count(table) {
      return doc[ident(table)].length;
    },
    flush() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      persistNow();
    },
    reset() {
      for (const t of TABLES) doc[t] = [];
      persistNow();
    },
    close() {
      try {
        this.flush();
      } catch {
        /* ignore */
      }
    },
  };
}

/* -------------------------------------------------------------------------- */

function openDatabase() {
  if (DatabaseSync) {
    const file = path.join(config.DATA_DIR, 'pdp-boom.sqlite');
    try {
      return createSqliteDriver(file);
    } catch (err) {
      console.error('[pdp-boom] SQLite unavailable, falling back to JSON store:', err.message);
    }
  }
  const file = path.join(config.DATA_DIR, 'pdp-boom.json');
  const driver = createJsonDriver(file);
  if (sqliteLoadError) {
    driver.note = `node:sqlite not available on Node ${process.version}`;
  }
  return driver;
}

module.exports = { openDatabase, TABLES };
