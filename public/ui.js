/* ==========================================================================
   PDP BOOM — UI toolkit: icons, formatting, toasts, modals, sound, effects.
   Plain browser JavaScript, no dependencies.
   ========================================================================== */
(function () {
  'use strict';

  var T = function () {
    return window.PDP_I18N;
  };

  /* ------------------------------------------------------------------ icons */

  var ICONS = {
    coin: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 9.4h6M9 12.2h6M12.8 8.2v7.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    wallet: '<rect x="3.2" y="6" width="17.6" height="13" rx="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.2 10.4h11.2a2.6 2.6 0 0 1 0 5.2H3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="16.6" cy="13" r="1.15" fill="currentColor"/>',
    bomb: '<circle cx="10.6" cy="14" r="6.2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M15.4 8.8l2.1-2.1M17.6 5.4l1.4 1.4M13.4 4.6h.02M20 9.6h.02" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    gem: '<path d="M12 3.6l6.4 5-2.4 8.2H8L5.6 8.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M5.6 8.6h12.8M12 3.6l-2.2 5 2.2 8.2 2.2-8.2z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>',
    spark: '<path d="M12 3.4l1.7 5.1 5.1 1.7-5.1 1.7L12 17l-1.7-5.1L5.2 10.2l5.1-1.7z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    shield: '<path d="M12 3.4l6.6 2.5v5.4c0 4-2.7 7.3-6.6 8.9-3.9-1.6-6.6-4.9-6.6-8.9V5.9z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.8 11.9l2.2 2.2 4.2-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    flame: '<path d="M12 3.6c3.2 3.3 5.6 5.6 5.6 9a5.6 5.6 0 0 1-11.2 0c0-1.9.8-3.4 2-4.7.4 1.4 1.2 2.2 2.2 2.5-.6-2.4.2-4.9 1.4-6.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    calendar: '<rect x="3.6" y="5.2" width="16.8" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.6 10h16.8M8.4 3.6v3.2M15.6 3.6v3.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="12" cy="15" r="1.4" fill="currentColor"/>',
    exit: '<path d="M14.4 4.6H6.8A2.2 2.2 0 0 0 4.6 6.8v10.4a2.2 2.2 0 0 0 2.2 2.2h7.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M11 12h8.4M16.4 8.6L19.8 12l-3.4 3.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    brain: '<path d="M12 5.2a3.4 3.4 0 0 0-6.4 1.6c-1.3.6-2 1.9-2 3.3 0 1 .4 1.9 1.1 2.6-.5 1.5.2 3.2 1.7 3.9 1 .5 2.1.4 3-.1a3.2 3.2 0 0 0 2.6 1.3V5.2z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 5.2a3.4 3.4 0 0 1 6.4 1.6c1.3.6 2 1.9 2 3.3 0 1-.4 1.9-1.1 2.6.5 1.5-.2 3.2-1.7 3.9-1 .5-2.1.4-3-.1a3.2 3.2 0 0 1-2.6 1.3V5.2z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    chain: '<path d="M9.6 14.4l4.8-4.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M8.2 11.2l-1.4 1.4a3.6 3.6 0 0 0 5.1 5.1l1.4-1.4M15.8 12.8l1.4-1.4a3.6 3.6 0 0 0-5.1-5.1l-1.4 1.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    star: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    trophy: '<path d="M7.6 4.6h8.8v3.6a4.4 4.4 0 0 1-8.8 0z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M7.6 6.2H5.4a2 2 0 0 0 2 2M16.4 6.2h2.2a2 2 0 0 1-2 2M12 12.6v3.2M8.8 19.4h6.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    medal: '<circle cx="12" cy="14.4" r="4.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8.6 9.6L6.4 3.8h11.2l-2.2 5.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 12.6l.7 1.4 1.5.2-1.1 1 .3 1.5-1.4-.8-1.4.8.3-1.5-1.1-1 1.5-.2z" fill="currentColor"/>',
    coins: '<ellipse cx="9.4" cy="7.6" rx="5.4" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4 7.6v3.2c0 1.4 2.4 2.6 5.4 2.6" fill="none" stroke="currentColor" stroke-width="1.6"/><ellipse cx="14.6" cy="15.4" rx="5.4" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9.2 15.4v3.2c0 1.4 2.4 2.6 5.4 2.6s5.4-1.2 5.4-2.6v-3.2" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    crown: '<path d="M4.2 8.4l3.6 3 4.2-5 4.2 5 3.6-3-1.4 9.4H5.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    check: '<path d="M5.4 12.6l4.2 4.2 9-9.6" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
    alert: '<path d="M12 4.6l8.4 14.8H3.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 9.6v4.2M12 16.4h.02" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    info: '<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 11v5.4M12 7.8h.02" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    lock: '<rect x="5.4" y="10.4" width="13.2" height="9.4" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8.6 10.4V8.2a3.4 3.4 0 0 1 6.8 0v2.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    chart: '<path d="M4.6 19.4h14.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><rect x="6.4" y="11.6" width="3.2" height="6" rx="1.1" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="11.2" y="7.6" width="3.2" height="10" rx="1.1" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="16" y="13.6" width="3.2" height="4" rx="1.1" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    users: '<circle cx="9.4" cy="9" r="3.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.8 19.2c0-3 2.5-5 5.6-5s5.6 2 5.6 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M15.6 6.4a3 3 0 0 1 0 5.6M17 14.6c1.9.5 3.2 2.1 3.2 4.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    clock: '<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.6V12l3 1.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    list: '<path d="M8.4 7h11M8.4 12h11M8.4 17h11M4.6 7h.02M4.6 12h.02M4.6 17h.02" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    history: '<path d="M12 6.4v5.2l3.4 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4.8 12a7.2 7.2 0 1 0 2.3-5.3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M4.2 4.6v3.6h3.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    play: '<path d="M9 7.4l8 4.6-8 4.6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    gear: '<circle cx="12" cy="12" r="3.1" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 3.8v2.2M12 18v2.2M4.6 12h2.2M17.2 12h2.2M6.9 6.9l1.6 1.6M15.5 15.5l1.6 1.6M17.1 6.9l-1.6 1.6M8.5 15.5l-1.6 1.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    help: '<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M9.8 9.6a2.3 2.3 0 1 1 3.2 2.1c-.6.3-1 .9-1 1.6v.4M12 16.4h.02" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    arrow: '<path d="M5 12h14M13.4 6.6L19 12l-5.6 5.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    refresh: '<path d="M19.2 12a7.2 7.2 0 1 1-2.4-5.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M19.6 4.6v3.8h-3.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    trash: '<path d="M5.6 7.4h12.8M9.4 7.4V5.6h5.2v1.8M7.4 7.4l.9 11.2a1.8 1.8 0 0 0 1.8 1.6h3.8a1.8 1.8 0 0 0 1.8-1.6l.9-11.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    plus: '<path d="M12 5.6v12.8M5.6 12h12.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    target: '<circle cx="12" cy="12" r="7.8" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
    sparkle: '<path d="M12 4l1.4 4.6L18 10l-4.6 1.4L12 16l-1.4-4.6L6 10l4.6-1.4z" fill="currentColor"/><path d="M18.4 15.4l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" fill="currentColor"/>',
    shieldCheck: '<path d="M12 3.4l6.6 2.5v5.4c0 4-2.7 7.3-6.6 8.9-3.9-1.6-6.6-4.9-6.6-8.9V5.9z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.8 11.9l2.2 2.2 4.2-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    key: '<circle cx="8.6" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 12h8M17 12v3.4M14.4 12v2.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    globe: '<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.8 12h16.4M12 3.6c2.4 2.6 2.4 14.2 0 16.8M12 3.6c-2.4 2.6-2.4 14.2 0 16.8" fill="none" stroke="currentColor" stroke-width="1.4"/>',
    moon: '<path d="M15.6 4.6a7.6 7.6 0 1 0 3.8 13.2A8.4 8.4 0 0 1 15.6 4.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    palette: '<path d="M12 3.8c4.6 0 8.2 3.3 8.2 7.4 0 2.6-2 4.4-4.5 4.4h-1.4c-.9 0-1.6.7-1.6 1.6 0 .4.2.8.4 1.1.2.3.3.6.3.9 0 .8-.6 1.4-1.4 1.4-4.6 0-8.2-3.7-8.2-8.4S7.4 3.8 12 3.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.4" cy="10" r="1.2" fill="currentColor"/><circle cx="12" cy="7.8" r="1.2" fill="currentColor"/><circle cx="15.6" cy="10" r="1.2" fill="currentColor"/>',
    volume: '<path d="M5 9.5h3l4-3.2v11.4L8 14.5H5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M15.4 9.2a4 4 0 0 1 0 5.6M17.8 6.8a7.4 7.4 0 0 1 0 10.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    shieldLock: '<rect x="5.4" y="10.4" width="13.2" height="9.4" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8.6 10.4V8.2a3.4 3.4 0 0 1 6.8 0v2.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    grid: '<rect x="4.4" y="4.4" width="6" height="6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="13.6" y="4.4" width="6" height="6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="4.4" y="13.6" width="6" height="6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="13.6" y="13.6" width="6" height="6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    copy: '<rect x="8.4" y="8.4" width="11.2" height="11.2" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M15.6 8.4V7a2.4 2.4 0 0 0-2.4-2.4H6.8A2.4 2.4 0 0 0 4.4 7v6.4A2.4 2.4 0 0 0 6.8 15.8h1.6" fill="none" stroke="currentColor" stroke-width="1.7"/>',
    close: '<path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    empty: '<rect x="4" y="7" width="16" height="12.4" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4 12.6h4.2l1.2 2h5.2l1.2-2H20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.6 4.6h6.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  };

  function icon(name, cls) {
    var body = ICONS[name] || ICONS.info;
    return (
      '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      body +
      '</svg>'
    );
  }

  /* -------------------------------------------------------------- formatting */

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function groupDigits(n) {
    var s = String(Math.abs(Math.trunc(Number(n) || 0)));
    var out = '';
    for (var i = 0; i < s.length; i += 1) {
      if (i > 0 && (s.length - i) % 3 === 0) out += '\u2009';
      out += s[i];
    }
    return (Number(n) < 0 ? '−' : '') + out;
  }

  function coins(n, withUnit) {
    var text = groupDigits(n);
    return withUnit ? text + ' ' + T().t('common.coins') : text;
  }

  function signed(n, withUnit) {
    var v = Number(n) || 0;
    return (v > 0 ? '+' : v < 0 ? '−' : '') + groupDigits(Math.abs(v)) + (withUnit ? ' ' + T().t('common.coins') : '');
  }

  function pct(value, digits) {
    var v = Number(value) || 0;
    return v.toFixed(digits === undefined ? 2 : digits) + '%';
  }

  var dateCache = {};
  function dtf(locale, opts) {
    var key = locale + JSON.stringify(opts);
    if (!dateCache[key]) {
      try {
        dateCache[key] = new Intl.DateTimeFormat(locale, opts);
      } catch (e) {
        dateCache[key] = new Intl.DateTimeFormat('en-GB', opts);
      }
    }
    return dateCache[key];
  }

  var TZ = 'Asia/Tashkent';

  function dateTime(ms) {
    if (!ms) return '—';
    var loc = T().getLang() === 'ru' ? 'ru-RU' : 'uz-UZ';
    try {
      return dtf(loc, { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));
    } catch (e) {
      return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function dateOnly(ms) {
    if (!ms) return '—';
    var loc = T().getLang() === 'ru' ? 'ru-RU' : 'uz-UZ';
    try {
      return dtf(loc, { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
    } catch (e) {
      return new Date(ms).toISOString().slice(0, 10);
    }
  }

  function clock(ms) {
    if (!ms) return '—';
    var loc = T().getLang() === 'ru' ? 'ru-RU' : 'uz-UZ';
    try {
      return dtf(loc, { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));
    } catch (e) {
      return new Date(ms).toISOString().slice(11, 16);
    }
  }

  function relative(ms) {
    var diff = Date.now() - ms;
    var mins = Math.round(diff / 60000);
    if (mins < 1) return T().getLang() === 'ru' ? 'только что' : 'hozir';
    if (mins < 60) return mins + (T().getLang() === 'ru' ? ' мин назад' : ' daqiqa oldin');
    var hours = Math.round(mins / 60);
    if (hours < 24) return hours + (T().getLang() === 'ru' ? ' ч назад' : ' soat oldin');
    return dateOnly(ms);
  }

  function countdown(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    return {
      days: Math.floor(total / 86400),
      hours: Math.floor((total % 86400) / 3600),
      minutes: Math.floor((total % 3600) / 60),
      seconds: total % 60,
      total: total,
    };
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  /* ------------------------------------------------------------------ sound */

  var sound = (function () {
    var ctx = null;
    var enabled = false;

    function ensure() {
      if (!enabled) return null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    function tone(freq, dur, type, gain, delay) {
      var c = ensure();
      if (!c) return;
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var amp = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.exponentialRampToValueAtTime(gain || 0.06, t0 + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(amp).connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    var presets = {
      click: function () { tone(520, 0.06, 'sine', 0.03); },
      safe: function () { tone(660, 0.1, 'sine', 0.06); tone(990, 0.16, 'sine', 0.05, 0.07); },
      bomb: function () { tone(150, 0.32, 'sawtooth', 0.09); tone(90, 0.42, 'triangle', 0.08, 0.04); },
      bonus: function () { tone(700, 0.09, 'sine', 0.06); tone(930, 0.11, 'sine', 0.06, 0.08); tone(1240, 0.2, 'sine', 0.05, 0.18); },
      achievement: function () { tone(880, 0.1, 'triangle', 0.06); tone(1180, 0.16, 'triangle', 0.055, 0.1); },
      cashout: function () { tone(560, 0.1, 'sine', 0.06); tone(840, 0.2, 'sine', 0.05, 0.09); },
    };

    return {
      setEnabled: function (value) {
        enabled = !!value;
        if (enabled) ensure();
      },
      isEnabled: function () { return enabled; },
      play: function (name) {
        if (!enabled) return;
        var fn = presets[name];
        if (fn) {
          try { fn(); } catch (e) { /* audio is optional */ }
        }
      },
    };
  })();

  /* ------------------------------------------------------------------ toasts */

  function toast(opts) {
    var options = typeof opts === 'string' ? { text: opts } : opts || {};
    var kind = options.kind || 'success';
    var map = { success: 'check', error: 'alert', warn: 'alert', info: 'info' };
    var host = document.getElementById('toasts');
    if (!host) return;
    // Keep the stack compact so it never covers the interface for long.
    while (host.children.length >= 3) host.removeChild(host.firstElementChild);
    var node = document.createElement('div');
    node.className = 'toast toast--' + kind;
    node.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    node.innerHTML =
      '<div class="toast__icon">' + icon(map[kind] || 'info') + '</div>' +
      '<div><div class="toast__title">' + escapeHtml(options.title || T().t('toast.error')) + '</div>' +
      (options.text ? '<div class="toast__text">' + escapeHtml(options.text) + '</div>' : '') +
      '</div>';
    host.appendChild(node);
    var life = options.duration || (kind === 'error' ? 5000 : 2800);
    var timer = setTimeout(remove, life);
    node.addEventListener('click', remove);
    function remove() {
      clearTimeout(timer);
      node.classList.add('toast--out');
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 260);
    }
    return node;
  }

  /* ------------------------------------------------------------------ modals */

  var modalStack = [];

  function closeModal(node) {
    var item = modalStack.pop();
    if (!item) return;
    if (item.node && item.node.parentNode) item.node.parentNode.removeChild(item.node);
    if (item.onClose) item.onClose();
    var scrim = document.getElementById('scrim');
    if (scrim) scrim.hidden = modalStack.length === 0;
    document.body.style.overflow = modalStack.length ? 'hidden' : '';
    if (item.resolve) item.resolve(false);
  }

  function modal(opts) {
    var options = opts || {};
    var root = document.getElementById('modalRoot');
    var scrim = document.getElementById('scrim');
    var node = document.createElement('div');
    node.className = 'modal' + (options.wide ? ' modal--wide' : '');
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    var actions = (options.actions || []).map(function (a, i) {
      return '<button class="btn ' + (a.className || (i === 0 ? 'btn--primary' : 'btn--ghost')) + '" data-modal-action="' + i + '"' +
        (a.disabled ? ' disabled' : '') + '>' + escapeHtml(a.label) + '</button>';
    }).join('');
    node.innerHTML =
      '<div class="modal__head"><h2>' + escapeHtml(options.title || '') + '</h2>' +
      '<button class="icon-btn" data-modal-close="1" aria-label="' + escapeHtml(T().t('common.close')) + '">' + icon('close') + '</button></div>' +
      '<div class="modal__body">' + (options.html || '') + '</div>' +
      (actions ? '<div class="modal__foot">' + actions + '</div>' : '');
    root.appendChild(node);
    scrim.hidden = false;
    document.body.style.overflow = 'hidden';

    var entry = { node: node };
    modalStack.push(entry);

    node.querySelectorAll('[data-modal-close]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeModal(node); });
    });
    node.querySelectorAll('[data-modal-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var action = (options.actions || [])[Number(btn.getAttribute('data-modal-action'))];
        if (!action) return;
        if (action.onClick) {
          var keep = action.onClick(node);
          if (keep === false) return;
        }
        if (action.keepOpen !== true) closeModal(node);
      });
    });
    if (options.onMount) options.onMount(node);
    var focusable = node.querySelector('input, select, textarea, button');
    if (focusable) focusable.focus();
    return node;
  }

  function confirm(opts) {
    var options = opts || {};
    return new Promise(function (resolve) {
      var node = modal({
        title: options.title,
        html: '<p>' + escapeHtml(options.text || '') + '</p>' + (options.html || ''),
        actions: [
          { label: options.confirmText || T().t('common.confirm'), className: options.danger ? 'btn--danger' : 'btn--primary', onClick: function () { resolve(true); } },
          { label: options.cancelText || T().t('common.cancel'), className: 'btn--ghost', onClick: function () { resolve(false); } },
        ],
      });
      modalStack[modalStack.length - 1].resolve = resolve;
      void node;
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modalStack.length) closeModal(modalStack[modalStack.length - 1].node);
  });

  /* --------------------------------------------------------------- utilities */

  function animateNumber(node, from, to, duration) {
    if (!node) return;
    var start = Number(from) || 0;
    var end = Number(to) || 0;
    if (start === end) {
      node.textContent = groupDigits(end);
      return;
    }
    var dur = duration || 520;
    var t0 = performance.now();
    node.classList.add('coin-pop');
    function step(now) {
      var p = Math.min(1, (now - t0) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      node.textContent = groupDigits(Math.round(start + (end - start) * eased));
      if (p < 1) requestAnimationFrame(step);
      else setTimeout(function () { node.classList.remove('coin-pop'); }, 260);
    }
    requestAnimationFrame(step);
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () {
        toast({ kind: 'info', title: T().t('toast.copied'), text: text });
      }).catch(function () {});
    }
    return Promise.resolve();
  }

  function setLive(message) {
    var region = document.getElementById('liveRegion');
    if (region) region.textContent = message;
  }

  function riskClass(level) {
    return { low: 'is-low', medium: 'is-medium', high: 'is-high', extreme: 'is-extreme' }[level] || 'is-low';
  }

  function emptyState(title, text, actionHtml) {
    return (
      '<div class="empty">' +
      '<div class="empty__art">' + icon('empty') + '</div>' +
      '<h3>' + escapeHtml(title) + '</h3>' +
      '<p>' + escapeHtml(text) + '</p>' +
      (actionHtml || '') +
      '</div>'
    );
  }

  function skeleton(lines) {
    var out = '';
    for (var i = 0; i < (lines || 3); i += 1) {
      out += '<div class="skeleton skeleton--text"' + (i === (lines || 3) - 1 ? ' style="width:62%"' : '') + '></div>';
    }
    return out;
  }

  window.PDP_UI = {
    icon: icon,
    icons: ICONS,
    escape: escapeHtml,
    groupDigits: groupDigits,
    coins: coins,
    signed: signed,
    pct: pct,
    dateTime: dateTime,
    dateOnly: dateOnly,
    clock: clock,
    relative: relative,
    countdown: countdown,
    pad2: pad2,
    toast: toast,
    modal: modal,
    closeModal: closeModal,
    confirm: confirm,
    animateNumber: animateNumber,
    sound: sound,
    copy: copy,
    setLive: setLive,
    riskClass: riskClass,
    emptyState: emptyState,
    skeleton: skeleton,
  };
})();
