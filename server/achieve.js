'use strict';
/**
 * PDP BOOM - achievements.
 *
 * Every achievement is unlocked from REAL recorded actions (rounds, wallet
 * transactions, AI assistant usage) - never from merely opening a page.
 * Each definition reports a numeric progress value so the UI can show progress
 * bars, and stays unlocked forever once earned.
 */

const util = require('./util');

const ACHIEVEMENTS = [
  {
    id: 'first_boom',
    icon: 'spark',
    tone: 'green',
    goal: 1,
    name: { uz: 'Birinchi BOOM', ru: 'Первый BOOM' },
    desc: {
      uz: 'Birinchi raundni yakunlang (yutish yoki yutqazish muhim emas).',
      ru: 'Завершите первый раунд (победа или поражение — не важно).',
    },
    progress: (c) => c.rounds.length,
  },
  {
    id: 'safe_hands',
    icon: 'shield',
    tone: 'mint',
    goal: 5,
    name: { uz: 'Ehtiyotkor qo‘llar', ru: 'Осторожные руки' },
    desc: {
      uz: 'Bitta raundda 5 ta xavfsiz katakni oching.',
      ru: 'Откройте 5 безопасных клеток за один раунд.',
    },
    progress: (c) => c.stats.longestSafeStreak,
  },
  {
    id: 'risk_taker',
    icon: 'flame',
    tone: 'orange',
    goal: 1,
    name: { uz: 'Xatarli o‘yinchi', ru: 'Любитель риска' },
    desc: {
      uz: 'Kataklarning yarmidan ko‘pi bomba bo‘lgan raundni o‘ynang.',
      ru: 'Сыграйте раунд, где бомб больше половины клеток.',
    },
    progress: (c) => c.highBombRounds,
  },
  {
    id: 'daily_regular',
    icon: 'calendar',
    tone: 'green',
    goal: 7,
    name: { uz: 'Har kungi talaba', ru: 'Постоянный студент' },
    desc: {
      uz: '7 xil kunda kunlik bonusni oling.',
      ru: 'Получите ежедневный бонус в 7 разных дней.',
    },
    progress: (c) => c.distinctBonusDays,
  },
  {
    id: 'perfect_escape',
    icon: 'exit',
    tone: 'mint',
    goal: 1,
    name: { uz: 'Muvaffaqiyatli qochish', ru: 'Успешный побег' },
    desc: {
      uz: 'Bombaga tegmasdan Cash Out qiling.',
      ru: 'Сделайте Cash Out, не задев бомбу.',
    },
    progress: (c) => c.cashedOut,
  },
  {
    id: 'strategy_student',
    icon: 'brain',
    tone: 'green',
    goal: 1,
    name: { uz: 'Strategiya talabasi', ru: 'Студент-стратег' },
    desc: {
      uz: 'AI Strategiya Yordamchisidan foydalaning.',
      ru: 'Воспользуйтесь AI-помощником по стратегии.',
    },
    progress: (c) => c.aiUsed,
  },
  {
    id: 'unbreakable',
    icon: 'chain',
    tone: 'mint',
    goal: 10,
    name: { uz: 'Buzilmas seriya', ru: 'Несокрушимая серия' },
    desc: {
      uz: 'Bitta raundda 10 ta xavfsiz katakni ketma-ket oching.',
      ru: 'Откройте 10 безопасных клеток подряд в одном раунде.',
    },
    progress: (c) => c.stats.longestSafeStreak,
  },
  {
    id: 'full_clear',
    icon: 'star',
    tone: 'green',
    goal: 1,
    name: { uz: 'Toza maydon', ru: 'Чистое поле' },
    desc: {
      uz: 'Barcha xavfsiz kataklarni ochib, raundni to‘liq yakunlang.',
      ru: 'Откройте все безопасные клетки и полностью завершите раунд.',
    },
    progress: (c) => c.cleared,
  },
  {
    id: 'big_win',
    icon: 'trophy',
    tone: 'orange',
    goal: 5,
    name: { uz: 'Katta yutuq', ru: 'Большой выигрыш' },
    desc: {
      uz: 'Bir raundda 5.00× yoki undan yuqori multiplikatorga erishing.',
      ru: 'Достигните множителя 5.00× или выше за один раунд.',
    },
    progress: (c) => Math.floor(c.stats.bestMultiplier),
  },
  {
    id: 'veteran',
    icon: 'medal',
    tone: 'mint',
    goal: 25,
    name: { uz: 'Tajribali o‘yinchi', ru: 'Опытный игрок' },
    desc: { uz: '25 ta raundni yakunlang.', ru: 'Завершите 25 раундов.' },
    progress: (c) => c.rounds.length,
  },
  {
    id: 'rich_student',
    icon: 'coins',
    tone: 'green',
    goal: 5000,
    name: { uz: 'Boy talaba', ru: 'Богатый студент' },
    desc: { uz: 'Hisobingizda 5000 PDP Coin to‘plang.', ru: 'Накопите 5000 PDP Coin на балансе.' },
    progress: (c) => c.balance,
  },
  {
    id: 'pdp_legend',
    icon: 'crown',
    tone: 'orange',
    goal: 100,
    name: { uz: 'PDP afsonasi', ru: 'Легенда PDP' },
    desc: { uz: '100 ta raundni yakunlang.', ru: 'Завершите 100 раундов.' },
    progress: (c) => c.rounds.length,
  },
];

function buildContext({ player, stats, rounds, aiUsed }) {
  const finished = rounds.filter((r) => r.status === 'finished');
  return {
    player,
    stats,
    rounds: finished,
    balance: player.balance || 0,
    aiUsed: aiUsed || 0,
    distinctBonusDays: player.distinct_bonus_days || 0,
    cashedOut: finished.filter((r) => r.result === 'cashed_out').length,
    cleared: finished.filter((r) => r.result === 'cleared').length,
    highBombRounds: finished.filter((r) => r.bombCount >= Math.ceil(r.cells / 2)).length,
  };
}

/** Full achievement list with per-player state, newest first for unlocked ones. */
function listForPlayer(repo, playerId) {
  const player = repo.players.byId(playerId);
  const stats = repo.statsFor(playerId);
  const rounds = repo.rounds.byPlayer(playerId);
  const ctx = buildContext({ player, stats, rounds, aiUsed: player.ai_used || 0 });
  const unlockedRows = new Map(repo.achievements.byPlayer(playerId).map((a) => [a.achievement_id, a]));

  const list = ACHIEVEMENTS.map((def) => {
    const raw = Math.max(0, Math.floor(def.progress(ctx) || 0));
    const row = unlockedRows.get(def.id);
    return {
      id: def.id,
      icon: def.icon,
      tone: def.tone,
      name: def.name,
      desc: def.desc,
      goal: def.goal,
      progress: row ? def.goal : Math.min(raw, def.goal),
      unlocked: !!row,
      unlockedAt: row ? row.unlocked_at : null,
      percent: util.round(Math.min(100, (Math.min(raw, def.goal) / def.goal) * 100), 0),
    };
  });
  return list;
}

/**
 * Award everything that qualifies. Returns the newly unlocked definitions so the
 * client can play the unlock animation - only genuinely new ones.
 */
function evaluateAndAward(repo, playerId) {
  const list = listForPlayer(repo, playerId);
  const newly = [];
  for (const item of list) {
    if (item.unlocked) continue;
    if (item.progress >= item.goal) {
      const row = repo.achievements.unlock(playerId, item.id, item.progress);
      if (row) newly.push({ ...item, unlocked: true, unlockedAt: row.unlocked_at });
    }
  }
  return { list: listForPlayer(repo, playerId), newly };
}

module.exports = { ACHIEVEMENTS, listForPlayer, evaluateAndAward };
