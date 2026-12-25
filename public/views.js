/* ==========================================================================
   PDP BOOM — views. Every function returns an HTML string; app.js wires events.
   ========================================================================== */
(function () {
  'use strict';

  var U = window.PDP_UI;

  function t(key, params) {
    return window.PDP_I18N.t(key, params);
  }
  /** Escape user/AI-controlled text before it enters an HTML string. */
  function esc(value) { return U.escape(value); }

  /* --------------------------------------------------------------- fragments */

  function statTile(opts) {
    return (
      '<div class="tile">' +
      '<div class="row" style="gap:10px;align-items:center">' +
      '<span class="stat__icon ' + (opts.tone ? 'stat__icon--' + opts.tone : '') + '">' + U.icon(opts.icon) + '</span>' +
      '<div><div class="tile__label">' + esc(opts.label) + '</div>' +
      '<div class="tile__value">' + (opts.html || esc(opts.value)) + '</div></div>' +
      '</div>' +
      (opts.meta ? '<div class="hint" style="margin-top:8px">' + opts.meta + '</div>' : '') +
      '</div>'
    );
  }

  var RESULT_META = {
    lost: { key: 'hist.resultLost', tone: 'red', icon: 'bomb', cls: 'badge--red' },
    cashed_out: { key: 'hist.resultCashedOut', tone: 'green', icon: 'exit', cls: '' },
    cleared: { key: 'hist.resultCleared', tone: 'green', icon: 'star', cls: '' },
    aborted: { key: 'hist.resultAborted', tone: 'gray', icon: 'refresh', cls: 'badge--gray' },
    active: { key: 'game.statusActive', tone: 'blue', icon: 'play', cls: 'badge--blue' },
  };

  function resultBadge(result) {
    var meta = RESULT_META[result] || RESULT_META.active;
    return '<span class="badge ' + meta.cls + '">' + U.icon(meta.icon) + esc(t(meta.key)) + '</span>';
  }

  function netClass(v) {
    return v > 0 ? 'positive' : v < 0 ? 'negative' : 'metric__value--muted';
  }

  function roundRow(r) {
    var won = r.result !== 'lost';
    return (
      '<div class="tx" data-round="' + esc(r.id) + '" role="button" tabindex="0">' +
      '<div class="tx__icon">' + U.icon(r.result === 'lost' ? 'bomb' : 'gem') + '</div>' +
      '<div>' +
      '<div class="tx__title">' + esc(r.cells) + ' ' + esc(t('game.cellsShort')) + ' · ' + esc(r.bombCount) + ' ' + esc(t('game.bombsShort')) +
      ' ' + resultBadge(r.result) + '</div>' +
      '<div class="tx__meta">' + esc(U.dateTime(r.startedAt)) + ' · ' + esc(r.safeRevealed) + '/' + esc(r.cells - r.bombCount) + ' ' +
      esc(t('hist.revealed').toLowerCase()) + (won && r.multiplier ? ' · ' + esc(r.multiplier.toFixed(2)) + '×' : '') + '</div>' +
      '</div>' +
      '<div>' +
      '<div class="tx__amount ' + netClass(r.net) + '">' + U.signed(r.net) + '</div>' +
      '<div class="tx__balance">' + esc(U.coins(r.stake)) + ' → ' + esc(U.coins(r.payout || 0)) + '</div>' +
      '</div>' +
      '</div>'
    );
  }

  var TX_ICONS = {
    daily_bonus: { icon: 'calendar', cls: 'tx--amber' },
    welcome_bonus: { icon: 'spark', cls: 'tx--amber' },
    game_stake: { icon: 'target', cls: 'tx--out' },
    game_reward: { icon: 'trophy', cls: 'tx--in' },
    game_loss: { icon: 'bomb', cls: 'tx--out' },
    withdraw: { icon: 'exit', cls: 'tx--out' },
    adjustment: { icon: 'gear', cls: 'tx--amber' },
  };

  function txRow(tx) {
    var meta = TX_ICONS[tx.type] || { icon: 'coin', cls: '' };
    var positive = tx.amount >= 0;
    var roundNote = '';
    if (tx.round) {
      roundNote = tx.round.result === 'lost' ? t('tx.roundLost') : t('tx.roundWon');
    }
    return (
      '<div class="tx ' + meta.cls + '">' +
      '<div class="tx__icon">' + U.icon(meta.icon) + '</div>' +
      '<div>' +
      '<div class="tx__title">' + esc(t('tx.type.' + tx.type)) +
      (roundNote ? ' <span class="badge badge--gray">' + esc(tx.round.cells + '×' + tx.round.bombCount + ' · ' + roundNote) + '</span>' : '') +
      '</div>' +
      '<div class="tx__meta">' + esc(U.dateTime(tx.createdAt)) + ' · ' + esc(tx.id) +
      (tx.roundId ? ' · ' + esc(tx.roundId) : '') + '</div>' +
      (tx.note ? '<div class="tx__meta">' + esc(tx.note) + '</div>' : '') +
      '</div>' +
      '<div>' +
      '<div class="tx__amount ' + (positive ? 'positive' : 'negative') + '">' + U.signed(tx.amount) + '</div>' +
      '<div class="tx__balance">' + esc(U.coins(tx.prevBalance)) + ' → ' + esc(U.coins(tx.newBalance)) + '</div>' +
      '</div>' +
      '</div>'
    );
  }

  /* ----------------------------------------------------------------- welcome */

  function welcome(ctx) {
    var wallet = ctx.state.wallet;
    var particles = '';
    for (var i = 0; i < 12; i += 1) {
      var left = Math.round((i * 8.3 + 4) % 96);
      var delay = (i * 0.7).toFixed(1);
      var dur = (9 + (i % 5) * 1.6).toFixed(1);
      var dx = (i % 2 === 0 ? 1 : -1) * (20 + (i % 4) * 22);
      particles += '<i style="left:' + left + '%;bottom:-6%;--dx:' + dx + 'px;animation-duration:' + dur + 's;animation-delay:' + delay + 's"></i>';
    }

    return (
      '<section class="page welcome">' +
      '<div class="welcome__particles" aria-hidden="true">' + particles + '</div>' +
      '<div class="welcome__hero">' +
      '<div>' +
      '<span class="eyebrow">' + U.icon('sparkle') + esc(t('welcome.badge')) + '</span>' +
      '<h1 class="welcome__title">' + esc(t('welcome.title')) + '</h1>' +
      '<p class="welcome__sub">' + esc(t('welcome.subtitle')) + '</p>' +
      '<p class="page__sub">' + esc(t('welcome.lead')) + '</p>' +
      '<div class="welcome__cta">' +
      '<button class="btn btn--primary btn--lg" data-action="go" data-route="game">' + U.icon('play') + esc(t('welcome.start')) + '</button>' +
      '<button class="btn btn--soft btn--lg" data-action="go" data-route="help">' + U.icon('help') + esc(t('welcome.howto')) + '</button>' +
      '<button class="btn btn--ghost btn--lg" data-action="go" data-route="wallet">' + U.icon('wallet') + esc(t('welcome.wallet')) + '</button>' +
      '</div>' +
      '<div class="row" style="margin-top:22px;gap:16px">' +
      '<div class="tile tile--soft"><div class="tile__label">' + esc(t('welcome.balanceLabel')) + '</div>' +
      '<div class="tile__value" id="welcomeBalance">' + esc(U.coins(wallet.balance)) + '</div></div>' +
      '<div class="tile tile--soft"><div class="tile__label">' + esc(t('dash.rounds')) + '</div>' +
      '<div class="tile__value">' + esc(ctx.state.stats.totalRounds) + '</div></div>' +
      '<div class="tile tile--soft"><div class="tile__label">' + esc(t('dash.best')) + '</div>' +
      '<div class="tile__value">' + (ctx.state.stats.bestMultiplier ? esc(ctx.state.stats.bestMultiplier.toFixed(2)) + '×' : '—') + '</div></div>' +
      '</div>' +
      '</div>' +
      '<div><img class="welcome__logo" src="assets/logo.jpg" alt="PDP BOOM" width="240" height="240" /></div>' +
      '</div>' +

      '<div class="grid grid--3" style="margin-top:20px">' +
      '<div class="card card--flat"><div class="feature"><span class="feature__icon">' + U.icon('target') + '</span>' +
      '<div><h3>' + esc(t('welcome.f1t')) + '</h3><p>' + esc(t('welcome.f1d')) + '</p></div></div></div>' +
      '<div class="card card--flat"><div class="feature"><span class="feature__icon">' + U.icon('shieldLock') + '</span>' +
      '<div><h3>' + esc(t('welcome.f2t')) + '</h3><p>' + esc(t('welcome.f2d')) + '</p></div></div></div>' +
      '<div class="card card--flat"><div class="feature"><span class="feature__icon">' + U.icon('brain') + '</span>' +
      '<div><h3>' + esc(t('welcome.f3t')) + '</h3><p>' + esc(t('welcome.f3d')) + '</p></div></div></div>' +
      '</div>' +

      '<div class="notice" style="margin-top:18px">' + U.icon('info') + '<div>' + esc(t('welcome.notice')) + '</div></div>' +
      '</section>'
    );
  }

  /* --------------------------------------------------------------- dashboard */

  function dashboard(ctx) {
    var s = ctx.state;
    var w = s.wallet;
    var st = s.stats;
    var daily = w.daily;
    var active = s.activeRound;

    var recentRounds = s.recentRounds.length
      ? s.recentRounds.map(roundRow).join('')
      : U.emptyState(t('dash.noRounds'), t('dash.noRoundsText'),
          '<button class="btn btn--primary" data-action="go" data-route="game">' + U.icon('play') + esc(t('welcome.start')) + '</button>');

    var recentTx = s.recentTransactions.length
      ? s.recentTransactions.map(txRow).join('')
      : U.emptyState(t('dash.noTx'), t('dash.noTxText'),
          '<button class="btn btn--soft" data-action="claimDaily">' + U.icon('calendar') + esc(t('dash.claim')) + '</button>');

    return (
      '<section class="page">' +
      '<div class="page__head">' +
      '<div><span class="eyebrow">' + U.icon('grid') + esc(t('nav.dashboard')) + '</span>' +
      '<h1>' + esc(t('dash.hello')) + ', ' + esc(s.player.name) + '</h1>' +
      '<p class="page__sub">' + esc(t('dash.sub')) + '</p></div>' +
      '<div class="row">' +
      '<button class="btn btn--primary" data-action="go" data-route="game">' + U.icon('play') + esc(t('dash.quickPlay')) + '</button>' +
      '<button class="btn btn--soft" data-action="claimDaily"' + (daily.available ? '' : ' disabled') + '>' + U.icon('calendar') +
      esc(daily.available ? t('dash.claim') : t('dash.claimed')) + '</button>' +
      '</div></div>' +

      (active
        ? '<div class="card card--accent" style="margin-bottom:18px"><div class="row row--between">' +
          '<div class="row">' + U.icon('clock') + '<div><strong>' + esc(t('dash.activeRound')) + '</strong>' +
          '<div class="hint">' + esc(active.cells) + ' ' + esc(t('game.cellsShort')) + ' · ' + esc(active.bombCount) + ' ' +
          esc(t('game.bombsShort')) + ' · ' + esc(U.coins(active.stake)) + '</div></div></div>' +
          '<button class="btn btn--primary" data-action="go" data-route="game">' + U.icon('play') + esc(t('dash.resume')) + '</button>' +
          '</div></div>'
        : '') +

      '<div class="card card--hero" style="margin-bottom:18px">' +
      '<div class="grid grid--4" style="align-items:center">' +
      '<div class="stat"><span class="stat__icon">' + U.icon('wallet') + '</span><div>' +
      '<div class="stat__label">' + esc(t('dash.balance')) + '</div>' +
      '<div class="stat__value" id="dashBalance">' + esc(U.coins(w.balance)) + '</div>' +
      '<div class="stat__meta">' + esc(t('wallet.timezoneNote')) + '</div></div></div>' +
      '<div class="stat"><span class="stat__icon stat__icon--blue">' + U.icon('target') + '</span><div>' +
      '<div class="stat__label">' + esc(t('dash.rounds')) + '</div>' +
      '<div class="stat__value">' + esc(st.totalRounds) + '</div>' +
      '<div class="stat__meta">' + esc(st.wins) + ' ' + esc(t('hist.wins').toLowerCase()) + ' · ' + esc(st.losses) + ' ' + esc(t('hist.losses').toLowerCase()) + '</div></div></div>' +
      '<div class="stat"><span class="stat__icon stat__icon--amber">' + U.icon('chart') + '</span><div>' +
      '<div class="stat__label">' + esc(t('dash.best')) + '</div>' +
      '<div class="stat__value">' + (st.bestMultiplier ? esc(st.bestMultiplier.toFixed(2)) + '×' : '—') + '</div>' +
      '<div class="stat__meta">' + esc(t('stats.winRate')) + ': ' + esc(U.pct(st.winRate, 1)) + '</div></div></div>' +
      '<div class="stat"><span class="stat__icon ' + (w.net >= 0 ? '' : 'stat__icon--red') + '">' + U.icon('coins') + '</span><div>' +
      '<div class="stat__label">' + esc(t('dash.netWins')) + '</div>' +
      '<div class="stat__value ' + netClass(w.net) + '">' + U.signed(w.net) + '</div>' +
      '<div class="stat__meta">' + esc(t('dash.streak')) + ': ' + esc(daily.streak) + ' ' + esc(t('dash.days')) + '</div></div></div>' +
      '</div></div>' +

      '<div class="grid grid--sidebar">' +
      '<div class="stack">' +
      '<div class="card"><div class="card__head"><h2>' + esc(t('dash.recentRounds')) + '</h2>' +
      '<button class="btn btn--sm btn--ghost" data-action="go" data-route="history">' + esc(t('common.viewAll')) + '</button></div>' +
      '<div class="tx-list">' + recentRounds + '</div></div>' +
      '<div class="card"><div class="card__head"><h2>' + esc(t('dash.recentTx')) + '</h2>' +
      '<button class="btn btn--sm btn--ghost" data-action="go" data-route="transactions">' + esc(t('common.viewAll')) + '</button></div>' +
      '<div class="tx-list">' + recentTx + '</div></div>' +
      '</div>' +

      '<div class="stack">' +
      '<div class="card card--accent">' +
      '<div class="card__head"><h3>' + U.icon('calendar') + ' ' + esc(t('wallet.daily', { amount: daily.amount })) + '</h3>' +
      (daily.available ? '<span class="badge">' + esc(t('dash.ready')) + '</span>' : '<span class="badge badge--gray">' + esc(t('wallet.claimed')) + '</span>') + '</div>' +
      '<p class="card__hint">' + esc(t('wallet.dailyDesc')) + '</p>' +
      '<div class="countdown" id="dailyCountdown" data-next="' + esc(daily.nextAvailableAt) + '">' +
      '<div class="countdown__cell"><div class="countdown__num" data-cd="h">--</div><div class="countdown__label">h</div></div>' +
      '<div class="countdown__cell"><div class="countdown__num" data-cd="m">--</div><div class="countdown__label">m</div></div>' +
      '<div class="countdown__cell"><div class="countdown__num" data-cd="s">--</div><div class="countdown__label">s</div></div>' +
      '</div>' +
      '<div class="row" style="margin-top:14px">' +
      '<button class="btn btn--primary btn--block" data-action="claimDaily"' + (daily.available ? '' : ' disabled') + '>' +
      U.icon('calendar') + esc(daily.available ? t('wallet.claim') : t('wallet.claimed')) + '</button>' +
      '</div>' +
      '<div class="hint" style="margin-top:10px">' + esc(t('wallet.lastClaim')) + ': ' +
      esc(daily.lastClaimAt ? U.dateTime(daily.lastClaimAt) : t('wallet.never')) + '</div>' +
      '</div>' +

      '<div class="card">' +
      '<div class="card__head"><h3>' + U.icon('trophy') + ' ' + esc(t('ach.title')) + '</h3>' +
      '<span class="badge">' + esc(ctx.unlockedAchievements) + '/' + esc(ctx.totalAchievements) + '</span></div>' +
      '<div class="progress"><span style="width:' + Math.round((ctx.unlockedAchievements / Math.max(1, ctx.totalAchievements)) * 100) + '%"></span></div>' +
      '<div class="row" style="margin-top:14px">' +
      '<button class="btn btn--soft btn--sm" data-action="go" data-route="achievements">' + U.icon('medal') + esc(t('common.viewAll')) + '</button>' +
      '<button class="btn btn--ghost btn--sm" data-action="go" data-route="stats">' + U.icon('chart') + esc(t('nav.stats')) + '</button>' +
      '</div></div>' +

      '<div class="card card--flat">' +
      '<div class="card__head"><h3>' + U.icon('key') + ' ' + esc(t('set.ai')) + '</h3></div>' +
      '<p class="card__hint">' + esc(t('set.aiDesc')) + '</p>' +
      '<div class="row" style="margin-top:10px"><span class="badge ' + (ctx.state.app.ai.enabled ? '' : 'badge--gray') + '">' +
      esc(ctx.state.app.ai.enabled ? t('set.aiLive') : t('set.aiLocal')) + '</span>' +
      '<span class="hint">' + esc(ctx.state.app.ai.providerLabel || ctx.state.app.ai.provider || '') +
      (ctx.state.app.ai.model ? ' · ' + esc(ctx.state.app.ai.model) : '') + '</span></div>' +
      '</div>' +
      '</div></div>' +
      '</section>'
    );
  }

  /* -------------------------------------------------------------------- game */

  function boardHTML(ctx) {
    var g = ctx.game;
    var round = g.round;
    // Grid side: prefer the server-provided side, otherwise derive it from the
    // cell count. Never let this be undefined - an invalid --cols collapses the
    // whole board into a single giant column.
    var cols = (round && round.side) || Math.round(Math.sqrt(g.cells)) || 5;
    if (!Number.isFinite(cols) || cols < 1) cols = 5;
    var revealed = {};
    if (round && round.revealed) {
      round.revealed.forEach(function (r) { revealed[r.index] = r.kind; });
    }
    var solution = {};
    if (round && round.status === 'finished' && round.bombs) {
      round.bombs.forEach(function (i) { solution[i] = true; });
    }
    var active = !!(round && round.status === 'active');
    var locked = g.busy || !active;

    var cells = '';
    for (var i = 0; i < g.cells; i += 1) {
      var kind = revealed[i];
      var cls = 'cell';
      var body = '';
      if (kind === 'safe') {
        cls += ' cell--safe';
        body = U.icon('gem');
      } else if (kind === 'bomb') {
        cls += ' cell--bomb';
        body = U.icon('bomb');
      } else if (solution[i]) {
        cls += ' cell--revealed-bomb';
        body = U.icon('bomb');
      } else {
        body = '<span class="cell__mark" aria-hidden="true">·</span>';
      }
      cells +=
        '<button class="' + cls + '" data-cell="' + i + '"' + (locked ? ' disabled' : '') +
        ' aria-label="' + esc(t('game.hiddenCell')) + ' ' + (i + 1) + '">' + body + '</button>';
    }

    return (
      '<div class="board" style="--cols:' + cols + '" role="grid" aria-label="' + esc(t('game.board')) + '">' + cells + '</div>'
    );
  }

  function game(ctx) {
    var g = ctx.game;
    var w = ctx.state.wallet;
    var round = g.round;
    var active = !!(round && round.status === 'active');
    var finished = !!(round && round.status === 'finished');
    var safeCells = g.cells - g.bombs;
    var multiplier = round ? round.multiplier : 1;
    var potential = round ? round.potentialPayout : g.stake;
    var net = potential - g.stake;
    var nextHit = round ? round.nextHitPercent : (g.bombs / g.cells) * 100;
    var risk = nextHit < 15 ? 'low' : nextHit < 33 ? 'medium' : nextHit < 60 ? 'high' : 'extreme';
    var riskKey = { low: 'game.riskLow', medium: 'game.riskMedium', high: 'game.riskHigh', extreme: 'game.riskExtreme' }[risk];
    var safeRevealed = round ? round.safeRevealed : 0;

    var gridButtons = [9, 16, 25, 36].map(function (n) {
      var side = Math.sqrt(n);
      return '<button data-grid="' + n + '" class="' + (g.cells === n ? 'is-active' : '') + '"' +
        (active ? ' disabled' : '') + '>' + side + '×' + side + '</button>';
    }).join('');

    var quickStakes = [10, 50, 100, 500].map(function (v) {
      return '<button data-stake="' + v + '">' + U.groupDigits(v) + '</button>';
    }).join('') +
      '<button data-stake="half">½</button><button data-stake="double">2×</button><button data-stake="max">' + esc(t('wallet.max')) + '</button>';

    var resultHTML = '';
    if (finished) {
      var lost = round.result === 'lost';
      var hitCell = (round.revealed || []).filter(function (r) { return r.kind === 'bomb'; })[0];
      var text = lost
        ? t('game.textLost', { stake: U.coins(round.stake), index: (hitCell ? hitCell.index + 1 : '—') })
        : t('game.textWon', { mult: round.multiplier.toFixed(2), payout: U.coins(round.payout) });
      if (round.result === 'cleared') {
        text = t('game.textCleared', { mult: round.multiplier.toFixed(2), payout: U.coins(round.payout) });
      }
      resultHTML =
        '<div class="result-banner ' + (lost ? 'result-banner--lost' : 'result-banner--won') + '">' +
        '<span class="result-banner__icon">' + U.icon(lost ? 'bomb' : 'trophy') + '</span>' +
        '<div style="flex:1"><strong>' + esc(lost ? t('game.resultLost') : (round.result === 'cleared' ? t('game.resultCleared') : t('game.resultWon'))) + '</strong>' +
        '<div class="hint">' + esc(text) + '</div></div>' +
        '<div style="text-align:right"><div class="metric__label">' + esc(t('game.profit')) + '</div>' +
        '<div class="metric__value ' + netClass(round.net) + '" style="font-size:1.2rem">' + U.signed(round.net) + '</div></div>' +
        '</div>';
    }

    return (
      '<section class="page">' +
      '<div class="page__head">' +
      '<div><span class="eyebrow">' + U.icon('bomb') + esc(t('nav.play')) + '</span>' +
      '<h1>' + esc(t('game.title')) + '</h1><p class="page__sub">' + esc(t('game.sub')) + '</p></div>' +
      '<div class="row">' +
      '<span class="badge ' + (active ? 'badge--blue' : finished ? (round.result === 'lost' ? 'badge--red' : '') : 'badge--gray') + '">' +
      esc(active ? t('game.statusActive') : finished ? (round.result === 'lost' ? t('game.statusLost') : t('game.statusWon')) : t('game.statusIdle')) + '</span>' +
      '<span class="chip chip--balance">' + U.icon('coin') + '<span class="chip__value">' + esc(U.coins(w.balance)) + '</span></span>' +
      '</div></div>' +

      '<div class="grid grid--game">' +

      /* ------------------------------------------------ configuration column */
      '<div class="stack">' +
      '<div class="card">' +
      '<div class="card__head"><h3>' + U.icon('gear') + ' ' + esc(t('game.config')) + '</h3>' +
      (active ? '<span class="badge badge--gray">' + U.icon('lock') + esc(t('game.locked')) + '</span>' : '') + '</div>' +

      '<div class="field"><span class="field__label">' + esc(t('game.grid')) + '</span>' +
      '<div class="seg seg--block">' + gridButtons + '</div></div>' +

      '<div class="field"><span class="field__label">' + esc(t('game.bombs')) + '</span>' +
      '<div class="row row--between"><strong style="font-size:1.5rem" id="bombsValue">' + esc(g.bombs) + '</strong>' +
      '<span class="hint">' + esc(t('game.bombRange')) + ': 1–' + esc(g.cells - 1) + '</span></div>' +
      '<input class="range" type="range" id="bombsRange" min="1" max="' + (g.cells - 1) + '" value="' + esc(g.bombs) + '"' + (active ? ' disabled' : '') + ' />' +
      '<div class="row row--between hint"><span>' + esc(t('game.safeCells')) + ': <strong id="safeCells">' + esc(safeCells) + '</strong></span>' +
      '<span>' + esc(t('game.totalCells')) + ': <strong>' + esc(g.cells) + '</strong></span></div></div>' +

      '<div class="field"><label for="stakeInput">' + esc(t('game.stake')) + '</label>' +
      '<input class="input input--lg" id="stakeInput" type="number" inputmode="numeric" min="' + esc(ctx.state.config.minStake) +
      '" step="10" value="' + esc(g.stake) + '"' + (active ? ' disabled' : '') + ' />' +
      '<div class="quick-amounts">' + quickStakes + '</div>' +
      '<div class="hint">' + esc(t('game.minStake')) + ': ' + esc(ctx.state.config.minStake) + ' ' + esc(t('common.coins')) + '</div></div>' +

      '<button class="btn btn--primary btn--block btn--lg" data-action="startRound"' + (active ? ' disabled' : '') + '>' +
      U.icon('play') + esc(active ? t('game.statusActive') : t('game.start')) + '</button>' +
      (active ? '<div class="hint" style="margin-top:10px">' + esc(t('game.lockedHint')) + '</div>' : '') +
      '</div>' +

      '<div class="card card--flat">' +
      '<div class="card__head"><h3>' + U.icon('chart') + ' ' + esc(t('help.calc')) + '</h3></div>' +
      '<div class="kv"><dt>' + esc(t('game.houseEdge')) + '</dt><dd>' + esc(U.pct(ctx.state.config.houseEdge * 100, 2)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('game.nextHit')) + '</dt><dd>' + esc(U.pct(nextHit, 2)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('game.safeCells')) + '</dt><dd>' + esc(safeCells) + '/' + esc(g.cells) + '</dd></div>' +
      '<button class="btn btn--ghost btn--sm btn--block" style="margin-top:12px" data-action="go" data-route="help">' +
      U.icon('help') + esc(t('help.prob')) + '</button>' +
      '</div>' +
      '</div>' +

      /* -------------------------------------------------------- board column */
      '<div class="stack">' +
      '<div class="card">' +
      '<div class="card__head">' +
      '<h3>' + U.icon('grid') + ' ' + esc(t('game.board')) + '</h3>' +
      '<div class="row">' +
      '<span class="badge badge--gray">' + esc(g.cells) + ' ' + esc(t('game.cellsShort')) + '</span>' +
      '<span class="badge badge--red">' + esc(g.bombs) + ' ' + esc(t('game.bombsShort')) + '</span>' +
      '</div></div>' +
      '<div class="board-wrap">' + boardHTML(ctx) +
      '<div class="hint">' + esc(active ? t('game.revealHint') : finished ? t('game.fullGrid') : t('game.cashoutHint')) + '</div>' +
      '</div>' +
      '<div style="margin-top:14px" id="gameCommentary">' + commentaryHTML(ctx) + '</div>' +
      '</div>' +

      (resultHTML ? '<div>' + resultHTML + '</div>' : '') +

      (finished
        ? '<div class="row">' +
          '<button class="btn btn--primary" data-action="newRound">' + U.icon('refresh') + esc(t('game.newRound')) + '</button>' +
          '<button class="btn btn--soft" data-action="analyzeRound">' + U.icon('brain') + esc(t('game.analysis')) + '</button>' +
          '<button class="btn btn--ghost" data-action="openAi">' + U.icon('sparkle') + esc(t('game.askAi')) + '</button>' +
          '</div>'
        : '') +
      '</div>' +

      /* ------------------------------------------------------- metrics column */
      '<div class="stack game-side">' +
      '<div class="card card--accent">' +
      '<div class="metric metric--hero"><span class="metric__label">' + esc(t('game.multiplier')) + '</span>' +
      '<span class="metric__value metric__value--multi" id="multiplierValue">' + esc(Number(multiplier).toFixed(2)) + '×</span></div>' +
      '<div class="grid grid--2" style="margin-top:14px;gap:12px">' +
      '<div class="metric"><span class="metric__label">' + esc(t('game.potential')) + '</span>' +
      '<span class="metric__value" id="potentialValue" style="font-size:1.2rem">' + esc(U.coins(potential)) + '</span></div>' +
      '<div class="metric"><span class="metric__label">' + esc(t('game.netProfit')) + '</span>' +
      '<span class="metric__value ' + netClass(net) + '" id="netValue" style="font-size:1.2rem">' + U.signed(net) + '</span></div>' +
      '</div>' +
      '<div class="risk" style="margin-top:16px">' +
      '<div class="row row--between"><span class="metric__label">' + esc(t('game.risk')) + '</span>' +
      '<strong id="riskLabel">' + esc(t(riskKey)) + '</strong></div>' +
      '<div class="risk__bar"><div class="risk__fill ' + U.riskClass(risk) + '" id="riskFill" style="width:' + Math.max(4, Math.min(100, nextHit)) + '%"></div></div>' +
      '<div class="risk__labels"><span>0%</span><span id="riskHint">' + esc(t('game.nextHit')) + ': ' + esc(U.pct(nextHit, 2)) + '</span><span>100%</span></div>' +
      '</div>' +
      '<button class="btn btn--dark btn--block btn--lg" style="margin-top:18px" data-action="cashOut"' +
      (active && safeRevealed > 0 && !g.busy ? '' : ' disabled') + '>' +
      U.icon('exit') + esc(t('game.cashout')) + (active && safeRevealed > 0 ? ' · ' + esc(U.coins(potential)) : '') + '</button>' +
      '<div class="hint" style="margin-top:10px">' + esc(t('game.cashoutHint')) + '</div>' +
      '</div>' +

      '<div class="card">' +
      '<div class="card__head"><h3>' + U.icon('list') + ' ' + esc(t('game.summary')) + '</h3></div>' +
      '<dl style="margin:0">' +
      '<div class="kv"><dt>' + esc(t('common.stake')) + '</dt><dd>' + esc(U.coins(g.stake)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('game.safeRevealed')) + '</dt><dd>' + esc(safeRevealed) + ' / ' + esc(safeCells) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('game.survival')) + '</dt><dd>' + esc(U.pct((round ? round.survivalProbability : 1) * 100, 2)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('game.bombLeft')) + '</dt><dd>' + esc(Math.max(0, g.bombs - (round && round.status === 'finished' && round.result === 'lost' ? 1 : 0))) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('game.cellsLeft')) + '</dt><dd>' + esc(g.cells - safeRevealed) + '</dd></div>' +
      (round ? '<div class="kv"><dt>' + esc(t('game.roundId')) + '</dt><dd style="font-size:0.8rem">' + esc(round.id) + '</dd></div>' : '') +
      (round && round.startedAt ? '<div class="kv"><dt>' + esc(t('game.startedAt')) + '</dt><dd>' + esc(U.dateTime(round.startedAt)) + '</dd></div>' : '') +
      '</dl>' +
      '<p class="hint" style="margin-top:12px">' + esc(t('game.probNote')) + '</p>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</section>'
    );
  }

  function commentaryHTML(ctx) {
    var g = ctx.game;
    if (g.commentaryBusy) {
      return '<div class="commentary commentary--typing"><span class="commentary__avatar">' + U.icon('brain') + '</span>' +
        '<span>' + esc(t('ai.thinking')) + '</span></div>';
    }
    if (!g.commentary) {
      return '<div class="commentary"><span class="commentary__avatar">' + U.icon('brain') + '</span>' +
        '<span class="commentary--typing">' + esc(t('ai.disclaimer')) + '</span></div>';
    }
    return '<div class="commentary"><span class="commentary__avatar">' + U.icon('brain') + '</span>' +
      '<span>' + esc(g.commentary) + (g.commentarySource ? ' <span class="badge badge--gray">' +
        esc(g.commentarySource !== 'local-fallback' ? t('ai.live') : t('ai.local')) + '</span>' : '') + '</span></div>';
  }

  /* ------------------------------------------------------------------ wallet */

  function wallet(ctx) {
    var w = ctx.state.wallet;
    var d = w.daily;
    var dailyReady = d.available;
    var canWithdraw = w.balance > w.withdraw.minBalance;

    return (
      '<section class="page">' +
      '<div class="page__head">' +
      '<div><span class="eyebrow">' + U.icon('wallet') + esc(t('nav.wallet')) + '</span>' +
      '<h1>' + esc(t('wallet.title')) + '</h1><p class="page__sub">' + esc(t('wallet.sub')) + '</p></div>' +
      '<div class="row"><button class="btn btn--primary" data-action="claimDaily"' + (dailyReady ? '' : ' disabled') + '>' +
      U.icon('calendar') + esc(dailyReady ? t('wallet.claim') : t('wallet.claimed')) + '</button></div></div>' +

      '<div class="card card--hero" style="margin-bottom:18px">' +
      '<div class="row row--between">' +
      '<div><div class="stat__label">' + esc(t('wallet.balance')) + '</div>' +
      '<div class="stat__value" id="walletBalance" style="font-size:2.4rem">' + esc(U.coins(w.balance)) + ' <span class="hint">' + esc(t('common.coins')) + '</span></div>' +
      '<div class="hint">' + esc(t('wallet.timezoneNote')) + '</div></div>' +
      '<div style="text-align:right">' +
      '<span class="badge ' + (canWithdraw ? '' : 'badge--gray') + '">' + esc(canWithdraw ? t('wallet.ready') : t('wallet.notReady')) + '</span>' +
      '<div class="hint" style="margin-top:8px">' + esc(t('wallet.lastClaim')) + ': ' + esc(d.lastClaimAt ? U.dateTime(d.lastClaimAt) : t('wallet.never')) + '</div>' +
      '</div></div></div>' +

      '<div class="grid grid--4" style="margin-bottom:18px">' +
      statTile({ icon: 'calendar', tone: 'amber', label: t('wallet.bonus'), value: U.coins(w.totalBonus) }) +
      statTile({ icon: 'trophy', label: t('wallet.rewarded'), value: U.coins(w.totalRewarded) }) +
      statTile({ icon: 'bomb', tone: 'red', label: t('wallet.lost'), value: U.coins(w.totalLost) }) +
      statTile({ icon: 'exit', tone: 'orange', label: t('wallet.withdrawn'), value: U.coins(w.totalWithdrawn) }) +
      '</div>' +

      '<div class="grid grid--2">' +

      '<div class="card">' +
      '<div class="card__head"><h2>' + U.icon('calendar') + ' ' + esc(t('wallet.daily', { amount: d.amount })) + '</h2>' +
      (dailyReady ? '<span class="badge">' + esc(t('dash.ready')) + '</span>' : '<span class="badge badge--gray">' + esc(t('wallet.claimed')) + '</span>') + '</div>' +
      '<p class="card__hint">' + esc(t('wallet.dailyDesc')) + '</p>' +
      '<div class="countdown" id="dailyCountdown" data-next="' + esc(d.nextAvailableAt) + '" style="margin:14px 0">' +
      '<div class="countdown__cell"><div class="countdown__num" data-cd="h">--</div><div class="countdown__label">h</div></div>' +
      '<div class="countdown__cell"><div class="countdown__num" data-cd="m">--</div><div class="countdown__label">m</div></div>' +
      '<div class="countdown__cell"><div class="countdown__num" data-cd="s">--</div><div class="countdown__label">s</div></div>' +
      '</div>' +
      '<div class="grid grid--2" style="gap:10px">' +
      '<div class="tile tile--soft"><div class="tile__label">' + esc(t('wallet.streak')) + '</div>' +
      '<div class="tile__value">' + esc(d.streak) + ' ' + esc(t('wallet.days')) + '</div></div>' +
      '<div class="tile tile--soft"><div class="tile__label">' + esc(t('stats.dailyDays')) + '</div>' +
      '<div class="tile__value">' + esc(d.distinctDays) + '</div></div>' +
      '</div>' +
      '<div class="kv" style="margin-top:12px"><dt>' + esc(t('wallet.lastClaim')) + '</dt><dd>' +
      esc(d.lastClaimAt ? U.dateTime(d.lastClaimAt) : t('wallet.never')) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('wallet.nextAt', { date: '' })) + '</dt><dd>' + esc(U.dateTime(d.nextAvailableAt)) + '</dd></div>' +
      '<button class="btn btn--primary btn--block" style="margin-top:14px" data-action="claimDaily"' + (dailyReady ? '' : ' disabled') + '>' +
      U.icon('calendar') + esc(t('wallet.claim')) + ' +' + esc(d.amount) + '</button>' +
      '<div class="notice" style="margin-top:14px">' + U.icon('info') + '<div>' + esc(t('wallet.bonusNote')) + '</div></div>' +
      '</div>' +

      '<div class="card">' +
      '<div class="card__head"><h2>' + U.icon('exit') + ' ' + esc(t('wallet.withdraw')) + '</h2>' +
      '<span class="badge ' + (canWithdraw ? '' : 'badge--gray') + '">' + esc(canWithdraw ? t('wallet.ready') : t('wallet.notReady')) + '</span></div>' +
      '<p class="card__hint">' + esc(t('wallet.withdrawDesc')) + '</p>' +
      '<div class="field" style="margin-top:14px"><label for="withdrawInput">' + esc(t('wallet.amount')) + '</label>' +
      '<input class="input input--lg" id="withdrawInput" type="number" inputmode="numeric" min="1" max="' + esc(w.withdraw.maxAmount) + '" value="' + esc(Math.min(w.withdraw.maxAmount, Math.max(1, w.withdraw.maxAmount))) + '"' +
      (canWithdraw ? '' : ' disabled') + ' />' +
      '<div class="row row--between hint"><span>' + esc(t('wallet.max')) + ': ' + esc(U.coins(w.withdraw.maxAmount)) + '</span>' +
      '<button class="btn btn--sm btn--ghost" data-action="withdrawMax"' + (canWithdraw ? '' : ' disabled') + '>' + esc(t('wallet.max')) + '</button></div>' +
      '<button class="btn btn--dark btn--block" style="margin-top:10px" data-action="withdrawAsk"' + (canWithdraw ? '' : ' disabled') + '>' +
      U.icon('exit') + esc(t('wallet.withdrawBtn')) + '</button></div>' +
      (canWithdraw ? '' : '<div class="notice notice--warn">' + U.icon('alert') + '<div>' +
        esc(t('wallet.needMore', { amount: w.withdraw.minBalance + 1 })) + '</div></div>') +
      '<h3 style="margin-top:18px">' + esc(t('wallet.rules')) + '</h3>' +
      '<ul class="hint" style="padding-left:18px">' +
      '<li>' + esc(t('wallet.rule1')) + '</li><li>' + esc(t('wallet.rule2')) + '</li><li>' + esc(t('wallet.rule3')) + '</li></ul>' +
      '<div class="notice" style="margin-top:12px">' + U.icon('shieldCheck') + '<div>' + esc(t('wallet.notice')) + '</div></div>' +
      '</div>' +
      '</div>' +

      '<div class="card" style="margin-top:18px">' +
      '<div class="card__head"><h3>' + U.icon('users') + ' ' + esc(t('wallet.profile')) + '</h3></div>' +
      '<div class="grid grid--2" style="gap:12px">' +
      '<div class="tile tile--soft"><div class="tile__label">' + esc(t('set.name')) + '</div><div class="tile__value">' + esc(ctx.state.player.name) + '</div></div>' +
      '<div class="tile tile--soft"><div class="tile__label">' + esc(t('wallet.playerId')) + '</div><div class="tile__value" style="font-size:0.9rem">' + esc(ctx.state.player.id) + '</div></div>' +
      '<div class="tile tile--soft"><div class="tile__label">' + esc(t('wallet.since')) + '</div><div class="tile__value" style="font-size:1rem">' + esc(U.dateTime(ctx.state.player.createdAt)) + '</div></div>' +
      '<div class="tile tile--soft"><div class="tile__label">' + esc(t('wallet.grant')) + '</div><div class="tile__value">' + esc(U.coins(ctx.state.config.startingBalance)) + '</div></div>' +
      '</div></div>' +
      '</section>'
    );
  }

  /* ------------------------------------------------------------ transactions */

  var TX_TYPES = ['daily_bonus', 'welcome_bonus', 'game_stake', 'game_reward', 'game_loss', 'withdraw', 'adjustment'];

  function transactions(ctx) {
    var d = ctx.tx;
    var chips = '<button class="' + (d.filters.type ? '' : 'is-active') + '" data-txfilter="">' + esc(t('common.all')) + '</button>' +
      TX_TYPES.map(function (type) {
        return '<button class="' + (d.filters.type === type ? 'is-active' : '') + '" data-txfilter="' + type + '">' +
          esc(t('tx.type.' + type)) + '</button>';
      }).join('');

    var list = d.loading
      ? '<div class="card">' + U.skeleton(5) + '</div>'
      : d.items.length
        ? '<div class="tx-list">' + d.items.map(txRow).join('') + '</div>'
        : U.emptyState(t('tx.empty'), t('tx.emptyText'),
            '<button class="btn btn--soft" data-action="clearTxFilters">' + U.icon('refresh') + esc(t('common.clear')) + '</button>');

    var from = (d.page - 1) * d.pageSize + (d.total ? 1 : 0);
    var to = Math.min(d.total, d.page * d.pageSize);

    return (
      '<section class="page">' +
      '<div class="page__head">' +
      '<div><span class="eyebrow">' + U.icon('list') + esc(t('nav.transactions')) + '</span>' +
      '<h1>' + esc(t('tx.title')) + '</h1><p class="page__sub">' + esc(t('tx.sub')) + '</p></div>' +
      '<span class="chip">' + U.icon('coin') + '<span class="chip__value">' + esc(U.coins(ctx.state.wallet.balance)) + '</span></span>' +
      '</div>' +

      '<div class="card card--flat" style="margin-bottom:16px">' +
      '<div class="field"><span class="field__label">' + esc(t('tx.type')) + '</span>' +
      '<div class="quick-amounts">' + chips + '</div></div>' +
      '<div class="grid grid--3" style="gap:12px">' +
      '<div class="field" style="margin:0"><label for="txQ">' + esc(t('common.search')) + '</label>' +
      '<input class="input" id="txQ" type="search" value="' + esc(d.filters.q) + '" placeholder="' + esc(t('tx.search')) + '" /></div>' +
      '<div class="field" style="margin:0"><label for="txFrom">' + esc(t('tx.from')) + '</label>' +
      '<input class="input" id="txFrom" type="date" value="' + esc(d.filters.from) + '" /></div>' +
      '<div class="field" style="margin:0"><label for="txTo">' + esc(t('tx.to')) + '</label>' +
      '<input class="input" id="txTo" type="date" value="' + esc(d.filters.to) + '" /></div>' +
      '</div>' +
      '<div class="row row--between" style="margin-top:12px">' +
      '<span class="hint">' + esc(t('tx.showing', { from: from, to: to, total: d.total })) + '</span>' +
      '<div class="row"><button class="btn btn--sm btn--ghost" data-action="clearTxFilters">' + esc(t('common.clear')) + '</button>' +
      '<button class="btn btn--sm btn--soft" data-action="applyTxFilters">' + U.icon('check') + esc(t('common.apply')) + '</button></div>' +
      '</div></div>' +

      list +

      '<div class="row row--between" style="margin-top:16px">' +
      '<span class="hint">' + esc(t('common.page')) + ' ' + esc(d.page) + ' / ' + esc(d.pageCount) + '</span>' +
      '<div class="row">' +
      '<button class="btn btn--sm btn--ghost" data-action="txPage" data-page="' + (d.page - 1) + '"' + (d.page <= 1 ? ' disabled' : '') + '>' +
      U.icon('arrow') + esc(t('common.prev')) + '</button>' +
      '<button class="btn btn--sm btn--ghost" data-action="txPage" data-page="' + (d.page + 1) + '"' + (d.page >= d.pageCount ? ' disabled' : '') + '>' +
      esc(t('common.next')) + U.icon('arrow') + '</button>' +
      '</div></div>' +
      '</section>'
    );
  }

  /* ----------------------------------------------------------------- history */

  function history(ctx) {
    var h = ctx.history;
    var a = h.aggregate || { totalRounds: 0, wins: 0, losses: 0, totalStaked: 0, totalReturned: 0 };
    var list = h.loading
      ? '<div class="card">' + U.skeleton(5) + '</div>'
      : h.items.length
        ? '<div class="tx-list">' + h.items.map(roundRow).join('') + '</div>'
        : U.emptyState(t('hist.empty'), t('hist.emptyText'),
            '<button class="btn btn--primary" data-action="go" data-route="game">' + U.icon('play') + esc(t('welcome.start')) + '</button>');

    return (
      '<section class="page">' +
      '<div class="page__head">' +
      '<div><span class="eyebrow">' + U.icon('history') + esc(t('nav.history')) + '</span>' +
      '<h1>' + esc(t('hist.title')) + '</h1><p class="page__sub">' + esc(t('hist.sub')) + '</p></div>' +
      '<div class="row"><span class="badge badge--blue">' + U.icon('target') + esc(a.totalRounds) + ' ' + esc(t('hist.totalRounds').toLowerCase()) + '</span>' +
      '<span class="badge">' + U.icon('trophy') + esc(a.wins) + '</span>' +
      '<span class="badge badge--red">' + U.icon('bomb') + esc(a.losses) + '</span></div></div>' +

      '<div class="grid grid--3" style="margin-bottom:16px">' +
      statTile({ icon: 'target', label: t('hist.totalStaked'), value: U.coins(a.totalStaked) }) +
      statTile({ icon: 'coins', label: t('hist.totalReturned'), value: U.coins(a.totalReturned) }) +
      statTile({ icon: 'chart', tone: a.totalReturned - a.totalStaked >= 0 ? undefined : 'red', label: t('common.net'),
        value: U.signed(a.totalReturned - a.totalStaked) }) +
      '</div>' +
      list +
      '</section>'
    );
  }

  function roundDetailModal(ctx, data) {
    var r = data.round;
    var grid = data.grid || [];
    var cols = Math.round(Math.sqrt(r.cells));
    var cells = grid.map(function (c) {
      var cls = 'cell';
      if (c.isBomb && c.revealed) cls += ' cell--bomb';
      else if (c.isBomb) cls += ' cell--mine-solution';
      else if (c.revealed) cls += ' cell--safe';
      else cls += ' cell--disabled';
      var body = c.isBomb ? U.icon('bomb') : c.revealed ? U.icon('gem') : '<span class="cell__mark">·</span>';
      return '<div class="' + cls + '" style="cursor:default">' + body + '</div>';
    }).join('');

    return (
      '<div class="grid grid--2" style="gap:16px;align-items:start">' +
      '<div><div class="board board--sm" style="--cols:' + cols + '">' + cells + '</div>' +
      '<div class="row hint" style="margin-top:10px;gap:14px">' +
      '<span>' + U.icon('gem') + ' ' + esc(t('hist.legendSafe')) + '</span>' +
      '<span>' + U.icon('bomb') + ' ' + esc(t('hist.legendBomb')) + '</span></div></div>' +
      '<dl style="margin:0">' +
      '<div class="kv"><dt>' + esc(t('game.roundId')) + '</dt><dd style="font-size:0.78rem">' + esc(r.id) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('hist.cells')) + ' / ' + esc(t('hist.bombs')) + '</dt><dd>' + esc(r.cells) + ' / ' + esc(r.bombCount) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('hist.stake')) + '</dt><dd>' + esc(U.coins(r.stake)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('hist.revealed')) + '</dt><dd>' + esc(r.safeRevealed) + ' / ' + esc(r.safeCells) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('hist.multiplier')) + '</dt><dd>' + esc(Number(r.multiplier).toFixed(2)) + '×</dd></div>' +
      '<div class="kv"><dt>' + esc(t('common.reward')) + '</dt><dd>' + esc(U.coins(r.payout)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('hist.net')) + '</dt><dd class="' + netClass(r.net) + '">' + U.signed(r.net) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('hist.started')) + '</dt><dd>' + esc(U.dateTime(r.startedAt)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('hist.ended')) + '</dt><dd>' + esc(U.dateTime(r.endedAt)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('hist.result')) + '</dt><dd>' + resultBadge(r.result) + '</dd></div>' +
      '</dl></div>' +
      '<div class="notice" style="margin-top:16px">' + U.icon('info') + '<div>' + esc(t('ai.disclaimer')) + '</div></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn btn--soft" data-action="analyzeRound" data-round="' + esc(r.id) + '">' +
      U.icon('brain') + esc(t('hist.analysis')) + '</button>' +
      '<button class="btn btn--ghost" data-action="askAboutRound" data-round="' + esc(r.id) + '">' + U.icon('sparkle') + esc(t('ai.askAboutRound')) + '</button></div>'
    );
  }

  /* ------------------------------------------------------------- leaderboard */

  function leaderboard(ctx) {
    var lb = ctx.lb;
    var tabs = [
      ['balance', 'lb.tab.balance'],
      ['wins', 'lb.tab.wins'],
      ['multiplier', 'lb.tab.multiplier'],
      ['streak', 'lb.tab.streak'],
      ['bonuses', 'lb.tab.bonuses'],
    ];
    var rows = (lb.boards[lb.tab] || []).map(function (entry) {
      var rankCls = entry.rank <= 3 ? ' rank--' + entry.rank : '';
      var value;
      if (lb.tab === 'balance') value = U.coins(entry.balance);
      else if (lb.tab === 'wins') value = entry.wins + ' (' + entry.rounds + ')';
      else if (lb.tab === 'multiplier') value = entry.bestMultiplier.toFixed(2) + '×';
      else if (lb.tab === 'streak') value = entry.longestStreak + ' ' + t('game.cellsShort');
      else value = entry.bonusDays;
      return (
        '<tr class="' + (entry.isYou ? 'is-you' : '') + '">' +
        '<td><span class="rank' + rankCls + '">' + entry.rank + '</span></td>' +
        '<td>' + esc(entry.name) + (entry.isDemo ? ' <span class="badge badge--gray">' + esc(t('common.demo')) + '</span>' : '') +
        (entry.isYou ? ' <span class="badge">' + esc(t('common.you')) + '</span>' : '') + '</td>' +
        '<td class="num">' + esc(value) + '</td>' +
        '<td class="num muted">' + esc(entry.rounds) + '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<section class="page">' +
      '<div class="page__head">' +
      '<div><span class="eyebrow">' + U.icon('users') + esc(t('nav.leaderboard')) + '</span>' +
      '<h1>' + esc(t('lb.title')) + '</h1><p class="page__sub">' + esc(t('lb.sub')) + '</p></div></div>' +

      '<div class="notice notice--info" style="margin-bottom:16px">' + U.icon('info') + '<div>' + esc(t('lb.notice')) + '</div></div>' +

      '<div class="seg" style="margin-bottom:16px;flex-wrap:wrap">' +
      tabs.map(function (pair) {
        return '<button data-lbtab="' + pair[0] + '" class="' + (lb.tab === pair[0] ? 'is-active' : '') + '">' + esc(t(pair[1])) + '</button>';
      }).join('') + '</div>' +

      '<div class="card" style="padding:0;overflow:hidden">' +
      '<div class="table-wrap" style="border:0">' +
      '<table class="table"><thead><tr>' +
      '<th>' + esc(t('lb.rank')) + '</th><th>' + esc(t('lb.player')) + '</th><th class="num">' + esc(t('lb.value')) + '</th><th class="num">' + esc(t('lb.rounds')) + '</th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="4">' + esc(t('lb.empty')) + '</td></tr>') + '</tbody></table>' +
      '</div></div>' +
      '<p class="hint" style="margin-top:12px">' + esc(t('lb.futureNote')) + '</p>' +
      '</section>'
    );
  }

  /* ------------------------------------------------------------ achievements */

  function achievements(ctx) {
    var a = ctx.ach;
    var items = a.items.filter(function (item) {
      if (a.filter === 'unlocked') return item.unlocked;
      if (a.filter === 'locked') return !item.unlocked;
      return true;
    });
    var unlocked = a.items.filter(function (i) { return i.unlocked; }).length;

    var cards = items.length ? items.map(function (item) {
      return (
        '<article class="ach ' + (item.unlocked ? 'ach--unlocked' : 'ach--locked') + '" data-ach="' + esc(item.id) + '">' +
        '<div class="ach__top"><span class="ach__icon">' + U.icon(item.icon) + '</span>' +
        '<div><div class="ach__name">' + esc(item.name[ctx.lang]) + '</div>' +
        '<span class="badge ' + (item.unlocked ? '' : 'badge--gray') + '">' +
        U.icon(item.unlocked ? 'check' : 'lock') + esc(item.unlocked ? t('ach.unlocked') : t('ach.locked')) + '</span></div></div>' +
        '<p class="ach__desc">' + esc(item.desc[ctx.lang]) + '</p>' +
        '<div class="progress"><span style="width:' + esc(item.percent) + '%"></span></div>' +
        '<div class="ach__foot"><span>' + esc(item.progress) + ' / ' + esc(item.goal) + '</span>' +
        '<span>' + (item.unlockedAt ? esc(U.dateOnly(item.unlockedAt)) : esc(t('ach.progress'))) + '</span></div>' +
        '</article>'
      );
    }).join('') : U.emptyState(t('common.empty'), t('ach.sub'));

    return (
      '<section class="page">' +
      '<div class="page__head">' +
      '<div><span class="eyebrow">' + U.icon('medal') + esc(t('nav.achievements')) + '</span>' +
      '<h1>' + esc(t('ach.title')) + '</h1><p class="page__sub">' + esc(t('ach.sub')) + '</p></div>' +
      '<div class="row"><span class="badge">' + U.icon('trophy') + esc(t('ach.of', { a: unlocked, b: a.items.length })) + '</span></div></div>' +

      '<div class="seg" style="margin-bottom:16px">' +
      ['all', 'unlocked', 'locked'].map(function (key) {
        var label = key === 'all' ? t('ach.filterAll') : key === 'unlocked' ? t('ach.filterUnlocked') : t('ach.filterLocked');
        return '<button data-achfilter="' + key + '" class="' + (a.filter === key ? 'is-active' : '') + '">' + esc(label) + '</button>';
      }).join('') + '</div>' +

      '<div class="ach-grid">' + cards + '</div>' +
      '</section>'
    );
  }

  /* ------------------------------------------------------------------- stats */

  function stats(ctx) {
    var s = ctx.stats.stats;
    var hist = ctx.stats.histogram || [];
    var max = hist.reduce(function (m, h) { return Math.max(m, h.count); }, 1);
    var bars = hist.length
      ? '<div class="chart">' + hist.map(function (h) {
          return '<div class="chart__bar"><div class="chart__fill" style="height:' + Math.max(3, Math.round((h.count / max) * 100)) + '%" title="' +
            esc(h.count) + ' × ' + esc(h.revealed) + '"></div><span class="chart__label">' + esc(h.revealed) + '</span></div>';
        }).join('') + '</div>'
      : '<p class="hint">' + esc(t('stats.noData')) + '</p>';

    return (
      '<section class="page">' +
      '<div class="page__head">' +
      '<div><span class="eyebrow">' + U.icon('chart') + esc(t('nav.stats')) + '</span>' +
      '<h1>' + esc(t('stats.title')) + '</h1><p class="page__sub">' + esc(t('stats.sub')) + '</p></div></div>' +

      '<div class="grid grid--4" style="margin-bottom:16px">' +
      statTile({ icon: 'target', label: t('stats.rounds'), value: s.totalRounds }) +
      statTile({ icon: 'trophy', label: t('stats.wins'), value: s.wins }) +
      statTile({ icon: 'bomb', tone: 'red', label: t('stats.losses'), value: s.losses }) +
      statTile({ icon: 'chart', tone: 'blue', label: t('stats.winRate'), value: U.pct(s.winRate, 1) }) +
      '</div>' +

      '<div class="grid grid--2">' +
      '<div class="card"><div class="card__head"><h3>' + U.icon('list') + ' ' + esc(t('stats.title')) + '</h3></div>' +
      '<div class="kv"><dt>' + esc(t('stats.best')) + '</dt><dd>' + (s.bestMultiplier ? esc(s.bestMultiplier.toFixed(2)) + '×' : t('stats.none')) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('stats.streak')) + '</dt><dd>' + esc(s.longestSafeStreak) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('stats.avgSafe')) + '</dt><dd>' + esc(s.averageSafeCells) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('stats.bombRate')) + '</dt><dd>' + esc(U.pct(s.bombHitRate, 1)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('stats.staked')) + '</dt><dd>' + esc(U.coins(s.totalStaked)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('stats.returned')) + '</dt><dd>' + esc(U.coins(s.totalReturned)) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('stats.net')) + '</dt><dd class="' + netClass(s.net) + '">' + U.signed(s.net) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('stats.favorite')) + '</dt><dd>' + (s.favoriteConfig ? esc(s.favoriteConfig.key.replace('x', ' × ')) + ' (' + esc(s.favoriteConfig.count) + ')' : t('stats.none')) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('stats.dailyDays')) + '</dt><dd>' + esc(s.dailyBonusDays) + '</dd></div>' +
      '</div>' +
      '<div class="card"><div class="card__head"><h3>' + U.icon('chart') + ' ' + esc(t('stats.dist')) + '</h3></div>' +
      '<p class="card__hint">' + esc(t('stats.distHint')) + '</p>' + bars + '</div>' +
      '</div>' +
      '</section>'
    );
  }

  /* ---------------------------------------------------------------- settings */

  function settings(ctx) {
    var st = ctx.settings;
    var ai = ctx.state.app.ai;
    var themes = ['light', 'mint'];

    return (
      '<section class="page">' +
      '<div class="page__head"><div><span class="eyebrow">' + U.icon('gear') + esc(t('nav.settings')) + '</span>' +
      '<h1>' + esc(t('set.title')) + '</h1><p class="page__sub">' + esc(t('set.sub')) + '</p></div></div>' +

      '<div class="grid grid--2">' +

      '<div class="card">' +
      '<div class="card__head"><h3>' + U.icon('globe') + ' ' + esc(t('set.language')) + '</h3></div>' +
      '<p class="card__hint">' + esc(t('set.langDesc')) + '</p>' +
      '<div class="seg" style="margin-top:12px">' +
      '<button data-lang="uz" class="' + (ctx.lang === 'uz' ? 'is-active' : '') + '">O‘zbekcha</button>' +
      '<button data-lang="ru" class="' + (ctx.lang === 'ru' ? 'is-active' : '') + '">Русский</button>' +
      '</div></div>' +

      '<div class="card">' +
      '<div class="card__head"><h3>' + U.icon('palette') + ' ' + esc(t('set.theme')) + '</h3></div>' +
      '<div class="stack" style="gap:10px">' +
      themes.map(function (key) {
        var label = key === 'light' ? t('set.themeLight') : t('set.themeMint');
        var desc = key === 'light' ? t('set.themeLightDesc') : t('set.themeMintDesc');
        return '<label class="switch" style="justify-content:space-between;align-items:center">' +
          '<span><strong>' + esc(label) + '</strong><br><span class="hint">' + esc(desc) + '</span></span>' +
          '<input type="radio" name="theme" value="' + key + '"' + (st.theme === key ? ' checked' : '') + ' data-theme-pick />' +
          '<span class="switch__track"></span></label>';
      }).join('') +
      '</div></div>' +

      '<div class="card">' +
      '<div class="card__head"><h3>' + U.icon('volume') + ' ' + esc(t('set.sound')) + '</h3></div>' +
      '<p class="card__hint">' + esc(t('set.soundDesc')) + '</p>' +
      '<label class="switch" style="margin-top:12px"><input type="checkbox" id="soundSwitch"' + (st.sound ? ' checked' : '') + ' />' +
      '<span class="switch__track"></span><span>' + esc(st.sound ? t('common.on') : t('common.off')) + '</span></label>' +
      '</div>' +

      '<div class="card">' +
      '<div class="card__head"><h3>' + U.icon('users') + ' ' + esc(t('set.name')) + '</h3></div>' +
      '<p class="card__hint">' + esc(t('set.nameDesc')) + '</p>' +
      '<div class="field" style="margin-top:12px"><label for="nameInput">' + esc(t('set.name')) + '</label>' +
      '<input class="input" id="nameInput" maxlength="24" value="' + esc(ctx.state.player.name) + '" /></div>' +
      '<button class="btn btn--primary" data-action="saveName">' + U.icon('check') + esc(t('set.save')) + '</button>' +
      '</div>' +

      '<div class="card">' +
      '<div class="card__head"><h3>' + U.icon('key') + ' ' + esc(t('set.ai')) + '</h3>' +
      '<span class="badge ' + (ai.enabled ? '' : 'badge--gray') + '">' + esc(ai.enabled ? t('set.aiLive') : t('set.aiLocal')) + '</span></div>' +
      '<p class="card__hint">' + esc(t('set.aiDesc')) + '</p>' +
      '<div class="kv"><dt>' + esc(t('set.aiProvider')) + '</dt><dd>' + esc(ai.providerLabel || ai.provider || '—') + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('set.aiMode')) + '</dt><dd>' + esc(ai.mode) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('set.aiModel')) + '</dt><dd>' + esc(ai.model || t('set.aiAutoModel')) +
      (ai.model ? ' <span class="badge badge--gray">' + esc(ai.modelIsAuto ? t('set.aiAutoModel') : t('set.aiPinnedModel')) + '</span>' : '') + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('set.aiKeyStatus')) + '</dt><dd>' + esc(!ai.keyPresent ? t('set.aiKeyMissing') : (ai.keyFormatOk ? t('set.aiKeyOk') : t('set.aiKeyBadFormat'))) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('set.aiBaseUrl')) + '</dt><dd style="font-size:0.8rem">' + esc(ai.baseUrl || '') + '</dd></div>' +
      (ai.lastError ? '<div class="kv"><dt>' + esc(t('set.aiLastError')) + '</dt><dd style="font-size:0.8rem">' + esc(ai.lastError.code) + '</dd></div>' : '') +
      '<div class="row" style="margin-top:14px;gap:10px">' +
      '<button class="btn btn--soft btn--sm" data-action="checkAiHealth">' + U.icon('refresh') + esc(t('set.aiCheck')) + '</button>' +
      '<a class="btn btn--ghost btn--sm" href="' + esc(ai.keysUrl || 'https://console.groq.com/keys') + '" target="_blank" rel="noopener noreferrer">' +
      U.icon('globe') + 'console.groq.com</a>' +
      '</div>' +
      '<div id="aiHealthResult">' + aiHealthHTML(ctx) + '</div>' +
      '<div class="notice" style="margin-top:12px">' + U.icon('info') + '<div>' + esc(t('set.aiLocalNotice')) + '</div></div>' +
      '</div>' +

      '<div class="card">' +
      '<div class="card__head"><h3>' + U.icon('shieldLock') + ' ' + esc(t('set.data')) + '</h3></div>' +
      '<p class="card__hint">' + esc(t('set.dataDesc')) + '</p>' +
      '<div class="kv"><dt>' + esc(t('set.storage')) + '</dt><dd>' + esc(st.storage) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('common.serverTime')) + '</dt><dd>' + esc(U.dateTime(ctx.state.serverTime)) + '</dd></div>' +
      '<div class="row" style="margin-top:14px;gap:10px">' +
      '<button class="btn btn--danger btn--sm" data-action="resetDemo">' + U.icon('trash') + esc(t('set.resetBtn')) + '</button>' +
      '<span class="hint">' + esc(t('set.resetDesc')) + '</span>' +
      '</div></div>' +

      '<div class="card">' +
      '<div class="card__head"><h3>' + U.icon('info') + ' ' + esc(t('set.about')) + '</h3></div>' +
      '<p class="card__hint">' + esc(t('set.aboutText')) + '</p>' +
      '<div class="kv"><dt>' + esc(t('set.version')) + '</dt><dd>' + esc(ctx.state.app.version) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('set.env')) + '</dt><dd>' + esc(ctx.state.app.environment) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('set.timezone')) + '</dt><dd>' + esc(ctx.state.app.timezone) + '</dd></div>' +
      '<div class="kv"><dt>' + esc(t('set.creator')) + '</dt><dd>' + esc(ctx.state.app.creator) + '</dd></div>' +
      '<div class="notice notice--warn" style="margin-top:14px">' + U.icon('alert') + '<div>' + esc(t('set.notice')) + '<br>' + esc(t('set.legal')) + '</div></div>' +
      '</div>' +

      '</div></section>'
    );
  }

  /** Result block of the "check AI connection" button (Settings). */
  function aiHealthHTML(ctx) {
    var h = ctx.aiHealth;
    if (!h) return '<p class="hint" style="margin-top:12px">' + esc(t('set.aiCheck')) + '</p>';
    if (h.loading) {
      return '<div class="hint" style="margin-top:12px">' + U.icon('refresh') + ' ' + esc(t('set.aiChecking')) + '</div>';
    }
    var ok = !!h.reachable;
    var rows =
      '<div class="kv"><dt>' + esc(t('set.aiModel')) + '</dt><dd>' + esc(h.model || '—') + '</dd></div>' +
      (h.availableModels && h.availableModels.length
        ? '<div class="kv"><dt>' + esc(t('set.aiAvailableModels')) + '</dt><dd style="font-size:0.78rem;white-space:normal">' +
          esc(h.availableModels.join(', ')) + '</dd></div>'
        : '') +
      (h.latencyMs !== null && h.latencyMs !== undefined
        ? '<div class="kv"><dt>ms</dt><dd>' + esc(h.latencyMs) + '</dd></div>'
        : '') +
      '<div class="kv"><dt>' + esc(t('set.aiReason')) + '</dt><dd>' + esc(h.reason || '—') + '</dd></div>';
    return (
      '<div class="notice ' + (ok ? '' : 'notice--warn') + '" style="margin-top:12px">' + U.icon(ok ? 'check' : 'alert') +
      '<div><strong>' + esc(ok ? t('set.aiReachable') : t('set.aiUnreachable')) + '</strong>' +
      (h.hint ? '<div class="hint" style="margin-top:4px">' + esc(t('set.aiHint')) + ': ' + esc(h.hint) + '</div>' : '') +
      '</div></div>' + rows
    );
  }

  /** Full-page guidance shown when the backend cannot be reached at all. */
  function setupError(ctx) {
    var info = ctx.setup || {};
    var isFile = !!info.isFile;
    var title = isFile ? t('setup.fileTitle') : t('setup.backendTitle');
    var text = isFile ? t('setup.fileText') : t('setup.backendText');
    var url = info.url || 'http://localhost:4321';
    return (
      '<section class="page">' +
      '<div class="card card--hero" style="max-width:760px;margin:6vh auto 0">' +
      '<div class="row" style="gap:14px;align-items:center">' +
      '<img src="assets/logo.jpg" alt="PDP BOOM" width="64" height="64" style="border-radius:50%" />' +
      '<div><span class="eyebrow">' + U.icon('alert') + esc(t('setup.title')) + '</span>' +
      '<h1 style="font-size:1.5rem;margin:0">' + esc(title) + '</h1></div>' +
      '</div>' +
      '<p class="page__sub" style="margin-top:14px">' + esc(text) + '</p>' +
      '<div class="formula" style="margin-top:6px">' + esc(t('setup.command')) + ':  npm start</div>' +
      '<div class="formula" style="margin-top:8px">' + esc(t('setup.url')) + ':  ' + esc(url) + '</div>' +
      (info.apiBase ? '<div class="formula" style="margin-top:8px">' + esc(t('setup.apiBase')) + ':  ' + esc(info.apiBase) + '</div>' : '') +
      '<div class="row" style="margin-top:18px;gap:10px">' +
      '<button class="btn btn--primary" data-action="reload">' + U.icon('refresh') + esc(t('setup.retry')) + '</button>' +
      '<button class="btn btn--ghost" data-action="go" data-route="help">' + U.icon('help') + esc(t('nav.help')) + '</button>' +
      '</div>' +
      '<p class="hint" style="margin-top:14px">' + esc(t('setup.docs')) + '</p>' +
      (info.detail
        ? '<details style="margin-top:10px"><summary>' + esc(t('setup.details')) + '</summary>' +
          '<div class="formula" style="margin-top:8px">' + esc(info.detail) + '</div></details>'
        : '') +
      '</div></section>'
    );
  }

  /* -------------------------------------------------------------------- help */

  function help(ctx) {
    var h = ctx.help;
    var rows = (h.table || []).map(function (row) {
      return '<tr>' +
        '<td class="num">' + esc(row.revealed) + '</td>' +
        '<td class="num">' + esc(U.pct(row.survivalPercent, 2)) + '</td>' +
        '<td class="num">' + esc(row.fair.toFixed(4)) + '</td>' +
        '<td class="num">' + esc(row.multiplier.toFixed(2)) + '×</td>' +
        '<td class="num">' + esc(U.coins(row.payoutPer100)) + '</td>' +
        '<td class="num">' + esc(U.pct(row.nextHitPercent, 2)) + '</td>' +
        '</tr>';
    }).join('');

    var gridOptions = [9, 16, 25, 36].map(function (n) {
      var side = Math.sqrt(n);
      return '<button data-help-grid="' + n + '" class="' + (h.cells === n ? 'is-active' : '') + '">' + side + '×' + side + '</button>';
    }).join('');

    return (
      '<section class="page">' +
      '<div class="page__head"><div><span class="eyebrow">' + U.icon('help') + esc(t('nav.help')) + '</span>' +
      '<h1>' + esc(t('help.title')) + '</h1><p class="page__sub">' + esc(t('help.sub')) + '</p></div></div>' +

      '<div class="grid grid--sidebar">' +
      '<div class="stack">' +

      '<div class="card"><div class="card__head"><h2>' + esc(t('help.rules')) + '</h2></div>' +
      '<ol class="rule-list">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (i) {
        return '<li><p>' + esc(t('help.rule' + i)) + '</p></li>';
      }).join('') +
      '</ol></div>' +

      '<div class="card"><div class="card__head"><h2>' + esc(t('help.multiplier')) + '</h2></div>' +
      '<div class="formula">' + esc(t('help.formula')) + '</div>' +
      '<p class="hint" style="margin-top:10px">' + esc(t('help.formulaNote')) + '</p>' +
      '<div class="formula" style="margin-top:10px">' + esc(t('help.fairFormula')) + '</div>' +
      '<div class="formula" style="margin-top:8px">' + esc(t('help.paidFormula')) + '</div>' +
      '<h3 style="margin-top:16px">' + esc(t('help.example')) + '</h3>' +
      '<p>' + esc(t('help.exampleText')) + '</p>' +
      '<p class="hint">' + esc(t('game.probNote')) + '</p></div>' +

      '<div class="card"><div class="card__head"><h2>' + esc(t('help.prob')) + '</h2></div>' +
      '<p class="card__hint">' + esc(t('help.probText')) + '</p>' +
      '<div class="row" style="margin:14px 0">' +
      '<div class="seg">' + gridOptions + '</div>' +
      '<div class="field" style="margin:0;max-width:170px"><label for="helpBombs">' + esc(t('help.bombs')) + '</label>' +
      '<input class="input" id="helpBombs" type="number" min="1" max="' + esc(h.cells - 1) + '" value="' + esc(h.bombs) + '" /></div>' +
      '<button class="btn btn--soft" data-action="runHelpCalc">' + U.icon('refresh') + esc(t('common.apply')) + '</button>' +
      '</div>' +
      '<div class="table-wrap"><table class="table"><thead><tr>' +
      '<th class="num">' + esc(t('help.k')) + '</th><th class="num">' + esc(t('help.survival')) + '</th>' +
      '<th class="num">' + esc(t('help.fair')) + '</th><th class="num">' + esc(t('help.paid')) + '</th>' +
      '<th class="num">' + esc(t('help.payout100')) + '</th><th class="num">' + esc(t('help.nextHit')) + '</th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="6">' + esc(t('common.loading')) + '</td></tr>') + '</tbody></table></div>' +
      '<p class="hint" style="margin-top:10px">' + esc(t('help.fairText')) + '</p></div>' +

      '</div>' +

      '<div class="stack">' +
      '<div class="card card--accent"><div class="card__head"><h3>' + U.icon('brain') + ' ' + esc(t('help.aiSection')) + '</h3></div>' +
      '<p class="card__hint">' + esc(t('help.aiText')) + '</p>' +
      '<button class="btn btn--soft btn--block" style="margin-top:12px" data-action="openAi">' + U.icon('sparkle') + esc(t('ai.title')) + '</button></div>' +

      '<div class="card"><div class="card__head"><h3>' + U.icon('shieldCheck') + ' ' + esc(t('help.fairTitle')) + '</h3></div>' +
      '<p class="card__hint">' + esc(t('help.fairText')) + '</p></div>' +

      '<div class="card faq"><div class="card__head"><h3>' + esc(t('help.faq')) + '</h3></div>' +
      [1, 2, 3, 4, 5].map(function (i) {
        return '<details><summary>' + esc(t('help.q' + i)) + '</summary><p>' + esc(t('help.a' + i)) + '</p></details>';
      }).join('') + '</div>' +

      '<div class="notice notice--warn">' + U.icon('alert') + '<div><strong>' + esc(t('help.disclaimer')) + '</strong><br>' +
      esc(t('help.disclaimerText')) + '</div></div>' +
      '</div></div>' +
      '</section>'
    );
  }

  /* ------------------------------------------------------------- ai messages */

  function aiMessage(msg) {
    var isUser = msg.role === 'user';
    return (
      '<div class="msg ' + (isUser ? 'msg--user' : '') + '">' +
      '<span class="msg__avatar">' + U.icon(isUser ? 'users' : 'brain') + '</span>' +
      '<div><div class="msg__bubble">' + esc(msg.content) + '</div>' +
      (msg.source ? '<div class="msg__meta">' + esc(msg.source !== 'local-fallback' ? t('ai.live') : t('ai.local')) + '</div>' : '') +
      '</div></div>'
    );
  }

  function aiDrawerBody(ctx) {
    var msgs = ctx.ai.messages;
    if (!msgs.length) {
      return '<div class="msg"><span class="msg__avatar">' + U.icon('brain') + '</span>' +
        '<div><div class="msg__bubble">' + esc(t('ai.intro')) + '</div></div></div>' +
        '<div class="notice" style="margin-top:6px">' + U.icon('shieldLock') + '<div>' + esc(t('ai.disclaimer')) + '</div></div>';
    }
    var html = msgs.map(aiMessage).join('');
    if (ctx.ai.busy) {
      html += '<div class="msg"><span class="msg__avatar">' + U.icon('brain') + '</span>' +
        '<div><div class="msg__bubble commentary--typing">' + esc(t('ai.thinking')) + '</div></div></div>';
    }
    if (ctx.ai.facts) {
      html += '<div class="notice">' + U.icon('list') + '<div><strong>' + esc(t('ai.facts')) + '</strong><br>' +
        '<span style="font-family:var(--mono);font-size:0.78rem">' + esc(JSON.stringify(ctx.ai.facts)) + '</span></div></div>';
    }
    return html;
  }

  function aiFactsBlock(facts) {
    if (!facts) return '';
    var items = Object.keys(facts).map(function (k) {
      return '<div class="kv"><dt>' + esc(k) + '</dt><dd>' + esc(facts[k]) + '</dd></div>';
    }).join('');
    return '<div class="card card--tight" style="margin-top:14px"><strong>' + esc(t('ai.facts')) + '</strong>' + items + '</div>';
  }

  window.PDP_VIEWS = {
    welcome: welcome,
    dashboard: dashboard,
    game: game,
    wallet: wallet,
    transactions: transactions,
    history: history,
    leaderboard: leaderboard,
    achievements: achievements,
    stats: stats,
    settings: settings,
    help: help,
    boardHTML: boardHTML,
    commentaryHTML: commentaryHTML,
    roundRow: roundRow,
    txRow: txRow,
    statTile: statTile,
    resultBadge: resultBadge,
    roundDetailModal: roundDetailModal,
    aiDrawerBody: aiDrawerBody,
    aiHealthHTML: aiHealthHTML,
    setupError: setupError,
    aiFactsBlock: aiFactsBlock,
    TX_TYPES: TX_TYPES,
    RESULT_META: RESULT_META,
  };
})();
