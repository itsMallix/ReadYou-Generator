/* ==========================================================================
   README You — Material You color engine
   A lightweight take on Material Color Utilities / matugen:
   seed color -> tonal palettes (CIE LCh, tone == L*) -> M3 color roles.
   ========================================================================== */
(function (global) {
  'use strict';

  const Xn = 0.95047, Yn = 1.0, Zn = 1.08883;
  const EPS = 216 / 24389, KAP = 24389 / 27;

  const toLinear = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const toGamma = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const normHue = h => ((h % 360) + 360) % 360;

  function hexToRgb(hex) {
    let h = String(hex || '').replace('#', '').trim();
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(h)) h = '6750a4';
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(rgb) {
    return '#' + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  }

  function rgbToLab([r, g, b]) {
    const R = toLinear(r / 255), G = toLinear(g / 255), B = toLinear(b / 255);
    const X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / Xn;
    const Y = (0.2126729 * R + 0.7151522 * G + 0.0721750 * B) / Yn;
    const Z = (0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / Zn;
    const f = t => (t > EPS ? Math.cbrt(t) : (KAP * t + 16) / 116);
    const fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  function labToLinearRgb(L, a, b) {
    const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
    const inv = t => { const t3 = t * t * t; return t3 > EPS ? t3 : (116 * t - 16) / KAP; };
    const X = Xn * inv(fx);
    const Y = Yn * (L > KAP * EPS ? fy * fy * fy : L / KAP);
    const Z = Zn * inv(fz);
    return [
      3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z,
      -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z,
      0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z,
    ];
  }

  function hexToLch(hex) {
    const [L, a, b] = rgbToLab(hexToRgb(hex));
    return [L, Math.hypot(a, b), normHue((Math.atan2(b, a) * 180) / Math.PI)];
  }

  /** LCh -> hex, reducing chroma (binary search) until the color fits sRGB. */
  function lchToHex(L, C, h) {
    if (L <= 0.05) return '#000000';
    if (L >= 99.95) return '#ffffff';
    const hr = (h * Math.PI) / 180;
    const test = c => {
      const v = labToLinearRgb(L, c * Math.cos(hr), c * Math.sin(hr));
      return v.every(x => x >= -1e-4 && x <= 1 + 1e-4) ? v : null;
    };
    let v = test(C);
    if (!v) {
      let lo = 0, hi = C;
      v = test(0);
      for (let i = 0; i < 18; i++) {
        const mid = (lo + hi) / 2;
        const t = test(mid);
        if (t) { lo = mid; v = t; } else hi = mid;
      }
    }
    return rgbToHex(v.map(x => toGamma(clamp(x, 0, 1)) * 255));
  }

  const palette = (h, c) => tone => lchToHex(tone, c, normHue(h));

  /* Scheme variants, loosely modelled after M3 / matugen scheme types. */
  const VARIANTS = {
    tonalSpot: (h, c) => ({ p: [h, 48], s: [h, 18], t: [h + 60, 30], n: [h, 5], nv: [h, 9] }),
    vibrant: (h, c) => ({ p: [h, Math.max(c, 78)], s: [h + 18, 32], t: [h + 50, 42], n: [h, 11], nv: [h, 15] }),
    expressive: (h, c) => ({ p: [h + 240, 54], s: [h + 15, 30], t: [h + 105, 44], n: [h + 15, 10], nv: [h + 15, 14] }),
    fidelity: (h, c) => ({ p: [h, Math.max(c, 36)], s: [h, Math.max(c / 3, 16)], t: [h + 45, Math.max(c / 2, 24)], n: [h, clamp(c / 10, 3, 9)], nv: [h, clamp(c / 6, 6, 14)] }),
    monochrome: (h) => ({ p: [h, 0], s: [h, 0], t: [h, 0], n: [h, 0], nv: [h, 0] }),
  };

  /* role: [palette, lightTone, darkTone] */
  const ROLES = {
    primary: ['p', 40, 80], onPrimary: ['p', 100, 20], primaryContainer: ['p', 90, 30], onPrimaryContainer: ['p', 10, 90],
    secondary: ['s', 40, 80], onSecondary: ['s', 100, 20], secondaryContainer: ['s', 90, 30], onSecondaryContainer: ['s', 10, 90],
    tertiary: ['t', 40, 80], onTertiary: ['t', 100, 20], tertiaryContainer: ['t', 90, 30], onTertiaryContainer: ['t', 10, 90],
    error: ['e', 40, 80], onError: ['e', 100, 20], errorContainer: ['e', 90, 30], onErrorContainer: ['e', 10, 90],
    surface: ['n', 98, 6], surfaceDim: ['n', 87, 6], surfaceBright: ['n', 98, 24],
    surfaceContainerLowest: ['n', 100, 4], surfaceContainerLow: ['n', 96, 10], surfaceContainer: ['n', 94, 12],
    surfaceContainerHigh: ['n', 92, 17], surfaceContainerHighest: ['n', 90, 22],
    onSurface: ['n', 10, 90], onSurfaceVariant: ['nv', 30, 80], outline: ['nv', 50, 60], outlineVariant: ['nv', 80, 30],
    inverseSurface: ['n', 20, 90], inverseOnSurface: ['n', 95, 20], inversePrimary: ['p', 80, 40],
    shadow: ['n', 0, 0], scrim: ['n', 0, 0],
  };

  function scheme(seedHex, variant = 'tonalSpot', dark = true) {
    const [, c, h] = hexToLch(seedHex);
    const v = (VARIANTS[variant] || VARIANTS.tonalSpot)(h, c);
    const pals = {
      p: palette(...v.p), s: palette(...v.s), t: palette(...v.t),
      n: palette(...v.n), nv: palette(...v.nv), e: palette(32, 72),
    };
    const out = {};
    for (const [role, [pal, lt, dt]] of Object.entries(ROLES)) out[role] = pals[pal](dark ? dt : lt);
    return out;
  }

  /** Pick a seed color from an <img> (must be CORS-clean). Returns hex or null. */
  function seedFromImage(img) {
    const S = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = S;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, S, S);
    const data = ctx.getImageData(0, 0, S, S).data; // throws if tainted

    const BINS = 36;
    const bins = Array.from({ length: BINS }, () => ({ w: 0, a: 0, b: 0, c: 0 }));
    let total = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const [L, a, b] = rgbToLab([data[i], data[i + 1], data[i + 2]]);
      const C = Math.hypot(a, b);
      if (C < 12 || L < 15 || L > 94) continue;
      const hue = normHue((Math.atan2(b, a) * 180) / Math.PI);
      const bin = bins[Math.floor(hue / (360 / BINS)) % BINS];
      const w = C * C; // favour colourful pixels
      bin.w += w; bin.a += a * w; bin.b += b * w; bin.c += C * w;
      total += w;
    }
    if (total < S * S * 60) return null; // basically greyscale

    let best = 0, bestScore = -1;
    for (let i = 0; i < BINS; i++) {
      const score = bins[(i + BINS - 1) % BINS].w * 0.5 + bins[i].w + bins[(i + 1) % BINS].w * 0.5;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    const bin = bins[best];
    const hue = normHue((Math.atan2(bin.b, bin.a) * 180) / Math.PI);
    const chroma = bin.c / bin.w;
    return lchToHex(52, Math.max(chroma, 36), hue);
  }

  /** Return '#111114' or '#ffffff' with stronger contrast against a hex color. */
  function contrastOn(hex) {
    const [r, g, b] = hexToRgb(hex).map(v => toLinear(v / 255));
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.34 ? '#111114' : '#ffffff';
  }

  /** Rich tinted palette tuned for Pixel / M3 Expressive SVG widgets.
      surface: 'caelestia' (seamless matte) | 'tinted' (rich Pixel) | 'duo' (2-tone high contrast) */
  function widgetPalette(seedHex, variant = 'expressive', dark = true, surface = 'caelestia') {
    const base = scheme(seedHex, variant, dark);
    const [, c, h] = hexToLch(seedHex);
    const mono = variant === 'monochrome';
    const v = (VARIANTS[variant] || VARIANTS.expressive)(h, c);
    const cardHue = mono ? 0 : (variant === 'expressive' ? normHue(h) : normHue(v.n[0]));
    const isVib = variant === 'vibrant' || variant === 'expressive';
    const isCael = surface === 'caelestia';
    const isDuo = surface === 'duo';

    const tintC = mono ? 0 : isDuo ? clamp(c * 0.28, 8, 18)
      : isCael ? (isVib ? 6 : 4)
      : variant === 'vibrant' ? 14 : variant === 'expressive' ? 12 : variant === 'fidelity' ? clamp(c * 0.28, 7, 14) : 10;
    const surf = palette(cardHue, tintC);
    const surfWarm = palette(cardHue + 8, mono ? 0 : tintC + 2);

    if (isDuo) {
      // High-contrast 2-tone Nothing / monochrome-warm look (seed drives subtle warmth)
      const warm = palette(cardHue, mono ? 0 : clamp(c * 0.35, 10, 22));
      const acc = palette(cardHue, mono ? 0 : clamp(c * 0.52, 18, 30));
      if (dark) {
        return {
          ...base, dark: true, surface,
          frame: warm(92), frameInk: warm(10),
          card: warm(10), cardAlt: warm(17), cardTint: warm(22), well: warm(26),
          ink: warm(95), muted: warm(72), line: warm(30),
          a1: acc(70), onA1: warm(10),
          a2: warm(84), onA2: warm(10),
          a3: acc(58), onA3: warm(96),
          a4: warm(78), onA4: warm(10),
          a5: acc(74), onA5: warm(10),
          c1: warm(22), onC1: warm(94),
          c2: warm(26), onC2: warm(92),
          c3: acc(30), onC3: warm(95),
          c4: warm(20), onC4: warm(94),
        };
      }
      return {
        ...base, dark: false, surface,
        frame: warm(12), frameInk: warm(95),
        card: warm(94), cardAlt: warm(86), cardTint: warm(82), well: warm(78),
        ink: warm(10), muted: warm(34), line: warm(72),
        a1: warm(12), onA1: warm(95),
        a2: acc(62), onA2: warm(10),
        a3: warm(24), onA3: warm(95),
        a4: acc(52), onA4: warm(96),
        a5: acc(68), onA5: warm(10),
        c1: warm(84), onC1: warm(10),
        c2: acc(76), onC2: warm(10),
        c3: warm(80), onC3: warm(10),
        c4: acc(82), onC4: warm(10),
      };
    }

    const p = palette(v.p[0], mono ? 0 : clamp(v.p[1], isVib ? 34 : 24, isVib ? 46 : 34));
    const s = palette(v.s[0], mono ? 0 : clamp(v.s[1], 18, isVib ? 30 : 24));
    const t = palette(v.t[0], mono ? 0 : clamp(v.t[1], isVib ? 30 : 24, isVib ? 42 : 34));
    const pop = palette(h + 150, mono ? 0 : isVib ? 48 : 38);
    const softPop = palette(h + 68, mono ? 0 : isVib ? 30 : 24);

    if (dark) {
      return {
        ...base,
        dark: true, surface,
        frame: isCael ? surf(6) : surfWarm(40),
        frameInk: surf(94),
        card: isCael ? surf(12) : surf(15),
        cardAlt: isCael ? surf(17) : surf(20),
        cardTint: isCael ? surf(21) : surfWarm(24),
        well: isCael ? surf(7) : surf(9),
        ink: surf(94),
        muted: surf(68),
        line: isCael ? surf(24) : surf(32),
        a1: p(83), onA1: p(16),
        a2: s(79), onA2: s(16),
        a3: t(80), onA3: t(16),
        a4: pop(73), onA4: pop(15),
        a5: softPop(80), onA5: softPop(16),
        c1: p(25), onC1: p(92),
        c2: s(25), onC2: s(92),
        c3: t(25), onC3: t(92),
        c4: pop(25), onC4: pop(92),
      };
    }
    const popSoft = palette(h + 150, mono ? 0 : 20);
    return {
      ...base,
      dark: false, surface,
      frame: isCael ? surf(90) : surfWarm(80),
      frameInk: surf(14),
      card: isCael ? surf(97) : surf(94),
      cardAlt: isCael ? surf(93) : surf(89),
      cardTint: isCael ? surf(89) : surfWarm(86),
      well: isCael ? surf(87) : surf(83),
      ink: surf(14),
      muted: surf(38),
      line: isCael ? surf(82) : surf(76),
      a1: p(42), onA1: p(99),
      a2: s(44), onA2: s(99),
      a3: t(44), onA3: s(99),
      a4: pop(44), onA4: pop(99),
      a5: softPop(46), onA5: softPop(99),
      c1: p(88), onC1: p(18),
      c2: s(88), onC2: s(18),
      c3: t(88), onC3: t(18),
      c4: popSoft(88), onC4: popSoft(20),
    };
  }

  /** Small conic swatch (primary / secondary / tertiary) like Android's style picker. */
  function swatchGradient(seed, variant, dark) {
    const s = scheme(seed, variant, dark);
    return `conic-gradient(from -90deg, ${s.primary} 0 180deg, ${s.tertiary} 180deg 270deg, ${s.secondary} 270deg)`;
  }

  const api = { scheme, widgetPalette, contrastOn, seedFromImage, swatchGradient, hexToLch, lchToHex, ROLES, VARIANTS };
  global.M3 = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
