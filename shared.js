/* ============================================================
   BCD Time Ring — shared.js
   Namespace global BCDRing : config, BCD, géométrie, boot.
   Aucun module ES (compat file://). Inclure via <script src>.
   ============================================================ */
(function (global) {
  'use strict';

  // ============================================================
  // CONFIG de base — chaque variante peut l'étendre avec son bloc
  // ============================================================
  const CONFIG = {
    baseRadiusRatio: 0.34,
    radialOffset: 14,
    arcThickness: 6,

    startAngleDeg: -90,
    clockwise: true,
    clusterGapFraction: 0.28,
    intraGapFraction: 0.18,
    ringRotationDegPerMin: 0,

    smoothing: 0.18,

    bgColor: '#07070a',
    fieldColors: {
      annee:   '#00E5FF',
      mois:    '#B14EFF',
      jour:    '#39FF14',
      heure:   '#FFE600',
      minute:  '#FF6B00',
      seconde: '#FF1F6B',
    },
    glow: true,
    glowBlur: 6,
    scanlines: true,
    scanlineOpacity: 0.06,

    dayUppercase: true,
    glitch: true,
  };

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const DAYS = {
    fr: ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'],
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  };

  const VARIANT_LIST = [
    { id: 'orrery',       label: 'ORRERY',    file: 'orrery.html' },
    { id: 'oscilloscope', label: 'SCOPE',     file: 'oscilloscope.html' },
    { id: 'ripple',       label: 'RIPPLE',    file: 'ripple.html' },
    { id: 'particles',    label: 'PARTICLES', file: 'particles.html' },
    { id: 'spiral',       label: 'SPIRAL',    file: 'spiral.html' },
    { id: 'radar',        label: 'RADAR',     file: 'radar.html' },
  ];

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ============================================================
  // BCD
  // ============================================================
  function pad(n, w) { return String(n).padStart(w, '0'); }

  function digitsFromDate(now) {
    return (
      pad(now.getFullYear(), 4) +
      pad(now.getMonth() + 1, 2) +
      pad(now.getDate(), 2) +
      pad(now.getHours(), 2) +
      pad(now.getMinutes(), 2) +
      pad(now.getSeconds(), 2)
    );
  }

  function bitsFromDigits(digits14) {
    const bits = new Array(56);
    for (let d = 0; d < 14; d++) {
      const n = digits14.charCodeAt(d) - 48;
      for (let b = 0; b < 4; b++) {
        bits[d * 4 + b] = (n >> (3 - b)) & 1;
      }
    }
    return bits;
  }

  function fieldOfDigit(d) {
    if (d < 4)  return 'annee';
    if (d < 6)  return 'mois';
    if (d < 8)  return 'jour';
    if (d < 10) return 'heure';
    if (d < 12) return 'minute';
    return 'seconde';
  }

  // ============================================================
  // Géométrie
  // ============================================================
  function point(thetaDeg, r, cx, cy) {
    const rad = thetaDeg * Math.PI / 180;
    return {
      x: cx + r * Math.sin(rad),
      y: cy - r * Math.cos(rad),
    };
  }

  function arcPath(t1, t2, r, cx, cy, clockwise) {
    const p1 = point(t1, r, cx, cy);
    const p2 = point(t2, r, cx, cy);
    const sweep = clockwise ? 1 : 0;
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 ${sweep} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  // Layout circulaire de base — 14 clusters de 4 arcs sur 360°
  function computeBaseLayout(vw, vh) {
    const cx = vw / 2;
    const cy = vh / 2;
    const baseR = CONFIG.baseRadiusRatio * Math.min(vw, vh);
    const sector = 360 / 14;
    const gapCluster = sector * CONFIG.clusterGapFraction;
    const usable = sector - gapCluster;
    const intraTotal = usable * CONFIG.intraGapFraction;
    const arcSpan = (usable - intraTotal) / 4;
    const intraGap = intraTotal / 3;
    const dir = CONFIG.clockwise ? +1 : -1;
    return { vw, vh, cx, cy, baseR, sector, gapCluster, usable, intraTotal, arcSpan, intraGap, dir };
  }

  // Angles d'un arc dans le layout de base
  function arcAnglesInBaseLayout(layout, digitIdx, bitInDigit) {
    const { sector, gapCluster, arcSpan, intraGap, dir } = layout;
    const offsetInSector = gapCluster / 2 + bitInDigit * (arcSpan + intraGap);
    const t1 = CONFIG.startAngleDeg + dir * (digitIdx * sector + offsetInSector);
    const t2 = t1 + dir * arcSpan;
    return { t1, t2 };
  }

  // Layout circulaire paramétré — nClusters arcs de 4 bits chacun sur 360°
  function computeFieldLayout(vw, vh, nClusters, r) {
    const cx = vw / 2;
    const cy = vh / 2;
    const sector = 360 / nClusters;
    const gapCluster = sector * CONFIG.clusterGapFraction;
    const usable = sector - gapCluster;
    const intraTotal = usable * CONFIG.intraGapFraction;
    const arcSpan = (usable - intraTotal) / 4;
    const intraGap = intraTotal / 3;
    const dir = CONFIG.clockwise ? +1 : -1;
    return { cx, cy, r, sector, gapCluster, arcSpan, intraGap, dir, nClusters };
  }

  function arcAnglesInFieldLayout(layout, clusterIdx, bitInDigit) {
    const { sector, gapCluster, arcSpan, intraGap, dir } = layout;
    const offsetInSector = gapCluster / 2 + bitInDigit * (arcSpan + intraGap);
    const t1 = CONFIG.startAngleDeg + dir * (clusterIdx * sector + offsetInSector);
    const t2 = t1 + dir * arcSpan;
    return { t1, t2 };
  }

  // ============================================================
  // Langue — état global + listeners
  // ============================================================
  let currentLang = (function () {
    try {
      const saved = localStorage.getItem('bcd-lang');
      if (saved === 'fr' || saved === 'en') return saved;
    } catch (_) {}
    return (navigator.language || 'fr').toLowerCase().startsWith('en') ? 'en' : 'fr';
  })();

  const langListeners = [];
  function onLangChange(fn) { langListeners.push(fn); }
  function applyLang(lang) {
    if (lang !== 'fr' && lang !== 'en') return;
    currentLang = lang;
    try { localStorage.setItem('bcd-lang', lang); } catch (_) {}
    document.documentElement.lang = lang;
    refreshLangToggleUI();
    langListeners.forEach((fn) => { try { fn(lang); } catch (e) { console.error(e); } });
  }

  // ============================================================
  // Injection DOM — toggle FR/EN, variant nav, scanlines, glow
  // ============================================================
  function setupLangToggle() {
    let bar = document.getElementById('lang-toggle');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'lang-toggle';
      bar.className = 'chip-bar';
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', 'Langue / Language');
      bar.innerHTML = `
        <button type="button" data-lang="fr" aria-pressed="false">FR</button>
        <button type="button" data-lang="en" aria-pressed="false">EN</button>
      `;
      document.body.appendChild(bar);
    }
    bar.querySelectorAll('button[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => applyLang(btn.dataset.lang));
    });
    refreshLangToggleUI();
  }

  function refreshLangToggleUI() {
    const bar = document.getElementById('lang-toggle');
    if (!bar) return;
    bar.querySelectorAll('button[data-lang]').forEach((btn) => {
      const isActive = btn.dataset.lang === currentLang;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
  }

  function setupVariantNav(variantId, opts) {
    opts = opts || {};
    const basePath = opts.basePath || ''; // '' depuis variants/, 'variants/' depuis hub
    let nav = document.getElementById('variant-nav');
    if (!nav) {
      nav = document.createElement('nav');
      nav.id = 'variant-nav';
      nav.className = 'chip-bar';
      nav.setAttribute('aria-label', 'Variantes / Variants');
      const back = document.createElement('a');
      back.href = opts.indexHref || '../index.html';
      back.className = 'back';
      back.textContent = '←';
      back.setAttribute('aria-label', 'Index');
      nav.appendChild(back);
      VARIANT_LIST.forEach((v, i) => {
        const a = document.createElement('a');
        a.href = basePath + v.file;
        a.dataset.variant = v.id;
        a.textContent = v.label;
        if (v.id === variantId) a.classList.add('active');
        nav.appendChild(a);
      });
      document.body.appendChild(nav);
    }
  }

  function setupScanlines() {
    if (!CONFIG.scanlines) return;
    let s = document.getElementById('scanlines');
    if (!s) {
      s = document.createElement('div');
      s.id = 'scanlines';
      document.body.appendChild(s);
    }
    s.style.background =
      `repeating-linear-gradient(to bottom,
        rgba(0,0,0,${CONFIG.scanlineOpacity}) 0px,
        rgba(0,0,0,${CONFIG.scanlineOpacity}) 1px,
        transparent 1px,
        transparent 3px)`;
  }

  function ensureGlowFilter(svg) {
    if (!svg) return;
    if (svg.querySelector('#glow')) return;
    let defs = svg.querySelector('defs');
    if (!defs) {
      defs = document.createElementNS(SVG_NS, 'defs');
      svg.insertBefore(defs, svg.firstChild);
    }
    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', 'glow');
    filter.setAttribute('x', '-50%');
    filter.setAttribute('y', '-50%');
    filter.setAttribute('width', '200%');
    filter.setAttribute('height', '200%');
    const blur = document.createElementNS(SVG_NS, 'feGaussianBlur');
    blur.setAttribute('stdDeviation', CONFIG.glowBlur);
    blur.setAttribute('result', 'blur');
    const merge = document.createElementNS(SVG_NS, 'feMerge');
    const m1 = document.createElementNS(SVG_NS, 'feMergeNode');
    m1.setAttribute('in', 'blur');
    const m2 = document.createElementNS(SVG_NS, 'feMergeNode');
    m2.setAttribute('in', 'SourceGraphic');
    merge.appendChild(m1);
    merge.appendChild(m2);
    filter.appendChild(blur);
    filter.appendChild(merge);
    defs.appendChild(filter);
  }

  // ============================================================
  // Texte central — utilisé par boot() et par les variantes hub
  // ============================================================
  function setupCenter() {
    if (document.getElementById('center')) return;
    const center = document.createElement('div');
    center.id = 'center';
    center.innerHTML = `
      <div id="day" data-text=""></div>
      <div id="date"></div>
    `;
    document.body.appendChild(center);
  }

  function makeCenterUpdater() {
    const dayEl = document.getElementById('day');
    const dateEl = document.getElementById('date');
    let lastDay = '';
    let lastDate = '';
    function setDay(text) {
      if (!dayEl) return;
      if (text === lastDay) return;
      dayEl.textContent = text;
      dayEl.setAttribute('data-text', text);
      lastDay = text;
    }
    function setDate(text) {
      if (!dateEl) return;
      if (text === lastDate) return;
      dateEl.textContent = text;
      lastDate = text;
    }
    function update(now, digits14) {
      let jour = DAYS[currentLang][now.getDay()];
      if (CONFIG.dayUppercase) jour = jour.toUpperCase();
      setDay(jour);
      setDate(`${digits14.slice(0, 4)}-${digits14.slice(4, 6)}-${digits14.slice(6, 8)}`);
    }
    function reset() { lastDay = ''; lastDate = ''; }
    return { update, reset };
  }

  // ============================================================
  // Wallpaper flags — query string ?bare=1&nodate=1&noscan=1&noglitch=1&noday=1
  // ============================================================
  function parseWallpaperFlags() {
    try {
      const p = new URLSearchParams(location.search);
      return {
        bare:     p.has('bare'),
        nodate:   p.has('nodate'),
        noday:    p.has('noday'),
        noscan:   p.has('noscan'),
        noglitch: p.has('noglitch'),
      };
    } catch (_) {
      return { bare: false, nodate: false, noday: false, noscan: false, noglitch: false };
    }
  }

  function applyWallpaperFlags(flags) {
    const cls = document.body.classList;
    if (flags.bare)     cls.add('bare');
    if (flags.noday)    cls.add('noday');
    if (flags.nodate)   cls.add('nodate');
    if (flags.noglitch) cls.add('noglitch');
    if (flags.noscan)   CONFIG.scanlines = false;
  }

  // ============================================================
  // Boot — orchestration commune des variantes
  // ============================================================
  function boot(opts) {
    if (reducedMotion) {
      CONFIG.smoothing = Math.max(CONFIG.smoothing, 0.5);
      CONFIG.ringRotationDegPerMin = 0;
    }

    const flags = parseWallpaperFlags();
    applyWallpaperFlags(flags);

    const svg = document.getElementById('ring');
    if (svg) ensureGlowFilter(svg);

    setupCenter();
    if (!flags.bare) {
      setupLangToggle();
      setupVariantNav(opts.variantId, { basePath: '' });
    }
    setupScanlines();

    const ctx = {
      svg,
      canvas: document.getElementById('field'),
      data: {},
      vw: 0, vh: 0, cx: 0, cy: 0, baseR: 0,
      layout: null,
      variantId: opts.variantId,
      reducedMotion,
    };

    function recompute() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      ctx.vw = vw; ctx.vh = vh;
      const L = computeBaseLayout(vw, vh);
      ctx.layout = L;
      ctx.cx = L.cx; ctx.cy = L.cy; ctx.baseR = L.baseR;
      if (ctx.svg) ctx.svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
      if (ctx.canvas) {
        const dpr = window.devicePixelRatio || 1;
        ctx.canvas.width = vw * dpr;
        ctx.canvas.height = vh * dpr;
        ctx.canvas.style.width = vw + 'px';
        ctx.canvas.style.height = vh + 'px';
        ctx.dpr = dpr;
      }
    }

    recompute();
    const centerUpdater = makeCenterUpdater();

    if (typeof opts.onInit === 'function') opts.onInit(ctx);

    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        recompute();
        if (typeof opts.onResize === 'function') opts.onResize(ctx);
        centerUpdater.reset();
      });
    });

    onLangChange(() => centerUpdater.reset());

    let prevPerf = performance.now();
    let loggedOnce = false;

    function frame(perfNow) {
      const dt = Math.min(0.05, (perfNow - prevPerf) / 1000);
      prevPerf = perfNow;
      const now = new Date();
      const digits = digitsFromDate(now);
      const bits = bitsFromDigits(digits);

      if (!loggedOnce) {
        console.log('[BCD Time Ring] variant =', opts.variantId);
        console.log('[BCD Time Ring] digits  =', digits);
        console.log('[BCD Time Ring] bits    =', bits.join(''));
        loggedOnce = true;
      }

      if (typeof opts.onTick === 'function') opts.onTick(ctx, dt, now, digits, bits);
      centerUpdater.update(now, digits);

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    return ctx;
  }

  // ============================================================
  // Expose
  // ============================================================
  global.BCDRing = {
    CONFIG,
    DAYS,
    VARIANT_LIST,
    SVG_NS,
    get reducedMotion() { return reducedMotion; },
    get currentLang() { return currentLang; },

    pad,
    digitsFromDate,
    bitsFromDigits,
    fieldOfDigit,
    point,
    arcPath,
    computeBaseLayout,
    arcAnglesInBaseLayout,
    computeFieldLayout,
    arcAnglesInFieldLayout,

    onLangChange,
    applyLang,

    setupLangToggle,
    setupVariantNav,
    setupScanlines,
    setupCenter,
    ensureGlowFilter,
    makeCenterUpdater,

    boot,
  };
})(window);
