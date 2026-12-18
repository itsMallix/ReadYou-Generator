/* ==========================================================================
   README You — Material 3 Expressive / Pixel SVG widget renderer
   Universal module: runs in browser (window.Widgets) and Node.js (Vercel API).
   Zero external dependencies; every icon & display numeral is pure SVG path
   so output renders crisply inside GitHub's <img> SVG sandbox.
   ========================================================================== */
(function (global) {
  'use strict';

  const M3 = (typeof module !== 'undefined' && module.exports) ? require('./color.js') : global.M3;
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : global.RY_DATA;
  const SKILL_LABEL = Object.fromEntries((DATA && DATA.SKILLS) || []);
  const SOCIAL_MAP = Object.fromEntries(((DATA && DATA.SOCIALS) || []).map(s => [s.key, s]));

  const FONT_UI = "ui-rounded,'SF Pro Rounded','Nunito','Rubik','Segoe UI',system-ui,-apple-system,sans-serif";
  const FONT_DISP = "'Gabarito',ui-rounded,'SF Pro Rounded','Rubik','Segoe UI',system-ui,sans-serif";
  const FONT_MONO = "'JetBrains Mono',ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace";

  const VARIANT_ALIAS = { ts: 'tonalSpot', vb: 'vibrant', ex: 'expressive', fd: 'fidelity', mo: 'monochrome' };
  const SHAPES = ['cookie', 'squircle', 'octagon', 'clover', 'arch', 'pill'];

  /* ---------------- utilities ---------------- */
  const esc = s => String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = n => {
    const v = Number(n) || 0;
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (v >= 1000) return (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k';
    return String(Math.round(v));
  };
  const normSeed = s => {
    const h = String(s || '').replace('#', '').trim();
    return /^[0-9a-f]{6}$/i.test(h) ? '#' + h.toLowerCase() : '#36b5c5';
  };
  const normVariant = v => {
    const k = VARIANT_ALIAS[v] || v;
    return M3.VARIANTS[k] ? k : 'tonalSpot';
  };
  function uid(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return 'ry' + (h >>> 0).toString(36);
  }
  function stripMd(s) {
    return String(s || '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/(^|[\s(])_([^_\s][^_]*)_(?=$|[\s).,!?:;])/g, '$1$2')
      .replace(/[`*~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function charWidth(ch) {
    if (' ilIjtfr1.,;:\'|!'.includes(ch)) return 0.34;
    if ('mwMW@#%&QOG'.includes(ch)) return 0.82;
    if (ch >= 'A' && ch <= 'Z') return 0.68;
    if (ch.codePointAt(0) > 0x2000) return 1.05; // emoji / CJK
    return 0.56;
  }
  function measure(text, size) {
    let w = 0;
    for (const ch of String(text || '')) w += charWidth(ch);
    return w * size;
  }
  function truncate(text, maxW, size) {
    const s = String(text || '').trim();
    if (measure(s, size) <= maxW) return s;
    const chars = [...s];
    let out = '', w = 0;
    const ell = measure('…', size);
    for (const ch of chars) {
      const cw = charWidth(ch) * size;
      if (w + cw + ell > maxW) break;
      out += ch; w += cw;
    }
    return out.trimEnd() + '…';
  }
  function wrapLines(text, maxW, size, maxLines) {
    const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const cand = cur ? cur + ' ' + word : word;
      if (measure(cand, size) <= maxW) {
        cur = cand;
      } else {
        if (cur) lines.push(cur);
        if (lines.length === maxLines - 1) {
          lines.push(truncate(words.slice(i).join(' '), maxW, size));
          return lines;
        }
        cur = measure(word, size) > maxW ? truncate(word, maxW, size) : word;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    return lines;
  }
  function safeAvatarUri(uri) {
    const s = String(uri || '').trim();
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s) ? s : '';
  }

  /* ---------------- M3 Expressive shape paths (centered at 0,0) ---------------- */
  function cookiePath(r, lobes = 10, amp = 0.085, steps = null, rot = 0) {
    const n = steps || (r < 12 ? 36 : r < 34 ? 60 : 88);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const rad = r * (1 - amp) + r * amp * Math.cos(lobes * (t - rot));
      pts.push(`${(rad * Math.cos(t)).toFixed(1)},${(rad * Math.sin(t)).toFixed(1)}`);
    }
    return `M${pts[0]}L${pts.slice(1).join('L')}Z`;
  }

  function roundedPolyPath(r, sides = 3, cornerR = 14, rot = -Math.PI / 2) {
    const verts = [];
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      verts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    let d = '';
    for (let i = 0; i < sides; i++) {
      const prev = verts[(i - 1 + sides) % sides];
      const curr = verts[i];
      const next = verts[(i + 1) % sides];
      const v1x = prev[0] - curr[0], v1y = prev[1] - curr[1];
      const v2x = next[0] - curr[0], v2y = next[1] - curr[1];
      const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
      const cr = Math.min(cornerR, l1 * 0.45, l2 * 0.45);
      const p1x = curr[0] + (v1x / l1) * cr, p1y = curr[1] + (v1y / l1) * cr;
      const p2x = curr[0] + (v2x / l2) * cr, p2y = curr[1] + (v2y / l2) * cr;
      d += (i === 0 ? `M${p1x.toFixed(1)},${p1y.toFixed(1)}` : `L${p1x.toFixed(1)},${p1y.toFixed(1)}`);
      d += `Q${curr[0].toFixed(1)},${curr[1].toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}`;
    }
    return d + 'Z';
  }

  function cloverPath(r) {
    return cookiePath(r, 4, 0.145, null, Math.PI / 4);
  }

  function archPath(w, h, rb = 10) {
    const x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2, rt = Math.min(w / 2, h - rb);
    return `M${x0 + rt},${y0}A${rt},${rt} 0 0 1 ${x1},${y0 + rt}L${x1},${y1 - rb}Q${x1},${y1} ${x1 - rb},${y1}L${x0 + rb},${y1}Q${x0},${y1} ${x0},${y1 - rb}L${x0},${y0 + rt}A${rt},${rt} 0 0 1 ${x0 + rt},${y0}Z`;
  }

  function sparklePath(r) {
    const q = r * 0.18;
    return `M0,${-r}C${q},${-q} ${q},${-q} ${r},0C${q},${q} ${q},${q} 0,${r}C${-q},${q} ${-q},${q} ${-r},0C${-q},${-q} ${-q},${-q} 0,${-r}Z`;
  }

  function shapeEl(shape, r, fill, extra = '') {
    switch (shape) {
      case 'cookie': return `<path d="${cookiePath(r, 9, 0.09)}" fill="${fill}" ${extra}/>`;
      case 'clover': return `<path d="${cloverPath(r)}" fill="${fill}" ${extra}/>`;
      case 'octagon': return `<path d="${roundedPolyPath(r, 8, r * 0.28, Math.PI / 8)}" fill="${fill}" ${extra}/>`;
      case 'triangle': return `<path d="${roundedPolyPath(r, 3, r * 0.42, -Math.PI / 2)}" fill="${fill}" ${extra}/>`;
      case 'diamond': return `<path d="${roundedPolyPath(r, 4, r * 0.34, 0)}" fill="${fill}" ${extra}/>`;
      case 'arch': return `<path d="${archPath(r * 1.8, r * 1.92, r * 0.34)}" fill="${fill}" ${extra}/>`;
      case 'circle': return `<circle r="${r}" fill="${fill}" ${extra}/>`;
      case 'pill': return `<rect x="${-r * 1.15}" y="${-r * 0.84}" width="${r * 2.3}" height="${r * 1.68}" rx="${r * 0.84}" fill="${fill}" ${extra}/>`;
      case 'squircle':
      default: return `<rect x="${-r * 0.92}" y="${-r * 0.92}" width="${r * 1.84}" height="${r * 1.84}" rx="${r * 0.56}" fill="${fill}" ${extra}/>`;
    }
  }

  /** Smooth sine-wave path from x=0 to x=width centered around y=0. */
  function wavyPath(width, amp = 3.5, waveLen = 22) {
    const half = waveLen / 2;
    const steps = Math.ceil(width / half) + 2;
    const k = half * 0.38;
    let d = `M0,0`;
    for (let i = 0; i < steps; i++) {
      const x0 = i * half, x1 = (i + 1) * half;
      const dir = i % 2 === 0 ? -1 : 1;
      d += `C${(x0 + k).toFixed(1)},${(dir * amp).toFixed(1)} ${(x1 - k).toFixed(1)},${(dir * amp).toFixed(1)} ${x1.toFixed(1)},0`;
    }
    return d;
  }

  /** Android 16 style wavy progress bar with vertical rounded thumb. */
  function wavyProgress(x, y, w, ratio, P, id, anim = true, opts = {}) {
    const pct = opts.thumb === false ? clamp(ratio, 0, 1) : clamp(ratio, 0.06, 0.96);
    const amp = opts.amp ?? 3.6;
    const waveLen = opts.waveLen ?? 20;
    const color = opts.color || P.a1;
    const track = opts.track || P.line;
    const sw = opts.strokeWidth ?? 3.2;
    const split = w * pct;
    const gap = opts.thumb === false ? 0 : 7;
    const activeW = Math.max(0, split - gap);
    const clipId = `${id}-wc`;
    const cls = anim ? ' class="wave-shift"' : '';
    const parts = [
      `<defs><clipPath id="${clipId}"><rect x="0" y="${-amp - sw}" width="${activeW.toFixed(1)}" height="${(amp + sw) * 2}"/></clipPath></defs>`,
      `<g transform="translate(${x},${y})">`,
    ];
    if (w - split - gap > 2) {
      parts.push(`<line x1="${(split + gap).toFixed(1)}" y1="0" x2="${w.toFixed(1)}" y2="0" stroke="${track}" stroke-width="${sw}" stroke-linecap="round"/>`);
    }
    if (activeW > 1) {
      parts.push(`<g clip-path="url(#${clipId})"><path d="${wavyPath(w + waveLen * 2, amp, waveLen)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"${cls}/></g>`);
    }
    if (opts.thumb !== false) {
      parts.push(`<rect x="${(split - 2.4).toFixed(1)}" y="-9" width="4.8" height="18" rx="2.4" fill="${color}"/>`);
    }
    parts.push('</g>');
    return parts.join('');
  }

  /* ---------------- Expressive quote marks (2 crisp droplets) ---------------- */
  function quoteMark(x, y, scale, fill, close = false) {
    const flip = close ? ` scale(${scale})` : ` scale(${-scale},${-scale})`;
    return `<g transform="translate(${x},${y})${flip}" fill="${fill}">
      <circle cx="-10" cy="-6" r="6"/><path d="M-4,-6 C-4,2 -8,6 -14,8 L-12,11 C-4,8 1,2 1,-6 Z"/>
      <circle cx="8" cy="-6" r="6"/><path d="M14,-6 C14,2 10,6 4,8 L6,11 C14,8 19,2 19,-6 Z"/>
    </g>`;
  }

  /* ---------------- Chunky geometric vector display digits (16x24 grid) ---------------- */
  const GLYPHS = {
    '0': { w: 17.5, p: ['M8,3.2 C11.2,3.2 13,5.4 13,9 L13,15 C13,18.6 11.2,20.8 8,20.8 C4.8,20.8 3,18.6 3,15 L3,9 C3,5.4 4.8,3.2 8,3.2 Z'] },
    '1': { w: 12.5, p: ['M4.2,7 L8,3.2 L8,20.8'] },
    '2': { w: 17, p: ['M3.3,8 C3.3,4.6 5.4,3.2 8.1,3.2 C11,3.2 12.8,4.9 12.8,7.6 C12.8,11.6 3.2,14.8 3.2,20.8 L13,20.8'] },
    '3': { w: 17, p: ['M3.6,6.8 C3.6,4.2 5.5,3.2 8,3.2 C10.8,3.2 12.5,4.8 12.5,7.4 C12.5,10 10.6,11.6 7.8,11.6 C10.9,11.6 12.9,13.3 12.9,16.4 C12.9,19.4 10.8,20.8 8,20.8 C5.2,20.8 3.4,19.5 3.1,17.3'] },
    '4': { w: 17.5, p: ['M10.8,20.8 L10.8,3.2 L3,15.2 L13.4,15.2'] },
    '5': { w: 17, p: ['M12.3,3.2 L3.9,3.2 L3.5,11 C4.8,9.9 6.5,9.5 8.2,9.5 C11.2,9.5 12.9,11.7 12.9,15 C12.9,18.7 10.8,20.8 7.8,20.8 C5.3,20.8 3.6,19.6 3.1,17.8'] },
    '6': { w: 17, p: ['M12,5.6 C11.1,3.8 9.6,3.2 7.8,3.2 C4.7,3.2 3.1,6.4 3.1,12.4 C3.1,18 5.1,20.8 8.1,20.8 C11,20.8 12.9,18.7 12.9,15.4 C12.9,12.3 11,10.4 8.2,10.4 C5.7,10.4 3.9,11.9 3.3,14'] },
    '7': { w: 16.5, p: ['M3.2,3.2 L12.9,3.2 L6.7,20.8'] },
    '8': { w: 17, sw: 3.9, p: ['M8,11.4 C5.1,11.4 3.5,9.7 3.5,7.2 C3.5,4.7 5.3,3.2 8,3.2 C10.7,3.2 12.5,4.7 12.5,7.2 C12.5,9.7 10.9,11.4 8,11.4 Z', 'M8,11.4 C4.8,11.4 3.1,13.3 3.1,16.2 C3.1,19.1 5.1,20.8 8,20.8 C10.9,20.8 12.9,19.1 12.9,16.2 C12.9,13.3 11.2,11.4 8,11.4 Z'] },
    '9': { w: 17, p: ['M4,18.4 C4.9,20.2 6.4,20.8 8.2,20.8 C11.3,20.8 12.9,17.6 12.9,11.6 C12.9,6 10.9,3.2 7.9,3.2 C5,3.2 3.1,5.3 3.1,8.6 C3.1,11.7 5,13.6 7.8,13.6 C10.3,13.6 12.1,12.1 12.7,10'] },
    '.': { w: 7.5, c: [[3.6, 19.8, 2.2]] },
    ':': { w: 7.5, c: [[3.6, 8.2, 2.2], [3.6, 16.4, 2.2]] },
    '+': { w: 14.5, p: ['M2.8,12 L11.8,12', 'M7.3,7.5 L7.3,16.5'] },
    '-': { w: 13, p: ['M3,12 L10,12'] },
    '%': { w: 17.5, sw: 3.3, p: ['M12.2,4.2 L3.8,19.8'], c: [[4.3, 6.4, 2.2], [11.7, 17.6, 2.2]] },
    'k': { w: 15.5, p: ['M3.5,3.5 L3.5,20.8', 'M12,10.2 L4.4,15.2', 'M7,13.6 L12.3,20.8'] },
    'K': { w: 16, p: ['M3.5,3.2 L3.5,20.8', 'M12.5,3.6 L4.2,12.4', 'M7,9.6 L12.7,20.8'] },
    'M': { w: 18, p: ['M3,20.8 L3,3.5 L8,13.8 L13,3.5 L13,20.8'] },
    'd': { w: 16.5, p: ['M12.4,3.2 L12.4,20.8', 'M12.4,15.2 C12.4,18.6 10.6,20.8 7.8,20.8 C5,20.8 3.2,18.6 3.2,15.2 C3.2,11.8 5,9.6 7.8,9.6 C10.6,9.6 12.4,11.8 12.4,15.2'] },
    'y': { w: 15.5, p: ['M3.4,10 L7.8,19.4', 'M12.4,10 L6.8,22.8'] },
    'S': { w: 17, p: ['M12.2,6.2 C11.4,4.1 9.9,3.2 7.9,3.2 C5.2,3.2 3.5,4.9 3.5,7.4 C3.5,10.1 5.4,11.1 8.2,12 C11,12.9 12.8,14 12.8,16.7 C12.8,19.3 10.8,20.8 7.9,20.8 C5.3,20.8 3.6,19.6 3.1,17.6'] },
    'A': { w: 17.5, p: ['M3,20.8 L8,3.4 L13,20.8', 'M4.8,15.4 L11.2,15.4'] },
    'B': { w: 17, sw: 3.9, p: ['M3.5,20.8 L3.5,3.2 L8.5,3.2 C11.1,3.2 12.4,4.8 12.4,7.2 C12.4,9.6 11,11.3 8.5,11.3 L3.5,11.3', 'M8.7,11.3 C11.5,11.3 12.9,13.1 12.9,16.1 C12.9,19.1 11.3,20.8 8.5,20.8 L3.5,20.8'] },
    'C': { w: 16.5, p: ['M12.6,6.6 C11.7,4.3 10,3.2 8,3.2 C4.9,3.2 3.1,6.3 3.1,12 C3.1,17.7 4.9,20.8 8,20.8 C10,20.8 11.7,19.7 12.6,17.4'] },
    ' ': { w: 6.5 },
  };

  function digitsWidth(str, height) {
    const sc = height / 24;
    let total = 0;
    for (const ch of String(str)) total += (GLYPHS[ch] ? GLYPHS[ch].w : 14);
    return Math.max(0, total - 1.5) * sc;
  }

  function drawDigits(str, x, y, height, fill, align = 'left', swBase = 4.35) {
    const s = String(str);
    const sc = height / 24;
    const totalW = digitsWidth(s, height);
    const startX = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;
    let cx = 0;
    const out = [`<g transform="translate(${startX.toFixed(1)},${y.toFixed(1)}) scale(${sc.toFixed(3)})" stroke-linecap="round" stroke-linejoin="round">`];
    for (const ch of s) {
      const g = GLYPHS[ch];
      if (!g) { cx += 12; continue; }
      const sw = g.sw || swBase;
      if (g.p) g.p.forEach(d => out.push(`<path d="${d}" transform="translate(${cx},0)" fill="none" stroke="${fill}" stroke-width="${sw}"/>`));
      if (g.c) g.c.forEach(([px, py, r]) => out.push(`<circle cx="${cx + px}" cy="${py}" r="${r}" fill="${fill}"/>`));
      cx += g.w;
    }
    out.push('</g>');
    return out.join('');
  }

  /* ---------------- Inline vector icons (24x24 viewBox) ---------------- */
  const ICONS = {
    star: '<path d="M12 2.6l2.8 5.7 6.3.9-4.5 4.4 1.1 6.2L12 16.8l-5.7 3 1.1-6.2-4.5-4.4 6.3-.9z"/>',
    book: '<path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H19v19.5a.5.5 0 0 1-.8.4L16 20.2l-2.2 1.7a.5.5 0 0 1-.8-.4V19H7.5A2.5 2.5 0 0 1 5 16.5zM7.5 15.5a1 1 0 0 0 0 2H17v-2z"/>',
    fork: '<path d="M7 5a2 2 0 1 0 1 3.7V11a3 3 0 0 0 3 3h2a3 3 0 0 0 3-3V8.7a2 2 0 1 0-2 0V11a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V8.7A2 2 0 0 0 7 5zm5 10v2.3a2 2 0 1 0 2 0V15z"/>',
    group: '<path d="M16 11a3 3 0 1 0-2.99-3A3 3 0 0 0 16 11zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.67 0-8 1.34-8 4v2h10v-2c0-1.1.4-2.1 1.1-2.9C10.1 13.4 9 13 8 13zm8 0c-.5 0-1 .1-1.5.2 1.2.9 2 2.1 2 3.8v2h7v-2c0-2.66-5.33-4-7.5-4z"/>',
    fire: '<path fill-rule="evenodd" d="M12.9 2.2c.2.9-.1 2.2-.9 3.3-.9 1.2-2 2.2-2.8 3.2-.6.8-1 1.7-1 2.6 0 0-.7-.8-.9-1.9C5.5 11 4.5 13 4.5 15.2a7.5 7.5 0 0 0 15 0c0-3.2-1.8-6-3.7-8.4-1-1.3-1.9-2.8-2.9-4.6zM12 19.5a3 3 0 0 1-3-3c0-1.4.9-2.5 1.9-3.6.5-.6 1-1.2 1.2-1.9.6 1.1 1.2 2 1.8 2.8.7.9 1.1 1.8 1.1 2.7a3 3 0 0 1-3 3z"/>',
    commit: '<path d="M12 7a5 5 0 0 0-4.9 4H2v2h5.1a5 5 0 0 0 9.8 0H22v-2h-5.1A5 5 0 0 0 12 7zm0 7a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/>',
    pr: '<path d="M6 3a3 3 0 0 0-1 5.8v6.4a3 3 0 1 0 2 0V8.8A3 3 0 0 0 6 3zm0 4a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm0 12a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm12-4.8V9a4 4 0 0 0-4-4h-1V3l-3 3 3 3V7h1a2 2 0 0 1 2 2v5.2a3 3 0 1 0 2 0zm-1 4.8a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/>',
    pin: '<path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/>',
    work: '<path d="M9 4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4zm2 0v2h2V4z"/>',
    code: '<path d="M8.7 16.3L4.4 12l4.3-4.3-1.4-1.4L1.6 12l5.7 5.7zm6.6 0l4.3-4.3-4.3-4.3 1.4-1.4L22.4 12l-5.7 5.7z"/>',
    sparkle: '<path d="M12 2l2.1 6.9L21 11l-6.9 2.1L12 20l-2.1-6.9L3 11l6.9-2.1z"/>',
    bolt: '<path d="M13 2L4 14h6l-1 8 11-13h-6.5z"/>',
    check: '<path d="M9 16.6L4.4 12l1.4-1.4L9 13.8l9.2-9.2 1.4 1.4z"/>',
    arrowUR: '<path d="M7 7h10v10h-2v-6.6l-7.3 7.3-1.4-1.4L13.6 9H7z"/>',
    compass: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.6 5.4l-2.4 6.8-6.8 2.4 2.4-6.8z"/>',
    calendar: '<path d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2zm-2 7v10h14V9z"/>',
    website: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm7.8 9h-3.1a15 15 0 0 0-1.4-5.7A8 8 0 0 1 19.8 11zM12 4.1c1 1.4 1.9 3.9 2.2 6.9H9.8c.3-3 1.2-5.5 2.2-6.9zM8.7 5.3A15 15 0 0 0 7.3 11H4.2a8 8 0 0 1 4.5-5.7zM4.2 13h3.1a15 15 0 0 0 1.4 5.7A8 8 0 0 1 4.2 13zm7.8 6.9c-1-1.4-1.9-3.9-2.2-6.9h4.4c-.3 3-1.2 5.5-2.2 6.9zm3.3-1.2A15 15 0 0 0 16.7 13h3.1a8 8 0 0 1-4.5 5.7z"/>',
    email: '<path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm8 7.5L20 7H4zm0 2.4L4 9.4V17h16V9.4z"/>',
    x: '<path d="M17.5 3h3l-6.6 7.5L21.5 21h-6l-4.7-6.2L5.4 21h-3l7-8L2 3h6.2l4.2 5.6z"/>',
    linkedin: '<path d="M5.5 4A2 2 0 1 0 5.5 8 2 2 0 0 0 5.5 4zM3.8 9.5h3.4V20H3.8zm5.7 0h3.3v1.5h.1c.5-.9 1.6-1.8 3.3-1.8 3.5 0 4.2 2.3 4.2 5.3V20H17v-4.9c0-1.2 0-2.7-1.6-2.7s-1.9 1.3-1.9 2.6V20H9.5z"/>',
    instagram: '<path d="M7.5 3h9A4.5 4.5 0 0 1 21 7.5v9a4.5 4.5 0 0 1-4.5 4.5h-9A4.5 4.5 0 0 1 3 16.5v-9A4.5 4.5 0 0 1 7.5 3zm0 2A2.5 2.5 0 0 0 5 7.5v9A2.5 2.5 0 0 0 7.5 19h9a2.5 2.5 0 0 0 2.5-2.5v-9A2.5 2.5 0 0 0 16.5 5zm4.5 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm5-3.2a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"/>',
    youtube: '<path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12c0 1.6.1 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.3-1.6.4-3.2.4-4.8s-.1-3.2-.4-4.8zM10 15V9l5.2 3z"/>',
    discord: '<path d="M19.3 5.3a15 15 0 0 0-3.8-1.2l-.5 1a13.5 13.5 0 0 0-6 0l-.5-1a15 15 0 0 0-3.8 1.2C2.4 8.9 1.7 12.4 2 15.8a15.3 15.3 0 0 0 4.6 2.3l1-1.6c-.5-.2-1-.5-1.5-.8l.4-.3a10.6 10.6 0 0 0 11 0l.4.3c-.5.3-1 .6-1.5.8l1 1.6a15.3 15.3 0 0 0 4.6-2.3c.4-4-.7-7.4-2.7-10.5zM8.8 13.8a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm6.4 0a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z"/>',
    telegram: '<path d="M21 4.2L2.8 11.2c-.8.3-.8 1.4 0 1.7l4.5 1.5 1.7 5.2c.2.7 1.1.9 1.6.4l2.4-2.4 4.7 3.4c.6.4 1.5.1 1.7-.7L22.2 5.4c.2-.9-.4-1.5-1.2-1.2zM9 13.8l8.8-5.6-6.8 7-.3 2.7z"/>',
    devto: '<path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm2.2 3.5v7h2c1.6 0 2.5-1.2 2.5-3.5s-.9-3.5-2.5-3.5zm5.8 0v7h4v-1.6h-2.3v-1.2h1.9V11h-1.9v-1h2.3V8.5zm5 0l1.4 7h1.4l1.4-7h-1.6l-.5 4-.5-4z"/>',
    medium: '<path d="M6.5 7A5 5 0 1 0 6.5 17 5 5 0 0 0 6.5 7zm8 0.3c-1.5 0-2.7 2.1-2.7 4.7s1.2 4.7 2.7 4.7 2.7-2.1 2.7-4.7-1.2-4.7-2.7-4.7zm4.8.5c-.6 0-1.1 1.9-1.1 4.2s.5 4.2 1.1 4.2 1.1-1.9 1.1-4.2-.5-4.2-1.1-4.2z"/>',
    kofi: '<path d="M4 6h12a1 1 0 0 1 1 1v1h1.2a2.8 2.8 0 0 1 0 5.6H17v.4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zm13 4v1.6h1.2a.8.8 0 0 0 0-1.6zm-6.5 4.8l2.5-2.3a1.5 1.5 0 1 0-2.1-2.1l-.4.4-.4-.4a1.5 1.5 0 1 0-2.1 2.1z"/>',
    saweria: '<path d="M12 2.5l2.5 5 5.5.8-4 3.9.9 5.5L12 15l-4.9 2.7.9-5.5-4-3.9 5.5-.8z"/>',
    github: '<path d="M12 2a10 10 0 0 0-3.16 19.5c.5.1.68-.2.68-.48v-1.7c-2.77.6-3.36-1.3-3.36-1.3-.45-1.15-1.1-1.46-1.1-1.46-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.89 1.52 2.34 1.08 2.9.83.1-.65.35-1.08.64-1.33-2.22-.25-4.55-1.1-4.55-4.93 0-1.1.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.9-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.58 1.03 2.68 0 3.84-2.34 4.68-4.57 4.92.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/>',
    link: '<path d="M3.9 12a3.1 3.1 0 0 1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7A3.1 3.1 0 0 1 3.9 12zM8 13h8v-2H8zm9-6h-4v1.9h4a3.1 3.1 0 0 1 0 6.2h-4V17h4a5 5 0 0 0 0-10z"/>',
  };

  function icon(name, cx, cy, size, fill) {
    const body = ICONS[name] || ICONS.sparkle;
    const sc = size / 24;
    return `<g transform="translate(${(cx - size / 2).toFixed(1)},${(cy - size / 2).toFixed(1)}) scale(${sc.toFixed(3)})" fill="${fill}">${body}</g>`;
  }

  /* ---------------- Rank heuristic ---------------- */
  function computeRank(d) {
    const score = (d.commits || 0) * 1 + (d.stars || 0) * 8 + (d.followers || 0) * 4 + (d.prs || 0) * 10 + (d.repos || 0) * 3 + (d.forks || 0) * 4;
    if (score >= 4000) return { label: 'S', pct: 0.96 };
    if (score >= 1600) return { label: 'A+', pct: 0.88 };
    if (score >= 700) return { label: 'A', pct: 0.78 };
    if (score >= 300) return { label: 'B+', pct: 0.66 };
    if (score >= 120) return { label: 'B', pct: 0.54 };
    return { label: 'C', pct: 0.42 };
  }

  function themeFrom(opts) {
    const seed = normSeed(opts.seed);
    const variant = normVariant(opts.variant || opts.v);
    const dark = opts.mode !== 'light';
    return { P: M3.widgetPalette(seed, variant, dark), seed, variant, dark, anim: opts.anim !== false && opts.anim !== '0' };
  }

  function wrapSvg(w, h, title, body, opts = {}) {
    const { anim = true, P, frame = false, waveLen = 20 } = opts;
    const pad = frame ? 18 : 0;
    const tw = w + pad * 2, th = h + pad * 2;
    const css = anim ? `
      <style>
        .spin-slow { animation: rySpin 42s linear infinite; }
        .spin-rev { animation: rySpin 42s linear infinite reverse; }
        .wave-shift { animation: ryWave 2.8s linear infinite; }
        @keyframes rySpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes ryWave { from { transform: translateX(0); } to { transform: translateX(-${waveLen}px); } }
        @media (prefers-reduced-motion: reduce) { .spin-slow, .spin-rev, .wave-shift { animation: none; } }
      </style>` : '';
    const bg = frame ? `<rect width="${tw}" height="${th}" rx="38" fill="${P.frame}"/>` : '';
    const inner = pad ? `<g transform="translate(${pad},${pad})">${body}</g>` : body;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${th}" viewBox="0 0 ${tw} ${th}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>${css}${bg}${inner}</svg>`;
  }

  function pillChip(x, y, h, label, bg, fg, iconName = null, iconBg = null, iconFg = null) {
    const fs = 12;
    const padL = iconName ? (iconBg ? h - 2 : 28) : 14;
    const padR = 14;
    const tw = measure(label, fs);
    const w = Math.round(padL + tw + padR);
    let out = `<g transform="translate(${x},${y})"><rect width="${w}" height="${h}" rx="${h / 2}" fill="${bg}"/>`;
    if (iconName) {
      if (iconBg) out += `<circle cx="${h / 2}" cy="${h / 2}" r="${h / 2 - 4}" fill="${iconBg}"/>`;
      out += icon(iconName, iconBg ? h / 2 : 16, h / 2, 13, iconFg || fg);
    }
    out += `<text x="${padL}" y="${h / 2 + 4.2}" font-family="${FONT_UI}" font-size="${fs}" font-weight="600" fill="${fg}">${esc(label)}</text></g>`;
    return { svg: out, w };
  }

  /* ==========================================================================
     MODULAR BLOCKS (placed inside bento OR wrapped as standalone SVGs)
     ========================================================================== */

  /** Profile card (default 540x224 inside bento, or 840x210 standalone). */
  function blockProfile(w, h, data, opts, P, anim) {
    const id = uid(`prof-${data.login}-${w}-${P.card}`);
    const name = truncate(opts.name || data.name || data.login || 'username', w - 210, 32);
    const handle = '@' + (data.login || 'username');
    const bio = (opts.bio !== undefined && opts.bio !== null ? opts.bio : data.bio || '').trim();
    const bioLines = wrapLines(bio || 'Building things with code & Material You.', w - 200, 13.5, 2);
    const avatar = safeAvatarUri(data.avatarDataUri);
    const acx = 88, acy = h / 2, ar = 58;
    const spin = anim ? ' class="spin-slow"' : '';
    const initial = esc((name[0] || 'U').toUpperCase());

    const parts = [
      `<defs><clipPath id="${id}-av"><path d="${cookiePath(ar, 10, 0.08)}"/></clipPath>`,
      `<clipPath id="${id}-bg"><rect width="${w}" height="${h}" rx="34"/></clipPath></defs>`,
      `<g clip-path="url(#${id}-bg)">`,
      `<rect width="${w}" height="${h}" rx="34" fill="${P.card}"/>`,
      // Decorative clover + tiny circle accents peeking in corner
      `<g transform="translate(${w - 42},30)"><path d="${cloverPath(72)}" fill="${P.c1}" opacity="0.55"${spin}/></g>`,
      `<circle cx="${w - 118}" cy="${h - 14}" r="30" fill="${P.c3}" opacity="0.32"/>`,
      // Scalloped cookie avatar
      `<g transform="translate(${acx},${acy})">`,
      `<path d="${cookiePath(ar + 6, 10, 0.085)}" fill="${P.a1}"${spin}/>`,
      `<path d="${cookiePath(ar, 10, 0.08)}" fill="${P.cardAlt}"/>`,
      avatar
        ? `<g clip-path="url(#${id}-av)"><image href="${avatar}" x="${-ar}" y="${-ar}" width="${ar * 2}" height="${ar * 2}" preserveAspectRatio="xMidYMid slice"/></g>`
        : `<text y="16" text-anchor="middle" font-family="${FONT_DISP}" font-size="46" font-weight="800" fill="${P.a1}">${initial}</text>`,
      `</g>`,
    ];

    // Greeting / handle pill
    const tx = 172;
    const pillText = truncate(opts.greeting ? opts.greeting : handle, w - tx - 32, 11.5);
    const topPill = pillChip(tx, 34, 28, pillText, P.c1, P.onC1, 'sparkle');
    parts.push(topPill.svg);

    // Name
    const nameSize = name.length > 18 ? 26 : 32;
    parts.push(`<text x="${tx}" y="${96}" font-family="${FONT_DISP}" font-size="${nameSize}" font-weight="800" letter-spacing="-0.6" fill="${P.ink}">${esc(name)}</text>`);

    // Bio
    bioLines.forEach((line, i) => {
      parts.push(`<text x="${tx}" y="${120 + i * 19}" font-family="${FONT_UI}" font-size="13.5" font-weight="400" fill="${P.muted}">${esc(line)}</text>`);
    });

    // Bottom expressive chips
    const chips = [
      { label: `${num(data.repos)} repos`, icon: 'book', bg: P.cardAlt, fg: P.ink, ic: P.a1 },
      { label: `${num(data.followers)} followers`, icon: 'group', bg: P.cardAlt, fg: P.ink, ic: P.a3 },
    ];
    if (data.location) chips.push({ label: truncate(data.location, 140, 12), icon: 'pin', bg: P.c2, fg: P.onC2, ic: P.onC2 });
    else if (data.company) chips.push({ label: truncate(data.company.replace(/^@/, ''), 140, 12), icon: 'work', bg: P.c2, fg: P.onC2, ic: P.onC2 });
    else if (data.sinceYear) chips.push({ label: `since ${data.sinceYear}`, icon: 'calendar', bg: P.c2, fg: P.onC2, ic: P.onC2 });
    if (w > 640 && data.stars) chips.push({ label: `${num(data.stars)} stars`, icon: 'star', bg: P.c4, fg: P.onC4, ic: P.onC4 });

    let cx = tx;
    const cy = h - 58;
    for (const ch of chips) {
      const built = pillChip(cx, cy, 32, ch.label, ch.bg, ch.fg, ch.icon, null, ch.ic);
      if (cx + built.w > w - 20) break;
      parts.push(built.svg);
      cx += built.w + 8;
    }

    parts.push('</g>');
    return parts.join('');
  }

  /** Top-right trio inside bento (288x224): Scalloped rank dial + Star squircle + Weather-style pill. */
  function blockHeroSide(data, P, anim) {
    const rank = computeRank(data);
    const spin = anim ? ' class="spin-slow"' : '';
    const out = [];

    // 1) Scalloped rank clock/dial (138x138) — inspired by Pixel green scalloped clock
    out.push(`<g transform="translate(69,69)">`);
    out.push(`<path d="${cookiePath(66, 12, 0.065)}" fill="${P.a1}"${spin}/>`);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const r1 = i % 3 === 0 ? 49 : 52, r2 = 56;
      out.push(`<line x1="${(r1 * Math.cos(a)).toFixed(1)}" y1="${(r1 * Math.sin(a)).toFixed(1)}" x2="${(r2 * Math.cos(a)).toFixed(1)}" y2="${(r2 * Math.sin(a)).toFixed(1)}" stroke="${P.onA1}" stroke-width="${i % 3 === 0 ? 2.6 : 1.5}" stroke-linecap="round" opacity="0.45"/>`);
    }
    out.push(`<text y="-22" text-anchor="middle" font-family="${FONT_UI}" font-size="10" font-weight="700" letter-spacing="1.6" fill="${P.onA1}" opacity="0.72">RANK</text>`);
    out.push(drawDigits(rank.label, 0, -14, 42, P.onA1, 'center', 4.6));
    out.push(`<rect x="-24" y="34" width="48" height="10" rx="5" fill="${P.onA1}" opacity="0.16"/>`);
    out.push(`<rect x="-24" y="34" width="${(48 * rank.pct).toFixed(1)}" height="10" rx="5" fill="${P.onA1}" opacity="0.72"/>`);
    out.push(`</g>`);

    // 2) Stars squircle (138x138)
    const starStr = num(data.stars);
    out.push(`<g transform="translate(150,0)">`);
    out.push(`<rect width="138" height="138" rx="34" fill="${P.card}"/>`);
    out.push(`<g transform="translate(104,34)"><path d="${cookiePath(20, 8, 0.09)}" fill="${P.a4}"/>${icon('star', 0, 0, 18, P.onA4)}</g>`);
    out.push(drawDigits(starStr, 20, 56, starStr.length > 3 ? 34 : 40, P.ink, 'left', 4.4));
    out.push(`<text x="20" y="114" font-family="${FONT_UI}" font-size="11" font-weight="700" letter-spacing="1.4" fill="${P.muted}">STARS</text>`);
    out.push(`</g>`);

    // 3) Weather-style stat pill (288x74) — inspired by the `23°` pill in screenshot
    const hasCommits = data.hasGraph;
    const pillVal = num(hasCommits ? data.commits : data.forks);
    const pillLabel = hasCommits ? 'COMMITS' : 'FORKS';
    const pillSub = hasCommits ? 'past year' : 'total forks';
    out.push(`<g transform="translate(0,150)">`);
    out.push(`<rect width="288" height="74" rx="37" fill="${P.card}"/>`);
    out.push(`<g transform="translate(39,37)"><circle r="24" fill="${P.a3}"/>${icon(hasCommits ? 'commit' : 'fork', 0, 0, 22, P.onA3)}</g>`);
    out.push(drawDigits(pillVal, 76, 20, pillVal.length > 4 ? 28 : 34, P.ink, 'left', 4.3));
    const vx = 76 + digitsWidth(pillVal, pillVal.length > 4 ? 28 : 34) + 12;
    out.push(`<text x="${vx}" y="35" font-family="${FONT_UI}" font-size="11" font-weight="800" letter-spacing="1.3" fill="${P.a3}">${pillLabel}</text>`);
    out.push(`<text x="${vx}" y="51" font-family="${FONT_UI}" font-size="11" fill="${P.muted}">${pillSub}</text>`);
    out.push(`<g transform="translate(254,37)"><path d="${sparklePath(10)}" fill="${P.a1}" opacity="0.8"/></g>`);
    out.push(`</g>`);

    return out.join('');
  }

  /** Top Languages card (414x224) — direct homage to the `BATTERY 75%` widget! */
  function blockLangs(w, h, data, P, anim) {
    const id = uid(`lang-${data.login}-${w}-${P.card}`);
    const langs = (data.languages || []).slice(0, 5);
    const palette = [P.a1, P.a4, P.a5, P.a3, P.a2];
    const top = langs[0] || { name: 'None yet', pct: 0 };
    const topPct = Math.round(top.pct || 0);

    const out = [
      `<rect width="${w}" height="${h}" rx="34" fill="${P.card}"/>`,
      `<text x="26" y="38" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5" fill="${P.muted}">TOP LANGUAGES</text>`,
      `<text x="26" y="61" font-family="${FONT_DISP}" font-size="19" font-weight="800" fill="${P.ink}">${esc(truncate(top.name, 178, 19))}</text>`,
      drawDigits(`${topPct}%`, 24, 70, 46, P.a1, 'left', 4.5),
    ];

    // Legend list on left
    const legendShapes = ['circle', 'pill', 'diamond', 'squircle', 'cookie'];
    langs.slice(0, 4).forEach((l, i) => {
      const ly = 132 + i * 16;
      const col = palette[i % palette.length];
      out.push(`<g transform="translate(32,${ly - 4})">${shapeEl(legendShapes[i], 4.8, col)}</g>`);
      out.push(`<text x="45" y="${ly}" font-family="${FONT_UI}" font-size="11.5" font-weight="600" fill="${P.ink}">${esc(truncate(l.name, 110, 11.5))}</text>`);
      out.push(`<text x="190" y="${ly}" text-anchor="end" font-family="${FONT_MONO}" font-size="11" fill="${P.muted}">${Math.round(l.pct)}%</text>`);
    });
    if (!langs.length) {
      out.push(`<text x="26" y="142" font-family="${FONT_UI}" font-size="12" fill="${P.muted}">No public code stats yet</text>`);
    }

    // Playful stacked expressive shape-blocks on right (10-slot geometric "battery")
    // Allocate 10 slots proportionally across top languages
    const SLOTS = 10;
    const slotColors = [];
    if (langs.length) {
      langs.forEach((l, i) => {
        const count = Math.max(1, Math.round((l.pct / 100) * SLOTS));
        for (let k = 0; k < count && slotColors.length < SLOTS; k++) slotColors.push(palette[i % palette.length]);
      });
      while (slotColors.length < SLOTS) slotColors.push(P.well);
    } else {
      for (let k = 0; k < SLOTS; k++) slotColors.push(P.well);
    }
    // 5 rows (bottom = index 0 filled first, top = index 9) rendered as mixed playful shapes
    const bx = w - 180;
    const blockDefs = [
      // row 4 (bottom): circle + pill-squircle
      { x: bx + 32, y: 158, r: 22, s: 'circle' },
      { x: bx + 84, y: 158, r: 22, s: 'squircle' },
      { x: bx + 134, y: 158, r: 20, s: 'cookie' },
      // row 3: wide diamond + circle + diamond
      { x: bx + 32, y: 112, r: 22, s: 'diamond' },
      { x: bx + 84, y: 112, r: 21, s: 'circle' },
      { x: bx + 134, y: 112, r: 21, s: 'arch' },
      // row 2: playful wide tilted pill + circle
      { x: bx + 58, y: 66, kind: 'widepill', w: 94, h: 38 },
      { x: bx + 134, y: 66, r: 20, s: 'squircle' },
      // row 1 (top cap): two rounded pills (like top of battery)
      { x: bx + 38, y: 31, kind: 'widepill', w: 54, h: 20 },
      { x: bx + 106, y: 31, kind: 'widepill', w: 66, h: 20 },
    ];
    blockDefs.forEach((b, i) => {
      const col = slotColors[i] || P.well;
      if (b.kind === 'widepill') {
        out.push(`<rect x="${b.x - b.w / 2}" y="${b.y - b.h / 2}" width="${b.w}" height="${b.h}" rx="${b.h / 2}" fill="${col}"/>`);
      } else {
        out.push(`<g transform="translate(${b.x},${b.y})">${shapeEl(b.s, b.r, col)}</g>`);
      }
    });

    // Bottom wavy progress bar
    out.push(wavyProgress(26, h - 18, w - 52, Math.max(0.1, topPct / 100), P, id, anim, { amp: 3, strokeWidth: 3, thumb: false }));
    return out.join('');
  }

  /** Stats expressive grid card (414x224). */
  function blockStats(w, h, data, P) {
    const out = [
      `<rect width="${w}" height="${h}" rx="34" fill="${P.card}"/>`,
      `<text x="26" y="38" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5" fill="${P.muted}">GITHUB STATS</text>`,
    ];
    const modePill = pillChip(0, 0, 28, data.hasGraph ? 'LIVE' : 'PUBLIC', P.c2, P.onC2, 'bolt');
    out.push(`<g transform="translate(${w - modePill.w - 22},18)">${modePill.svg}</g>`);

    const pad = 20, gap = 10, gw = (w - pad * 2 - gap) / 2, topY = 56, th = 70;
    const items = data.hasGraph
      ? [
          { val: num(data.stars), label: 'STARS', bg: P.c1, fg: P.onC1, icBg: P.a1, icFg: P.onA1, ic: 'star', r: 24 },
          { val: num(data.commits), label: 'COMMITS', bg: P.a3, fg: P.onA3, icBg: P.onA3, icFg: P.a3, ic: 'commit', r: 30 },
          { val: num(data.prs), label: 'PULL REQS', bg: P.cardAlt, fg: P.ink, icBg: P.a5, icFg: P.onA5, ic: 'pr', r: 28 },
          { val: num(data.followers), label: 'FOLLOWERS', bg: P.c4, fg: P.onC4, icBg: P.a4, icFg: P.onA4, ic: 'group', r: 24 },
        ]
      : [
          { val: num(data.stars), label: 'STARS', bg: P.c1, fg: P.onC1, icBg: P.a1, icFg: P.onA1, ic: 'star', r: 24 },
          { val: num(data.repos), label: 'REPOS', bg: P.a1, fg: P.onA1, icBg: P.onA1, icFg: P.a1, ic: 'book', r: 30 },
          { val: num(data.forks), label: 'FORKS', bg: P.cardAlt, fg: P.ink, icBg: P.a3, icFg: P.onA3, ic: 'fork', r: 28 },
          { val: num(data.followers), label: 'FOLLOWERS', bg: P.c4, fg: P.onC4, icBg: P.a4, icFg: P.onA4, ic: 'group', r: 24 },
        ];

    items.forEach((it, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = pad + col * (gw + gap), y = topY + row * (th + gap);
      const dh = it.val.length > 4 ? 22 : 26;
      out.push(`<g transform="translate(${x},${y})">`);
      out.push(`<rect width="${gw}" height="${th}" rx="${it.r}" fill="${it.bg}"/>`);
      out.push(`<g transform="translate(${gw - 28},${th / 2})">${shapeEl(i === 1 ? 'cookie' : i === 3 ? 'clover' : 'circle', 16, it.icBg)}${icon(it.ic, 0, 0, 15, it.icFg)}</g>`);
      out.push(drawDigits(it.val, 18, 15, dh, it.fg, 'left', 4.2));
      out.push(`<text x="18" y="56" font-family="${FONT_UI}" font-size="10" font-weight="800" letter-spacing="1.2" fill="${it.fg}" opacity="0.76">${it.label}</text>`);
      out.push(`</g>`);
    });
    return out.join('');
  }

  /** Media-player Streak & Activity widget (840x158) — inspired by Android 16 media player in screenshot! */
  function blockStreak(w, h, data, P, anim) {
    const id = uid(`str-${data.login}-${w}-${P.card}`);
    const g = data.hasGraph;
    const leftVal = g ? `${data.longestStreak || 0}d` : num(data.forks);
    const leftLbl = g ? 'BEST' : 'FORKS';
    const midVal = g ? `${data.currentStreak || 0}d` : `${data.repos || 0}`;
    const midLbl = g ? 'STREAK' : 'REPOS';
    const rightVal = g ? num(data.totalContributions) : `${data.sinceYear ? Math.max(1, new Date().getUTCFullYear() - data.sinceYear) : 1}y`;
    const rightLbl = g ? 'TOTAL' : 'AGE';
    const ratio = g ? clamp((data.currentStreak || 1) / Math.max(data.longestStreak || 14, 14), 0.14, 0.92) : 0.62;

    const out = [
      `<rect width="${w}" height="${h}" rx="34" fill="${P.card}"/>`,
      `<text x="28" y="34" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5" fill="${P.muted}">${g ? 'ACTIVITY &amp; STREAK' : 'ACTIVITY PULSE'}</text>`,
    ];

    // Left scalloped cookie button
    out.push(`<g transform="translate(56,74)">`);
    out.push(`<path d="${cookiePath(28, 9, 0.085)}" fill="${P.a5}"/>`);
    out.push(`<text y="1" text-anchor="middle" font-family="${FONT_DISP}" font-size="${leftVal.length > 4 ? 12 : 14}" font-weight="800" fill="${P.onA5}">${esc(leftVal)}</text>`);
    out.push(`<text y="13" text-anchor="middle" font-family="${FONT_UI}" font-size="7.5" font-weight="800" letter-spacing="0.8" fill="${P.onA5}" opacity="0.72">${leftLbl}</text>`);
    out.push(`</g>`);

    // Center big pill button
    out.push(`<g transform="translate(96,46)">`);
    out.push(`<rect width="184" height="56" rx="28" fill="${P.a1}"/>`);
    out.push(icon(g ? 'fire' : 'bolt', 30, 28, 22, P.onA1));
    out.push(drawDigits(midVal, 50, 14, midVal.length > 4 ? 22 : 28, P.onA1, 'left', 4.3));
    out.push(`<text x="164" y="32" text-anchor="end" font-family="${FONT_UI}" font-size="10" font-weight="800" letter-spacing="1.1" fill="${P.onA1}" opacity="0.76">${midLbl}</text>`);
    out.push(`</g>`);

    // Right scalloped cookie button
    out.push(`<g transform="translate(320,74)">`);
    out.push(`<path d="${cookiePath(28, 9, 0.085)}" fill="${P.a5}"/>`);
    out.push(`<text y="1" text-anchor="middle" font-family="${FONT_DISP}" font-size="${rightVal.length > 4 ? 12 : 14}" font-weight="800" fill="${P.onA5}">${esc(rightVal)}</text>`);
    out.push(`<text y="13" text-anchor="middle" font-family="${FONT_UI}" font-size="7.5" font-weight="800" letter-spacing="0.8" fill="${P.onA5}" opacity="0.72">${rightLbl}</text>`);
    out.push(`</g>`);

    // Iconic Android 16 wavy progress bar + thumb
    out.push(wavyProgress(28, 128, 320, ratio, P, id, anim, { amp: 3.8, strokeWidth: 3.2 }));

    // Right panel: contribution dot heatmap (if GraphQL) OR playful repo star/activity pills (if REST)
    const rx = 382, rw = w - rx - 24;
    out.push(`<rect x="${rx}" y="18" width="${rw}" height="${h - 36}" rx="24" fill="${P.cardAlt}"/>`);
    if (g && Array.isArray(data.weeks) && data.weeks.length) {
      const weeks = data.weeks.slice(-24);
      const cols = weeks.length;
      const cell = 12, gap = 4;
      const gridW = cols * cell + (cols - 1) * gap;
      const gx = rx + (rw - gridW) / 2;
      const gy = 18 + (h - 36 - (7 * cell + 6 * gap)) / 2;
      const levels = [P.well, P.c1, P.a2, P.a1, P.a4];
      weeks.forEach((wk, wi) => {
        (wk.contributionDays || []).slice(0, 7).forEach((day, di) => {
          const c = day.contributionCount || 0;
          const lv = c === 0 ? 0 : c <= 2 ? 1 : c <= 5 ? 2 : c <= 10 ? 3 : 4;
          const dx = gx + wi * (cell + gap), dy = gy + di * (cell + gap);
          const rad = lv === 4 ? 6 : lv >= 2 ? 4.5 : 3.5;
          out.push(`<rect x="${dx.toFixed(1)}" y="${dy.toFixed(1)}" width="${cell}" height="${cell}" rx="${rad}" fill="${levels[lv]}"/>`);
        });
      });
    } else {
      // Playful rounded vertical bars showing top repo stars / recent activity
      const repos = (data.topRepos || []).slice(0, 10);
      out.push(`<text x="${rx + 20}" y="42" font-family="${FONT_UI}" font-size="10" font-weight="700" letter-spacing="1.2" fill="${P.muted}">TOP REPOS ACTIVITY · PUBLIC API</text>`);
      const barColors = [P.a1, P.a3, P.a4, P.a5, P.a2];
      const maxS = Math.max(1, ...repos.map(r => (r.stars || 0) + 1));
      const count = Math.max(repos.length, 8);
      const bw = Math.floor((rw - 40 - (count - 1) * 10) / count);
      for (let i = 0; i < count; i++) {
        const r = repos[i];
        const frac = r ? clamp(Math.log10((r.stars || 0) + 2) / Math.log10(maxS + 2), 0.25, 1) : 0;
        const bh = Math.max(bw, Math.round(frac * 68));
        const bx = rx + 20 + i * (bw + 10);
        const by = 122 - bh;
        out.push(`<rect x="${bx}" y="54" width="${bw}" height="68" rx="${bw / 2}" fill="${P.well}"/>`);
        if (r) out.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="${bw / 2}" fill="${barColors[i % barColors.length]}"/>`);
      }
    }
    return out.join('');
  }

  /** Quote card (340x204) — inspired by `"Whatever you are, be a good one."` in screenshot! */
  function blockQuote(w, h, text, handle, P) {
    const clean = stripMd(text) || 'Whatever you are, be a good one.';
    const lines = wrapLines(clean, w - 84, 17, 4);
    const totalH = lines.length * 24;
    const startY = h / 2 - totalH / 2 + 16;
    const out = [
      `<rect width="${w}" height="${h}" rx="34" fill="${P.card}"/>`,
      quoteMark(42, 46, 0.95, P.a1, false),
      quoteMark(w - 42, h - 46, 0.95, P.a1, true),
    ];
    lines.forEach((line, i) => {
      out.push(`<text x="${w / 2}" y="${(startY + i * 24).toFixed(1)}" text-anchor="middle" font-family="${FONT_DISP}" font-size="17" font-weight="600" fill="${P.ink}">${esc(line)}</text>`);
    });
    if (handle) {
      out.push(`<text x="28" y="${h - 22}" font-family="${FONT_UI}" font-size="11" font-weight="600" fill="${P.muted}">@${esc(handle)}</text>`);
    }
    return out.join('');
  }

  /** About Checklist card (488x204) — inspired by the `List` widget in screenshot! */
  function blockAbout(w, h, title, items, P) {
    const heading = stripMd(title) || 'About';
    const clean = (items || []).map(s => stripMd(String(s).replace(/^[-*]\s+/, ''))).filter(Boolean).slice(0, 5);
    const out = [
      `<rect width="${w}" height="${h}" rx="34" fill="${P.card}"/>`,
      `<text x="28" y="42" font-family="${FONT_DISP}" font-size="18" font-weight="800" fill="${P.a1}">${esc(truncate(heading, w - 96, 18))}</text>`,
      // Corner circular action button
      `<g transform="translate(${w - 38},38)"><circle r="17" fill="${P.a1}"/>${icon('code', 0, 0, 17, P.onA1)}</g>`,
    ];
    const rowH = 29;
    clean.forEach((item, i) => {
      const y = 70 + i * rowH;
      const checked = i % 2 === 0;
      if (checked) {
        out.push(`<rect x="28" y="${y - 12}" width="18" height="18" rx="6" fill="${P.a1}"/>`);
        out.push(icon('check', 37, y - 3, 13, P.onA1));
      } else {
        out.push(`<rect x="28" y="${y - 12}" width="18" height="18" rx="6" fill="none" stroke="${P.a3}" stroke-width="2.2"/>`);
      }
      out.push(`<text x="58" y="${y + 2}" font-family="${FONT_UI}" font-size="13.5" font-weight="500" fill="${P.ink}">${esc(truncate(item, w - 86, 13.5))}</text>`);
    });
    if (!clean.length) {
      out.push(`<text x="28" y="84" font-family="${FONT_UI}" font-size="13" fill="${P.muted}">Add bullet points in the About section.</text>`);
    }
    return out.join('');
  }

  /** Tech stack card (840 x auto) with expressive shape-pill chips + decorative rounded triangle dock. */
  function blockStack(w, title, skills, P) {
    const heading = stripMd(title) || 'Tech stack';
    const list = (skills || []).filter(Boolean).slice(0, 28);
    const chipBg = [P.c1, P.c2, P.c3, P.c4, P.cardAlt];
    const chipFg = [P.onC1, P.onC2, P.onC3, P.onC4, P.ink];
    const dotCol = [P.a1, P.a2, P.a3, P.a4, P.a5];
    const dotShapes = ['circle', 'cookie', 'diamond', 'squircle', 'clover'];

    const startX = 28, maxX = w - 28, gapX = 8, gapY = 8, ch = 36;
    let cx = startX, cy = 62;
    const chips = [];
    list.forEach((id, i) => {
      const label = SKILL_LABEL[id] || id;
      const tw = measure(label, 13);
      const cw = Math.round(36 + tw + 16);
      if (cx + cw > maxX && cx > startX) { cx = startX; cy += ch + gapY; }
      const bg = chipBg[i % chipBg.length], fg = chipFg[i % chipFg.length], dc = dotCol[i % dotCol.length];
      chips.push(`<g transform="translate(${cx},${cy})"><rect width="${cw}" height="${ch}" rx="${ch / 2}" fill="${bg}"/><g transform="translate(18,${ch / 2})">${shapeEl(dotShapes[i % dotShapes.length], 7.5, dc)}</g><text x="34" y="${ch / 2 + 4.5}" font-family="${FONT_UI}" font-size="13" font-weight="600" fill="${fg}">${esc(label)}</text></g>`);
      cx += cw + gapX;
    });
    const h = Math.max(122, cy + ch + 26);
    const countPill = pillChip(0, 0, 26, `${list.length} tools`, P.cardAlt, P.muted);
    const out = [
      `<rect width="${w}" height="${h}" rx="34" fill="${P.card}"/>`,
      `<text x="28" y="40" font-family="${FONT_DISP}" font-size="17" font-weight="800" fill="${P.a1}">${esc(heading)}</text>`,
      `<g transform="translate(${w - countPill.w - 26},20)">${countPill.svg}</g>`,
      ...chips,
    ];
    return { svg: out.join(''), h };
  }

  /* ==========================================================================
     PUBLIC RENDERERS (each returns a complete SVG document string)
     ========================================================================== */

  function renderBento(data, opts = {}) {
    const { P, anim } = themeFrom(opts);
    const hide = new Set(String(opts.hide || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
    const W = 840, gap = 12;
    let y = 0;
    const parts = [];

    if (!hide.has('hero')) {
      parts.push(`<g transform="translate(0,${y})">${blockProfile(540, 224, data, opts, P, anim)}</g>`);
      parts.push(`<g transform="translate(552,${y})">${blockHeroSide(data, P, anim)}</g>`);
      y += 224 + gap;
    }

    const showLangs = !hide.has('langs');
    const showStats = !hide.has('stats');
    if (showLangs && showStats) {
      parts.push(`<g transform="translate(0,${y})">${blockLangs(414, 224, data, P, anim)}</g>`);
      parts.push(`<g transform="translate(426,${y})">${blockStats(414, 224, data, P)}</g>`);
      y += 224 + gap;
    } else if (showLangs) {
      parts.push(`<g transform="translate(0,${y})">${blockLangs(W, 224, data, P, anim)}</g>`);
      y += 224 + gap;
    } else if (showStats) {
      parts.push(`<g transform="translate(0,${y})">${blockStats(W, 224, data, P)}</g>`);
      y += 224 + gap;
    }

    if (!hide.has('streak')) {
      parts.push(`<g transform="translate(0,${y})">${blockStreak(W, 158, data, P, anim)}</g>`);
      y += 158 + gap;
    }

    const showQuote = !hide.has('quote');
    const showAbout = !hide.has('about');
    const quoteText = opts.quote || data.bio || 'Whatever you are, be a good one.';
    const aboutItems = Array.isArray(opts.about) ? opts.about : String(opts.about || '').split(/\||\n/).filter(Boolean);
    if (showQuote && showAbout) {
      parts.push(`<g transform="translate(0,${y})">${blockQuote(340, 204, quoteText, data.login, P)}</g>`);
      parts.push(`<g transform="translate(352,${y})">${blockAbout(488, 204, opts.aboutTitle || 'About', aboutItems, P)}</g>`);
      y += 204 + gap;
    } else if (showQuote) {
      parts.push(`<g transform="translate(0,${y})">${blockQuote(W, 180, quoteText, data.login, P)}</g>`);
      y += 180 + gap;
    } else if (showAbout) {
      parts.push(`<g transform="translate(0,${y})">${blockAbout(W, 204, opts.aboutTitle || 'About', aboutItems, P)}</g>`);
      y += 204 + gap;
    }

    if (!parts.length) return renderHero(data, opts);
    const totalH = Math.max(120, y - gap);
    return wrapSvg(W, totalH, `${data.name || data.login || 'GitHub'} — Material You Bento`, parts.join(''), { anim, P, frame: opts.frame === true || opts.frame === '1' });
  }

  function renderHero(data, opts = {}) {
    const { P, anim } = themeFrom(opts);
    return wrapSvg(840, 210, `${data.name || data.login} header`, blockProfile(840, 210, data, opts, P, anim), { anim, P });
  }

  function renderStats(data, opts = {}) {
    const { P, anim } = themeFrom(opts);
    return wrapSvg(414, 224, `${data.login} GitHub stats`, blockStats(414, 224, data, P), { anim, P });
  }

  function renderLangs(data, opts = {}) {
    const { P, anim } = themeFrom(opts);
    return wrapSvg(414, 224, `${data.login} top languages`, blockLangs(414, 224, data, P, anim), { anim, P });
  }

  function renderStreak(data, opts = {}) {
    const { P, anim } = themeFrom(opts);
    return wrapSvg(840, 158, `${data.login} activity and streak`, blockStreak(840, 158, data, P, anim), { anim, P });
  }

  function renderQuote(data, opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 414, 260, 840);
    const text = opts.quote || data.bio || 'Whatever you are, be a good one.';
    return wrapSvg(w, 204, 'Quote', blockQuote(w, 204, text, data.login, P), { anim, P });
  }

  function renderAbout(data, opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 414, 260, 840);
    const items = Array.isArray(opts.about) ? opts.about : String(opts.about || '').split(/\||\n/).filter(Boolean);
    return wrapSvg(w, 204, opts.aboutTitle || 'About', blockAbout(w, 204, opts.aboutTitle || 'About', items, P), { anim, P });
  }

  function renderStack(opts = {}) {
    const { P, anim } = themeFrom(opts);
    const skills = Array.isArray(opts.skills) ? opts.skills : String(opts.skills || '').split(',').map(s => s.trim()).filter(Boolean);
    const { svg, h } = blockStack(840, opts.title || 'Tech stack', skills, P);
    return wrapSvg(840, h, opts.title || 'Tech stack', svg, { anim, P });
  }

  function renderRepo(repo, opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = 414, h = 156;
    const name = truncate(repo.name || 'repository', 260, 18);
    const desc = wrapLines(repo.description || 'No description provided yet.', w - 56, 13, 2);
    const hKey = uid(name);
    const shape = SHAPES[(hKey.charCodeAt(2) || 0) % SHAPES.length];
    const accents = [
      { bg: P.a1, fg: P.onA1 },
      { bg: P.a3, fg: P.onA3 },
      { bg: P.a4, fg: P.onA4 },
      { bg: P.a5, fg: P.onA5 },
    ];
    const ac = accents[(hKey.charCodeAt(3) || 1) % accents.length];
    const out = [
      `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
      `<g transform="translate(46,44)">${shapeEl(shape, 19, ac.bg)}${icon('book', 0, 0, 17, ac.fg)}</g>`,
      `<text x="78" y="42" font-family="${FONT_DISP}" font-size="18" font-weight="800" fill="${P.ink}">${esc(name)}</text>`,
      `<text x="78" y="59" font-family="${FONT_MONO}" font-size="10.5" fill="${P.muted}">${esc(repo.owner || opts.u || 'github')}</text>`,
      `<g transform="translate(${w - 38},40)"><circle r="16" fill="${P.cardAlt}"/>${icon('arrowUR', 0, 0, 16, P.a1)}</g>`,
    ];
    desc.forEach((line, i) => {
      out.push(`<text x="28" y="${84 + i * 18}" font-family="${FONT_UI}" font-size="13" fill="${P.muted}">${esc(line)}</text>`);
    });
    let cx = 28;
    const pills = [];
    if (repo.language) pills.push({ label: repo.language, bg: P.c1, fg: P.onC1, ic: 'code', icCol: ac.bg });
    pills.push({ label: num(repo.stars), bg: P.cardAlt, fg: P.ink, ic: 'star', icCol: P.a4 });
    if (repo.forks > 0) pills.push({ label: num(repo.forks), bg: P.cardAlt, fg: P.ink, ic: 'fork', icCol: P.a3 });
    for (const p of pills) {
      const built = pillChip(cx, h - 42, 26, p.label, p.bg, p.fg, p.ic, null, p.icCol);
      out.push(built.svg);
      cx += built.w + 8;
    }
    return wrapSvg(w, h, `${repo.name} repository`, out.join(''), { anim, P });
  }

  function renderSocial(opts = {}) {
    const { P, anim } = themeFrom(opts);
    const key = String(opts.type || 'link').toLowerCase();
    const meta = SOCIAL_MAP[key] || { label: opts.label || key };
    const label = truncate(opts.label || meta.label || 'Link', 120, 13);
    const colorMode = opts.colorMode || 'material';
    const bg = colorMode === 'material' ? P.a1 : colorMode === 'brand' ? P.card : P.c2;
    const fg = colorMode === 'material' ? P.onA1 : colorMode === 'brand' ? P.ink : P.onC2;
    const shape = SHAPES.includes(opts.shape) ? opts.shape : 'pill';

    if (opts.compact === true || opts.compact === '1') {
      // Expressive square shape tile (cookie, octagon, clover, squircle, arch)
      const s = 68;
      const body = `<g transform="translate(${s / 2},${s / 2})">${shapeEl(shape, 29, bg)}${icon(key, 0, 0, 24, fg)}</g>`;
      return wrapSvg(s, s, label, body, { anim, P });
    }
    const h = 44;
    const w = Math.max(108, Math.round(48 + measure(label, 13) + 18));
    const badgeBg = colorMode === 'material' ? P.onA1 : colorMode === 'brand' ? P.a1 : P.a2;
    const badgeFg = colorMode === 'material' ? P.a1 : colorMode === 'brand' ? P.onA1 : P.onA2;
    const body = `<rect width="${w}" height="${h}" rx="22" fill="${bg}"/>
      <g transform="translate(22,${h / 2})">${shapeEl(shape === 'pill' ? 'circle' : shape, 14, badgeBg)}${icon(key, 0, 0, 15, badgeFg)}</g>
      <text x="46" y="${h / 2 + 4.5}" font-family="${FONT_UI}" font-size="13" font-weight="700" fill="${fg}">${esc(label)}</text>`;
    return wrapSvg(w, h, label, body, { anim, P });
  }

  function renderFooter(opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = 840, h = 76;
    const id = uid(`ft-${opts.text || ''}-${P.card}`);
    const text = truncate(stripMd(opts.text) || 'Thanks for stopping by', 420, 13.5);
    const pill = pillChip(0, 0, 38, text, P.card, P.ink, 'sparkle', P.a1, P.onA1);
    const px = (w - pill.w) / 2;
    const sideW = Math.max(40, px - 24);
    const body = [
      wavyProgress(10, h / 2, sideW, 1, P, id + 'l', anim, { amp: 4, strokeWidth: 3, thumb: false, color: P.a1 }),
      wavyProgress(px + pill.w + 14, h / 2, sideW, 1, P, id + 'r', anim, { amp: 4, strokeWidth: 3, thumb: false, color: P.a3 }),
      `<g transform="translate(${px.toFixed(1)},${(h - 38) / 2})">${pill.svg}</g>`,
    ].join('');
    return wrapSvg(w, h, text, body, { anim, P });
  }

  function renderError(message, opts = {}) {
    const { P } = themeFrom(opts);
    const w = 480, h = 116;
    const lines = wrapLines(message || 'Unable to load GitHub data.', w - 96, 13, 2);
    const body = [
      `<rect width="${w}" height="${h}" rx="28" fill="${P.card}"/>`,
      `<g transform="translate(46,${h / 2})">${shapeEl('cookie', 22, P.a4)}${icon('bolt', 0, 0, 20, P.onA4)}</g>`,
      `<text x="82" y="46" font-family="${FONT_DISP}" font-size="16" font-weight="800" fill="${P.ink}">README You</text>`,
      ...lines.map((l, i) => `<text x="82" y="${66 + i * 18}" font-family="${FONT_UI}" font-size="12.5" fill="${P.muted}">${esc(l)}</text>`),
    ].join('');
    return wrapSvg(w, h, 'Error', body, { anim: false, P });
  }

  const api = {
    renderBento, renderHero, renderStats, renderLangs, renderStreak,
    renderQuote, renderAbout, renderStack, renderRepo, renderSocial,
    renderFooter, renderError, SHAPES, normSeed, normVariant,
  };
  global.Widgets = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
