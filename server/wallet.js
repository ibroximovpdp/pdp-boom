'use strict';
/**
 * PDP BOOM - virtual wallet.
 *
 * PDP Coins are fictional entertainment points with no monetary value: they
 * cannot be bought, sold, transferred or exchanged for real money, and no
 * payment provider is involved anywhere in this project.
 *
 * The wallet here is the authoritative one. A player editing localStorage in
 * devtools cannot change any of the numbers below.
 */

const config = require('./env');
const util = require('./util');
const { TX_TYPES } = require('./repo');

/** Uzbekistan calendar day, `days` before the given instant. */
function shiftDay(ms, days) {
  const p = util.tashkentParts(ms);
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + days));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function dailyStatus(repo, playerId, now = Date.now()) {
  const player = repo.players.byId(playerId);
  const today = util.tashkentDay(now);
  const claimedToday = player.daily_last_day === today;
  const nextAt = util.nextTashkentMidnight(now);
  return {
    amount: config.DAILY_BONUS,
    claimedToday,
    available: !claimedToday,
    lastClaimAt: player.daily_last_claim_at || null,
    lastClaimDay: player.daily_last_day || null,
    lastClaimClock: player.daily_last_claim_at ? util.tashkentClock(player.daily_last_claim_at) : null,
    streak: player.daily_streak || 0,
    totalClaims: player.daily_total_claims || 0,
    distinctDays: player.distinct_bonus_days || 0,
    nextAvailableAt: nextAt,
    timezone: config.TIMEZONE,
    serverNow: now,
  };
}

/**
 * Claim the free daily bonus. The server (not the device clock, not
 * localStorage) decides whether it is already claimed, using the
 * Asia/Tashkent calendar day.
 */
function claimDailyBonus(repo, playerId, now = Date.now()) {
  const player = repo.players.byId(playerId);
  if (!player) return { ok: false, code: 'PLAYER_NOT_FOUND' };

  const today = util.tashkentDay(now);
  if (player.daily_last_day === today) {
    return {
      ok: false,
      code: 'DAILY_ALREADY_CLAIMED',
      daily: dailyStatus(repo, playerId, now),
    };
  }

  const yesterday = shiftDay(now, -1);
  const streak = player.daily_last_day === yesterday ? (player.daily_streak || 0) + 1 : 1;

  const { tx, newBalance } = repo.applyCoins(playerId, {
    type: TX_TYPES.DAILY,
    amount: config.DAILY_BONUS,
    note: `Daily bonus (${config.TIMEZONE})`,
    at: now,
  });

  repo.players.update(playerId, {
    daily_last_day: today,
    daily_last_claim_at: now,
    daily_streak: streak,
    daily_total_claims: (player.daily_total_claims || 0) + 1,
  });
  repo.recomputeCounters(playerId);

  return {
    ok: true,
    amount: config.DAILY_BONUS,
    transaction: tx,
    balance: newBalance,
    streak,
    daily: dailyStatus(repo, playerId, now),
  };
}

/**
 * Virtual withdrawal: an internal wallet operation that removes fictional coins
 * from the local balance. No money and no coins leave the application, and no
 * banking/card/payment details are requested or stored.
 *
 * Rules: the balance must be STRICTLY GREATER than the configured minimum
 * (500 coins by default) and the amount must not exceed the balance.
 */
function withdraw(repo, playerId, amountInput, now = Date.now()) {
  const player = repo.players.byId(playerId);
  if (!player) return { ok: false, code: 'PLAYER_NOT_FOUND' };

  const amount = util.toInt(amountInput, 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, code: 'WITHDRAW_INVALID_AMOUNT', detail: { balance: player.balance } };
  }
  if (player.balance <= config.WITHDRAW_MIN_BALANCE) {
    return {
      ok: false,
      code: 'WITHDRAW_MIN_BALANCE',
      detail: { balance: player.balance, required: config.WITHDRAW_MIN_BALANCE },
    };
  }
  if (amount > player.balance) {
    return {
      ok: false,
      code: 'WITHDRAW_EXCEEDS_BALANCE',
      detail: { balance: player.balance, amount },
    };
  }

  const { tx, newBalance } = repo.applyCoins(playerId, {
    type: TX_TYPES.WITHDRAW,
    amount: -amount,
    note: 'Internal virtual coin removal (no real money involved)',
    at: now,
  });
  repo.recomputeCounters(playerId);

  return {
    ok: true,
    amount,
    balance: newBalance,
    transaction: tx,
    wallet: repo.walletSummary(playerId),
  };
}

/** Administrative adjustment - used for the one-time welcome grant and resets. */
function grantStartingBalance(repo, playerId, amount, now = Date.now()) {
  const value = Math.max(0, Math.floor(amount));
  if (!value) return null;
  const { tx } = repo.applyCoins(playerId, {
    type: TX_TYPES.WELCOME,
    amount: value,
    note: 'One-time virtual starter grant for a new local demo profile',
    at: now,
  });
  repo.recomputeCounters(playerId);
  return tx;
}

module.exports = { dailyStatus, claimDailyBonus, withdraw, grantStartingBalance, shiftDay };
