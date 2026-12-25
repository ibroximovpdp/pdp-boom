# PDP BOOM

**Your campus. Your strategy. Your boom.**

A humorous, university-themed Mines-style strategy game for PDP University students.
Collect and grow **PDP Coins** with real probability mathematics, an authoritative
backend, a bilingual interface (Uzbek / Russian) and optional DeepSeek AI commentary.

> **Created by Abdumalik Ibroximov** · PDP University student project
> **Fictional entertainment only.** PDP Coins are virtual score points. There is no
> real money, no deposits, no withdrawals, no payment provider, no crypto and no
> gambling service anywhere in this project. The game never promises profit.

![Game board](docs/screenshots/04-game-active.jpg)

---

## 1. Table of contents

1. [What you get](#2-what-you-get)
2. [Architecture](#3-architecture)
3. [Requirements](#4-requirements)
4. [Quick start on macOS + VS Code](#5-quick-start-on-macos--vs-code)
5. [Using your own logo](#6-using-your-own-logo)
6. [Configuring the DeepSeek API key](#7-configuring-the-deepseek-api-key)
7. [Security model](#8-security-model)
8. [The mathematics](#9-the-mathematics)
9. [Game rules](#10-game-rules)
10. [Implemented features](#11-implemented-features)
11. [API reference](#12-api-reference)
12. [Testing](#13-testing)
13. [Project structure](#14-project-structure)
14. [Troubleshooting](#15-troubleshooting)
15. [Known limitations](#16-known-limitations)

---

## 2. What you get

| Screen | Purpose |
| --- | --- |
| Welcome / onboarding | Brand intro, current balance, quick actions, language picker |
| Dashboard | Balance, streaks, quick play, daily bonus countdown, recent activity |
| Mines game | Configurable grid (9/16/25/36), custom bomb count, stake, live multiplier, Cash Out |
| PDP Coin wallet | Balance, bonus/reward/loss/withdrawal totals, +100 daily bonus, virtual withdrawal |
| Transaction history | Searchable, filterable, paginated list of every wallet movement |
| Game history | Every completed round + full recorded grid in a detail modal |
| Leaderboard | Five categories on a clearly-labelled **local demo** board |
| Achievements | 12 achievements with real progress tracking and unlock animations |
| Statistics | Rounds, win rate, best multiplier, streaks, favourite config, histogram |
| Settings | Language, theme, sound, player name, AI status, data notice, demo reset |
| Help & rules | 10 rules, the multiplier formula, an interactive probability calculator, FAQ |
| AI assistant | Slide-in panel: strategy, probability and post-game explanations |

Everything is playable offline. The app works fully with **no API key at all**.

---

## 3. Architecture

```
Browser (HTML + CSS + vanilla JS)
   │  fetch()  ── same origin, httpOnly session cookie, no secrets
   ▼
Node.js HTTP server  (server/)          ← zero npm dependencies
   ├── game.js      pure probability / multiplier / bomb generation   (SOURCE OF TRUTH)
   ├── rounds.js    round lifecycle: start → reveal → cash out → settle
   ├── wallet.js    balance, daily bonus (Asia/Tashkent), virtual withdrawal
   ├── repo.js      players / transactions / rounds / achievements + derived counters
   ├── db.js        node:sqlite driver  (automatic JSON-file fallback on Node < 22.5)
   ├── achieve.js   achievement rules, evaluated from recorded actions only
   ├── ai.js        DeepSeek proxy (server-side key) + local deterministic fallback
   └── routes.js    validated JSON API
```

### Why there is a backend

The brief required that an AI model must **never** decide game state. The same
principle applies to the browser:

* The server generates the bomb layout with `crypto` randomness.
* The server validates every cell, computes every multiplier and settles every payout.
* The server owns the balance; the browser only ever receives a projection of it.
* Editing `localStorage`, the DOM or the JS in devtools cannot change a balance,
  because `localStorage` is used **only** for the language, theme and sound preference.

`server/game.js` contains no AI calls and no client input beyond validated integers.

---

## 4. Requirements

* **Node.js 18.17+** (any recent LTS). Node **22.5+** additionally enables the real
  SQLite database; on older versions the app automatically uses a JSON document store
  with identical behaviour and prints which driver it picked.
* A modern browser (Chrome, Edge, Safari, Firefox).
* **No npm install is required** — the project has zero runtime dependencies.

```bash
node -v   # v18.17.0 or newer
```

---

## 5. Quick start on macOS + VS Code

```bash
# 1. open the project folder
cd pdp-boom            # the folder that contains package.json

# 2. (optional but recommended) create your local configuration
cp .env.example .env   # a ready .env is already included in this delivery

# 3. start the server
npm start              # == node server/index.js
```

Then open **<http://localhost:4321>** in your browser.

You will see something like:

```
  ➜  Open:      http://127.0.0.1:4321
  ➜  Storage:   SQLite (node:sqlite)  (data/pdp-boom.sqlite)
  ➜  AI:        LOCAL FALLBACK (key does not look like a DeepSeek key) - the game works fully
  ➜  Timezone:  Asia/Tashkent (daily bonus resets at 00:00)
```

### In VS Code

1. **File → Open Folder…** → select the `pdp-boom` folder.
2. Open a terminal (**⌃`**).
3. Run `npm start`.
4. Open <http://localhost:4321>.
5. Stop the server with **Ctrl+C**.

Useful extras:

```bash
npm run dev        # same, with auto-restart on file changes (Node --watch)
npm test           # full automated test suite (73 checks)
npm run reset-db   # delete the local database and start from a clean profile
```

There is a `.vscode/settings.json.example` you can copy to `.vscode/settings.json` if
you want the recommended editor settings.

---

## 6. Using your own logo

The delivered logo is the PNG/JPEG you uploaded, already placed in the app:

```
public/assets/logo.jpg       original 1254×1254 (used in nav, loader, welcome, footer)
public/assets/logo-180.jpg   small copy used for the Apple touch icon / PWA icon
public/assets/favicon.jpg    browser tab icon
```

To swap in a different image:

```bash
cp /path/to/your-logo.png public/assets/logo.jpg     # keep the same file name
```

Keep the **original aspect ratio** — the app never crops or stretches the logo; it is
always rendered with `width`/`height` attributes and `border-radius: 50%` for the round
presentations. If your file really is a PNG, you may rename it to `logo.png` and update
the three `assets/logo*.jpg` references in `public/index.html`, `public/views.js`
(two occurrences) and `public/manifest.webmanifest`.

---

## 7. Configuring the DeepSeek API key

1. Create a key at <https://platform.deepseek.com/> → *API Keys* (it looks like `sk-…`).
2. Put it in **`.env`** (never in HTML/JS):

```dotenv
DEEPSEEK_API_KEY=sk-your-real-key-here
DEEPSEEK_MODEL=deepseek-chat
```

3. Restart the server. The banner should now print `AI: LIVE (model deepseek-chat)`.

Notes:

* `.env` is listed in `.gitignore` and is never committed.
* The key is read **only** by `server/ai.js`. It is never sent to the browser, never
  embedded in HTML and never written to logs — the test suite asserts this.
* `.env.example` documents every variable with safe placeholders.
* **The value supplied with the brief (`U5CU+KSUrrP9AAcVEc15Iw==`) is not shaped like a
  DeepSeek key**, so the server keeps AI features in *local fallback* mode instead of
  hanging on guaranteed 401 responses. Everything still works: commentary, strategy
  answers and post-game analysis are produced locally from the same mathematics.
  Replace the value with your real key to switch to live AI.
* If you really want to try a non-`sk-` value (for example a proxy or mock endpoint),
  set `AI_FORCE=1`.

---

## 8. Security model

| Risk | Mitigation |
| --- | --- |
| API key exposed to the browser | Key lives in `process.env`; all AI calls go through `POST /api/ai/*`. No key material is ever included in a response body. |
| Client tampering with the balance | Balance, rounds and transactions live in the server database. A signed/opaque random `httpOnly` cookie identifies the profile; `localStorage` holds only UI preferences. |
| Replaying a finished round | Every round row has a status; reveals and cash-outs on a non-active round return `409 ROUND_FINISHED`. |
| Double payouts / double clicks | One active round per player, `INSERT OR REPLACE` on unique round ids, and payouts are written exactly once per settlement. |
| Invalid or hostile input | Integer + range validation for every field; JSON body size capped at 64 KB; oversized bodies rejected with `413`. |
| SQL injection | All writes go through prepared statements with bound parameters; table/column names are validated against a whitelist. |
| Path traversal | The static server normalises and decodes paths and refuses anything outside `public/`. |
| XSS from AI output | The client renders all dynamic text through an escaping helper / `textContent`; AI text is additionally stripped of HTML tags and length-capped server-side. |
| Clickjacking / MIME sniffing | `Content-Security-Policy` (no inline scripts), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`. |
| Brute-force / AI cost abuse | In-memory per-player rate limits (AI: 24 requests/minute, global: 600 requests/minute). |

**Local demo vs. production.** This delivery is a *single-player local demo*: the
profile is created automatically for the browser that connects, and the leaderboard is
explicitly labelled as local + DEMO. A production multi-user version would add real
authentication (hashed passwords with `scrypt`/`argon2` and session storage), a shared
database, server-side leaderboards and HTTPS. The data layer is already isolated behind
`server/repo.js`, so that migration does not touch the game logic.

---

## 9. The mathematics

With `N` cells, `B` bombs, `S = N − B` safe cells and `k` safe reveals:

```
P(survival)        = C(S, k) / C(N, k) = ∏ (S − i) / (N − i)      for i = 0 … k−1
fair multiplier    = 1 / P(survival)
reward multiplier  = fair multiplier × (1 − house edge)            edge = 0.02 (2 %)
payout             = floor(stake × reward multiplier)              integer PDP Coins
next-hit chance    = B / (N − k)
```

The multiplier is **derived** from the configuration — it is never hardcoded.
Multipliers are displayed with two decimals, and payouts are always floored so the
game can never mint a fraction of a coin.

Example — 9 cells, 3 bombs, stake 100:

| k | P(survival) | fair | paid | payout for 100 | next hit |
| --- | --- | --- | --- | --- | --- |
| 0 | 100.00 % | 1.0000 | 1.00× | 100 | 33.33 % |
| 1 | 66.67 % | 1.5000 | 1.47× | 147 | 37.50 % |
| 2 | 41.67 % | 2.4000 | 2.35× | 235 | 42.86 % |
| 3 | 23.81 % | 4.2000 | 4.12× | 412 | 50.00 % |
| 6 | 1.19 % | 84.0000 | 82.32× | 8232 | — |

The house edge is a *virtual* parameter used only to make the numbers behave like a
game; it has no monetary meaning. Change it with `HOUSE_EDGE` in `.env`.

---

## 10. Game rules

1. Choose a grid: **9 (3×3)**, **16 (4×4)**, **25 (5×5)** or **36 (6×6)** cells.
2. Choose the number of bombs — any value from **1** to **cells − 1**.
3. Enter a virtual stake (minimum `MIN_STAKE`, default 10 PDP Coins) and start.
4. Reveal cells one at a time; each safe cell raises the multiplier.
5. Hitting a bomb ends the round and the stake stays spent in the fictional economy.
6. **Cash Out** at least one safe cell to lock in the current payout.
7. Revealing *every* safe cell clears the board and settles automatically.
8. Grid size, bomb count and stake are locked while a round is active.
9. PDP Coins are virtual entertainment points and have no monetary value.
10. No real money is involved and the game does not guarantee any profit.

Full rules, the formula and a live probability calculator are in the app under
**Rules & help** (`#/help`).

---

## 11. Implemented features

**Core game**

* 4 grid sizes × every valid bomb count (1 … cells−1) with automatic range clamping.
* Server-generated cryptographic bomb layout; exactly `B` distinct bombs, never a
  cell that is both safe and a bomb.
* Live multiplier, potential payout, net profit, survival probability, next-hit chance
  and a colour-coded risk meter — all shown *before* the player decides.
* Cash Out, full-clear auto-settlement, bomb reveal animation, board lock during a round.
* Rejection of: invalid grids, invalid bomb counts, stakes below the minimum, stakes
  above the balance, a second simultaneous round, duplicate cell clicks, reveals after
  the round ended, and double cash-outs.

**Wallet (fictional)**

* Balance, total bonuses, total game rewards, total losses, total virtual withdrawals.
* `+100` PDP Coin daily bonus, **once per Asia/Tashkent calendar day**, decided by the
  server; live countdown to the next 00:00 Tashkent; streak tracking; reload-proof.
* Virtual withdrawal: only when the balance is **strictly greater** than 500 PDP Coins,
  never above the balance, confirmation modal, recorded in history, no payment data.
* Every balance movement is written as a transaction with previous and new balance, so
  the ledger always reconciles (`balance == Σ transaction deltas` is asserted by tests).

**History & progression**

* Transaction history: search, type filter, date range, pagination, colour coding,
  enriched with the related round; empty states.
* Game history: every completed round, with a detail modal showing the recorded grid.
* Leaderboard: 5 categories, ranked, with a visible DEMO badge and an explanation.
* 12 achievements unlocked only from real recorded actions, with progress bars and an
  unlock animation.
* Personal statistics: rounds, wins, losses, win rate, best multiplier, average safe
  cells, longest streak, staked/returned/net, favourite configuration, histogram.

**AI (DeepSeek, optional)**

* Strategy assistant with quick questions, chat history and a *live / local* source badge.
* Short game commentary on start, safe reveals, bombs, cash-outs and full clears.
* Post-game analysis that clearly separates **recorded facts** from **AI interpretation**.
* Hard system-prompt rules: never guess bomb positions, never promise profit, never
  advise gambling; answers in Uzbek or Russian.
* Deterministic local fallback for every AI feature, so the game never blocks or breaks
  without a key, on a timeout, on a rate limit or on an upstream error.

**Interface**

* Uzbek (default) and Russian across the **entire** interface — 465 dictionary keys in
  both languages, including error messages, transaction types and achievements.
* Light mint/green premium design, soft shadows, rounded components, generous spacing.
* Welcome screen with floating particles, animated loader, coin counter animations,
  toasts, modals, drawers, skeletons, empty states, reduced-motion support.
* Fully responsive: 3-column desktop dashboard → 2-column tablet → single column mobile
  with a burger menu, plus a "mint" extra-light theme and an optional sound toggle
  (off by default, WebAudio, no audio files).

---

## 12. API reference

All routes are same-origin and return `{ ok: true, … }` or
`{ ok: false, error: { code, detail } }`.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Server status, storage driver, AI mode |
| `POST` | `/api/bootstrap` | Create/restore the local profile, issue the session cookie |
| `GET` | `/api/state` | Full app state: player, wallet, stats, achievements, active round |
| `GET` | `/api/config` | Public configuration (grids, minimums, house edge) |
| `POST` | `/api/player/name` | Rename the local profile |
| `POST` | `/api/game/start` | Start a round `{ cells, bombCount, stake }` |
| `POST` | `/api/game/reveal` | Reveal a cell `{ roundId, index }` |
| `POST` | `/api/game/cashout` | Settle the current round `{ roundId }` |
| `GET` | `/api/game/round/:id` | Round detail (+ recorded grid when finished) |
| `GET` | `/api/game/rounds` | Game history |
| `POST` | `/api/game/simulate` | Probability calculator (pure maths, no state change) |
| `GET` | `/api/wallet/daily` | Daily bonus status and countdown |
| `POST` | `/api/wallet/daily` | Claim the daily bonus |
| `POST` | `/api/wallet/withdraw` | Virtual withdrawal `{ amount }` |
| `GET` | `/api/transactions` | `type, q, from, to, page, pageSize` |
| `GET` | `/api/stats` | Personal statistics + histogram |
| `GET` | `/api/achievements` | Achievement list (awards anything newly earned) |
| `GET` | `/api/leaderboard` | Five leaderboards |
| `GET` | `/api/ai/status` | AI mode/model (never the key) |
| `POST` | `/api/ai/chat` | Strategy assistant proxy |
| `POST` | `/api/ai/commentary` | One short commentary line |
| `POST` | `/api/ai/analysis` | Post-game analysis grounded in recorded facts |
| `POST` | `/api/demo/reset` | Clear this local profile and restore the starting grant |

Error codes: `INVALID_GRID`, `INVALID_BOMBS`, `MIN_STAKE`, `INSUFFICIENT_BALANCE`,
`ROUND_ALREADY_ACTIVE`, `ROUND_NOT_FOUND`, `ROUND_FINISHED`, `CELL_ALREADY_REVEALED`,
`CELL_INVALID`, `CASHOUT_TOO_EARLY`, `DAILY_ALREADY_CLAIMED`, `WITHDRAW_MIN_BALANCE`,
`WITHDRAW_EXCEEDS_BALANCE`, `WITHDRAW_INVALID_AMOUNT`, `NAME_INVALID`, `AI_RATE_LIMIT`,
`RATE_LIMIT`, `BAD_REQUEST`, `NOT_FOUND`, `SERVER_ERROR`.

---

## 13. Testing

### Automated suites

```bash
npm test                       # 73 API / logic / security / AI-proxy checks
node test/browser-check.js     # optional: drives the real UI in headless Chrome
```

`npm test` covers: multiplier and probability maths, bomb placement and distribution,
configuration validation, the whole round lifecycle, ledger reconciliation, the
Asia/Tashkent daily bonus across midnight, withdrawal thresholds, achievements,
AI fallback, the live AI proxy against a mocked DeepSeek endpoint, HTTP behaviour,
path-traversal safety and the "no API key in the browser/logs" invariant.

`test/browser-check.js` boots the app on a temporary database, drives it in headless
Chrome over the DevTools Protocol (no test framework needed), fails on any console
error, exercises a complete round, then writes screenshots to `docs/screenshots/`.
Requires Node 22+ and Google Chrome.

### Manual checklist

| # | Check | Expected |
| --- | --- | --- |
| 1 | All four grid sizes render the correct number of cells | 9 / 16 / 25 / 36 square |
| 2 | Every bomb count from 1 to cells−1 is accepted; others rejected | `INVALID_BOMBS` |
| 3 | Stake below the minimum / above the balance | `MIN_STAKE` / `INSUFFICIENT_BALANCE` |
| 4 | Round cannot start twice; grid is locked while active | `ROUND_ALREADY_ACTIVE`, disabled controls |
| 5 | Bomb layout contains exactly `B` bombs, no overlap | verified by the test suite |
| 6 | Same cell cannot be revealed twice | `CELL_ALREADY_REVEALED` |
| 7 | Cash Out payout equals `floor(stake × multiplier)` | matches the maths table |
| 8 | Bomb ends the round, stake lost, history updated | round marked *lost* |
| 9 | Daily bonus: once per Tashkent day; countdown to 00:00 | button disables, survives reload |
| 10 | Withdrawal blocked at exactly 500 coins, allowed at 501+ | `WITHDRAW_MIN_BALANCE` |
| 11 | Transaction history matches real events | balances chain correctly |
| 12 | Game history and round detail grid match the played round | exact indices |
| 13 | Language switch translates *everything* | no mixed-language screens |
| 14 | Game fully playable with an empty `DEEPSEEK_API_KEY` | local commentary |
| 15 | View source / network: no key anywhere | grep for `sk-` / your key |
| 16 | Mobile layout at 390 px: playable, no horizontal scroll | burger menu, stacked cards |
| 17 | Reload in the middle of a round | round is restored, balance unchanged |

---

## 14. Project structure

```
pdp-boom/
├── package.json                 scripts, no dependencies
├── .env                         your local config (gitignored)
├── .env.example                 documented template
├── .gitignore                   excludes .env, data/, node_modules/
├── README.md                    this file
├── server/
│   ├── index.js                 HTTP server, static files, demo leaderboard seed
│   ├── routes.js                validated API surface
│   ├── game.js                  probability, multipliers, bomb generation (source of truth)
│   ├── rounds.js                round lifecycle and settlement
│   ├── wallet.js                balance, daily bonus (Asia/Tashkent), withdrawal
│   ├── repo.js                  domain repository + derived counters + leaderboard
│   ├── db.js                    node:sqlite driver + JSON fallback
│   ├── achieve.js               achievement definitions and evaluation
│   ├── ai.js                    DeepSeek proxy + local fallback + sanitisation
│   ├── http.js                  JSON/static/cookie/rate-limit helpers
│   ├── util.js                  Asia/Tashkent time, ids, rounding
│   └── env.js                   .env loader and central configuration
├── public/
│   ├── index.html               app shell (nav, loader, AI drawer, modal root)
│   ├── styles.css               design system (≈1 100 lines, light mint/green)
│   ├── i18n.js                  Uzbek + Russian dictionary and runtime
│   ├── ui.js                    icons, formatting, toasts, modals, sound, effects
│   ├── views.js                 every screen as a pure HTML builder
│   ├── app.js                   state, API client, hash router, interactions
│   ├── manifest.webmanifest     PWA metadata
│   └── assets/                  logo.jpg, logo-180.jpg, favicon.jpg
├── test/
│   ├── run-tests.js             73 automated checks (npm test)
│   └── browser-check.js         headless-Chrome end-to-end verification
├── docs/screenshots/            19 generated screenshots
└── data/                        created at runtime (sqlite or json), gitignored
```

---

## 15. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Error: listen EADDRINUSE` | Port 4321 is busy: set `PORT=4400` in `.env` and restart. |
| `AI: LOCAL FALLBACK` in the banner | Expected without a valid key. Add a real `sk-…` key to `.env`. |
| Leaderboard looks empty | It only shows your profile plus clearly-labelled DEMO profiles (`SEED_DEMO_LEADERBOARD=1`). |
| Daily bonus says "already claimed" | Correct: it is once per Asia/Tashkent calendar day. The countdown shows the next release. |
| `node:sqlite` warning in the banner | You are on Node < 22.5; the JSON store is used automatically. Upgrade for SQLite. |
| Stale UI after editing CSS/JS | Static files are served with an `ETag` and `no-cache`; a normal reload is enough. |
| Want a clean start | `npm run reset-db` (deletes the local database) or Settings → *Reset demo data*. |

---

## 16. Known limitations

1. **No authentication.** One local profile per browser cookie, as specified for a local
   demo. A production version needs accounts, password hashing and shared sessions.
2. **The leaderboard is local.** Real players cannot see each other; DEMO profiles are
   labelled and are never presented as real students.
3. **Withdrawal removes coins.** This matches the brief: it is an internal virtual-wallet
   operation, not a transfer of anything of value.
4. **The supplied API key is in local-fallback mode** because it is not shaped like a
   DeepSeek key. Live AI needs a real `sk-…` key; nothing else changes.
5. **AI answers are not facts about the future.** They are explanations and humour. The
   UI always separates recorded numbers from AI interpretation and states that
   probabilities do not guarantee results.
6. **Sound is off by default** and uses WebAudio beeps (no audio assets); some browsers
   require one interaction before audio starts.
7. **English is not translated** (only Uzbek and Russian were requested). The dictionary
   structure makes adding a third language a copy/paste job.
8. **`test/browser-check.js` needs Google Chrome** and Node 22+ (for the built-in
   WebSocket client). The core `npm test` suite has no such requirement.

---

## License / attribution

Student entertainment project. **PDP BOOM** — created by **Abdumalik Ibroximov**.
PDP Coins are fictional and non-transferable. No real-money functionality exists or is
planned. "PDP University" is referenced here as institutional context only.
