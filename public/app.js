/* ==========================================================================
   PDP BOOM — application controller
   State, API client, hash router, game interactions, AI drawer, effects.
   ========================================================================== */
(function () {
  'use strict';

  var I18N = window.PDP_I18N;
  var U = window.PDP_UI;
  var V = window.PDP_VIEWS;
  var t = I18N.t;

  var ROUTES = ['welcome', 'dashboard', 'game', 'wallet', 'transactions', 'history', 'leaderboard', 'achievements', 'stats', 'settings', 'help'];
  var PREFS_KEY = 'pdp.prefs.v1';
  var POLL_MS = 1000;
  var SAFE_COMMENTARY_EVERY = 3;

  /* ---------------------------------------------------------------- app state */

  var S = {
    ready: false,
    route: 'dashboard',
    lang: 'uz',
    theme: 'light',
    sound: false,
    state: null,
    game: {
      cells: 25,
      bombs: 5,
      stake: 100,
      round: null,
      busy: false,
      commentary: '',
      commentarySource: '',
      commentaryBusy: false,
      safeCount: 0,
    },
    tx: {
      items: [],
      total: 0,
      page: 1,
      pageSize: 10,
      pageCount: 1,
      loading: false,
      filters: { type: '', q: '', from: '', to: '' },
    },
    history: { items: [], aggregate: null, loading: false },
    lb: { boards: { balance: [], wins: [], multiplier: [], streak: [], bonuses: [] }, tab: 'balance' },
    ach: { items: [], filter: 'all' },
    stats: { stats: null, histogram: [] },
    help: { cells: 25, bombs: 5, table: [] },
    ai: { open: false, messages: [], busy: false, facts: null, noticeShown: false },
    aiHealth: null,
    setup: null,
    achievementQueue: [],
    achievementOpen: false,
  };

  /* ----------------------------------------------------------------- prefs */

  function loadPrefs() {
    try {
      var raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return;
      var prefs = JSON.parse(raw);
      if (prefs.lang && I18N.languages.indexOf(prefs.lang) >= 0) S.lang = prefs.lang;
      if (prefs.theme === 'mint' || prefs.theme === 'light') S.theme = prefs.theme;
      S.sound = !!prefs.sound;
    } catch (e) {
      /* ignore corrupt prefs */
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ lang: S.lang, theme: S.theme, sound: S.sound }));
    } catch (e) {
      /* storage may be unavailable (private mode) - the app still works */
    }
  }

  /* ------------------------------------------------------------- api client */

  /**
   * The frontend talks to the PDP BOOM backend on the same origin by default.
   * If you host the UI somewhere else, set the backend URL in
   * <meta name="pdp-api-base"> or window.PDP_API_BASE (and list that origin in
   * CORS_ORIGIN on the server). The Groq key never touches this file.
   */
  var API_BASE = (function () {
    var meta = document.querySelector('meta[name="pdp-api-base"]');
    var fromMeta = meta && meta.getAttribute('content') ? meta.getAttribute('content').trim() : '';
    var fromWindow = typeof window.PDP_API_BASE === 'string' ? window.PDP_API_BASE.trim() : '';
    return (fromWindow || fromMeta || '').replace(/\/+$/, '');
  })();
  var API_CREDENTIALS = API_BASE ? 'include' : 'same-origin';
  function apiUrl(path) {
    return API_BASE + path;
  }

  function apiError(payload, status) {
    var code = payload && payload.error && payload.error.code;
    if (!code) {
      // A non-JSON response (for example an HTML error page from a proxy).
      code = status === 404 ? 'NOT_FOUND'
        : status === 429 ? 'RATE_LIMIT'
        : status === 405 ? 'BAD_REQUEST'
        : status >= 500 ? 'SERVER_ERROR'
        : status >= 400 ? 'BAD_REQUEST'
        : 'SERVER_ERROR';
    }
    var err = new Error(code);
    err.code = code;
    err.detail = (payload && payload.error && payload.error.detail) || null;
    err.status = status;
    return err;
  }

  var api = {
    get: function (path) {
      return fetch(apiUrl(path), { headers: { Accept: 'application/json' }, credentials: API_CREDENTIALS }).then(function (res) {
        return res.json().catch(function () { return null; }).then(function (body) {
          if (!res.ok || !body || body.ok === false) throw apiError(body, res.status);
          return body;
        });
      }).catch(function (err) {
        if (err && err.code) throw err;
        throw Object.assign(new Error('NETWORK'), { code: 'NETWORK' });
      });
    },
    post: function (path, body) {
      return fetch(apiUrl(path), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: API_CREDENTIALS,
        body: JSON.stringify(body || {}),
      }).then(function (res) {
        return res.json().catch(function () { return null; }).then(function (payload) {
          if (!res.ok || !payload || payload.ok === false) throw apiError(payload, res.status);
          return payload;
        });
      }).catch(function (err) {
        if (err && err.code) throw err;
        throw Object.assign(new Error('NETWORK'), { code: 'NETWORK' });
      });
    },
  };

  function errText(err) {
    var key = 'err.' + (err && err.code ? err.code : 'SERVER_ERROR');
    var text = t(key);
    if (text === key) text = t('err.SERVER_ERROR');
    return text;
  }

  function toastError(err) {
    var code = err && err.code ? err.code : 'SERVER_ERROR';
    U.toast({ kind: 'error', title: t('toast.error'), text: errText(err) });
    if (code === 'NETWORK') U.toast({ kind: 'warn', title: t('toast.offline') });
  }

  /* --------------------------------------------------------------- utilities */

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function refreshIcons() {
    /* icons are inline; nothing to do (kept for clarity) */
  }

  /* -------------------------------------------------------------- state sync */

  function setState(state) {
    S.state = state;
    var w = state.wallet;
    if (state.activeRound) {
      S.game.round = state.activeRound;
      S.game.cells = state.activeRound.cells;
      S.game.bombs = state.activeRound.bombCount;
      S.game.stake = state.activeRound.stake;
    }
    if (!S.game.round) {
      S.game.stake = Math.max(state.config.minStake, Math.min(S.game.stake, Math.max(state.config.minStake, w.balance)));
    }
    S.ach.items = state.achievements || [];
    S.stats.stats = state.stats;
    updateBalanceUI(w.balance);
  }

  function fetchState() {
    return api.get('/api/state').then(function (res) {
      setState(res.state);
      return res.state;
    });
  }

  function updateBalanceUI(balance) {
    var chip = $('#balanceValue');
    if (chip) U.animateNumber(chip, Number(chip.textContent.replace(/[^0-9]/g, '')) || 0, balance, 480);
    var dash = $('#dashBalance');
    if (dash) dash.textContent = U.coins(balance);
    var walletBalance = $('#walletBalance');
    if (walletBalance) walletBalance.innerHTML = U.escape(U.coins(balance)) + ' <span class="hint">' + U.escape(t('common.coins')) + '</span>';
    var welcome = $('#welcomeBalance');
    if (welcome) welcome.textContent = U.coins(balance);
  }

  /* ------------------------------------------------------------------- ctx */

  function ctx() {
    var unlocked = (S.ach.items || []).filter(function (a) { return a.unlocked; }).length;
    return {
      lang: S.lang,
      state: S.state,
      game: S.game,
      tx: S.tx,
      history: S.history,
      lb: S.lb,
      ach: S.ach,
      stats: S.stats,
      help: S.help,
      ai: S.ai,
      aiHealth: S.aiHealth,
      setup: S.setup,
      settings: { theme: S.theme, sound: S.sound, storage: S.state.app.storage },
      unlockedAchievements: unlocked,
      totalAchievements: (S.ach.items || []).length || 1,
    };
  }

  /* ---------------------------------------------------------------- rendering */

  function render(route) {
    var view = $('#view');
    if (!view) return;
    if (!S.state) {
      // No backend handshake yet: show actionable setup guidance instead of a
      // generic "no connection" toast.
      view.innerHTML = V.setupError({ setup: S.setup || {} });
      I18N.applyStatic(view);
      return;
    }
    var name = route || S.route;
    var fn = V[name] || V.dashboard;
    view.innerHTML = fn(ctx());
    I18N.applyStatic(view);
    updateNav(name);
    var active = S.game.round && S.game.round.status === 'active';
    if (name === 'game' && active) disableBoard(false);
    refreshIcons();
    tickCountdowns();
  }

  function rerender() {
    render(S.route);
  }

  function navigate(route, opts) {
    var target = ROUTES.indexOf(route) >= 0 ? route : 'dashboard';
    var hash = '#/' + target;
    if (location.hash === hash) {
      enterRoute(target, opts);
    } else {
      location.hash = hash;
    }
  }

  function updateNav(route) {
    $$('.nav__links a, .mobile-menu a').forEach(function (a) {
      a.classList.toggle('is-active', a.getAttribute('data-route') === route);
    });
  }

  function routeFromHash() {
    var raw = (location.hash || '').replace(/^#\/?/, '').trim();
    if (!raw) return S.state && S.state.stats.totalRounds === 0 && !localStorage.getItem(PREFS_KEY) ? 'welcome' : 'dashboard';
    var name = raw.split('/')[0];
    return ROUTES.indexOf(name) >= 0 ? name : 'dashboard';
  }

  function enterRoute(route, opts) {
    S.route = route;
    if (!S.state) {
      render(route);
      return;
    }
    if (route === 'transactions') loadTransactions(opts && opts.reset);
    else if (route === 'history') loadHistory();
    else if (route === 'leaderboard') loadLeaderboard();
    else if (route === 'achievements') loadAchievements();
    else if (route === 'stats') loadStats();
    else if (route === 'help') runHelpCalc(S.help.cells, S.help.bombs);
    else if (route === 'settings') {
      render(route);
      if (!S.aiHealth) checkAiHealth(false);
    } else render(route);
  }

  function onHashChange() {
    var route = routeFromHash();
    if (route === S.route) {
      render(route);
      return;
    }
    enterRoute(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ------------------------------------------------------------- data loaders */

  function loadTransactions(reset) {
    var f = S.tx.filters;
    var query = '/api/transactions?page=' + (reset ? 1 : S.tx.page) + '&pageSize=' + S.tx.pageSize +
      (f.type ? '&type=' + encodeURIComponent(f.type) : '') +
      (f.q ? '&q=' + encodeURIComponent(f.q) : '') +
      (f.from ? '&from=' + encodeURIComponent(f.from) : '') +
      (f.to ? '&to=' + encodeURIComponent(f.to) : '');
    S.tx.loading = true;
    render('transactions');
    api.get(query).then(function (res) {
      S.tx.items = res.items;
      S.tx.total = res.total;
      S.tx.page = res.page;
      S.tx.pageCount = res.pageCount;
      S.tx.loading = false;
      render('transactions');
    }).catch(function (err) {
      S.tx.loading = false;
      toastError(err);
      render('transactions');
    });
  }

  function loadHistory() {
    S.history.loading = true;
    render('history');
    api.get('/api/game/rounds?limit=100').then(function (res) {
      S.history.items = res.items;
      S.history.aggregate = res.aggregate;
      S.history.loading = false;
      render('history');
    }).catch(function (err) {
      S.history.loading = false;
      toastError(err);
      render('history');
    });
  }

  function loadLeaderboard() {
    api.get('/api/leaderboard').then(function (res) {
      S.lb.boards = res.boards;
      render('leaderboard');
    }).catch(function (err) {
      toastError(err);
      render('leaderboard');
    });
  }

  function loadAchievements() {
    api.get('/api/achievements').then(function (res) {
      S.ach.items = res.items;
      if (S.state) S.state.achievements = res.items;
      handleAchievements(res.newAchievements);
      render('achievements');
    }).catch(function (err) {
      toastError(err);
      render('achievements');
    });
  }

  function loadStats() {
    api.get('/api/stats').then(function (res) {
      S.stats.stats = res.stats;
      S.stats.histogram = res.histogram;
      render('stats');
    }).catch(function (err) {
      toastError(err);
      render('stats');
    });
  }

  function runHelpCalc(cells, bombs) {
    S.help.cells = cells;
    S.help.bombs = bombs;
    api.post('/api/game/simulate', { cells: cells, bombCount: bombs, stake: 100 }).then(function (res) {
      S.help.table = res.table;
      if (S.route === 'help') render('help');
    }).catch(function (err) {
      toastError(err);
    });
  }

  /* ---------------------------------------------------------------- the game */

  function isRoundActive() {
    return !!(S.game.round && S.game.round.status === 'active');
  }

  function disableBoard(disabled) {
    $$('.cell').forEach(function (cell) {
      cell.disabled = !!disabled;
    });
  }

  function setBusy(busy) {
    S.game.busy = busy;
    disableBoard(busy || !isRoundActive());
    var btn = $('[data-action="cashOut"]');
    if (btn) btn.disabled = busy || !isRoundActive() || (S.game.round ? S.game.round.safeRevealed < 1 : true);
  }

  function startRound() {
    if (S.game.busy) return;
    if (isRoundActive()) {
      U.toast({ kind: 'warn', title: t('toast.roundActive') });
      return;
    }
    S.game.busy = true;
    var btn = $('[data-action="startRound"]');
    if (btn) btn.classList.add('is-loading');
    api.post('/api/game/start', { cells: S.game.cells, bombCount: S.game.bombs, stake: S.game.stake }).then(function (res) {
      S.game.round = res.round;
      S.game.commentary = '';
      S.game.safeCount = 0;
      S.game.busy = false;
      updateBalanceUI(res.wallet.balance);
      if (S.state) S.state.wallet = res.wallet;
      handleAchievements(res.newAchievements);
      render('game');
      U.toast({ kind: 'success', title: t('toast.started'), text: S.game.cells + ' · ' + S.game.bombs + ' · ' + U.coins(S.game.stake) });
      U.sound.play('click');
      fetchCommentary('start', true);
    }).catch(function (err) {
      S.game.busy = false;
      if (btn) btn.classList.remove('is-loading');
      toastError(err);
      if (err.code === 'ROUND_ALREADY_ACTIVE') fetchState().then(function () { render('game'); });
    });
  }

  function applyReveal(index, kind) {
    var cell = $('.cell[data-cell="' + index + '"]');
    if (!cell) return;
    if (kind === 'safe') {
      cell.className = 'cell cell--safe';
      cell.innerHTML = U.icon('gem');
    } else {
      cell.className = 'cell cell--bomb';
      cell.innerHTML = U.icon('bomb');
    }
  }

  function revealBombs(round) {
    if (!round || !round.bombs) return;
    round.bombs.forEach(function (i) {
      var cell = $('.cell[data-cell="' + i + '"]');
      if (!cell || cell.classList.contains('cell--bomb') || cell.classList.contains('cell--safe')) return;
      cell.className = 'cell cell--revealed-bomb';
      cell.innerHTML = U.icon('bomb');
      cell.disabled = true;
    });
  }

  function updateMetrics(round) {
    var mult = $('#multiplierValue');
    if (mult) mult.textContent = Number(round.multiplier).toFixed(2) + '×';
    var pot = $('#potentialValue');
    if (pot) pot.textContent = U.coins(round.potentialPayout);
    var net = $('#netValue');
    if (net) {
      net.textContent = U.signed(round.netProfit);
      net.className = 'metric__value ' + (round.netProfit > 0 ? 'positive' : round.netProfit < 0 ? 'negative' : 'metric__value--muted');
    }
    var fill = $('#riskFill');
    var nextHit = round.nextHitPercent;
    if (fill) {
      fill.style.width = Math.max(4, Math.min(100, nextHit)) + '%';
      var risk = nextHit < 15 ? 'low' : nextHit < 33 ? 'medium' : nextHit < 60 ? 'high' : 'extreme';
      fill.className = 'risk__fill ' + U.riskClass(risk);
      var label = $('#riskLabel');
      if (label) label.textContent = t({ low: 'game.riskLow', medium: 'game.riskMedium', high: 'game.riskHigh', extreme: 'game.riskExtreme' }[risk]);
    }
    var hint = $('#riskHint');
    if (hint) hint.textContent = t('game.nextHit') + ': ' + U.pct(nextHit, 2);
    var cash = $('[data-action="cashOut"]');
    if (cash) {
      var active = round.status === 'active';
      cash.disabled = !active || round.safeRevealed < 1 || S.game.busy;
      cash.innerHTML = U.icon('exit') + U.escape(t('game.cashout')) +
        (active && round.safeRevealed > 0 ? ' · ' + U.escape(U.coins(round.potentialPayout)) : '');
    }
    var commentary = $('#gameCommentary');
    if (commentary) commentary.innerHTML = V.commentaryHTML(ctx());
  }

  function revealCell(index) {
    if (S.game.busy || !isRoundActive()) return;
    var round = S.game.round;
    var cell = $('.cell[data-cell="' + index + '"]');
    if (cell) cell.classList.add('cell--pulse');
    setBusy(true);
    S.game.busy = true;
    api.post('/api/game/reveal', { roundId: round.id, index: index }).then(function (res) {
      applyReveal(index, res.cell.kind);
      S.game.round = res.round;
      if (S.state) S.state.wallet = res.wallet;
      updateBalanceUI(res.wallet.balance);
      handleAchievements(res.newAchievements);
      updateMetrics(res.round);

      if (res.outcome === 'bomb') {
        U.sound.play('bomb');
        revealBombs(res.round);
        U.toast({ kind: 'error', title: t('toast.bomb'), text: U.signed(res.round.net) });
        fetchCommentary('bomb');
        setTimeout(function () {
          S.game.busy = false;
          render('game');
        }, 720);
      } else if (res.outcome === 'cleared') {
        U.sound.play('cashout');
        U.toast({ kind: 'success', title: t('toast.cleared', { amount: U.coins(res.round.payout) }) });
        fetchCommentary('cleared');
        setTimeout(function () {
          S.game.busy = false;
          render('game');
        }, 520);
      } else {
        U.sound.play('safe');
        S.game.safeCount += 1;
        if (S.game.safeCount % SAFE_COMMENTARY_EVERY === 0) fetchCommentary('safe');
        U.toast({ kind: 'success', title: t('toast.safe', { mult: Number(res.round.multiplier).toFixed(2) }), duration: 1300 });
        S.game.busy = false;
        setBusy(false);
      }
    }).catch(function (err) {
      S.game.busy = false;
      setBusy(false);
      if (cell) cell.classList.remove('cell--pulse');
      toastError(err);
      if (err.code === 'ROUND_FINISHED' || err.code === 'ROUND_NOT_FOUND') {
        fetchState().then(function () { render('game'); });
      }
    });
  }

  function cashOut() {
    if (S.game.busy || !isRoundActive()) return;
    var round = S.game.round;
    if (round.safeRevealed < 1) {
      U.toast({ kind: 'warn', title: t('err.CASHOUT_TOO_EARLY') });
      return;
    }
    var btn = $('[data-action="cashOut"]');
    if (btn) btn.classList.add('is-loading');
    S.game.busy = true;
    api.post('/api/game/cashout', { roundId: round.id }).then(function (res) {
      S.game.round = res.round;
      S.game.busy = false;
      if (S.state) S.state.wallet = res.wallet;
      updateBalanceUI(res.wallet.balance);
      handleAchievements(res.newAchievements);
      U.sound.play('cashout');
      U.toast({ kind: 'success', title: t('toast.cashout', { amount: U.coins(res.payout) }), text: Number(res.multiplier).toFixed(2) + '×' });
      render('game');
      fetchCommentary('cashout');
    }).catch(function (err) {
      S.game.busy = false;
      if (btn) btn.classList.remove('is-loading');
      toastError(err);
      if (err.code === 'ROUND_FINISHED') fetchState().then(function () { render('game'); });
    });
  }

  function newRound() {
    S.game.round = null;
    S.game.commentary = '';
    S.game.safeCount = 0;
    fetchState().then(function () {
      render('game');
    }).catch(function () { render('game'); });
  }

  function fetchCommentary(event, force) {
    if (!force && S.game.commentaryBusy) return;
    S.game.commentaryBusy = true;
    var body = {
      event: event,
      lang: S.lang,
      context: {
        cells: S.game.cells,
        bombCount: S.game.bombs,
        safeRevealed: S.game.round ? S.game.round.safeRevealed : 0,
        stake: S.game.stake,
      },
    };
    api.post('/api/ai/commentary', body).then(function (res) {
      S.game.commentary = res.text;
      S.game.commentarySource = res.source;
      S.game.commentaryBusy = false;
      if (res.aiAvailable === false && res.reason && res.reason !== 'rate_limited') noteAiUnavailable();
      else if (res.aiAvailable !== false) S.ai.noticeShown = false;
      var host = $('#gameCommentary');
      if (host) host.innerHTML = V.commentaryHTML(ctx());
    }).catch(function () {
      S.game.commentaryBusy = false;
    });
  }

  /* --------------------------------------------------------------- wallet ops */

  function claimDaily() {
    var buttons = $$('[data-action="claimDaily"]');
    buttons.forEach(function (b) { b.classList.add('is-loading'); });
    api.post('/api/wallet/daily').then(function (res) {
      U.sound.play('bonus');
      U.toast({ kind: 'success', title: t('toast.bonus', { amount: res.amount }) });
      handleAchievements(res.newAchievements);
      return fetchState().then(function () {
        render(S.route);
      });
    }).catch(function (err) {
      buttons.forEach(function (b) { b.classList.remove('is-loading'); });
      toastError(err);
      fetchState().then(function () { render(S.route); });
    });
  }

  function withdrawAsk() {
    var input = $('#withdrawInput');
    var amount = Math.trunc(Number(input ? input.value : 0));
    var balance = S.state.wallet.balance;
    if (!amount || amount <= 0) {
      U.toast({ kind: 'warn', title: t('err.WITHDRAW_INVALID_AMOUNT') });
      return;
    }
    if (amount > balance) {
      U.toast({ kind: 'warn', title: t('err.WITHDRAW_EXCEEDS_BALANCE') });
      return;
    }
    if (balance <= S.state.wallet.withdraw.minBalance) {
      U.toast({ kind: 'warn', title: t('err.WITHDRAW_MIN_BALANCE') });
      return;
    }
    U.confirm({
      title: t('wallet.confirmTitle'),
      text: t('wallet.confirmText', { amount: U.coins(amount), balance: U.coins(balance - amount) }),
      confirmText: t('wallet.withdrawBtn'),
      cancelText: t('common.cancel'),
    }).then(function (ok) {
      if (!ok) return;
      api.post('/api/wallet/withdraw', { amount: amount }).then(function (res) {
        U.toast({ kind: 'success', title: t('toast.withdraw', { amount: U.coins(res.amount) }) });
        return fetchState().then(function () { render(S.route); });
      }).catch(toastError);
    });
  }

  /* ----------------------------------------------------------- achievements */

  function handleAchievements(list) {
    if (!list || !list.length) return;
    list.forEach(function (item) {
      S.achievementQueue.push(item);
      var idx = S.ach.items.findIndex(function (a) { return a.id === item.id; });
      if (idx >= 0) S.ach.items[idx] = Object.assign({}, S.ach.items[idx], { unlocked: true, unlockedAt: item.unlockedAt });
    });
    drainAchievements();
  }

  function drainAchievements() {
    if (S.achievementOpen || !S.achievementQueue.length) return;
    var item = S.achievementQueue.shift();
    S.achievementOpen = true;
    U.sound.play('achievement');
    U.toast({ kind: 'success', title: t('toast.achievement', { name: item.name[S.lang] }), duration: 4200 });
    U.modal({
      title: t('ach.newUnlock'),
      html:
        '<div class="row" style="gap:14px;align-items:center">' +
        '<span class="ach__icon" style="width:56px;height:56px">' + U.icon(item.icon) + '</span>' +
        '<div><strong style="font-size:1.1rem">' + U.escape(item.name[S.lang]) + '</strong>' +
        '<p class="hint" style="margin:4px 0 0">' + U.escape(item.desc[S.lang]) + '</p></div></div>' +
        '<div class="progress" style="margin-top:14px"><span style="width:100%"></span></div>',
      actions: [{ label: t('common.close'), className: 'btn--primary' }],
      onClose: function () {
        S.achievementOpen = false;
        setTimeout(drainAchievements, 220);
      },
    });
  }

  /* --------------------------------------------------------------- ai drawer */

  function openAi(prefill) {
    var drawer = $('#aiDrawer');
    var scrim = $('#scrim');
    S.ai.open = true;
    drawer.setAttribute('aria-hidden', 'false');
    drawer.classList.add('is-open');
    scrim.hidden = false;
    renderAi();
    if (prefill) {
      var input = $('#aiInput');
      if (input) {
        input.value = prefill;
        input.focus();
      }
    } else {
      var el = $('#aiInput');
      if (el) el.focus();
    }
  }

  function closeAi() {
    var drawer = $('#aiDrawer');
    if (!drawer) return;
    S.ai.open = false;
    drawer.setAttribute('aria-hidden', 'true');
    drawer.classList.remove('is-open');
    if (!$$('.modal').length) $('#scrim').hidden = true;
  }

  function renderAi() {
    var body = $('#aiMessages');
    if (body) body.innerHTML = V.aiDrawerBody(ctx());
    var quick = $('#aiQuick');
    if (quick) {
      quick.innerHTML = ['ai.q1', 'ai.q2', 'ai.q3', 'ai.q4'].map(function (key) {
        return '<button data-quick="' + key + '">' + U.escape(t(key)) + '</button>';
      }).join('');
    }
    var badge = $('#aiSourceBadge');
    if (badge) {
      badge.textContent = S.state.app.ai.enabled ? t('set.aiLive') + ' · ' + S.state.app.ai.model : t('ai.subtitle');
    }
    if (body) body.scrollTop = body.scrollHeight;
  }

  function sendAi(text) {
    var message = String(text || '').trim();
    if (!message || S.ai.busy) return;
    S.ai.messages.push({ role: 'user', content: message });
    S.ai.busy = true;
    renderAi();
    var input = $('#aiInput');
    if (input) input.value = '';
    var round = S.game.round;
    api.post('/api/ai/chat', {
      lang: S.lang,
      messages: S.ai.messages.slice(-8),
      context: {
        cells: S.game.cells,
        bombCount: S.game.bombs,
        safeRevealed: round ? round.safeRevealed : 0,
        stake: S.game.stake,
        multiplier: round ? round.multiplier : 1,
      },
    }).then(function (res) {
      S.ai.busy = false;
      S.ai.messages.push({ role: 'assistant', content: res.text, source: res.source });
      S.ai.facts = null;
      if (res.aiAvailable === false) noteAiUnavailable();
      else S.ai.noticeShown = false;
      handleAchievements(res.newAchievements);
      renderAi();
    }).catch(function (err) {
      S.ai.busy = false;
      toastError(err);
      renderAi();
    });
  }

  function analyzeRound(roundId) {
    var id = roundId;
    if (!id && S.game.round && S.game.round.status === 'finished') id = S.game.round.id;
    if (!id) {
      U.toast({ kind: 'warn', title: t('err.ROUND_NOT_FOUND') });
      return;
    }
    var node = U.modal({
      title: t('ai.analysis'),
      html: '<p class="commentary--typing">' + U.escape(t('ai.thinking')) + '</p>',
      actions: [{ label: t('common.close'), className: 'btn--ghost' }],
    });
    api.post('/api/ai/analysis', { roundId: id, lang: S.lang }).then(function (res) {
      var body = node.querySelector('.modal__body');
      if (!body) return;
      if (res.aiAvailable === false) noteAiUnavailable();
      else S.ai.noticeShown = false;
      body.innerHTML =
        '<div class="row" style="gap:8px;align-items:center;margin-bottom:8px">' +
        '<span class="badge ' + (res.source === 'local-fallback' ? 'badge--gray' : '') + '">' +
        U.escape(res.source === 'local-fallback' ? t('ai.local') : t('ai.live') + (res.model ? ' · ' + res.model : '')) + '</span></div>' +
        '<h3>' + U.escape(t('ai.interpretation')) + '</h3>' +
        '<p>' + U.escape(res.interpretation) + '</p>' +
        V.aiFactsBlock(res.facts) +
        '<div class="notice" style="margin-top:14px">' + U.icon('info') + '<div>' +
        U.escape(t('ai.disclaimer')) + '</div></div>';
    }).catch(function (err) {
      var body = node.querySelector('.modal__body');
      if (body) body.innerHTML = '<p class="negative">' + U.escape(errText(err)) + '</p>';
    });
  }

  function openRoundDetail(roundId) {
    api.get('/api/game/round/' + encodeURIComponent(roundId)).then(function (res) {
      U.modal({
        title: t('hist.detail'),
        wide: true,
        html: V.roundDetailModal(ctx(), res),
        actions: [{ label: t('common.close'), className: 'btn--ghost' }],
      });
    }).catch(toastError);
  }

  /* ------------------------------------------------------------- countdowns */

  function tickCountdowns() {
    var hosts = $$('#dailyCountdown');
    if (!hosts.length) return;
    var now = Date.now();
    var anyFinished = false;
    hosts.forEach(function (host) {
      var next = Number(host.getAttribute('data-next')) || 0;
      var left = next - now;
      var cd = U.countdown(left);
      var h = host.querySelector('[data-cd="h"]');
      var m = host.querySelector('[data-cd="m"]');
      var s = host.querySelector('[data-cd="s"]');
      if (h) h.textContent = U.pad2(cd.hours + cd.days * 24);
      if (m) m.textContent = U.pad2(cd.minutes);
      if (s) s.textContent = U.pad2(cd.seconds);
      if (left <= 0) anyFinished = true;
    });
    if (anyFinished && S.state && !S.state.wallet.daily.available) {
      fetchState().then(function () { render(S.route); });
    }
  }

  /* ------------------------------------------------------------------ events */

  function bindEvents() {
    document.addEventListener('click', function (event) {
      var actionEl = event.target.closest('[data-action]');
      var routeEl = event.target.closest('[data-route]');
      var cellEl = event.target.closest('[data-cell]');
      var gridEl = event.target.closest('[data-grid]');
      var stakeEl = event.target.closest('[data-stake]');
      var lbEl = event.target.closest('[data-lbtab]');
      var achEl = event.target.closest('[data-achfilter]');
      var langEl = event.target.closest('[data-lang]');
      var helpGridEl = event.target.closest('[data-help-grid]');
      var txFilterEl = event.target.closest('[data-txfilter]');
      var quickEl = event.target.closest('[data-quick]');
      var roundEl = event.target.closest('[data-round]');

      if (actionEl) {
        event.preventDefault();
        handleAction(actionEl, event);
        return;
      }
      if (cellEl && !cellEl.disabled) {
        revealCell(Number(cellEl.getAttribute('data-cell')));
        return;
      }
      if (gridEl && !gridEl.disabled) {
        setGrid(Number(gridEl.getAttribute('data-grid')));
        return;
      }
      if (stakeEl) {
        setStake(stakeEl.getAttribute('data-stake'));
        return;
      }
      if (lbEl) {
        S.lb.tab = lbEl.getAttribute('data-lbtab');
        render('leaderboard');
        return;
      }
      if (achEl) {
        S.ach.filter = achEl.getAttribute('data-achfilter');
        render('achievements');
        return;
      }
      if (langEl) {
        setLang(langEl.getAttribute('data-lang'));
        return;
      }
      if (helpGridEl) {
        var cells = Number(helpGridEl.getAttribute('data-help-grid'));
        runHelpCalc(cells, Math.min(S.help.bombs, cells - 1));
        return;
      }
      if (txFilterEl) {
        S.tx.filters.type = txFilterEl.getAttribute('data-txfilter');
        loadTransactions(true);
        return;
      }
      if (quickEl) {
        sendAi(t(quickEl.getAttribute('data-quick')));
        return;
      }
      if (roundEl && roundEl.getAttribute('data-round')) {
        openRoundDetail(roundEl.getAttribute('data-round'));
        return;
      }
      if (routeEl) {
        event.preventDefault();
        navigate(routeEl.getAttribute('data-route'));
        return;
      }
      // Close the mobile menu when clicking outside of it.
      var menu = $('#mobileMenu');
      if (menu && !menu.hidden && !event.target.closest('#mobileMenu') && !event.target.closest('#burger')) {
        menu.hidden = true;
        $('#burger').setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('input', function (event) {
      var el = event.target;
      if (el.id === 'bombsRange') {
        S.game.bombs = Math.max(1, Math.min(Number(el.value) || 1, S.game.cells - 1));
        var value = $('#bombsValue');
        if (value) value.textContent = S.game.bombs;
        var safe = $('#safeCells');
        if (safe) safe.textContent = S.game.cells - S.game.bombs;
      } else if (el.id === 'stakeInput') {
        S.game.stake = Math.max(1, Math.trunc(Number(el.value) || 0));
      } else if (el.id === 'helpBombs') {
        S.help.bombs = Math.max(1, Math.min(Number(el.value) || 1, S.help.cells - 1));
      } else if (el.id === 'txQ') {
        S.tx.filters.q = el.value;
      } else if (el.id === 'txFrom') {
        S.tx.filters.from = el.value;
      } else if (el.id === 'txTo') {
        S.tx.filters.to = el.value;
      }
    });

    document.addEventListener('change', function (event) {
      var el = event.target;
      if (el.id === 'langSelect') {
        setLang(el.value);
      } else if (el.getAttribute && el.getAttribute('data-theme-pick')) {
        setTheme(el.value);
      } else if (el.id === 'soundSwitch') {
        setSound(el.checked);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && event.target && event.target.id === 'stakeInput') {
        startRound();
      }
      if (event.key === 'Enter' && event.target && event.target.id === 'txQ') {
        loadTransactions(true);
      }
      if (event.key === 'Enter' && event.target && event.target.getAttribute && event.target.getAttribute('data-round')) {
        openRoundDetail(event.target.getAttribute('data-round'));
      }
    });

    var aiForm = $('#aiForm');
    if (aiForm) {
      aiForm.addEventListener('submit', function (event) {
        event.preventDefault();
        sendAi($('#aiInput').value);
      });
    }
    $('#aiClose').addEventListener('click', closeAi);
    $('#aiToggle').addEventListener('click', function () {
      if (S.ai.open) closeAi();
      else openAi();
    });
    $('#scrim').addEventListener('click', function () {
      closeAi();
      U.closeModal();
    });
    $('#soundToggle').addEventListener('click', function () {
      setSound(!S.sound);
    });
    $('#langSelect').addEventListener('change', function (event) {
      setLang(event.target.value);
    });
    $('#burger').addEventListener('click', function () {
      var menu = $('#mobileMenu');
      menu.hidden = !menu.hidden;
      $('#burger').setAttribute('aria-expanded', String(!menu.hidden));
    });
    window.addEventListener('hashchange', onHashChange);
  }

  function handleAction(el, event) {
    var action = el.getAttribute('data-action');
    switch (action) {
      case 'go':
        navigate(el.getAttribute('data-route'));
        break;
      case 'startRound':
        startRound();
        break;
      case 'cashOut':
        cashOut();
        break;
      case 'newRound':
        newRound();
        break;
      case 'claimDaily':
        if (!el.disabled) claimDaily();
        break;
      case 'withdrawAsk':
        withdrawAsk();
        break;
      case 'withdrawMax':
        var input = $('#withdrawInput');
        if (input) input.value = S.state.wallet.balance;
        break;
      case 'applyTxFilters':
        loadTransactions(true);
        break;
      case 'clearTxFilters':
        S.tx.filters = { type: '', q: '', from: '', to: '' };
        loadTransactions(true);
        break;
      case 'txPage':
        var page = Number(el.getAttribute('data-page'));
        if (page >= 1 && page <= S.tx.pageCount) {
          S.tx.page = page;
          loadTransactions();
        }
        break;
      case 'runHelpCalc':
        var bombs = $('#helpBombs');
        runHelpCalc(S.help.cells, Math.max(1, Math.min(Number(bombs ? bombs.value : S.help.bombs) || 1, S.help.cells - 1)));
        break;
      case 'saveName':
        saveName();
        break;
      case 'resetDemo':
        resetDemo();
        break;
      case 'openAi':
        openAi();
        break;
      case 'checkAiHealth':
        checkAiHealth(true);
        break;
      case 'analyzeRound':
        analyzeRound(el.getAttribute('data-round'));
        break;
      case 'askAboutRound':
        var roundId = el.getAttribute('data-round');
        U.closeModal();
        openAi(t('ai.q4') + (roundId ? ' (' + roundId + ')' : ''));
        break;
      case 'copyId':
        U.copy(el.getAttribute('data-copy'));
        break;
      default:
        break;
    }
    void event;
  }

  function setGrid(cells) {
    if (isRoundActive()) return;
    S.game.cells = cells;
    S.game.bombs = Math.max(1, Math.min(S.game.bombs, cells - 1));
    render('game');
  }

  function setStake(kind) {
    if (isRoundActive()) return;
    var balance = S.state.wallet.balance;
    var value;
    if (kind === 'half') value = Math.floor(S.game.stake / 2);
    else if (kind === 'double') value = S.game.stake * 2;
    else if (kind === 'max') value = balance;
    else value = Number(kind);
    value = Math.max(S.state.config.minStake, Math.min(Math.trunc(value), Math.max(S.state.config.minStake, balance)));
    S.game.stake = value;
    var input = $('#stakeInput');
    if (input) input.value = value;
  }

  function setLang(lang) {
    if (I18N.languages.indexOf(lang) < 0) return;
    S.lang = lang;
    I18N.setLang(lang);
    savePrefs();
    var select = $('#langSelect');
    if (select) select.value = lang;
    I18N.applyStatic(document);
    render(S.route);
    renderAi();
    U.toast({ kind: 'info', title: t('toast.langChanged'), duration: 1600 });
  }

  function setTheme(theme) {
    S.theme = theme === 'mint' ? 'mint' : 'light';
    document.documentElement.setAttribute('data-theme', S.theme);
    savePrefs();
    render('settings');
    U.toast({ kind: 'info', title: t('toast.themeChanged'), duration: 1600 });
  }

  function setSound(enabled) {
    S.sound = !!enabled;
    U.sound.setEnabled(S.sound);
    savePrefs();
    var toggle = $('#soundToggle');
    if (toggle) toggle.setAttribute('aria-pressed', String(S.sound));
    var settingsSwitch = $('#soundSwitch');
    if (settingsSwitch) settingsSwitch.checked = S.sound;
    U.toast({ kind: 'info', title: S.sound ? t('toast.soundOn') : t('toast.soundOff'), duration: 1500 });
    if (S.sound) U.sound.play('click');
  }

  function saveName() {
    var input = $('#nameInput');
    var name = input ? input.value.trim() : '';
    if (name.length < 2 || name.length > 24) {
      U.toast({ kind: 'warn', title: t('err.NAME_INVALID') });
      return;
    }
    api.post('/api/player/name', { name: name }).then(function () {
      return fetchState();
    }).then(function () {
      U.toast({ kind: 'success', title: t('toast.nameSaved') });
      render('settings');
    }).catch(toastError);
  }

  function resetDemo() {
    U.confirm({
      title: t('set.resetConfirmTitle'),
      text: t('set.resetConfirmText'),
      confirmText: t('set.resetBtn'),
      cancelText: t('common.cancel'),
      danger: true,
    }).then(function (ok) {
      if (!ok) return;
      api.post('/api/demo/reset', { confirm: true }).then(function (res) {
        setState(res.state);
        S.game.round = null;
        S.game.commentary = '';
        U.toast({ kind: 'success', title: t('toast.reset') });
        navigate('dashboard');
        render('dashboard');
      }).catch(toastError);
    });
  }

  function buildMobileMenu() {
    var menu = $('#mobileMenu');
    if (!menu) return;
    menu.innerHTML = ROUTES.filter(function (r) { return r !== 'welcome'; }).map(function (r) {
      return '<a href="#/' + r + '" data-route="' + r + '">' + U.escape(t('nav.' + (r === 'game' ? 'play' : r))) + '</a>';
    }).join('');
  }

  /* ------------------------------------------------------------ ai health UI */

  function checkAiHealth(force) {
    S.aiHealth = { loading: true, reachable: false, availableModels: [] };
    if (S.state && S.route === 'settings') render('settings');
    api.get('/api/ai/health' + (force ? '?force=1' : '')).then(function (res) {
      S.aiHealth = Object.assign({ loading: false }, res.ai || { reachable: false, reason: 'bad_response' });
      if (S.state && S.state.app) {
        S.state.app.ai = Object.assign({}, S.state.app.ai, {
          enabled: !!res.ai.configured,
          mode: res.ai.mode,
          model: res.ai.model,
          modelIsAuto: res.ai.modelSource !== 'configured',
          reason: res.ai.reason,
        });
      }
      if (S.route === 'settings') render('settings');
      U.toast({
        kind: res.ai.reachable ? 'success' : 'warn',
        title: res.ai.reachable ? t('set.aiReachable') : t('set.aiUnreachable'),
        text: res.ai.reachable ? res.ai.model : (res.ai.hint || res.ai.reason),
      });
    }).catch(function (err) {
      S.aiHealth = { loading: false, reachable: false, reason: err.code, availableModels: [] };
      if (S.route === 'settings') render('settings');
      toastError(err);
    });
  }

  /** Warn once when the AI provider is not answering (the game keeps working). */
  function noteAiUnavailable() {
    if (S.ai.noticeShown) return;
    S.ai.noticeShown = true;
    U.toast({ kind: 'warn', title: t('ai.unavailableTitle'), text: t('ai.unavailableText'), duration: 6000 });
  }

  /* -------------------------------------------------------------------- boot */

  /**
   * Diagnose why the backend cannot be reached BEFORE calling fetch, so the user
   * gets an actionable screen instead of "Server bilan aloqa yo'q".
   * The most common cause by far: the HTML file was opened directly (file://).
   */
  function diagnoseConnection() {
    var proto = location.protocol;
    var isFile = proto === 'file:' || proto === 'about:' || (location.origin === 'null' && proto !== 'http:' && proto !== 'https:');
    if (isFile) {
      return {
        isFile: true,
        url: 'http://localhost:4321',
        apiBase: API_BASE || '(same origin)',
        detail: 'protocol=' + proto + '  origin=' + location.origin + '  href=' + location.href,
      };
    }
    return null;
  }

  function showSetupError(info) {
    S.setup = Object.assign(
      {
        isFile: false,
        url: location.origin && location.origin !== 'null' ? location.origin : 'http://localhost:4321',
        apiBase: API_BASE || '(same origin)',
        detail: '',
      },
      info || {},
    );
    var app = $('#app');
    if (app) app.hidden = false;
    var menu = $('#mobileMenu');
    if (menu && !menu.childElementCount) buildMobileMenu();
    hideLoader();
    render(S.route);
  }

  function hideLoader() {
    var loader = $('#loader');
    if (!loader) return;
    loader.classList.add('is-hidden');
    setTimeout(function () { loader.hidden = true; }, 460);
  }

  function boot() {
    loadPrefs();
    I18N.setLang(S.lang);
    document.documentElement.setAttribute('data-theme', S.theme);
    U.sound.setEnabled(S.sound);
    var select = $('#langSelect');
    if (select) select.value = S.lang;
    var toggle = $('#soundToggle');
    if (toggle) toggle.setAttribute('aria-pressed', String(S.sound));
    I18N.applyStatic(document);

    bindEvents();

    var connectionProblem = diagnoseConnection();
    if (connectionProblem) {
      // file:// (or another non-HTTP origin): fail fast with clear instructions.
      showSetupError(connectionProblem);
      return;
    }

    api.post('/api/bootstrap').then(function (res) {
      setState(res.state);
      S.ready = true;
      buildMobileMenu();
      $('#app').hidden = false;
      var first = !localStorage.getItem(PREFS_KEY + '.seen');
      var route = routeFromHash();
      if (first && route === 'dashboard' && res.state.stats.totalRounds === 0) route = 'welcome';
      try { localStorage.setItem(PREFS_KEY + '.seen', '1'); } catch (e) { /* ignore */ }
      if (location.hash.replace(/^#\/?/, '') !== route) {
        history.replaceState(null, '', '#/' + route);
      }
      S.route = route;
      if (route === 'help') runHelpCalc(S.help.cells, S.help.bombs);
      else render(route);
      hideLoader();
      if (res.state.activeRound) {
        U.toast({ kind: 'info', title: t('toast.resumed'), text: t('game.statusActive') });
      }
      setInterval(tickCountdowns, POLL_MS);
      tickCountdowns();
    }).catch(function (err) {
      var hint = $('#loaderHint');
      if (hint) hint.textContent = t('toast.offline');
      showSetupError({
        isFile: false,
        detail: 'POST /api/bootstrap -> ' + err.code + ' (HTTP ' + (err.status || '?') + ')',
      });
      U.toast({ kind: 'error', title: t('setup.backendTitle'), text: errText(err) });
    });
  }

  document.addEventListener('click', function (event) {
    var el = event.target.closest('[data-action="reload"]');
    if (el) location.reload();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.PDP_APP = { S: S, api: api, rerender: rerender, navigate: navigate };
})();
