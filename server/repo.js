'use strict';
/**
 * PDP BOOM - domain repository.
 *
 * All authoritative state (balance, rounds, transactions, achievements) is
 * written here, on top of the storage driver from db.js. The browser only ever
 * receives projections of this state - never the ability to set it.
 */

const config = require('./env');
const util = require('./util');

const TX_TYPES = {
  WELCOME: 'welcome_bonus',
  DAILY: 'daily_bonus',
  STAKE: 'game_stake',
  REWARD: 'game_reward',
  LOSS: 'game_loss',
  WITHDRAW: 'withdraw',
  ADJUST: 'adjustment',
};

function createRepo(db) {
  /* ---------------------------------------------------------------- players */

  function createPlayer({ name, balance = 0, isDemo = false } = {}) {
    const now = Date.now();
    const row = {
      id: util.uid(isDemo ? 'DMO' : 'PLR'),
      token: isDemo ? `demo-${util.uid('T')}` : util.token(),
      name,
      balance: Math.max(0, Math.floor(balance)),
      created_at: now,
      updated_at: now,
      daily_last_day: null,
      daily_last_claim_at: null,
      daily_streak: 0,
      daily_total_claims: 0,
      distinct_bonus_days: 0,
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
      ai_used: 0,
      is_demo: isDemo ? 1 : 0,
    };
    db.insert('players', row);
    return row;
  }

  const players = {
    create: createPlayer,
    byId: (id) => db.get('players', id),
    byToken: (t) => (t ? db.getBy('players', 'token', t) : null),
    update(id, patch) {
      db.update('players', id, { ...patch, updated_at: Date.now() });
      return db.get('players', id);
    },
    all: () => db.all('players'),
    real: () => db.all('players').filter((p) => !p.is_demo),
    demo: () => db.all('players').filter((p) => p.is_demo),
    count: () => db.count('players'),
  };

  /* ----------------------------------------------------------- transactions */

  const transactions = {
    add(tx) {
      const at = tx.at ?? Date.now();
      const row = {
        id: tx.id ?? util.uid('TX'),
        player_id: tx.playerId,
        type: tx.type,
        amount: Math.trunc(tx.amount),
        prev_balance: Math.trunc(tx.prevBalance),
        new_balance: Math.trunc(tx.newBalance),
        status: tx.status ?? 'completed',
        created_at: at,
        day: tx.day ?? util.tashkentDay(at),
        round_id: tx.roundId ?? null,
        note: tx.note ?? null,
      };
      db.insert('transactions', row);
      return row;
    },
    byId: (id) => db.get('transactions', id),
    byPlayer: (playerId) =>
      db
        .all('transactions')
        .filter((t) => t.player_id === playerId)
        .sort((a, b) => b.created_at - a.created_at),
    all: () => db.all('transactions').sort((a, b) => b.created_at - a.created_at),
    count: () => db.count('transactions'),
  };

  /* ----------------------------------------------------------------- rounds */

  function hydrateRound(row) {
    if (!row) return null;
    return {
      ...row,
      revealed: util.parseJson(row.revealed, []),
      bombs: util.parseJson(row.bombs_json, []),
      bombCount: row.bombs,
    };
  }

  const rounds = {
    add(round) {
      const now = Date.now();
      const row = {
        id: round.id ?? util.uid('RND'),
        player_id: round.playerId,
        cells: round.cells,
        bombs: round.bombCount,
        stake: round.stake,
        safe_revealed: round.safeRevealed ?? 0,
        revealed: JSON.stringify(round.revealed ?? []),
        bombs_json: JSON.stringify(round.bombs ?? []),
        multiplier: round.multiplier ?? 1,
        payout: round.payout ?? 0,
        net: round.net ?? 0,
        result: round.result ?? 'active',
        status: round.status ?? 'active',
        house_edge: round.houseEdge ?? config.HOUSE_EDGE,
        started_at: round.startedAt ?? now,
        ended_at: round.endedAt ?? null,
        comment: round.comment ?? null,
      };
      db.insert('rounds', row);
      return hydrateRound(row);
    },
    update(id, patch) {
      const out = { ...patch };
      if (patch.revealed !== undefined) out.revealed = JSON.stringify(patch.revealed);
      if (patch.bombs !== undefined) {
        out.bombs_json = JSON.stringify(patch.bombs);
        delete out.bombs;
      }
      db.update('rounds', id, out);
      return hydrateRound(db.get('rounds', id));
    },
    byId: (id) => hydrateRound(db.get('rounds', id)),
    byPlayer: (playerId) =>
      db
        .all('rounds')
        .filter((r) => r.player_id === playerId)
        .sort((a, b) => b.started_at - a.started_at)
        .map(hydrateRound),
    all: () => db.all('rounds').map(hydrateRound),
    activeByPlayer: (playerId) =>
      hydrateRound(
        db.all('rounds').find((r) => r.player_id === playerId && r.status === 'active') ?? null,
      ),
    count: () => db.count('rounds'),
  };

  /* ----------------------------------------------------------- achievements */

  const achievements = {
    unlock(playerId, achievementId, progress = 0) {
      const id = `${playerId}:${achievementId}`;
      if (db.get('achievements', id)) return null;
      const row = {
        id,
        player_id: playerId,
        achievement_id: achievementId,
        unlocked_at: Date.now(),
        progress: Math.trunc(progress),
      };
      db.insert('achievements', row);
      return row;
    },
    byPlayer: (playerId) => db.all('achievements').filter((a) => a.player_id === playerId),
    idsFor: (playerId) =>
      new Set(db.all('achievements').filter((a) => a.player_id === playerId).map((a) => a.achievement_id)),
  };

  /* ------------------------------------------------------ balance mutations */

  /**
   * The single place where coins move. Writes the balance and the matching
   * transaction row (with prev/new balance) so history always reconciles.
   */
  function applyCoins(playerId, { type, amount, roundId = null, note = null, status = 'completed', at = Date.now() }) {
    const player = players.byId(playerId);
    if (!player) throw new Error('PLAYER_NOT_FOUND');
    const delta = Math.trunc(amount);
    const prevBalance = player.balance;
    const newBalance = prevBalance + delta;
    if (newBalance < 0) throw new Error('NEGATIVE_BALANCE');
    players.update(playerId, { balance: newBalance });
    const tx = transactions.add({
      playerId,
      type,
      amount: delta,
      prevBalance,
      newBalance,
      roundId,
      note,
      status,
      at,
    });
    return { tx, prevBalance, newBalance, player: players.byId(playerId) };
  }

  /** Rebuild every derived counter from the raw rounds + transactions tables. */
  function recomputeCounters(playerId) {
    const player = players.byId(playerId);
    if (!player) return null;
    const rs = rounds.byPlayer(playerId);
    const txs = transactions.byPlayer(playerId);

    const finished = rs.filter((r) => r.status === 'finished');
    const wins = finished.filter((r) => r.result === 'cashed_out' || r.result === 'cleared');
    const losses = finished.filter((r) => r.result === 'lost');
    const totalStaked = finished.reduce((sum, r) => sum + r.stake, 0);
    const totalReturned = finished.reduce((sum, r) => sum + (r.payout || 0), 0);
    const bestMultiplier = wins.reduce((max, r) => Math.max(max, r.multiplier || 0), 0);
    const longestStreak = finished.reduce((max, r) => Math.max(max, r.safe_revealed || 0), 0);
    const bonusDays = new Set(
      txs.filter((t) => t.type === TX_TYPES.DAILY).map((t) => t.day),
    );
    const um = (type) => txs.filter((t) => t.type === type).reduce((s, t) => s + Math.abs(t.amount), 0);

    const patch = {
      rounds_played: finished.length,
      wins: wins.length,
      losses: losses.length,
      best_multiplier: util.round(bestMultiplier, 2),
      longest_streak: longestStreak,
      total_staked: totalStaked,
      total_returned: totalReturned,
      total_bonus: um(TX_TYPES.DAILY) + um(TX_TYPES.WELCOME),
      total_rewarded: txs
        .filter((t) => t.type === TX_TYPES.REWARD)
        .reduce((s, t) => s + Math.max(0, t.amount), 0),
      total_lost: losses.reduce((sum, r) => sum + r.stake, 0),
      total_withdrawn: um(TX_TYPES.WITHDRAW),
      distinct_bonus_days: bonusDays.size,
    };
    players.update(playerId, patch);
    return players.byId(playerId);
  }

  /* ------------------------------------------------------------ projections */

  function walletSummary(playerId) {
    const p = players.byId(playerId);
    const nextAt = util.nextTashkentMidnight();
    const today = util.tashkentDay();
    const claimedToday = p.daily_last_day === today;
    return {
      balance: p.balance,
      totalBonus: p.total_bonus,
      totalRewarded: p.total_rewarded,
      totalLost: p.total_lost,
      totalWithdrawn: p.total_withdrawn,
      totalStaked: p.total_staked,
      totalReturned: p.total_returned,
      net: p.total_returned - p.total_staked,
      daily: {
        amount: config.DAILY_BONUS,
        claimedToday,
        available: !claimedToday,
        lastClaimAt: p.daily_last_claim_at || null,
        lastClaimDay: p.daily_last_day || null,
        lastClaimClock: p.daily_last_claim_at ? util.tashkentClock(p.daily_last_claim_at) : null,
        streak: p.daily_streak || 0,
        totalClaims: p.daily_total_claims || 0,
        distinctDays: p.distinct_bonus_days || 0,
        nextAvailableAt: nextAt,
        timezone: config.TIMEZONE,
        serverNow: Date.now(),
      },
      withdraw: {
        minBalance: config.WITHDRAW_MIN_BALANCE,
        eligible: p.balance > config.WITHDRAW_MIN_BALANCE,
        maxAmount: Math.max(0, p.balance),
        rules: {
          strictlyGreaterThan: config.WITHDRAW_MIN_BALANCE,
          minStake: config.MIN_STAKE,
        },
      },
      lastTransactionAt: transactions.byPlayer(playerId)[0]?.created_at ?? null,
    };
  }

  function statsFor(playerId) {
    const p = players.byId(playerId);
    const rs = rounds.byPlayer(playerId).filter((r) => r.status === 'finished');
    const totalRounds = rs.length;
    const wins = rs.filter((r) => r.result === 'cashed_out' || r.result === 'cleared').length;
    const losses = rs.filter((r) => r.result === 'lost').length;
    const totalSafe = rs.reduce((s, r) => s + (r.safe_revealed || 0), 0);
    const totalStaked = rs.reduce((s, r) => s + r.stake, 0);
    const totalReturned = rs.reduce((s, r) => s + (r.payout || 0), 0);
    const bestMultiplier = rs
      .filter((r) => r.result === 'cashed_out' || r.result === 'cleared')
      .reduce((m, r) => Math.max(m, r.multiplier || 0), 0);
    const configCount = new Map();
    for (const r of rs) {
      const key = `${r.cells}x${r.bombCount}`;
      configCount.set(key, (configCount.get(key) || 0) + 1);
    }
    let favoriteConfig = null;
    for (const [key, count] of configCount.entries()) {
      if (!favoriteConfig || count > favoriteConfig.count) favoriteConfig = { key, count };
    }
    return {
      totalRounds,
      wins,
      losses,
      winRate: totalRounds ? util.round((wins / totalRounds) * 100, 1) : 0,
      bombHitRate: totalRounds ? util.round((losses / totalRounds) * 100, 1) : 0,
      bestMultiplier: util.round(bestMultiplier, 2),
      longestSafeStreak: rs.reduce((m, r) => Math.max(m, r.safe_revealed || 0), 0),
      averageSafeCells: totalRounds ? util.round(totalSafe / totalRounds, 2) : 0,
      totalSafeCells: totalSafe,
      totalStaked,
      totalReturned,
      net: totalReturned - totalStaked,
      favoriteConfig,
      dailyBonusDays: p.distinct_bonus_days || 0,
      dailyStreak: p.daily_streak || 0,
      byResult: {
        lost: losses,
        cashed_out: rs.filter((r) => r.result === 'cashed_out').length,
        cleared: rs.filter((r) => r.result === 'cleared').length,
      },
    };
  }

  /* ------------------------------------------------------------ leaderboard */

  function leaderboard() {
    const rows = players.all().map((p) => ({
      id: p.id,
      name: p.name,
      isDemo: !!p.is_demo,
      balance: p.balance,
      wins: p.wins,
      rounds: p.rounds_played,
      bestMultiplier: util.round(p.best_multiplier || 0, 2),
      longestStreak: p.longest_streak || 0,
      bonusDays: p.distinct_bonus_days || 0,
      totalReturned: p.total_returned || 0,
    }));
    const sorters = {
      balance: (a, b) => b.balance - a.balance,
      wins: (a, b) => b.wins - a.wins || b.rounds - a.rounds,
      multiplier: (a, b) => b.bestMultiplier - a.bestMultiplier,
      streak: (a, b) => b.longestStreak - a.longestStreak,
      bonuses: (a, b) => b.bonusDays - a.bonusDays,
    };
    const out = {};
    for (const [key, sorter] of Object.entries(sorters)) {
      out[key] = rows.slice().sort(sorter).slice(0, 25);
    }
    return out;
  }

  return {
    db,
    players,
    transactions,
    rounds,
    achievements,
    applyCoins,
    recomputeCounters,
    walletSummary,
    statsFor,
    leaderboard,
    TX_TYPES,
  };
}

module.exports = { createRepo, TX_TYPES };
