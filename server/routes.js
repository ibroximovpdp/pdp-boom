'use strict';
/**
 * PDP BOOM - API routes.
 *
 * Every game/wallet mutation is validated here against server-side state and
 * delegated to the authoritative modules (rounds.js / wallet.js / game.js).
 */

const config = require('./env');
const util = require('./util');
const game = require('./game');
const ai = require('./ai');
const achieve = require('./achieve');
const wallet = require('./wallet');
const roundsEngine = require('./rounds');
const http = require('./http');

const COOKIE = 'pdp_sid';

/** Machine error code -> HTTP status. */
const STATUS = {
  BAD_JSON: 400,
  BODY_TOO_LARGE: 413,
  BAD_REQUEST: 400,
  INVALID_GRID: 400,
  INVALID_BOMBS: 400,
  MIN_STAKE: 400,
  CELL_INVALID: 400,
  CASHOUT_TOO_EARLY: 400,
  WITHDRAW_INVALID_AMOUNT: 400,
  INSUFFICIENT_BALANCE: 400,
  PLAYER_NOT_FOUND: 401,
  ROUND_NOT_FOUND: 404,
  NOT_FOUND: 404,
  ROUND_ALREADY_ACTIVE: 409,
  ROUND_FINISHED: 409,
  CELL_ALREADY_REVEALED: 409,
  DAILY_ALREADY_CLAIMED: 409,
  WITHDRAW_MIN_BALANCE: 409,
  WITHDRAW_EXCEEDS_BALANCE: 409,
  NAME_INVALID: 400,
  AI_RATE_LIMIT: 429,
  RATE_LIMIT: 429,
  SERVER_ERROR: 500,
};

function createRoutes(repo) {
  const aiLimiter = http.createRateLimiter({ windowMs: 60000, max: 24 });
  const generalLimiter = http.createRateLimiter({ windowMs: 60000, max: 600 });

  /* ------------------------------------------------------------- projections */

  function publicConfig() {
    return {
      gridSizes: game.GRID_SIZES,
      minStake: config.MIN_STAKE,
      houseEdge: config.HOUSE_EDGE,
      dailyBonus: config.DAILY_BONUS,
      withdrawMinBalance: config.WITHDRAW_MIN_BALANCE,
      startingBalance: config.STARTING_BALANCE,
      timezone: config.TIMEZONE,
    };
  }

  function appInfo() {
    return {
      name: config.APP_NAME,
      creator: config.APP_CREATOR,
      version: config.VERSION,
      timezone: config.TIMEZONE,
      environment: 'local-demo',
      storage: repo.db.label || repo.db.driver,
      ai: ai.statusInfo(),
    };
  }

  function roundSummary(r) {
    return {
      id: r.id,
      cells: r.cells,
      bombCount: r.bombCount,
      safeCells: r.cells - r.bombCount,
      stake: r.stake,
      safeRevealed: r.safe_revealed,
      multiplier: util.round(r.multiplier || 0, 2),
      payout: r.payout || 0,
      net: r.net || 0,
      result: r.result,
      status: r.status,
      startedAt: r.started_at,
      endedAt: r.ended_at,
    };
  }

  function txView(tx, roundMap) {
    const round = tx.round_id ? roundMap.get(tx.round_id) : null;
    return {
      id: tx.id,
      type: tx.type,
      amount: tx.amount,
      prevBalance: tx.prev_balance,
      newBalance: tx.new_balance,
      status: tx.status,
      createdAt: tx.created_at,
      day: tx.day,
      clock: util.tashkentClock(tx.created_at),
      iso: util.tashkentIso(tx.created_at),
      roundId: tx.round_id || null,
      note: tx.note || null,
      round: round
        ? {
            cells: round.cells,
            bombCount: round.bombCount,
            result: round.result,
            multiplier: util.round(round.multiplier || 0, 2),
            safeRevealed: round.safe_revealed,
          }
        : null,
    };
  }

  function roundMap() {
    const map = new Map();
    for (const r of repo.rounds.all()) map.set(r.id, r);
    return map;
  }

  function publicState(player) {
    const active = repo.rounds.activeByPlayer(player.id);
    const map = roundMap();
    const finished = repo.rounds.byPlayer(player.id).filter((r) => r.status === 'finished');
    return {
      serverTime: Date.now(),
      app: appInfo(),
      config: publicConfig(),
      player: {
        id: player.id,
        name: player.name,
        createdAt: player.created_at,
        isDemoProfile: !!player.is_demo,
      },
      wallet: repo.walletSummary(player.id),
      stats: repo.statsFor(player.id),
      achievements: achieve.listForPlayer(repo, player.id),
      activeRound: active ? game.roundView(active) : null,
      recentRounds: finished.slice(0, 6).map(roundSummary),
      recentTransactions: repo.transactions
        .byPlayer(player.id)
        .slice(0, 6)
        .map((tx) => txView(tx, map)),
    };
  }

  /** Give the browser profile an httpOnly session cookie. */
  function ensurePlayer(req, res) {
    const cookies = http.parseCookies(req);
    let player = repo.players.byToken(cookies[COOKIE]);
    let created = false;
    if (!player) {
      player = repo.players.create({ name: `PDP Student ${util.uid('').slice(-4)}` });
      wallet.grantStartingBalance(repo, player.id, config.STARTING_BALANCE);
      player = repo.players.byId(player.id);
      http.setCookie(res, COOKIE, player.token, { maxAge: 60 * 60 * 24 * 365 });
      created = true;
    } else if (cookies[COOKIE] !== player.token) {
      http.setCookie(res, COOKIE, player.token, { maxAge: 60 * 60 * 24 * 365 });
    }
    return { player, created };
  }

  /* -------------------------------------------------------------- validators */

  function validName(raw) {
    const name = String(raw ?? '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001F\u007F<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (name.length < 2 || name.length > 24) return null;
    return name;
  }

  function dayToMs(day, endOfDay = false) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''));
    if (!m) return null;
    const [, y, mo, d] = m.map(Number);
    const offset = util.tashkentOffsetMinutes();
    const start = Date.UTC(y, mo - 1, d) - offset * 60000;
    return endOfDay ? start + 24 * 60 * 60 * 1000 - 1 : start;
  }

  /* ------------------------------------------------------------------ routes */

  const routes = [];
  const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

  route('GET', '/api/health', async (req, res) => {
    // Backend health ONLY. The AI block reports configuration, not a promise
    // that the provider is reachable - see GET /api/ai/health for a live probe.
    const status = ai.statusInfo();
    http.sendJson(res, 200, {
      ok: true,
      status: 'up',
      version: config.VERSION,
      uptimeSec: Math.round(process.uptime()),
      storage: repo.db.driver,
      players: repo.players.count(),
      rounds: repo.rounds.count(),
      transactions: repo.transactions.count(),
      serverTime: Date.now(),
      timezone: config.TIMEZONE,
      ai: {
        provider: status.provider,
        providerLabel: status.providerLabel,
        configured: status.enabled,
        mode: status.mode,
        model: status.model,
        modelIsAuto: status.modelIsAuto,
        reason: status.reason,
        reachable: null, // deliberately not probed here
        healthEndpoint: '/api/ai/health',
      },
    });
  });

  route('GET', '/api/ai/health', async (req, res, _params, url) => {
    // Live AI-provider probe (cached for 60 s; ?force=1 bypasses the cache).
    const force = url.searchParams.get('force') === '1';
    const report = await ai.health({ force });
    http.sendJson(res, 200, {
      ok: true,
      backend: 'up',
      reachedBackend: true,
      ai: report,
      checkedAt: report.checkedAt,
    });
  });

  route('POST', '/api/bootstrap', async (req, res) => {
    const { player, created } = ensurePlayer(req, res);
    http.sendJson(res, 200, { ok: true, created, state: publicState(player) });
  });

  route('GET', '/api/state', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    http.sendJson(res, 200, { ok: true, state: publicState(player) });
  });

  route('GET', '/api/config', async (req, res) => {
    http.sendJson(res, 200, { ok: true, app: appInfo(), config: publicConfig() });
  });

  route('POST', '/api/player/name', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const body = await http.readJsonBody(req);
    const name = validName(body.name);
    if (!name) return http.sendError(res, STATUS.NAME_INVALID, 'NAME_INVALID', { min: 2, max: 24 });
    repo.players.update(player.id, { name });
    http.sendJson(res, 200, { ok: true, player: { id: player.id, name } });
  });

  /* ------------------------------------------------------------------ game */

  route('POST', '/api/game/start', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const body = await http.readJsonBody(req);
    const result = roundsEngine.startRound(repo, player.id, {
      cells: body.cells,
      bombCount: body.bombCount ?? body.bombs,
      stake: body.stake,
    });
    if (!result.ok) {
      return http.sendError(res, STATUS[result.code] ?? 400, result.code, result.detail);
    }
    const awarded = achieve.evaluateAndAward(repo, player.id);
    http.sendJson(res, 200, {
      ok: true,
      round: result.round,
      wallet: result.wallet,
      newAchievements: awarded.newly,
      stats: repo.statsFor(player.id),
    });
  });

  route('POST', '/api/game/reveal', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const body = await http.readJsonBody(req);
    if (!body.roundId) return http.sendError(res, 400, 'BAD_REQUEST', { field: 'roundId' });
    const result = roundsEngine.revealCell(repo, player.id, String(body.roundId), body.index);
    if (!result.ok) {
      return http.sendError(res, STATUS[result.code] ?? 400, result.code, result.detail);
    }
    const awarded = achieve.evaluateAndAward(repo, player.id);
    http.sendJson(res, 200, {
      ok: true,
      outcome: result.outcome,
      cell: result.cell,
      round: result.round,
      wallet: result.wallet,
      stats: repo.statsFor(player.id),
      newAchievements: awarded.newly,
    });
  });

  route('POST', '/api/game/cashout', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const body = await http.readJsonBody(req);
    if (!body.roundId) return http.sendError(res, 400, 'BAD_REQUEST', { field: 'roundId' });
    const result = roundsEngine.cashOut(repo, player.id, String(body.roundId));
    if (!result.ok) {
      return http.sendError(res, STATUS[result.code] ?? 400, result.code, result.detail);
    }
    const awarded = achieve.evaluateAndAward(repo, player.id);
    http.sendJson(res, 200, {
      ok: true,
      outcome: result.outcome,
      round: result.round,
      multiplier: result.multiplier,
      payout: result.payout,
      net: result.net,
      wallet: result.wallet,
      stats: repo.statsFor(player.id),
      newAchievements: awarded.newly,
    });
  });

  route('GET', '/api/game/round/:id', async (req, res, params) => {
    const { player } = ensurePlayer(req, res);
    const round = repo.rounds.byId(params.id);
    if (!round || round.player_id !== player.id) {
      return http.sendError(res, 404, 'ROUND_NOT_FOUND');
    }
    const finished = round.status === 'finished';
    http.sendJson(res, 200, {
      ok: true,
      round: game.roundView(round, { includeSolution: finished }),
      summary: roundSummary(round),
      grid: finished ? game.solutionGrid(round) : null,
    });
  });

  route('GET', '/api/game/rounds', async (req, res, _params, url) => {
    const { player } = ensurePlayer(req, res);
    const limit = util.clamp(util.toInt(url.searchParams.get('limit'), 50), 1, 200);
    const resultFilter = url.searchParams.get('result');
    let list = repo.rounds.byPlayer(player.id).filter((r) => r.status === 'finished');
    if (resultFilter && resultFilter !== 'all') {
      list = list.filter((r) => r.result === resultFilter);
    }
    http.sendJson(res, 200, {
      ok: true,
      total: list.length,
      items: list.slice(0, limit).map(roundSummary),
      aggregate: (() => {
        const finished = repo.rounds.byPlayer(player.id).filter((r) => r.status === 'finished');
        return {
          totalRounds: finished.length,
          wins: finished.filter((r) => r.result === 'cashed_out' || r.result === 'cleared').length,
          losses: finished.filter((r) => r.result === 'lost').length,
          totalStaked: finished.reduce((s, r) => s + r.stake, 0),
          totalReturned: finished.reduce((s, r) => s + (r.payout || 0), 0),
        };
      })(),
    });
  });

  route('POST', '/api/game/simulate', async (req, res) => {
    // Probability calculator - pure maths, no coins move, nothing is stored.
    const body = await http.readJsonBody(req);
    const cells = util.toInt(body.cells, 25);
    const bombCount = util.toInt(body.bombCount ?? body.bombs, 5);
    const stake = util.toInt(body.stake, 100);
    if (!game.isValidGrid(cells)) return http.sendError(res, 400, 'INVALID_GRID', { allowed: game.GRID_SIZES });
    if (bombCount < 1 || bombCount > game.maxBombs(cells)) {
      return http.sendError(res, 400, 'INVALID_BOMBS', { min: 1, max: game.maxBombs(cells) });
    }
    const safeStake = Math.max(config.MIN_STAKE, Math.min(stake, 1_000_000));
    http.sendJson(res, 200, {
      ok: true,
      table: game.probabilityTable(cells, bombCount, config.HOUSE_EDGE, 36),
      config: { cells, bombCount, stake: safeStake, houseEdge: config.HOUSE_EDGE },
      example: {
        hitChance: game.nextHitChance(cells, bombCount, 0),
        safeChance: 1 - game.nextHitChance(cells, bombCount, 0),
      },
    });
  });

  /* ---------------------------------------------------------------- wallet */

  route('GET', '/api/wallet/daily', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    http.sendJson(res, 200, { ok: true, daily: wallet.dailyStatus(repo, player.id) });
  });

  route('POST', '/api/wallet/daily', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const result = wallet.claimDailyBonus(repo, player.id);
    if (!result.ok) {
      return http.sendError(res, STATUS[result.code] ?? 409, result.code, { daily: result.daily });
    }
    const awarded = achieve.evaluateAndAward(repo, player.id);
    http.sendJson(res, 200, {
      ok: true,
      amount: result.amount,
      transaction: result.transaction,
      daily: result.daily,
      wallet: repo.walletSummary(player.id),
      newAchievements: awarded.newly,
    });
  });

  route('POST', '/api/wallet/withdraw', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const body = await http.readJsonBody(req);
    const result = wallet.withdraw(repo, player.id, body.amount);
    if (!result.ok) {
      return http.sendError(res, STATUS[result.code] ?? 400, result.code, result.detail);
    }
    http.sendJson(res, 200, {
      ok: true,
      amount: result.amount,
      transaction: result.transaction,
      wallet: result.wallet,
    });
  });

  /* ------------------------------------------------------------ history/state */

  route('GET', '/api/transactions', async (req, res, _params, url) => {
    const { player } = ensurePlayer(req, res);
    const all = repo.transactions.byPlayer(player.id);
    const map = roundMap();

    const typeParam = (url.searchParams.get('type') || '').split(',').map((s) => s.trim()).filter(Boolean);
    const from = dayToMs(url.searchParams.get('from'));
    const to = dayToMs(url.searchParams.get('to'), true);
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const page = util.clamp(util.toInt(url.searchParams.get('page'), 1), 1, 10_000);
    const pageSize = util.clamp(util.toInt(url.searchParams.get('pageSize'), 10), 1, 100);

    let list = all;
    if (typeParam.length) list = list.filter((t) => typeParam.includes(t.type));
    if (from !== null) list = list.filter((t) => t.created_at >= from);
    if (to !== null) list = list.filter((t) => t.created_at <= to);
    if (q) {
      list = list.filter((t) =>
        [t.id, t.type, t.note, t.round_id, String(t.amount), String(t.new_balance)]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(q)),
      );
    }

    const total = list.length;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, pageCount);
    const slice = list.slice((safePage - 1) * pageSize, safePage * pageSize);

    http.sendJson(res, 200, {
      ok: true,
      total,
      page: safePage,
      pageSize,
      pageCount,
      typeTotals: all.reduce((acc, t) => {
        acc[t.type] = (acc[t.type] || 0) + 1;
        return acc;
      }, {}),
      items: slice.map((tx) => txView(tx, map)),
    });
  });

  route('GET', '/api/stats', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const rounds = repo.rounds.byPlayer(player.id).filter((r) => r.status === 'finished');
    const stats = repo.statsFor(player.id);
    // Distribution of safe reveals for a small bar chart.
    const histogram = {};
    for (const r of rounds) histogram[r.safe_revealed] = (histogram[r.safe_revealed] || 0) + 1;
    http.sendJson(res, 200, {
      ok: true,
      stats,
      histogram: Object.entries(histogram)
        .map(([revealed, count]) => ({ revealed: Number(revealed), count }))
        .sort((a, b) => a.revealed - b.revealed),
      lastRounds: rounds.slice(0, 10).map(roundSummary),
    });
  });

  route('GET', '/api/achievements', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const awarded = achieve.evaluateAndAward(repo, player.id);
    http.sendJson(res, 200, {
      ok: true,
      items: awarded.list,
      unlocked: awarded.list.filter((a) => a.unlocked).length,
      total: awarded.list.length,
      newAchievements: awarded.newly,
    });
  });

  route('GET', '/api/leaderboard', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const boards = repo.leaderboard();
    const mark = (list) => list.map((entry, i) => ({ ...entry, rank: i + 1, isYou: entry.id === player.id }));
    http.sendJson(res, 200, {
      ok: true,
      scope: 'local-demo',
      note: 'Local demo leaderboard: your own recorded rounds plus clearly labelled DEMO profiles.',
      boards: {
        balance: mark(boards.balance),
        wins: mark(boards.wins),
        multiplier: mark(boards.multiplier),
        streak: mark(boards.streak),
        bonuses: mark(boards.bonuses),
      },
    });
  });

  /* -------------------------------------------------------------------- AI */

  route('GET', '/api/ai/status', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    http.sendJson(res, 200, {
      ok: true,
      ai: ai.statusInfo(),
      used: player.ai_used || 0,
      healthEndpoint: '/api/ai/health',
    });
  });

  route('POST', '/api/ai/chat', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const limit = aiLimiter(`ai:${player.id}`);
    if (!limit.allowed) return http.sendError(res, 429, 'AI_RATE_LIMIT', { retryAfterMs: limit.retryAfterMs });

    const body = await http.readJsonBody(req, 128 * 1024);
    const lang = body.lang === 'ru' ? 'ru' : 'uz';

    // Ground the model in REAL, server-recorded numbers.
    const active = repo.rounds.activeByPlayer(player.id);
    const stats = repo.statsFor(player.id);
    const lastRound = repo.rounds.byPlayer(player.id).find((r) => r.status === 'finished');
    const context = {
      cells: util.toInt(body.context?.cells, active?.cells ?? 0),
      bombCount: util.toInt(body.context?.bombCount, active?.bombCount ?? 0),
      safeRevealed: util.toInt(body.context?.safeRevealed, active?.safe_revealed ?? 0),
      stake: util.toInt(body.context?.stake, active?.stake ?? 0),
      multiplier: Number(body.context?.multiplier ?? 0) || undefined,
      balance: player.balance,
      houseEdge: config.HOUSE_EDGE,
      stats: {
        rounds: stats.totalRounds,
        wins: stats.wins,
        losses: stats.losses,
        bestMultiplier: stats.bestMultiplier,
      },
      lastRound: lastRound ? roundSummary(lastRound) : null,
    };

    const answer = await ai.chat({ messages: body.messages, context, lang });
    repo.players.update(player.id, { ai_used: (player.ai_used || 0) + 1 });
    const awarded = achieve.evaluateAndAward(repo, player.id);
    http.sendJson(res, 200, {
      ok: true,
      text: answer.text,
      source: answer.source,
      provider: answer.provider ?? ai.PROVIDER,
      reason: answer.reason ?? null,
      model: answer.model ?? null,
      // false => the browser shows "AI unavailable, local explanations are used"
      aiAvailable: answer.source !== 'local-fallback',
      newAchievements: awarded.newly,
    });
  });

  route('POST', '/api/ai/commentary', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const limit = aiLimiter(`cm:${player.id}`);
    if (!limit.allowed) {
      // Commentary is decorative: degrade to the local pool instead of failing.
      const body = await http.readJsonBody(req).catch(() => ({}));
      return http.sendJson(res, 200, {
        ok: true,
        text: ai.localCommentary({ event: body.event || 'start', lang: body.lang === 'ru' ? 'ru' : 'uz' }),
        source: 'local-fallback',
        provider: ai.PROVIDER,
        aiAvailable: false,
        reason: 'rate_limited',
      });
    }
    const body = await http.readJsonBody(req);
    const lang = body.lang === 'ru' ? 'ru' : 'uz';
    const result = await ai.commentary({
      event: typeof body.event === 'string' ? body.event : 'start',
      lang,
      context: body.context && typeof body.context === 'object' ? body.context : {},
      seed: Date.now() + player.id.length,
    });
    http.sendJson(res, 200, { ok: true, ...result, aiAvailable: result.source !== 'local-fallback' });
  });

  route('POST', '/api/ai/analysis', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const limit = aiLimiter(`an:${player.id}`);
    if (!limit.allowed) return http.sendError(res, 429, 'AI_RATE_LIMIT', { retryAfterMs: limit.retryAfterMs });

    const body = await http.readJsonBody(req);
    const round = repo.rounds.byId(String(body.roundId || ''));
    if (!round || round.player_id !== player.id || round.status !== 'finished') {
      return http.sendError(res, 404, 'ROUND_NOT_FOUND');
    }
    const lang = body.lang === 'ru' ? 'ru' : 'uz';
    // FACTS come only from the recorded round.
    const facts = {
      roundId: round.id,
      cells: round.cells,
      bombCount: round.bombCount,
      safeCells: round.cells - round.bombCount,
      stake: round.stake,
      safeRevealed: round.safe_revealed,
      multiplier: util.round(round.multiplier || 0, 2),
      payout: round.payout || 0,
      net: round.net || 0,
      result: round.result,
      hitIndex: round.revealed.find((r) => r.kind === 'bomb')?.index ?? null,
      startedAt: round.started_at,
      endedAt: round.ended_at,
      houseEdge: round.house_edge,
    };
    const history = repo.rounds
      .byPlayer(player.id)
      .filter((r) => r.status === 'finished')
      .slice(0, 8)
      .map((r) => ({ cells: r.cells, bombs: r.bombCount, revealed: r.safe_revealed, result: r.result }));

    const result = await ai.analysis({ facts, lang, history });
    repo.players.update(player.id, { ai_used: (player.ai_used || 0) + 1 });
    http.sendJson(res, 200, { ok: true, ...result, aiAvailable: result.source !== 'local-fallback' });
  });

  /* ------------------------------------------------------------------ demo */

  route('POST', '/api/demo/reset', async (req, res) => {
    const { player } = ensurePlayer(req, res);
    const body = await http.readJsonBody(req);
    if (body.confirm !== true) return http.sendError(res, 400, 'BAD_REQUEST', { field: 'confirm' });

    for (const tx of repo.transactions.byPlayer(player.id)) repo.db.remove('transactions', tx.id);
    for (const r of repo.rounds.byPlayer(player.id)) repo.db.remove('rounds', r.id);
    for (const a of repo.achievements.byPlayer(player.id)) repo.db.remove('achievements', a.id);

    repo.players.update(player.id, {
      balance: 0,
      rounds_played: 0,
      wins: 0,
      losses: 0,
      best_multiplier: 0,
      longest_streak: 0,
      total_staked: 0,
      total_returned: 0,
      total_bonus: 0,
      total_rewarded: 0,
      total_lost: 0,
      total_withdrawn: 0,
      daily_last_day: null,
      daily_last_claim_at: null,
      daily_streak: 0,
      daily_total_claims: 0,
      distinct_bonus_days: 0,
      ai_used: 0,
    });
    wallet.grantStartingBalance(repo, player.id, config.STARTING_BALANCE);
    repo.recomputeCounters(player.id);
    http.sendJson(res, 200, { ok: true, state: publicState(repo.players.byId(player.id)) });
  });

  /* --------------------------------------------------------------- dispatch */

  function match(routeDef, method, pathname) {
    if (routeDef.method !== method) return null;
    const a = routeDef.pattern.split('/');
    const b = pathname.split('/');
    if (a.length !== b.length) return null;
    const params = {};
    for (let i = 0; i < a.length; i += 1) {
      if (a[i].startsWith(':')) {
        params[a[i].slice(1)] = decodeURIComponent(b[i]);
      } else if (a[i] !== b[i]) {
        return null;
      }
    }
    return params;
  }

  return {
    /**
     * Handle an API request. Returns true when the request was handled.
     */
    async handle(req, res, url) {
      const pathname = url.pathname;
      if (!pathname.startsWith('/api/')) return false;

      const guard = generalLimiter(`http:${req.socket.remoteAddress || 'local'}`);
      if (!guard.allowed) {
        http.sendError(res, 429, 'RATE_LIMIT');
        return true;
      }

      for (const routeDef of routes) {
        const params = match(routeDef, req.method, pathname);
        if (!params) continue;
        try {
          await routeDef.handler(req, res, params, url);
        } catch (err) {
          const code = err && err.code && STATUS[err.code] ? err.code : 'SERVER_ERROR';
          if (code === 'SERVER_ERROR') {
            console.error(`[pdp-boom] ${req.method} ${pathname} failed:`, err);
          }
          if (!res.headersSent) {
            http.sendError(res, STATUS[code], code);
          } else {
            res.end();
          }
        }
        return true;
      }

      http.sendError(res, 404, 'NOT_FOUND', { path: pathname });
      return true;
    },
    publicState,
    ensurePlayer,
  };
}

module.exports = { createRoutes, COOKIE };
