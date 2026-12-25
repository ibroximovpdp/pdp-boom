'use strict';
/**
 * PDP BOOM - authoritative round engine.
 *
 * The server owns the bomb layout, every reveal decision, every multiplier and
 * every payout. The client is only a view: it can request actions, never assert
 * outcomes. Duplicate clicks, a second simultaneous round, replaying a finished
 * round and double payouts are all rejected here.
 */

const config = require('./env');
const util = require('./util');
const game = require('./game');
const { TX_TYPES } = require('./repo');

function stakeNote(cells, bombs, stake) {
  return `Stake ${stake} = ${cells} cells / ${bombs} bombs`;
}

/** Start a round: validate -> debit the stake -> commit the layout. */
function startRound(repo, playerId, input = {}, now = Date.now()) {
  const player = repo.players.byId(playerId);
  if (!player) return { ok: false, code: 'PLAYER_NOT_FOUND' };

  const active = repo.rounds.activeByPlayer(playerId);
  if (active) {
    return { ok: false, code: 'ROUND_ALREADY_ACTIVE', detail: { roundId: active.id } };
  }

  const cells = util.toInt(input.cells, 0);
  const bombCount = util.toInt(input.bombCount ?? input.bombs, 0);
  const stake = util.toInt(input.stake, 0);

  const check = game.validateConfig(
    { cells, bombCount, stake },
    { minStake: config.MIN_STAKE, balance: player.balance },
  );
  if (!check.ok) return { ok: false, code: check.code, detail: check.detail };

  const roundId = util.uid('RND');
  const bombs = game.generateBombs(cells, bombCount);

  // Debit first: if it throws, no round row exists and nothing is left dangling.
  repo.applyCoins(playerId, {
    type: TX_TYPES.STAKE,
    amount: -stake,
    roundId,
    note: stakeNote(cells, bombCount, stake),
    at: now,
  });

  let round;
  try {
    round = repo.rounds.add({
      id: roundId,
      playerId,
      cells,
      bombCount,
      stake,
      bombs,
      revealed: [],
      safeRevealed: 0,
      houseEdge: config.HOUSE_EDGE,
      startedAt: now,
      status: 'active',
      result: 'active',
    });
  } catch (err) {
    // Extremely unlikely, but never keep the player's coins in limbo.
    repo.applyCoins(playerId, {
      type: TX_TYPES.ADJUST,
      amount: stake,
      roundId,
      note: 'Refund: round could not be created',
      at: now,
    });
    throw err;
  }

  return {
    ok: true,
    round: game.roundView(round),
    wallet: repo.walletSummary(playerId),
  };
}

/** Reveal a single cell. Returns the updated public round view. */
function revealCell(repo, playerId, roundId, index, now = Date.now()) {
  const round = repo.rounds.byId(roundId);
  if (!round || round.player_id !== playerId) return { ok: false, code: 'ROUND_NOT_FOUND' };
  if (round.status !== 'active') return { ok: false, code: 'ROUND_FINISHED' };

  const idx = util.toInt(index, -1);
  if (idx < 0 || idx >= round.cells) return { ok: false, code: 'CELL_INVALID' };
  if (round.revealed.some((r) => r.index === idx)) {
    return { ok: false, code: 'CELL_ALREADY_REVEALED' };
  }

  const isBomb = round.bombs.includes(idx);
  const revealed = [...round.revealed, { index: idx, kind: isBomb ? 'bomb' : 'safe', at: now }];
  const safeRevealed = revealed.filter((r) => r.kind === 'safe').length;
  const safeCells = round.cells - round.bombCount;

  if (isBomb) {
    const progressMultiplier = game.rewardMultiplier(
      round.cells,
      round.bombCount,
      safeRevealed,
      round.house_edge,
    );
    const finished = repo.rounds.update(roundId, {
      revealed,
      safe_revealed: safeRevealed,
      status: 'finished',
      result: 'lost',
      multiplier: progressMultiplier,
      payout: 0,
      net: -round.stake,
      ended_at: now,
    });
    repo.recomputeCounters(playerId);
    return {
      ok: true,
      outcome: 'bomb',
      cell: { index: idx, kind: 'bomb' },
      round: game.roundView(finished, { includeSolution: true }),
      wallet: repo.walletSummary(playerId),
      stats: repo.statsFor(playerId),
    };
  }

  // Safe pick.
  if (safeRevealed >= safeCells) {
    // Board fully cleared: settle immediately with the same formula.
    const mult = game.rewardMultiplier(round.cells, round.bombCount, safeRevealed, round.house_edge);
    const payout = game.payoutFor(round.stake, mult);
    repo.rounds.update(roundId, {
      revealed,
      safe_revealed: safeRevealed,
      status: 'finished',
      result: 'cleared',
      multiplier: mult,
      payout,
      net: payout - round.stake,
      ended_at: now,
    });
    if (payout > 0) {
      repo.applyCoins(playerId, {
        type: TX_TYPES.REWARD,
        amount: payout,
        roundId,
        note: `Full clear reward (${mult}x)`,
        at: now,
      });
    }
    repo.recomputeCounters(playerId);
    const finished = repo.rounds.byId(roundId);
    return {
      ok: true,
      outcome: 'cleared',
      cell: { index: idx, kind: 'safe' },
      round: game.roundView(finished, { includeSolution: true }),
      wallet: repo.walletSummary(playerId),
      stats: repo.statsFor(playerId),
    };
  }

  const updated = repo.rounds.update(roundId, { revealed, safe_revealed: safeRevealed });
  return {
    ok: true,
    outcome: 'safe',
    cell: { index: idx, kind: 'safe' },
    round: game.roundView(updated),
    wallet: repo.walletSummary(playerId),
  };
}

/** Cash out the current progress. Requires at least one safe cell revealed. */
function cashOut(repo, playerId, roundId, now = Date.now()) {
  const round = repo.rounds.byId(roundId);
  if (!round || round.player_id !== playerId) return { ok: false, code: 'ROUND_NOT_FOUND' };
  if (round.status !== 'active') return { ok: false, code: 'ROUND_FINISHED' };

  const safeRevealed = round.revealed.filter((r) => r.kind === 'safe').length;
  if (safeRevealed < 1) return { ok: false, code: 'CASHOUT_TOO_EARLY' };

  const safeCells = round.cells - round.bombCount;
  const mult = game.rewardMultiplier(round.cells, round.bombCount, safeRevealed, round.house_edge);
  const payout = game.payoutFor(round.stake, mult);
  const result = safeRevealed >= safeCells ? 'cleared' : 'cashed_out';

  repo.rounds.update(roundId, {
    status: 'finished',
    result,
    multiplier: mult,
    payout,
    net: payout - round.stake,
    ended_at: now,
  });

  if (payout > 0) {
    repo.applyCoins(playerId, {
      type: TX_TYPES.REWARD,
      amount: payout,
      roundId,
      note: `Cash out ${mult}x (${safeRevealed}/${safeCells} safe cells)`,
      at: now,
    });
  }
  repo.recomputeCounters(playerId);

  const finished = repo.rounds.byId(roundId);
  return {
    ok: true,
    outcome: 'cashout',
    round: game.roundView(finished, { includeSolution: true }),
    multiplier: mult,
    payout,
    net: payout - round.stake,
    wallet: repo.walletSummary(playerId),
    stats: repo.statsFor(playerId),
  };
}

/** Abandon an in-flight round (used by the demo reset tooling). */
function abandonRound(repo, playerId, roundId, now = Date.now()) {
  const round = repo.rounds.byId(roundId);
  if (!round || round.player_id !== playerId || round.status !== 'active') return null;
  const mult = 1;
  const payout = game.payoutFor(round.stake, mult);
  repo.rounds.update(roundId, {
    status: 'finished',
    result: 'aborted',
    multiplier: mult,
    payout,
    net: 0,
    ended_at: now,
  });
  repo.applyCoins(playerId, {
    type: TX_TYPES.ADJUST,
    amount: payout,
    roundId,
    note: 'Round abandoned - stake returned',
    at: now,
  });
  repo.recomputeCounters(playerId);
  return repo.rounds.byId(roundId);
}

module.exports = { startRound, revealCell, cashOut, abandonRound };
