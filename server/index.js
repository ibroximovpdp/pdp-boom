'use strict';
/**
 * PDP BOOM - local web server.
 *
 *   node server/index.js            start the app (http://localhost:4321)
 *   node server/index.js --reset-db delete the local database and start fresh
 *
 * Zero runtime dependencies: node:http + node:sqlite are built in.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const config = require('./env');
const ai = require('./ai');
const { openDatabase } = require('./db');
const { createRepo } = require('./repo');
const { createRoutes } = require('./routes');
const httpUtil = require('./http');

/* ------------------------------------------------------------ optional wipe */

function databaseFiles() {
  return [
    path.join(config.DATA_DIR, 'pdp-boom.sqlite'),
    `${path.join(config.DATA_DIR, 'pdp-boom.sqlite')}-wal`,
    `${path.join(config.DATA_DIR, 'pdp-boom.sqlite')}-shm`,
    path.join(config.DATA_DIR, 'pdp-boom.json'),
    `${path.join(config.DATA_DIR, 'pdp-boom.json')}.tmp`,
  ];
}

if (process.argv.includes('--reset-db')) {
  for (const file of databaseFiles()) {
    try {
      fs.unlinkSync(file);
      console.log(`[pdp-boom] removed ${path.relative(config.ROOT, file)}`);
    } catch {
      /* nothing to remove */
    }
  }
}

/* ----------------------------------------------------------------- storage */

const db = openDatabase();
const repo = createRepo(db);

/* ------------------------------------------- clearly-labelled demo profiles */
/**
 * The leaderboard is LOCAL. On a fresh install it would otherwise be empty, so
 * we optionally seed clearly labelled DEMO profiles (badge "DEMO" in the UI).
 * They never play, never hold real history and are never presented as real
 * PDP University students.
 */
const DEMO_PROFILES = [
  { name: 'Aziza K. (demo)', balance: 7420, rounds: 96, wins: 61, best: 12.4, streak: 9, bonusDays: 12 },
  { name: 'Javohir T. (demo)', balance: 5310, rounds: 141, wins: 84, best: 9.85, streak: 8, bonusDays: 18 },
  { name: 'Malika R. (demo)', balance: 4180, rounds: 63, wins: 41, best: 7.2, streak: 11, bonusDays: 9 },
  { name: 'Sardor B. (demo)', balance: 3960, rounds: 78, wins: 44, best: 15.6, streak: 7, bonusDays: 6 },
  { name: 'Nilufar S. (demo)', balance: 2870, rounds: 52, wins: 30, best: 5.4, streak: 6, bonusDays: 14 },
  { name: 'Bekzod A. (demo)', balance: 2140, rounds: 37, wins: 19, best: 4.1, streak: 5, bonusDays: 4 },
  { name: 'Dilnoza M. (demo)', balance: 1620, rounds: 24, wins: 13, best: 3.6, streak: 4, bonusDays: 3 },
  { name: 'Rustam Q. (demo)', balance: 980, rounds: 18, wins: 8, best: 2.9, streak: 3, bonusDays: 2 },
];

function seedDemoLeaderboard() {
  if (!config.SEED_DEMO_LEADERBOARD) return 0;
  if (repo.players.demo().length > 0) return 0;
  for (const demo of DEMO_PROFILES) {
    const player = repo.players.create({ name: demo.name, balance: demo.balance, isDemo: true });
    repo.players.update(player.id, {
      rounds_played: demo.rounds,
      wins: demo.wins,
      losses: Math.max(0, demo.rounds - demo.wins),
      best_multiplier: demo.best,
      longest_streak: demo.streak,
      distinct_bonus_days: demo.bonusDays,
      total_staked: demo.rounds * 50,
      total_returned: demo.rounds * 50 + demo.balance,
    });
  }
  return DEMO_PROFILES.length;
}

const seeded = seedDemoLeaderboard();

/* ------------------------------------------------------------------ server */

const routes = createRoutes(repo);

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    httpUtil.sendError(res, 400, 'BAD_REQUEST');
    return;
  }

  // Simple request log for local development.
  const started = Date.now();
  res.on('finish', () => {
    if (process.env.QUIET === '1') return;
    const ms = Date.now() - started;
    console.log(`${req.method} ${url.pathname}${url.search} -> ${res.statusCode} (${ms}ms)`);
  });

  // Optional CORS (no-op unless CORS_ORIGIN is configured) + preflight.
  if (httpUtil.applyCors(req, res)) return;

  try {
    const handled = await routes.handle(req, res, url);
    if (handled) return;

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      httpUtil.sendError(res, 405, 'BAD_REQUEST', { method: req.method });
      return;
    }

    if (httpUtil.serveStatic(req, res, config.PUBLIC_DIR, url.pathname)) return;

    // Unknown path: serve the app shell so deep links still work.
    if (httpUtil.serveStatic(req, res, config.PUBLIC_DIR, '/index.html')) return;
    httpUtil.sendError(res, 404, 'NOT_FOUND');
  } catch (err) {
    console.error('[pdp-boom] request failed:', err);
    if (!res.headersSent) httpUtil.sendError(res, 500, 'SERVER_ERROR');
    else res.end();
  }
});

server.listen(config.PORT, config.HOST, () => {
  const url = `http://${config.HOST === '0.0.0.0' ? 'localhost' : config.HOST}:${config.PORT}`;
  const status = ai.statusInfo();
  const aiLine = status.enabled
    ? `${status.providerLabel} LIVE (model: ${status.model || (status.modelIsAuto ? 'auto-detect on first request' : 'configured')})`
    : `LOCAL FALLBACK (${status.reason === 'missing_key' ? 'no GROQ_API_KEY in .env' : 'GROQ_API_KEY does not look like a Groq key'}) - the game works fully`;

  console.log('');
  console.log('  ██████╗ ██████╗ ██████╗     ██████╗  ██████╗  ██████╗ ███╗   ███╗');
  console.log('  ██╔══██╗██╔══██╗██╔══██╗    ██╔══██╗██╔═══██╗██╔═══██╗████╗ ████║');
  console.log('  ██████╔╝██║  ██║██████╔╝    ██████╔╝██║   ██║██║   ██║██╔████╔██║');
  console.log('  ██╔═══╝ ██║  ██║██╔═══╝     ██╔══██╗██║   ██║██║   ██║██║╚██╔╝██║');
  console.log('  ██║     ██████╔╝██║         ██████╔╝╚██████╔╝╚██████╔╝██║ ╚═╝ ██║');
  console.log('  ╚═╝     ╚═════╝ ╚═╝         ╚═════╝  ╚═════╝  ╚═════╝ ╚═╝     ╚═╝');
  console.log('');
  console.log(`  ${config.APP_NAME} v${config.VERSION}  -  created by ${config.APP_CREATOR}`);
  console.log('  Fictional PDP Coins only. No real money, no payments, no gambling.');
  console.log('');
  console.log(`  ➜  Open:      ${url}`);
  console.log(`  ➜  Storage:   ${db.label || db.driver}  (${path.relative(config.ROOT, db.file)})`);
  console.log(`  ➜  AI:        ${aiLine}`);
  if (status.enabled) console.log(`  ➜  AI health: ${url}/api/ai/health   (live ${status.providerLabel} probe)`);
  console.log(`  ➜  Timezone:  ${config.TIMEZONE} (daily bonus resets at 00:00)`);
  console.log(`  ➜  House edge: ${(config.HOUSE_EDGE * 100).toFixed(2)}%   Min stake: ${config.MIN_STAKE}   Daily bonus: +${config.DAILY_BONUS}`);
  if (seeded) console.log(`  ➜  Seeded ${seeded} clearly-labelled DEMO leaderboard profiles`);
  console.log('');
  console.log('  Press Ctrl+C to stop.');
  console.log('');

  // Warm up the AI: resolve/verify the Groq model once, without blocking the
  // server and without ever printing the key. Failures are non-fatal.
  if (status.enabled) {
    setTimeout(() => {
      ai.health({ force: true })
        .then((report) => {
          if (report.reachable) {
            console.log(
              `  [ai] ${report.providerLabel} reachable - using "${report.model}" (${report.modelSource}). ` +
                `Available: ${report.availableModels.slice(0, 6).join(', ')}`,
            );
          } else {
            console.warn(`  [ai] ${report.providerLabel} not reachable (${report.reason}). ${report.hint || ''}`);
            console.warn('  [ai] AI features will use local explanations; the game is unaffected.');
          }
        })
        .catch((err) => console.warn('  [ai] health check failed:', err.message));
    }, 400).unref();
  }
});

function shutdown(signal) {
  console.log(`\n[pdp-boom] ${signal} received - saving state and stopping...`);
  server.close(() => {
    try {
      db.close();
    } catch {
      /* ignore */
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (err) => {
  console.error('[pdp-boom] uncaught exception:', err);
});
process.on('unhandledRejection', (err) => {
  console.error('[pdp-boom] unhandled rejection:', err);
});

module.exports = { server, repo, db };
