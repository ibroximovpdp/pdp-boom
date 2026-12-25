'use strict';
/**
 * PDP BOOM - game mathematics and the authoritative round engine.
 *
 * This module is the SINGLE SOURCE OF TRUTH for bomb placements, survival
 * probabilities, multipliers, payouts and round transitions. The AI provider
 * (Groq) is never consulted here and can never change any of these values.
 *
 * Terminology
 *   N = total cells, B = bombs, S = N - B safe cells, k = safe reveals so far.
 *   P(survival | k) = C(S, k) / C(N, k) = prod_{i=0..k-1} (S - i) / (N - i)
 *   fair multiplier = 1 / P(survival)
 *   reward multiplier = fair multiplier * (1 - houseEdge)
 */

const crypto = require('node:crypto');
const util = require('./util');

const GRID_SIZES = [9, 16, 25, 36];
const DEFAULT_EDGE = 0.02;

function isValidGrid(cells) {
  return GRID_SIZES.includes(cells);
}

function gridSide(cells) {
  const side = Math.round(Math.sqrt(cells));
  return side * side === cells ? side : null;
}

function maxBombs(cells) {
  return cells - 1;
}

/** Probability that k consecutive blind picks are all safe (uniform bombs). */
function survivalProbability(cells, bombCount, revealed) {
  const safe = cells - bombCount;
  if (revealed > safe) return 0;
  let p = 1;
  for (let i = 0; i < revealed; i += 1) {
    p *= (safe - i) / (cells - i);
  }
  return p;
}

/** 1 / P(survival) - the break-even multiplier. */
function fairMultiplier(cells, bombCount, revealed) {
  if (revealed <= 0) return 1;
  const p = survivalProbability(cells, bombCount, revealed);
  if (p <= 0) return Infinity;
  return 1 / p;
}

/** Multiplier actually paid out, including the configurable virtual house edge. */
function rewardMultiplier(cells, bombCount, revealed, edge = DEFAULT_EDGE) {
  if (revealed <= 0) return 1;
  const fair = fairMultiplier(cells, bombCount, revealed);
  if (!Number.isFinite(fair)) return 0;
  return util.round(fair * (1 - edge), 2);
}

/** Coins returned on cash-out. Integer coins, always rounded DOWN (never mints coins). */
function payoutFor(stake, multiplier) {
  const payout = Math.floor(stake * multiplier);
  return Number.isFinite(payout) && payout > 0 ? payout : 0;
}

/** Probability that the NEXT pick hits a bomb. */
function nextHitChance(cells, bombCount, revealed) {
  const remaining = cells - revealed;
  if (remaining <= 0) return 0;
  return bombCount / remaining;
}

/** Probability table used by the probability calculator and the help page. */
function probabilityTable(cells, bombCount, edge = DEFAULT_EDGE, limit = 24) {
  const safe = cells - bombCount;
  const rows = [];
  const max = Math.min(safe, limit);
  for (let k = 0; k <= max; k += 1) {
    const p = survivalProbability(cells, bombCount, k);
    rows.push({
      revealed: k,
      survival: p,
      survivalPercent: util.round(p * 100, 2),
      fair: util.round(fairMultiplier(cells, bombCount, k), 4),
      multiplier: rewardMultiplier(cells, bombCount, k, edge),
      nextHitChance: nextHitChance(cells, bombCount, k),
      nextHitPercent: util.round(nextHitChance(cells, bombCount, k) * 100, 2),
      payoutPer100: payoutFor(100, rewardMultiplier(cells, bombCount, k, edge)),
      allSafe: k === safe,
    });
  }
  return rows;
}

/**
 * Cryptographically-random bomb placement.
 * Guarantees exactly `bombCount` distinct indices within [0, cells).
 */
function generateBombs(cells, bombCount) {
  const pool = Array.from({ length: cells }, (_, i) => i);
  for (let i = 0; i < bombCount; i += 1) {
    const j = i + crypto.randomInt(cells - i);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, bombCount).sort((a, b) => a - b);
}

/** Validate a requested configuration before any coins move. */
function validateConfig({ cells, bombCount, stake }, { minStake, balance }) {
  if (!Number.isInteger(cells) || !isValidGrid(cells)) {
    return { ok: false, code: 'INVALID_GRID', detail: { allowed: GRID_SIZES } };
  }
  if (!Number.isInteger(bombCount) || bombCount < 1 || bombCount > maxBombs(cells)) {
    return { ok: false, code: 'INVALID_BOMBS', detail: { min: 1, max: maxBombs(cells) } };
  }
  if (!Number.isInteger(stake) || stake < minStake) {
    return { ok: false, code: 'MIN_STAKE', detail: { minStake } };
  }
  if (stake > balance) {
    return { ok: false, code: 'INSUFFICIENT_BALANCE', detail: { balance, stake } };
  }
  return { ok: true };
}

/**
 * Public projection of a round.
 * ACTIVE rounds never expose bomb positions - only the cells already revealed.
 * FINISHED rounds expose the full layout so the history detail view can draw it.
 *
 * `round` is the hydrated repository row: `.bombCount` is the number of bombs,
 * `.bombs` is the (hidden) index array and `.house_edge` the applied edge.
 */
function roundView(round, { includeSolution = false } = {}) {
  const revealed = Array.isArray(round.revealed) ? round.revealed : [];
  const safeRevealed = revealed.filter((r) => r.kind === 'safe').length;
  const finished = round.status === 'finished';
  const edge = Number.isFinite(round.house_edge) ? round.house_edge : DEFAULT_EDGE;
  const multiplier = finished
    ? round.multiplier
    : rewardMultiplier(round.cells, round.bombCount, safeRevealed, edge);
  const potentialPayout = finished ? round.payout : payoutFor(round.stake, multiplier);
  const view = {
    id: round.id,
    cells: round.cells,
    side: gridSide(round.cells),
    bombCount: round.bombCount,
    safeCells: round.cells - round.bombCount,
    stake: round.stake,
    safeRevealed,
    revealed,
    multiplier: util.round(multiplier, 2),
    potentialPayout,
    netProfit: potentialPayout - round.stake,
    nextHitChance: nextHitChance(round.cells, round.bombCount, safeRevealed),
    nextHitPercent: util.round(nextHitChance(round.cells, round.bombCount, safeRevealed) * 100, 2),
    survivalProbability: survivalProbability(round.cells, round.bombCount, safeRevealed),
    houseEdge: edge,
    status: round.status,
    result: round.result,
    startedAt: round.started_at,
    endedAt: round.ended_at,
    comment: round.comment || null,
  };
  if (finished) {
    view.bombs = includeSolution ? round.bombs : undefined;
    view.fullGridRevealed = true;
    view.payout = round.payout || 0;
    view.net = round.net || 0;
  }
  return view;
}

/** Full grid model for the round-detail view: every cell with its final state. */
function solutionGrid(round) {
  const revealed = Array.isArray(round.revealed) ? round.revealed : [];
  const bombSet = new Set(round.bombs || []);
  const revealedMap = new Map(revealed.map((r) => [r.index, r]));
  const cells = [];
  for (let i = 0; i < round.cells; i += 1) {
    const rev = revealedMap.get(i);
    cells.push({
      index: i,
      isBomb: bombSet.has(i),
      revealed: !!rev,
      kind: rev ? rev.kind : null,
      at: rev ? rev.at : null,
    });
  }
  return cells;
}

/** Risk band used by the UI to colour the meter. Purely descriptive. */
function riskLevel(cells, bombCount, revealed) {
  const chance = nextHitChance(cells, bombCount, revealed);
  if (chance < 0.15) return 'low';
  if (chance < 0.33) return 'medium';
  if (chance < 0.6) return 'high';
  return 'extreme';
}

module.exports = {
  GRID_SIZES,
  DEFAULT_EDGE,
  isValidGrid,
  gridSide,
  maxBombs,
  survivalProbability,
  fairMultiplier,
  rewardMultiplier,
  payoutFor,
  nextHitChance,
  probabilityTable,
  generateBombs,
  validateConfig,
  roundView,
  solutionGrid,
  riskLevel,
};
