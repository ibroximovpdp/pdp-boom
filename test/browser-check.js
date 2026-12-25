'use strict';
/**
 * PDP BOOM - browser verification (optional developer tool, zero dependencies).
 *
 *   node test/browser-check.js                 # verify + write screenshots
 *   node test/browser-check.js --no-shots      # verify only
 *   CHROME="/path/to/Chrome" node test/browser-check.js
 *
 * What it does:
 *   1. starts `server/index.js` on a temporary database if none is running
 *   2. launches headless Chrome with a throwaway profile
 *   3. drives the real UI over the Chrome DevTools Protocol
 *   4. fails if any console error / uncaught exception appears
 *   5. exercises the whole flow: welcome -> game -> reveal -> cash out ->
 *      wallet -> daily bonus -> transactions -> history -> leaderboard ->
 *      achievements -> stats -> settings -> help -> AI drawer
 *   6. writes JPEG screenshots to docs/screenshots/
 *
 * Requires Node >= 22 (global WebSocket) and Google Chrome installed.
 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SHOT_DIR = path.join(ROOT, 'docs', 'screenshots');
let PORT = Number(process.env.CHECK_PORT || 0);
let DEBUG_PORT = Number(process.env.CHECK_DEBUG_PORT || 0);
let BASE = '';
const CHROME_CANDIDATES = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

const wantShots = !process.argv.includes('--no-shots');
const problems = [];
const notes = [];

function log(msg) {
  process.stdout.write(`${msg}\n`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/* --------------------------------------------------------------- CDP client */

class CDP {
  constructor(url) {
    this.url = url;
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.onopen = () => resolve(this);
      this.ws.onerror = (err) => reject(new Error(`CDP socket error: ${err.message || 'unknown'}`));
      this.ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (msg.id !== undefined) {
          const pending = this.pending.get(msg.id);
          if (!pending) return;
          this.pending.delete(msg.id);
          if (msg.error) pending.reject(new Error(`${pending.method}: ${msg.error.message}`));
          else pending.resolve(msg.result);
          return;
        }
        const handlers = this.listeners.get(msg.method) || [];
        for (const handler of handlers) handler(msg.params);
      };
    });
  }

  on(method, handler) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(handler);
  }

  send(method, params = {}) {
    const id = (this.id += 1);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 30000);
    });
  }

  async evaluate(expression, { awaitPromise = true } = {}) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise,
      returnByValue: true,
      userGesture: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`eval failed: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
    }
    return res.result?.value;
  }

  async waitFor(expression, { timeout = 8000, interval = 120, label = expression } = {}) {
    const started = Date.now();
    for (;;) {
      let value = false;
      try {
        value = await this.evaluate(`!!(${expression})`);
      } catch {
        value = false;
      }
      if (value) return true;
      if (Date.now() - started > timeout) throw new Error(`timeout waiting for ${label}`);
      await sleep(interval);
    }
  }

  close() {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

/* ------------------------------------------------------------------ helpers */

async function waitForHttp(url, timeoutMs) {
  const started = Date.now();
  for (;;) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      /* retry */
    }
    if (Date.now() - started > timeoutMs) return false;
    await sleep(200);
  }
}

/** Ask the OS for a free localhost port (keeps every run hermetic). */
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/* ------------------------------------------------------------------- checks */

async function main() {
  log('\n\x1b[1mPDP BOOM — browser check\x1b[0m');

  const chrome = findChrome();
  if (!chrome) {
    log('! Google Chrome not found. Set CHROME=/path/to/Chrome and retry.');
    process.exit(2);
  }

  // 1. server (always our own, on a fresh temporary database) ------------------
  if (!PORT) PORT = await freePort();
  if (!DEBUG_PORT) DEBUG_PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdp-browser-'));
  const server = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dataDir, QUIET: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', () => {});
  server.stderr.on('data', (d) => problems.push(`server: ${String(d).trim()}`));
  if (!(await waitForHttp(`${BASE}/api/health`, 15000))) {
    log('! server did not start');
    server.kill('SIGKILL');
    process.exit(2);
  }
  log(`  ✓ server started on ${BASE} (fresh temporary database)`);

  // 2. chrome -----------------------------------------------------------------
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pdp-chrome-'));
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-gpu',
    '--disable-crash-reporter',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    '--mute-audio',
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--window-size=1440,1000',
    'about:blank',
  ];
  const chromeProc = spawn(chrome, args, { stdio: ['ignore', 'ignore', 'ignore'] });

  let wsUrl = null;
  for (let i = 0; i < 80 && !wsUrl; i += 1) {
    await sleep(250);
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) wsUrl = page.webSocketDebuggerUrl;
    } catch {
      /* retry */
    }
  }
  if (!wsUrl) {
    log('! could not attach to headless Chrome');
    chromeProc.kill('SIGKILL');
    server.kill('SIGTERM');
    process.exit(2);
  }

  const cdp = await new CDP(wsUrl).connect();
  log('  ✓ attached to headless Chrome (CDP)');

  const consoleErrors = [];
  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') {
      consoleErrors.push(`console.error: ${(params.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ')}`);
    }
  });
  cdp.on('Runtime.exceptionThrown', (params) => {
    const d = params.exceptionDetails;
    consoleErrors.push(`uncaught: ${d.exception?.description || d.text}`);
  });
  cdp.on('Log.entryAdded', (params) => {
    if (params.entry.level === 'error' && !/favicon|404 \(Not Found\)/.test(params.entry.text)) {
      consoleErrors.push(`log: ${params.entry.text} (${params.entry.url || ''})`);
    }
  });

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');
  // Screenshots would otherwise be captured mid-fade. This also verifies that
  // the app is fully usable with `prefers-reduced-motion: reduce`.
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });

  if (wantShots) {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
  }

  async function shot(name) {
    if (!wantShots) return;
    // JPEG keeps the docs folder light (~120 KB per page instead of ~1.5 MB).
    const res = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 84,
      captureBeyondViewport: true,
    });
    fs.writeFileSync(path.join(SHOT_DIR, `${name}.jpg`), Buffer.from(res.data, 'base64'));
  }

  async function goto(route, waitExpr) {
    await cdp.evaluate(`location.hash = '#/${route}'`);
    if (waitExpr) await cdp.waitFor(waitExpr, { label: `${route}: ${waitExpr}` });
    else await sleep(350);
  }

  async function dismissModals() {
    for (let i = 0; i < 5; i += 1) {
      const open = await cdp.evaluate(`!!document.querySelector('.modal')`);
      if (!open) return;
      await cdp.evaluate(`(document.querySelector('.modal [data-modal-action]') || document.querySelector('.modal [data-modal-close]')).click()`);
      await sleep(250);
    }
  }

  try {
    // 3. welcome ---------------------------------------------------------------
    await cdp.send('Page.navigate', { url: `${BASE}/` });
    await cdp.waitFor(`document.querySelectorAll('.cell, .welcome__hero, .card').length > 0`, { label: 'app boot' });
    await cdp.waitFor(`document.getElementById('loader').hidden === true || document.getElementById('loader').classList.contains('is-hidden')`, { label: 'loader hidden' });

    const boot = await cdp.evaluate(`JSON.stringify({
      routes: Object.keys(window.PDP_VIEWS).length,
      i18n: window.PDP_I18N.size,
      lang: window.PDP_I18N.getLang(),
      balance: window.PDP_APP.S.state.wallet.balance,
      ai: window.PDP_APP.S.state.app.ai.mode,
      storage: window.PDP_APP.S.state.app.storage
    })`);
    const bootInfo = JSON.parse(boot);
    log(`  ✓ boot ok (lang=${bootInfo.lang}, balance=${bootInfo.balance}, ai=${bootInfo.ai}, storage=${bootInfo.storage})`);
    if (bootInfo.balance !== 1000) problems.push(`expected a 1000 PDP Coin starting balance, got ${bootInfo.balance}`);

    await goto('welcome', `document.querySelector('.welcome__hero')`);
    await shot('01-welcome');

    // 4. dashboard -------------------------------------------------------------
    await goto('dashboard', `document.querySelector('#dashBalance')`);
    await dismissModals();
    await shot('02-dashboard');

    // 5. game: configure, start, reveal, cash out ------------------------------
    await goto('game', `document.querySelector('.board')`);
    await cdp.evaluate(`document.querySelector('[data-grid="16"]').click()`);
    await sleep(200);
    await cdp.evaluate(`
      (function(){
        var r = document.getElementById('bombsRange');
        r.value = 3; r.dispatchEvent(new Event('input', { bubbles: true }));
        var s = document.getElementById('stakeInput');
        s.value = 100; s.dispatchEvent(new Event('input', { bubbles: true }));
      })()
    `);
    await sleep(150);
    const cellsRendered = await cdp.evaluate(`document.querySelectorAll('.cell').length`);
    if (cellsRendered !== 16) problems.push(`expected 16 cells on a 4x4 board, got ${cellsRendered}`);
    // Layout regression guard: the board must be a square grid of 4 columns.
    const layout = JSON.parse(
      await cdp.evaluate(`(() => {
        const b = document.querySelector('.board');
        const br = b.getBoundingClientRect();
        const cr = b.querySelector('.cell').getBoundingClientRect();
        return JSON.stringify({
          bw: Math.round(br.width), bh: Math.round(br.height), cw: Math.round(cr.width),
          cols: getComputedStyle(b).gridTemplateColumns.split(' ').length,
          scroll: document.body.scrollHeight
        });
      })()`),
    );
    if (layout.cols !== 4) problems.push(`board should render 4 columns, got ${layout.cols}`);
    if (Math.abs(layout.bw - layout.bh) > 40) problems.push(`board is not square (${layout.bw}x${layout.bh})`);
    if (Math.abs(layout.cw - layout.bw / 4) > 24) problems.push(`cell size ${layout.cw} does not match a 4-column board of ${layout.bw}`);
    if (layout.scroll > 4200) problems.push(`game page is unexpectedly tall (${layout.scroll}px)`);
    log(`  ✓ board layout: ${layout.bw}×${layout.bh}px, ${layout.cols} columns, cells ${layout.cw}px`);
    await shot('03-game-config');

    const startBalance = await cdp.evaluate(`window.PDP_APP.S.state.wallet.balance`);
    await cdp.evaluate(`document.querySelector('[data-action="startRound"]').click()`);
    await cdp.waitFor(`document.querySelectorAll('.cell:not([disabled])').length > 0`, { label: 'board enabled' });
    await dismissModals();
    await shot('04-game-active');

    // The stake must be debited immediately when the round starts.
    const staked = await cdp.evaluate(`window.PDP_APP.S.state.wallet.balance`);
    if (staked !== startBalance - 100) {
      problems.push(`stake was not debited at round start (${startBalance} -> ${staked})`);
    }
    // Reveal cells until the round ends (bomb) or 4 safes are open, then cash out.
    let revealed = 0;
    for (let i = 0; i < 16 && revealed < 4; i += 1) {
      const active = await cdp.evaluate(`!!(window.PDP_APP.S.game.round && window.PDP_APP.S.game.round.status === 'active')`);
      if (!active) break;
      await cdp.evaluate(`(document.querySelector('.cell[data-cell="${i}"]:not([disabled])') || {click:function(){}}).click()`);
      await sleep(420);
      const state = await cdp.evaluate(`JSON.stringify({status: window.PDP_APP.S.game.round.status, safe: window.PDP_APP.S.game.round.safeRevealed})`);
      const parsed = JSON.parse(state);
      if (parsed.status !== 'active') break;
      revealed = parsed.safe;
    }
    const stillActive = await cdp.evaluate(`!!(window.PDP_APP.S.game.round && window.PDP_APP.S.game.round.status === 'active')`);
    if (stillActive && revealed > 0) {
      await cdp.evaluate(`document.querySelector('[data-action="cashOut"]').click()`);
      await cdp.waitFor(`window.PDP_APP.S.game.round.status === 'finished'`, { label: 'cash out settles' });
    }
    await sleep(900);
    await dismissModals();
    const outcome = await cdp.evaluate(`JSON.stringify({
      result: window.PDP_APP.S.game.round.result,
      status: window.PDP_APP.S.game.round.status,
      player: window.PDP_APP.S.game.round.safeRevealed,
      mult: window.PDP_APP.S.game.round.multiplier,
      balance: window.PDP_APP.S.state.wallet.balance
    })`);
    const out = JSON.parse(outcome);
    log(`  ✓ round played: result=${out.result} safe=${out.player} multiplier=${out.mult} balance=${out.balance}`);
    const multiOk = await cdp.evaluate(`(() => {
      const m = window.PDP_APP.S.game.round.multiplier;
      const cells = 16, bombs = 3, k = window.PDP_APP.S.game.round.safeRevealed;
      if (k === 0) return m === 1;
      let p = 1, s = cells - bombs;
      for (let i = 0; i < k; i++) p *= (s - i) / (cells - i);
      return Math.abs(m - Math.round((1 / p) * 0.98 * 100) / 100) < 0.011;
    })()`);
    if (!multiOk) problems.push('displayed multiplier does not match the formula');
    if (out.status !== 'finished') problems.push('round did not finish after reveal/cash out');
    // Settlement accounting: lost -> stake stays spent; won -> stake + payout.
    const round = JSON.parse(await cdp.evaluate(`JSON.stringify({
      result: window.PDP_APP.S.game.round.result,
      stake: window.PDP_APP.S.game.round.stake,
      payout: window.PDP_APP.S.game.round.payout
    })`));
    const expected = round.result === 'lost' ? startBalance - round.stake : startBalance - round.stake + round.payout;
    if (out.balance !== expected) {
      problems.push(`settlement mismatch: result=${round.result} stake=${round.stake} payout=${round.payout} expected=${expected} actual=${out.balance}`);
    }
    await shot('05-game-finished');

    // 6. wallet + daily bonus --------------------------------------------------
    await goto('wallet', `document.querySelector('#walletBalance')`);
    await dismissModals();
    await shot('06-wallet');

    const bonusBefore = await cdp.evaluate(`window.PDP_APP.S.state.wallet.balance`);
    await cdp.evaluate(`[...document.querySelectorAll('[data-action="claimDaily"]')].find(b => !b.disabled).click()`);
    await cdp.waitFor(`window.PDP_APP.S.state.wallet.daily.claimedToday === true`, { label: 'daily bonus claimed' });
    const bonusAfter = await cdp.evaluate(`window.PDP_APP.S.state.wallet.balance`);
    if (bonusAfter - bonusBefore !== 100) problems.push(`daily bonus should add exactly 100 coins (got ${bonusAfter - bonusBefore})`);
    log(`  ✓ daily bonus claimed (+${bonusAfter - bonusBefore} PDP Coin)`);
    await dismissModals();

    const disabledAfter = await cdp.evaluate(`[...document.querySelectorAll('[data-action="claimDaily"]')].every(b => b.disabled)`);
    if (!disabledAfter) problems.push('daily bonus button should be disabled after claiming');
    await sleep(600);
    await shot('07-wallet-claimed');

    // withdraw below the threshold (balance is under 501 at this point)
    const wState = await cdp.evaluate(`JSON.stringify({balance: window.PDP_APP.S.state.wallet.balance, min: window.PDP_APP.S.state.wallet.withdraw.minBalance, eligible: window.PDP_APP.S.state.wallet.withdraw.eligible})`);
    const ws = JSON.parse(wState);
    log(`  ✓ withdrawal gate: balance=${ws.balance} min=${ws.min} eligible=${ws.eligible}`);
    if (ws.balance <= ws.min && ws.eligible !== false) problems.push('withdrawal must be unavailable at or below the minimum balance');

    // 7. transactions ----------------------------------------------------------
    await goto('transactions', `document.querySelector('.tx-list, .empty')`);
    await cdp.waitFor(`document.querySelectorAll('.tx').length > 0`, { label: 'transaction rows' });
    const txCount = await cdp.evaluate(`document.querySelectorAll('.tx').length`);
    if (txCount < 3) problems.push(`expected several transactions, saw ${txCount}`);
    await cdp.evaluate(`document.querySelector('[data-txfilter="daily_bonus"]').click()`);
    await sleep(500);
    const onlyBonus = await cdp.evaluate(`[...document.querySelectorAll('.tx__title')].every(n => n.textContent.indexOf('Kunlik bonus') === 0 || n.textContent.indexOf('bonus') >= 0)`);
    if (!onlyBonus) problems.push('transaction type filter did not filter');
    await shot('08-transactions');
    await cdp.evaluate(`document.querySelector('[data-action="clearTxFilters"]').click()`);
    await sleep(400);

    // 8. history ---------------------------------------------------------------
    await goto('history', `document.querySelector('.tx-list, .empty')`);
    await cdp.waitFor(`document.querySelectorAll('[data-round]').length > 0`, { label: 'round rows' });
    await shot('09-history');
    await cdp.evaluate(`document.querySelector('[data-round]').click()`);
    await cdp.waitFor(`document.querySelector('.modal')`, { label: 'round detail modal' });
    const detailCells = await cdp.evaluate(`document.querySelectorAll('.modal .cell').length`);
    if (detailCells < 1) problems.push('round detail modal did not render the recorded grid');
    await shot('10-round-detail');
    await dismissModals();

    // 9. leaderboard -----------------------------------------------------------
    await goto('leaderboard', `document.querySelector('.table')`);
    await cdp.waitFor(`document.querySelectorAll('.table tbody tr').length > 0`, { label: 'leaderboard rows' });
    const hasYou = await cdp.evaluate(`!!document.querySelector('.table tr.is-you')`);
    if (!hasYou) problems.push('the local player should appear in the leaderboard');
    await cdp.evaluate(`document.querySelector('[data-lbtab="multiplier"]').click()`);
    await sleep(300);
    await shot('11-leaderboard');

    // 10. achievements ---------------------------------------------------------
    await goto('achievements', `document.querySelector('.ach-grid')`);
    const achCount = await cdp.evaluate(`document.querySelectorAll('.ach').length`);
    if (achCount < 12) problems.push(`expected 12 achievements, saw ${achCount}`);
    await cdp.evaluate(`document.querySelector('[data-achfilter="unlocked"]').click()`);
    await sleep(250);
    await shot('12-achievements');

    // 11. stats ----------------------------------------------------------------
    await goto('stats', `document.querySelector('.chart, .hint')`);
    await sleep(400);
    await shot('13-stats');

    // 12. settings + language switch -------------------------------------------
    await goto('settings', `document.querySelector('#nameInput')`);
    await dismissModals();
    await shot('14-settings');

    await cdp.evaluate(`document.getElementById('langSelect').value = 'ru'; document.getElementById('langSelect').dispatchEvent(new Event('change', {bubbles:true}))`);
    await cdp.waitFor(`window.PDP_I18N.getLang() === 'ru'`, { label: 'language switched to ru' });
    const ruHeading = await cdp.evaluate(`document.querySelector('.page h1').textContent`);
    if (!/[А-Яа-я]/.test(ruHeading)) problems.push(`Russian translation not applied (heading: "${ruHeading}")`);
    log(`  ✓ language switch: "${ruHeading}"`);
    await goto('game', `document.querySelector('.board')`);
    await sleep(300);
    await shot('15-game-russian');
    await cdp.evaluate(`document.getElementById('langSelect').value = 'uz'; document.getElementById('langSelect').dispatchEvent(new Event('change', {bubbles:true}))`);
    await cdp.waitFor(`window.PDP_I18N.getLang() === 'uz'`, { label: 'language switched back' });

    // 13. help + probability calculator ---------------------------------------
    await goto('help', `document.querySelector('#helpBombs')`);
    await cdp.waitFor(`document.querySelectorAll('.table tbody tr').length > 3`, { label: 'probability table' });
    const rows = await cdp.evaluate(`document.querySelectorAll('.table tbody tr').length`);
    log(`  ✓ probability table rendered ${rows} rows`);
    await cdp.evaluate(`document.querySelector('[data-help-grid="36"]').click()`);
    await sleep(600);
    const firstRow = await cdp.evaluate(`document.querySelector('.table tbody tr td:nth-child(4)').textContent`);
    if (!firstRow.includes('1.00')) problems.push(`unexpected first multiplier row: ${firstRow}`);
    await shot('16-help');

    // 14. AI drawer ------------------------------------------------------------
    await cdp.evaluate(`document.getElementById('aiToggle').click()`);
    await cdp.waitFor(`document.getElementById('aiDrawer').getAttribute('aria-hidden') === 'false'`, { label: 'AI drawer open' });
    await cdp.evaluate(`document.querySelector('[data-quick="ai.q3"]').click()`);
    await cdp.waitFor(
      `window.PDP_APP.S.ai.busy === false && window.PDP_APP.S.ai.messages.some(m => m.role === 'assistant')`,
      { label: 'AI answer rendered', timeout: 15000 },
    );
    const aiText = await cdp.evaluate(`(window.PDP_APP.S.ai.messages.filter(m => m.role === 'assistant').pop() || {}).content || ''`);
    if (!aiText || aiText.length < 15) problems.push('AI assistant returned an empty answer');
    log(`  ✓ AI assistant answered (${aiText.length} chars): ${aiText.slice(0, 70).trim()}…`);
    await shot('17-ai-assistant');
    await cdp.evaluate(`document.getElementById('aiClose').click()`);
    await sleep(300);

    // 15. mobile layout --------------------------------------------------------
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await goto('game', `document.querySelector('.board')`);
    await sleep(500);
    await shot('18-mobile-game');
    await goto('dashboard', `document.querySelector('#dashBalance')`);
    await sleep(400);
    await shot('19-mobile-dashboard');
    await cdp.send('Emulation.clearDeviceMetricsOverride');

    // 16. reload persistence ---------------------------------------------------
    const balanceBeforeReload = await cdp.evaluate(`window.PDP_APP.S.state.wallet.balance`);
    await cdp.send('Page.navigate', { url: `${BASE}/#/dashboard` });
    await cdp.waitFor(`window.PDP_APP && window.PDP_APP.S.ready === true`, { label: 'reload + boot' });
    await sleep(600);
    const afterReload = await cdp.evaluate(`JSON.stringify({balance: window.PDP_APP.S.state.wallet.balance, tx: window.PDP_APP.S.state.recentTransactions.length, rounds: window.PDP_APP.S.state.stats.totalRounds})`);
    const reloadInfo = JSON.parse(afterReload);
    if (reloadInfo.balance !== balanceBeforeReload) {
      problems.push(`balance changed after reload (${balanceBeforeReload} -> ${reloadInfo.balance})`);
    }
    log(`  ✓ state persisted across reload (balance=${reloadInfo.balance}, rounds=${reloadInfo.rounds})`);

    // 17. no secrets in the browser -------------------------------------------
    const leaked = await cdp.evaluate(`document.documentElement.outerHTML.includes('DEEPSEEK_API_KEY') || document.documentElement.outerHTML.includes('U5CU')`);
    if (leaked) problems.push('the API key appears in the DOM');
    const prefKeys = await cdp.evaluate(`JSON.stringify(Object.keys(localStorage))`);
    log(`  ✓ localStorage keys: ${prefKeys}`);
    if (/balance|round|coin/i.test(prefKeys)) notes.push(`localStorage keys look like state: ${prefKeys}`);
  } catch (err) {
    problems.push(`browser check aborted: ${err.message}`);
  }

  if (consoleErrors.length) {
    problems.push(...consoleErrors.map((c) => `console: ${c}`));
  }

  cdp.close();
  chromeProc.kill('SIGKILL');
  server.kill('SIGTERM');
  for (let i = 0; i < 20; i += 1) {
    if (await waitForHttp(`${BASE}/api/health`, 120)) await sleep(100);
    else break;
  }
  server.kill('SIGKILL');
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.rmSync(profile, { recursive: true, force: true });
  } catch {
    /* best effort */
  }

  log('');
  if (wantShots) log(`  screenshots: ${path.relative(process.cwd(), SHOT_DIR)}/`);
  if (notes.length) notes.forEach((n) => log(`  note: ${n}`));
  if (problems.length) {
    log(`\n\x1b[31m✗ ${problems.length} problem(s)\x1b[0m`);
    problems.forEach((p) => log(`   - ${p}`));
    process.exit(1);
  }
  log('\n\x1b[32m✓ browser check passed: full flow, no console errors, bilingual UI, mobile layout\x1b[0m\n');
  process.exit(0);
}

main();
