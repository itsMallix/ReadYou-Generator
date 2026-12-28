/* ==========================================================================
   READYOU — Material 3 Expressive / Pixel / Caelestia SVG widget renderer
   Universal module: runs in browser (window.Widgets) and Node.js (Vercel API).
   Zero external runtime deps; GitHub-safe SVG (no <script>, no external fonts,
   no external <image href>). Official tech logos are inlined as monochrome
   <path> tinted in the active Material You palette.
   ========================================================================== */
(function (global) {
  'use strict';

  const M3 = (typeof module !== 'undefined' && module.exports) ? require('./color.js') : global.M3;
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : global.RY_DATA;
  const SKILL_LABEL = Object.fromEntries((DATA && DATA.SKILLS) || []);
  const SOCIAL_MAP = Object.fromEntries(((DATA && DATA.SOCIALS) || []).map(s => [s.key, s]));
  const LANG_MAP = (DATA && DATA.LANG_MAP) || {};

  const FONT_UI = "ui-rounded,'SF Pro Rounded','Nunito','Rubik','Segoe UI',system-ui,-apple-system,sans-serif";
  const FONT_DISP = "'Gabarito',ui-rounded,'SF Pro Rounded','Rubik','Segoe UI',system-ui,sans-serif";
  const FONT_MONO = "'JetBrains Mono',ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace";

  const VARIANT_ALIAS = { ts: 'tonalSpot', vb: 'vibrant', ex: 'expressive', fd: 'fidelity', mo: 'monochrome' };
  const SHAPES = ['cookie', 'hexagon', 'clover', 'flower', 'burst', 'softburst', 'star4', 'shield', 'leaf', 'droplet', 'bun', 'pentagon', 'octagon', 'squircle', 'circle', 'arch', 'gem', 'pill'];
  const SPIN_SHAPES = new Set(['cookie', 'burst', 'softburst', 'flower', 'clover', 'star4']);
  const RANK_STYLE_IDS = new Set(['dial', 'arc', 'meter', 'liquid', 'impulse', 'matrix', 'crest']);
  const SAFE_PATH_RE = /^M[0-9eE.,+\-\sAaCcHhLlMmQqSsTtVvZz]+$/;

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
  const normShape = (s, fallback = 'cookie') => (SHAPES.includes(s) ? s : fallback);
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
  function stripLeadEmoji(s) {
    return String(s || '').replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\u2600-\u27BF\s]+/u, '').trim();
  }
  function langToId(name) {
    if (!name) return '';
    return LANG_MAP[name] || String(name).toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  function charWidth(ch) {
    if (' ilIjtfr1.,;:\'|!'.includes(ch)) return 0.34;
    if ('mwMW@#%&QOG'.includes(ch)) return 0.82;
    if (ch >= 'A' && ch <= 'Z') return 0.68;
    if (ch.codePointAt(0) > 0x2000) return 1.05;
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
  function safeDataUri(uri) {
    const s = String(uri || '').trim();
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s) ? s : '';
  }

  /* ---------------- Natural image dimensions from base64 data URI (zero deps) ---------------- */
  const DIM_CACHE = new Map();
  function decodeB64Prefix(b64, maxBytes = 98304) {
    const maxChars = Math.min(b64.length, Math.ceil(maxBytes / 3) * 4);
    const slice = b64.slice(0, maxChars - (maxChars % 4));
    if (typeof Buffer !== 'undefined') return Buffer.from(slice, 'base64');
    const bin = atob(slice);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function parseImageDims(uri) {
    if (!uri) return null;
    const key = `${uri.length}:${uri.slice(0, 64)}:${uri.slice(-24)}`;
    if (DIM_CACHE.has(key)) return DIM_CACHE.get(key);
    const comma = uri.indexOf(',');
    if (comma < 0) return null;
    let res = null;
    try {
      const b = decodeB64Prefix(uri.slice(comma + 1));
      if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) {
        // PNG
        res = {
          w: ((b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19]) >>> 0,
          h: ((b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]) >>> 0,
        };
      } else if (b.length >= 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
        // GIF
        res = { w: b[6] | (b[7] << 8), h: b[8] | (b[9] << 8) };
      } else if (b.length >= 30 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46
        && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
        // WebP
        const c3 = b[15];
        if (b[12] === 0x56 && b[13] === 0x50 && b[14] === 0x38) {
          if (c3 === 0x20) {
            res = { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff };
          } else if (c3 === 0x4C) {
            const bits = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0;
            res = { w: (bits & 0x3fff) + 1, h: ((bits >>> 14) & 0x3fff) + 1 };
          } else if (c3 === 0x58) {
            res = { w: (b[24] | (b[25] << 8) | (b[26] << 16)) + 1, h: (b[27] | (b[28] << 8) | (b[29] << 16)) + 1 };
          }
        }
      } else if (b.length >= 4 && b[0] === 0xFF && b[1] === 0xD8) {
        // JPEG
        let i = 2;
        while (i + 3 < b.length) {
          if (b[i] !== 0xFF) { i++; continue; }
          while (i < b.length && b[i] === 0xFF) i++;
          if (i >= b.length) break;
          const m = b[i++];
          if (m === 0xD9 || m === 0xDA) break;
          if ((m >= 0xD0 && m <= 0xD8) || m === 0x01) continue;
          if (i + 1 >= b.length) break;
          const segLen = (b[i] << 8) | b[i + 1];
          if (segLen < 2) break;
          const isSof = (m >= 0xC0 && m <= 0xC3) || (m >= 0xC5 && m <= 0xC7) || (m >= 0xC9 && m <= 0xCB) || (m >= 0xCD && m <= 0xCF);
          if (isSof && i + 6 < b.length) {
            res = { h: (b[i + 3] << 8) | b[i + 4], w: (b[i + 5] << 8) | b[i + 6] };
            break;
          }
          i += segLen;
        }
      }
      if (!res || !(res.w > 0 && res.h > 0 && res.w <= 32768 && res.h <= 32768)) res = null;
    } catch {
      res = null;
    }
    if (DIM_CACHE.size >= 80) {
      const first = DIM_CACHE.keys().next().value;
      if (first !== undefined) DIM_CACHE.delete(first);
    }
    DIM_CACHE.set(key, res);
    return res;
  }

  /** Draw a positioned & zoomed <image> centered at (0,0) inside a clip frame of size fw x fh.
      posX/posY in [-50, 50] (+ moves image right/down); zoom in [100, 250] (%). */
  function drawFramedImage(uri, fw, fh, { fit = 'cover', posX = 0, posY = 0, zoom = 100 } = {}) {
    const px = clamp(Number(posX) || 0, -50, 50);
    const py = clamp(Number(posY) || 0, -50, 50);
    const z = clamp(Number(zoom) || 100, 100, 250) / 100;
    const isContain = fit === 'contain';
    const dims = parseImageDims(uri);
    if (!dims && px === 0 && py === 0 && z === 1) {
      const par = isContain ? 'xMidYMid meet' : 'xMidYMid slice';
      return `<image href="${uri}" x="${(-fw / 2).toFixed(1)}" y="${(-fh / 2).toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" preserveAspectRatio="${par}"/>`;
    }
    const natW = dims ? dims.w : fw;
    const natH = dims ? dims.h : fh;
    const baseScale = isContain ? Math.min(fw / natW, fh / natH) : Math.max(fw / natW, fh / natH);
    const rw = natW * baseScale * z;
    const rh = natH * baseScale * z;
    const maxPanX = Math.max(fw * 0.35, (rw - fw) / 2);
    const maxPanY = Math.max(fh * 0.35, (rh - fh) / 2);
    const dx = (px / 50) * maxPanX;
    const dy = (py / 50) * maxPanY;
    const par = dims ? 'xMidYMid meet' : (isContain ? 'xMidYMid meet' : 'xMidYMid slice');
    return `<image href="${uri}" x="${(dx - rw / 2).toFixed(1)}" y="${(dy - rh / 2).toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" preserveAspectRatio="${par}"/>`;
  }

  /* ---------------- 12 M3 Expressive shape paths (centered at 0,0) ---------------- */
  function cookiePath(r, lobes = 10, amp = 0.085, steps = null, rot = 0) {
    const n = steps || (r < 12 ? 36 : r < 36 ? 60 : 88);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const rad = r * (1 - amp) + r * amp * Math.cos(lobes * (t - rot));
      pts.push(`${(rad * Math.cos(t)).toFixed(1)},${(rad * Math.sin(t)).toFixed(1)}`);
    }
    return `M${pts[0]}L${pts.slice(1).join('L')}Z`;
  }

  function roundedPolyPath(r, sides = 6, cornerR = 14, rot = -Math.PI / 2) {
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
      const cr = Math.min(cornerR, l1 * 0.46, l2 * 0.46);
      const p1x = curr[0] + (v1x / l1) * cr, p1y = curr[1] + (v1y / l1) * cr;
      const p2x = curr[0] + (v2x / l2) * cr, p2y = curr[1] + (v2y / l2) * cr;
      d += (i === 0 ? `M${p1x.toFixed(1)},${p1y.toFixed(1)}` : `L${p1x.toFixed(1)},${p1y.toFixed(1)}`);
      d += `Q${curr[0].toFixed(1)},${curr[1].toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}`;
    }
    return d + 'Z';
  }

  function rectPath(w, h, rx) {
    const x = -w / 2, y = -h / 2, r = Math.min(rx, w / 2, h / 2);
    return `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
  }

  function archPath(w, h, rb) {
    const x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2, rt = Math.min(w / 2, h - rb);
    return `M${x0 + rt},${y0}A${rt},${rt} 0 0 1 ${x1},${y0 + rt}L${x1},${y1 - rb}Q${x1},${y1} ${x1 - rb},${y1}L${x0 + rb},${y1}Q${x0},${y1} ${x0},${y1 - rb}L${x0},${y0 + rt}A${rt},${rt} 0 0 1 ${x0 + rt},${y0}Z`;
  }

  function sparklePath(r) {
    const q = r * 0.18;
    return `M0,${-r}C${q},${-q} ${q},${-q} ${r},0C${q},${q} ${q},${q} 0,${r}C${-q},${q} ${-q},${q} ${-r},0C${-q},${-q} ${-q},${-q} 0,${-r}Z`;
  }

  function shieldPath(r) {
    const w = r * 0.9, top = -r * 0.92, mid = r * 0.12, bot = r * 0.96;
    return `M0,${top.toFixed(1)}C${(w * 0.52).toFixed(1)},${top.toFixed(1)} ${w.toFixed(1)},${(-r * 0.78).toFixed(1)} ${w.toFixed(1)},${(-r * 0.44).toFixed(1)}V${mid.toFixed(1)}C${w.toFixed(1)},${(r * 0.58).toFixed(1)} ${(w * 0.42).toFixed(1)},${(r * 0.86).toFixed(1)} 0,${bot.toFixed(1)}C${(-w * 0.42).toFixed(1)},${(r * 0.86).toFixed(1)} ${(-w).toFixed(1)},${(r * 0.58).toFixed(1)} ${(-w).toFixed(1)},${mid.toFixed(1)}V${(-r * 0.44).toFixed(1)}C${(-w).toFixed(1)},${(-r * 0.78).toFixed(1)} ${(-w * 0.52).toFixed(1)},${top.toFixed(1)} 0,${top.toFixed(1)}Z`;
  }

  function leafPath(r) {
    const s = r * 0.92, big = r * 0.88, sm = r * 0.28;
    return `M${(-s + big).toFixed(1)},${(-s).toFixed(1)}H${(s - sm).toFixed(1)}A${sm.toFixed(1)},${sm.toFixed(1)} 0 0 1 ${s.toFixed(1)},${(-s + sm).toFixed(1)}V${(s - big).toFixed(1)}A${big.toFixed(1)},${big.toFixed(1)} 0 0 1 ${(s - big).toFixed(1)},${s.toFixed(1)}H${(-s + sm).toFixed(1)}A${sm.toFixed(1)},${sm.toFixed(1)} 0 0 1 ${(-s).toFixed(1)},${(s - sm).toFixed(1)}V${(-s + big).toFixed(1)}A${big.toFixed(1)},${big.toFixed(1)} 0 0 1 ${(-s + big).toFixed(1)},${(-s).toFixed(1)}Z`;
  }

  function dropletPath(r) {
    const w = r * 0.88, top = -r * 0.98, bot = r * 0.94, cy = r * 0.14;
    return `M0,${top.toFixed(1)}C${(w * 0.28).toFixed(1)},${(-r * 0.62).toFixed(1)} ${w.toFixed(1)},${(-r * 0.28).toFixed(1)} ${w.toFixed(1)},${cy.toFixed(1)}A${w.toFixed(1)},${(bot - cy).toFixed(1)} 0 0 1 0,${bot.toFixed(1)}A${w.toFixed(1)},${(bot - cy).toFixed(1)} 0 0 1 ${(-w).toFixed(1)},${cy.toFixed(1)}C${(-w).toFixed(1)},${(-r * 0.28).toFixed(1)} ${(-w * 0.28).toFixed(1)},${(-r * 0.62).toFixed(1)} 0,${top.toFixed(1)}Z`;
  }

  function bunPath(r) {
    const w = r * 0.94, h = r * 0.92, notch = r * 0.72, rr = r * 0.44;
    return `M${(-w + rr).toFixed(1)},${(-h).toFixed(1)}H${(w - rr).toFixed(1)}A${rr.toFixed(1)},${rr.toFixed(1)} 0 0 1 ${w.toFixed(1)},${(-h + rr).toFixed(1)}C${w.toFixed(1)},${(-r * 0.14).toFixed(1)} ${notch.toFixed(1)},${(-r * 0.06).toFixed(1)} ${notch.toFixed(1)},0C${notch.toFixed(1)},${(r * 0.06).toFixed(1)} ${w.toFixed(1)},${(r * 0.14).toFixed(1)} ${w.toFixed(1)},${(h - rr).toFixed(1)}A${rr.toFixed(1)},${rr.toFixed(1)} 0 0 1 ${(w - rr).toFixed(1)},${h.toFixed(1)}H${(-w + rr).toFixed(1)}A${rr.toFixed(1)},${rr.toFixed(1)} 0 0 1 ${(-w).toFixed(1)},${(h - rr).toFixed(1)}C${(-w).toFixed(1)},${(r * 0.14).toFixed(1)} ${(-notch).toFixed(1)},${(r * 0.06).toFixed(1)} ${(-notch).toFixed(1)},0C${(-notch).toFixed(1)},${(-r * 0.06).toFixed(1)} ${(-w).toFixed(1)},${(-r * 0.14).toFixed(1)} ${(-w).toFixed(1)},${(-h + rr).toFixed(1)}A${rr.toFixed(1)},${rr.toFixed(1)} 0 0 1 ${(-w + rr).toFixed(1)},${(-h).toFixed(1)}Z`;
  }

  function shapePath(shape, r) {
    switch (shape) {
      case 'cookie': return cookiePath(r, 10, 0.085);
      case 'burst': return cookiePath(r, 14, 0.065);
      case 'softburst': return cookiePath(r, 8, 0.125, null, Math.PI / 8);
      case 'star4': return cookiePath(r, 4, 0.22, null, 0);
      case 'clover': return cookiePath(r, 4, 0.16, null, Math.PI / 4);
      case 'flower': return cookiePath(r, 6, 0.125);
      case 'shield': return shieldPath(r);
      case 'leaf': return leafPath(r);
      case 'droplet': return dropletPath(r);
      case 'bun': return bunPath(r);
      case 'hexagon': return roundedPolyPath(r * 1.03, 6, r * 0.36, 0);
      case 'pentagon': return roundedPolyPath(r * 1.05, 5, r * 0.38, -Math.PI / 2);
      case 'octagon': return roundedPolyPath(r * 1.02, 8, r * 0.28, Math.PI / 8);
      case 'triangle': return roundedPolyPath(r * 1.08, 3, r * 0.44, -Math.PI / 2);
      case 'gem':
      case 'diamond': return roundedPolyPath(r * 1.04, 4, r * 0.36, 0);
      case 'arch': return archPath(r * 1.82, r * 1.92, r * 0.34);
      case 'circle': return `M${r},0A${r},${r} 0 1 0 ${-r},0A${r},${r} 0 1 0 ${r},0Z`;
      case 'pill': return rectPath(r * 2.3, r * 1.62, r * 0.81);
      case 'squircle':
      default: return rectPath(r * 1.84, r * 1.84, r * 0.58);
    }
  }

  function shapeEl(shape, r, fill, extra = '') {
    return `<path d="${shapePath(shape, r)}" fill="${fill}" ${extra}/>`;
  }

  /** Caelestia-style rounded polygon / shape filled from bottom with wavy liquid. */
  function liquidShape(shape, r, pct, bg, fill, id, anim = true) {
    const p = clamp(pct, 0.1, 0.96);
    const clipId = `${id}-lq`;
    const topY = r - 2 * r * p;
    const amp = Math.max(2.2, r * 0.065);
    const wl = Math.max(20, r * 1.05);
    const half = wl / 2;
    const steps = Math.ceil((r * 2 + wl * 2) / half) + 1;
    const k = half * 0.4;
    let d = `M${(-r - wl).toFixed(1)},${topY.toFixed(1)}`;
    for (let i = 0; i < steps; i++) {
      const x0 = -r - wl + i * half, x1 = x0 + half;
      const dir = i % 2 === 0 ? -1 : 1;
      d += `C${(x0 + k).toFixed(1)},${(topY + dir * amp).toFixed(1)} ${(x1 - k).toFixed(1)},${(topY + dir * amp).toFixed(1)} ${x1.toFixed(1)},${topY.toFixed(1)}`;
    }
    d += `V${(r + 12).toFixed(1)}H${(-r - wl).toFixed(1)}Z`;
    const cls = anim ? ' class="wave-slow"' : '';
    return `<defs><clipPath id="${clipId}">${shapeEl(shape, r, '#fff')}</clipPath></defs>
      ${shapeEl(shape, r, bg)}
      <g clip-path="url(#${clipId})">
        <path d="${d}" fill="${fill}" opacity="0.34" transform="translate(8,3)"/>
        <path d="${d}" fill="${fill}" opacity="0.88"${cls}/>
      </g>`;
  }

  /** Caelestia-style circular arc progress gauge (centered at 0,0). */
  function arcGauge(r, sw, pct, track, fill, openDeg = 76) {
    const p = clamp(pct, 0.03, 1);
    const sweep = 360 - openDeg;
    const circ = 2 * Math.PI * r;
    const arcLen = circ * (sweep / 360);
    const valLen = arcLen * p;
    const startAngle = 90 + openDeg / 2;
    return `<g transform="rotate(${startAngle})">
      <circle r="${r}" fill="none" stroke="${track}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${arcLen.toFixed(1)} ${circ.toFixed(1)}"/>
      <circle r="${r}" fill="none" stroke="${fill}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${valLen.toFixed(1)} ${circ.toFixed(1)}"/>
    </g>`;
  }

  /** Smooth sine-wave path from x=0 to x=width centered around y=0. */
  function wavyPath(width, amp = 3.5, waveLen = 20) {
    const half = waveLen / 2;
    const steps = Math.ceil(width / half) + 2;
    const k = half * 0.38;
    let d = 'M0,0';
    for (let i = 0; i < steps; i++) {
      const x0 = i * half, x1 = (i + 1) * half;
      const dir = i % 2 === 0 ? -1 : 1;
      d += `C${(x0 + k).toFixed(1)},${(dir * amp).toFixed(1)} ${(x1 - k).toFixed(1)},${(dir * amp).toFixed(1)} ${x1.toFixed(1)},0`;
    }
    return d;
  }

  function wavyProgress(x, y, w, ratio, P, id, anim = true, opts = {}) {
    const pct = opts.thumb === false ? clamp(ratio, 0, 1) : clamp(ratio, 0.06, 0.96);
    const amp = opts.amp ?? 3.4;
    const waveLen = opts.waveLen ?? 20;
    const color = opts.color || P.a1;
    const track = opts.track || P.line;
    const sw = opts.strokeWidth ?? 3;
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
      parts.push(`<rect x="${(split - 2.2).toFixed(1)}" y="-8.5" width="4.4" height="17" rx="2.2" fill="${color}"/>`);
    }
    parts.push('</g>');
    return parts.join('');
  }

  function quoteMark(x, y, scale, fill, close = false) {
    // Seamless single-path typographic curly double quotes (“ / ”) — Material 3 rounded style
    const d = 'M0.4,-9.6 C4.1,-9.6 6.4,-6.8 6.4,-2.4 C6.4,3.4 2.7,8.4 -3.1,10.6 C-4.1,11.0 -5.1,10.2 -4.9,9.1 C-4.8,8.4 -4.2,7.9 -3.4,7.5 C-0.6,6.0 1.0,3.8 1.4,1.3 C0.9,1.5 0.3,1.6 -0.3,1.6 C-3.6,1.6 -6.0,-0.8 -6.0,-4.0 C-6.0,-7.2 -3.3,-9.6 0.4,-9.6 Z';
    const flip = close ? ` scale(${scale})` : ` scale(${-scale},${-scale})`;
    return `<g transform="translate(${x},${y})${flip}" fill="${fill}"><path d="${d}" transform="translate(-8.2,0)"/><path d="${d}" transform="translate(8.2,0)"/></g>`;
  }

  /* ---------------- Display numerals: round / tall / dots (5x7 matrix) ---------------- */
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
    ',': { w: 7.5, sw: 3.1, p: ['M4.2,18.8 L2.6,22.2'], c: [[3.9, 18.8, 1.8]] },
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

  // Compact 4x6 dot-matrix bitmaps (Nothing / image-1 style)
  const DOTS = {
    '0': ['0110', '1001', '1001', '1001', '1001', '0110'],
    '1': ['010', '110', '010', '010', '010', '111'],
    '2': ['0110', '1001', '0010', '0100', '1000', '1111'],
    '3': ['1110', '0001', '0110', '0001', '0001', '1110'],
    '4': ['1001', '1001', '1111', '0001', '0001', '0001'],
    '5': ['1111', '1000', '1110', '0001', '0001', '1110'],
    '6': ['0110', '1000', '1110', '1001', '1001', '0110'],
    '7': ['1111', '0001', '0010', '0100', '0100', '0100'],
    '8': ['0110', '1001', '0110', '1001', '1001', '0110'],
    '9': ['0110', '1001', '0111', '0001', '0001', '0110'],
    '.': ['0', '0', '0', '0', '0', '1'],
    ',': ['0', '0', '0', '0', '1', '1'],
    '+': ['000', '010', '111', '010', '000', '000'],
    '%': ['1001', '0010', '0100', '0100', '1001', '0000'],
    'k': ['100', '101', '110', '110', '101', '101'],
    'K': ['100', '101', '110', '110', '101', '101'],
    'M': ['10001', '11011', '10101', '10001', '10001', '10001'],
    'd': ['001', '001', '011', '101', '101', '011'],
    'y': ['000', '101', '101', '010', '010', '010'],
    'S': ['0111', '1000', '0110', '0001', '0001', '1110'],
    'A': ['0110', '1001', '1111', '1001', '1001', '1001'],
    'B': ['1110', '1001', '1110', '1001', '1001', '1110'],
    'C': ['0111', '1000', '1000', '1000', '1000', '0111'],
    ' ': ['0', '0', '0', '0', '0', '0'],
  };

  function digitsWidth(str, height, style = 'round') {
    const s = String(str);
    if (style === 'dots') {
      const step = height / 6.2;
      let cols = 0;
      for (const ch of s) cols += ((DOTS[ch] || DOTS['0'])[0].length) + 1;
      return Math.max(0, cols - 1) * step;
    }
    const sx = (height / 24) * (style === 'tall' ? 0.68 : 1);
    let total = 0;
    for (const ch of s) total += (GLYPHS[ch] ? GLYPHS[ch].w : 14);
    return Math.max(0, total - 1.5) * sx;
  }

  function drawDigits(str, x, y, height, fill, align = 'left', swBase = 4.35, style = 'round') {
    const s = String(str);
    if (style === 'dots') {
      const step = height / 6.2;
      const r = step * 0.4;
      const totalW = digitsWidth(s, height, 'dots');
      const startX = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;
      let col = 0;
      const out = [`<g transform="translate(${startX.toFixed(1)},${(y + step * 0.55).toFixed(1)})" fill="${fill}">`];
      for (const ch of s) {
        const bm = DOTS[ch] || DOTS['0'];
        for (let row = 0; row < bm.length; row++) {
          for (let c = 0; c < bm[row].length; c++) {
            if (bm[row][c] === '1') {
              out.push(`<circle cx="${((col + c) * step + r).toFixed(1)}" cy="${(row * step).toFixed(1)}" r="${r.toFixed(2)}"/>`);
            }
          }
        }
        col += bm[0].length + 1;
      }
      out.push('</g>');
      return out.join('');
    }
    const sy = height / 24;
    const sx = sy * (style === 'tall' ? 0.68 : 1);
    const totalW = digitsWidth(s, height, style);
    const startX = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;
    let cx = 0;
    const out = [`<g transform="translate(${startX.toFixed(1)},${y.toFixed(1)}) scale(${sx.toFixed(3)},${sy.toFixed(3)})" stroke-linecap="round" stroke-linejoin="round">`];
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

  /* ---------------- Inline vector UI & social icons (24x24 viewBox) ---------------- */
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
    terminal: '<path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm2.5 4.2L5.2 10.5 7.7 13l-2.5 2.5 1.3 1.3L10.3 13zm5.5 6.3h6v-1.8h-6z"/>',
    sparkle: '<path d="M12 2l2.1 6.9L21 11l-6.9 2.1L12 20l-2.1-6.9L3 11l6.9-2.1z"/>',
    bolt: '<path d="M13 2L4 14h6l-1 8 11-13h-6.5z"/>',
    check: '<path d="M9 16.6L4.4 12l1.4-1.4L9 13.8l9.2-9.2 1.4 1.4z"/>',
    arrowUR: '<path d="M7 7h10v10h-2v-6.6l-7.3 7.3-1.4-1.4L13.6 9H7z"/>',
    chevron: '<path d="M9.3 6.3L15 12l-5.7 5.7-1.4-1.4L12.2 12 7.9 7.7z"/>',
    chat: '<path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-5 4V6a2 2 0 0 1 2-2zm3 6v2h10v-2zm0-3v2h7V7z"/>',
    heart: '<path d="M12 20.5l-1.4-1.3C5.4 14.5 2 11.4 2 7.6 2 4.5 4.4 2 7.5 2c1.7 0 3.4.8 4.5 2.1A6 6 0 0 1 16.5 2C19.6 2 22 4.5 22 7.6c0 3.8-3.4 6.9-8.6 11.6z"/>',
    eye: '<path fill-rule="evenodd" d="M12 5C6.5 5 2.1 8.4 1 12c1.1 3.6 5.5 7 11 7s9.9-3.4 11-7c-1.1-3.6-5.5-7-11-7zm0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zm0-7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/>',
    image: '<path fill-rule="evenodd" d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 2v9.6l3.8-4.2 3.4 4 2.4-2.8L19 16.4V5H5zm3.8 4.4A1.7 1.7 0 1 1 8.8 6a1.7 1.7 0 0 1 0 3.4z"/>',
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
    os: '<path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6v2h3v2H7v-2h3v-2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 2v10h16V6H4z"/>',
    wm: '<path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 19.5v-15zm12 0A1.5 1.5 0 0 1 16.5 3h3A1.5 1.5 0 0 1 21 4.5v6a1.5 1.5 0 0 1-1.5 1.5h-3a1.5 1.5 0 0 1-1.5-1.5v-6zm0 9.5a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5v5.5a1.5 1.5 0 0 1-1.5 1.5h-3a1.5 1.5 0 0 1-1.5-1.5V14z"/>',
    palette: '<path d="M12 2a10 10 0 0 0 0 20c1.4 0 2.5-1.1 2.5-2.5 0-.6-.2-1.2-.6-1.6-.4-.4-.6-.9-.6-1.5 0-1.1.9-2 2-2h2.2A4.5 4.5 0 0 0 22 9.9C22 5.4 17.5 2 12 2zM6.5 12a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/>',
    laptop: '<path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11H4V5zm-2 13h20v1.5a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 19.5V18z"/>',
    cpu: '<path d="M9 2h2v2h2V2h2v2h1a2 2 0 0 1 2 2v1h2v2h-2v2h2v2h-2v1a2 2 0 0 1-2 2h-1v2h-2v-2h-2v2H9v-2H8a2 2 0 0 1-2-2v-1H4v-2h2v-2H4V9h2V8a2 2 0 0 1 2-2h1V2zm0 6v8h6V8H9z"/>',
    font: '<path d="M9.6 4h2.8l5.2 16h-2.6l-1.1-3.6H8.1L7 20H4.4L9.6 4zm1.4 3.4L8.9 14h4.2L11 7.4z"/>',
    keyboard: '<path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm2 3v2h2V8H6zm3 0v2h2V8H9zm3 0v2h2V8h-2zm3 0v2h2V8h-2zm-9 3v2h2v-2H6zm3 0v2h2v-2H9zm3 0v2h2v-2h-2zm3 0v2h2v-2h-2zm-7 3v2h8v-2H8z"/>',
    music: '<path d="M12 3a9 9 0 0 0-9 9v6a3 3 0 0 0 3 3h2v-7H5.2A7 7 0 0 1 18.8 14H16v7h2a3 3 0 0 0 3-3v-6a9 9 0 0 0-9-9z"/>',
    coffee: '<path d="M4 5h13a1 1 0 0 1 1 1v1h1.5a2.5 2.5 0 0 1 0 5H18v1a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V5zm14 4v1h1.5a.5.5 0 0 0 0-1H18zM4 20h14v1.8H4V20z"/>',
  };

  // Exact minimal offline fallbacks (24x24) when Simple Icons CDN hasn't responded yet
  const FALLBACK_LOGOS = {
    arch: '<path d="M12 1.8c-.9 2.2-1.6 3.8-2.6 5.9.7.7 1.6 1.5 2.9 2.4-1.4-.6-2.4-1.2-3.2-1.8C7.6 11.4 5.2 16 2 22c3.2-1.8 5.8-2.9 8.3-3.3-.1-.5-.2-1-.2-1.5 0-2 .9-3.5 1.9-3.5s1.9 1.5 1.9 3.5c0 .5-.1 1-.2 1.5 2.5.4 5.1 1.5 8.3 3.3-3.2-6-5.6-10.6-7.1-13.7-.8.6-1.8 1.2-3.2 1.8 1.3-.9 2.2-1.7 2.9-2.4-1-2.1-1.7-3.7-2.6-5.9z"/>',
    vercel: '<path d="M12 2.4L23.2 21.6H.8z"/>',
    vue: '<path d="M2 3h4l6 10.4L18 3h4L12 20.4zm5.8 0h2.8L12 5.4 13.4 3h2.8L12 10.2z"/>',
    flutter: '<path d="M14.3 2L4.2 12.1l3.1 3.1L20.5 2zm0 9.4L8.9 16.8l5.4 5.4h6.2l-5.4-5.4 5.4-5.4z"/>',
    react: '<circle cx="12" cy="12" r="2.1"/><ellipse cx="12" cy="12" rx="10" ry="3.8" fill="none" stroke="currentColor" stroke-width="1.5"/><ellipse cx="12" cy="12" rx="10" ry="3.8" fill="none" stroke="currentColor" stroke-width="1.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="3.8" fill="none" stroke="currentColor" stroke-width="1.5" transform="rotate(120 12 12)"/>',
    kotlin: '<path d="M3 3h18l-9 9 9 9H3z"/>',
    github: ICONS.github,
    bash: ICONS.terminal,
    powershell: ICONS.terminal,
    vite: ICONS.bolt,
  };

  function icon(name, cx, cy, size, fill) {
    const body = ICONS[name] || ICONS.sparkle;
    const sc = size / 24;
    return `<g transform="translate(${(cx - size / 2).toFixed(1)},${(cy - size / 2).toFixed(1)}) scale(${sc.toFixed(3)})" fill="${fill}" color="${fill}">${body}</g>`;
  }

  /** Draw a monochrome Material You tech/language logo centered at (cx, cy). */
  function drawLogo(id, cx, cy, size, fill, logos) {
    const key = String(id || '').toLowerCase().trim();
    const fetched = logos && logos[key];
    if (fetched && SAFE_PATH_RE.test(fetched)) {
      const sc = size / 24;
      return `<g transform="translate(${(cx - size / 2).toFixed(1)},${(cy - size / 2).toFixed(1)}) scale(${sc.toFixed(3)})" fill="${fill}"><path d="${fetched}"/></g>`;
    }
    if (FALLBACK_LOGOS[key]) {
      const sc = size / 24;
      return `<g transform="translate(${(cx - size / 2).toFixed(1)},${(cy - size / 2).toFixed(1)}) scale(${sc.toFixed(3)})" fill="${fill}" color="${fill}">${FALLBACK_LOGOS[key]}</g>`;
    }
    // Crisp monogram fallback (never looks like a broken shape)
    const raw = SKILL_LABEL[key] || key.toUpperCase();
    const abbr = key === 'cpp' ? 'C++' : key === 'cs' ? 'C#' : key.length <= 2 ? key.toUpperCase() : raw.slice(0, 2).toUpperCase();
    const fs = Math.max(8, size * (abbr.length > 2 ? 0.5 : 0.62));
    return `<text x="${cx.toFixed(1)}" y="${(cy + fs * 0.36).toFixed(1)}" text-anchor="middle" font-family="${FONT_DISP}" font-size="${fs.toFixed(1)}" font-weight="800" fill="${fill}">${esc(abbr)}</text>`;
  }

  function bulletIconFor(text, idx) {
    const t = String(text || '').toLowerCase();
    if (/\b(work|build|mak|dev|creat|ship|current|project)\w*/.test(t)) return 'bolt';
    if (/\b(learn|study|explor|read|practic)\w*/.test(t)) return 'sparkle';
    if (/\b(ask|chat|talk|discuss|collab|dm)\w*/.test(t)) return 'chat';
    if (/\b(code|cod|writ|linux|arch|hyprland|rice|nvim|vim|rust|open source|foss)\w*/.test(t)) return 'code';
    if (/\b(based|from|live|locat|city|indonesia|jakarta|jawi)\w*/.test(t)) return 'pin';
    if (/\b(company|team|office|engineer at|working at)\w*/.test(t)) return 'work';
    if (/\b(mail|reach|contact|hire)\w*/.test(t)) return 'email';
    if (/\b(fun|fact|favorite|love|enjoy|music|game|coffee)\w*/.test(t)) return 'heart';
    return ['sparkle', 'bolt', 'code', 'star', 'heart'][idx % 5];
  }

  function computeRank(d) {
    const score = (d.commits || 0) * 1 + (d.stars || 0) * 8 + (d.followers || 0) * 4 + (d.prs || 0) * 10 + (d.repos || 0) * 3 + (d.forks || 0) * 4;
    if (score >= 4000) return { label: 'S', pct: 0.96, tier: 'ELITE', top: 'TOP 2%' };
    if (score >= 1600) return { label: 'A+', pct: 0.88, tier: 'MASTER', top: 'TOP 8%' };
    if (score >= 700) return { label: 'A', pct: 0.78, tier: 'PRO', top: 'TOP 18%' };
    if (score >= 300) return { label: 'B+', pct: 0.66, tier: 'SOLID', top: 'TOP 32%' };
    if (score >= 120) return { label: 'B', pct: 0.54, tier: 'ACTIVE', top: 'TOP 48%' };
    return { label: 'C', pct: 0.42, tier: 'RISING', top: 'NEW' };
  }

  function themeFrom(opts) {
    const seed = normSeed(opts.seed);
    const variant = normVariant(opts.variant || opts.v);
    const dark = opts.mode !== 'light';
    const surface = ['caelestia', 'tinted', 'duo'].includes(opts.surface) ? opts.surface : 'caelestia';
    const digits = ['round', 'dots', 'tall'].includes(opts.digits) ? opts.digits : 'round';
    return { P: M3.widgetPalette(seed, variant, dark, surface), seed, variant, dark, surface, digits, anim: opts.anim !== false && opts.anim !== '0' };
  }

  function wrapSvg(w, h, title, body, opts = {}) {
    const { anim = true, P, frame = false, waveLen = 20 } = opts;
    const pad = frame ? 18 : 0;
    const tw = w + pad * 2, th = h + pad * 2;
    const css = anim ? `
      <style>
        .spin-slow { animation: rySpin 44s linear infinite; }
        .wave-shift { animation: ryWave 2.8s linear infinite; }
        .wave-slow { animation: ryWaveSlow 4.8s linear infinite; }
        @keyframes rySpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes ryWave { from { transform: translateX(0); } to { transform: translateX(-${waveLen}px); } }
        @keyframes ryWaveSlow { from { transform: translateX(0); } to { transform: translateX(-34px); } }
        @media (prefers-reduced-motion: reduce) { .spin-slow, .wave-shift, .wave-slow { animation: none; } }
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
     MODULAR BLOCKS
     ========================================================================== */

  /** Caelestia-fetch style profile card (adapts across Small / Normal / Wide). */
  function blockProfileFetch(w, h, data, opts, P) {
    const skills = Array.isArray(opts.skills) ? opts.skills : String(opts.skills || '').split(',').map(s => s.trim()).filter(Boolean);
    const osPick = ['arch', 'hyprland', 'nix', 'linux', 'ubuntu', 'debian', 'kali', 'apple', 'windows'].find(k => skills.includes(k));
    const topLangId = langToId(data.languages && data.languages[0] && data.languages[0].name);
    const logoId = osPick || topLangId || 'github';
    const langs = (data.languages || []).slice(0, 2).map(l => l.name).join(' / ') || 'None yet';
    const age = data.sinceYear ? `${Math.max(1, new Date().getUTCFullYear() - data.sinceYear)} yr` : '—';
    const handle = data.login || 'username';
    const dots = [P.cardTint, P.a5, P.a1, P.a2, P.a3, P.a4, P.ink];
    const parts = [
      `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
      `<rect x="20" y="18" width="22" height="22" rx="7" fill="${P.a1}"/>`,
      `<text x="31" y="33.5" text-anchor="middle" font-family="${FONT_MONO}" font-size="12" font-weight="800" fill="${P.onA1}">&gt;</text>`,
      `<text x="50" y="33.5" font-family="${FONT_MONO}" font-size="12" font-weight="600" fill="${P.ink}">${esc(truncate(handle + 'fetch.sh', w - 76, 12))}</text>`,
    ];
    if (w <= 360) {
      // Compact vertical fetch card (Small)
      parts.push(drawLogo(logoId, w / 2, 76, 52, P.a1, opts.logos));
      const rows = [
        ['USER', `@${handle}`],
        ['REPO', `${num(data.repos)} · ${num(data.stars)}★`],
        ['LANG', langs],
        ['AGE', age],
      ];
      rows.forEach(([k, v], i) => {
        const y = 120 + i * 18;
        parts.push(`<text x="24" y="${y}" font-family="${FONT_MONO}" font-size="11" font-weight="700" fill="${P.a1}">${k}</text>`);
        parts.push(`<text x="64" y="${y}" font-family="${FONT_MONO}" font-size="11" fill="${P.muted}">:</text>`);
        parts.push(`<text x="76" y="${y}" font-family="${FONT_MONO}" font-size="11" fill="${P.ink}">${esc(truncate(v, w - 98, 11))}</text>`);
      });
      const step = Math.min(26, (w - 48) / dots.length);
      const ds = (w - (dots.length - 1) * step) / 2;
      dots.forEach((c, i) => parts.push(`<circle cx="${(ds + i * step).toFixed(1)}" cy="${h - 20}" r="6" fill="${c}"/>`));
      return parts.join('');
    }
    const snug = w < 470;
    const logoSize = snug ? 68 : 96;
    const logoX = snug ? 64 : 96;
    const kx = snug ? 124 : 188;
    const vx = kx + 54;
    const maxValW = Math.max(80, (w > 640 ? w - 180 : w) - vx - 24);
    const rows = [
      ['USER', `@${handle}`],
      ['NAME', truncate(opts.name || data.name || handle, maxValW, 12)],
      ['REPO', `${num(data.repos)} public · ${num(data.stars)} ★`],
      ['LANG', truncate(langs, maxValW, 12)],
      ['LOC', truncate(data.location || data.company || 'Earth', maxValW, 12)],
      ['AGE', data.sinceYear ? `${age} (since ${data.sinceYear})` : age],
    ];
    parts.push(drawLogo(logoId, logoX, h / 2 - 4, logoSize, P.a1, opts.logos));
    rows.forEach(([k, v], i) => {
      const y = 64 + i * 20;
      parts.push(`<text x="${kx}" y="${y}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${P.a1}">${k}</text>`);
      parts.push(`<text x="${kx + 40}" y="${y}" font-family="${FONT_MONO}" font-size="11.5" fill="${P.muted}">:</text>`);
      parts.push(`<text x="${vx}" y="${y}" font-family="${FONT_MONO}" font-size="11.5" fill="${P.ink}">${esc(v)}</text>`);
    });
    const dotStart = w > 640 ? 188 : snug ? 36 : 54;
    dots.forEach((c, i) => parts.push(`<circle cx="${dotStart + i * 26}" cy="${h - 22}" r="7" fill="${c}"/>`));
    if (w > 640) {
      const av = safeDataUri(data.avatarDataUri);
      const id = uid(`fh-${handle}-${P.card}`);
      const ax = w - 104, ay = h / 2, ar = 62;
      const avShape = normShape(opts.avatarShape, 'hexagon');
      const avImgOpts = { fit: opts.avatarFit, posX: opts.avatarX, posY: opts.avatarY, zoom: opts.avatarZoom };
      const avBorder = ['ring', 'double', 'none'].includes(opts.avatarBorder) ? opts.avatarBorder : 'ring';
      const imgW = avShape === 'pill' ? ar * 2.36 : ar * 2;
      parts.push(`<defs><clipPath id="${id}-av">${shapeEl(avShape, ar, '#fff')}</clipPath></defs>`);
      parts.push(`<g transform="translate(${ax},${ay})">`);
      if (avBorder === 'ring') parts.push(shapeEl(avShape, ar + 4, P.a1, 'opacity="0.9"'));
      else if (avBorder === 'double') parts.push(`<g transform="translate(5,5)">${shapeEl(avShape, ar, P.a1, 'opacity="0.58"')}</g>`);
      parts.push(shapeEl(avShape, ar, P.cardAlt));
      if (av) parts.push(`<g clip-path="url(#${id}-av)">${drawFramedImage(av, imgW, ar * 2, avImgOpts)}</g>`);
      else parts.push(icon('github', 0, 0, 44, P.a1));
      parts.push('</g>');
    }
    return parts.join('');
  }

  /** Profile card (adapts across Small <=360, Normal 361..620, Wide >620). */
  function blockProfile(w, h, data, opts, P, anim) {
    if (opts.heroStyle === 'fetch') return blockProfileFetch(w, h, data, opts, P);
    const id = uid(`prof-${data.login}-${w}-${P.card}`);
    const handle = '@' + (data.login || 'username');
    const avatar = safeDataUri(data.avatarDataUri);
    const avShape = normShape(opts.avatarShape, 'hexagon');
    const avImgOpts = { fit: opts.avatarFit, posX: opts.avatarX, posY: opts.avatarY, zoom: opts.avatarZoom };
    const avBorder = ['ring', 'double', 'none'].includes(opts.avatarBorder) ? opts.avatarBorder : 'ring';
    const spin = anim && avBorder === 'ring' && SPIN_SHAPES.has(avShape) ? ' class="spin-slow"' : '';
    const rawName = opts.name || data.name || data.login || 'username';
    const initial = esc((rawName[0] || 'U').toUpperCase());

    if (w <= 360) {
      // Compact vertical centered profile card (Small)
      const ar = 38, acx = w / 2, acy = 60;
      const imgW = avShape === 'pill' ? ar * 2.36 : ar * 2;
      const name = truncate(rawName, w - 36, 20);
      const pill = pillChip(0, 0, 24, truncate(handle, w - 48, 11), P.c1, P.onC1, 'sparkle');
      const borderSvg = avBorder === 'ring'
        ? shapeEl(avShape, ar + 4, P.a1, spin)
        : avBorder === 'double'
          ? `<g transform="translate(4,4)">${shapeEl(avShape, ar, P.a1, 'opacity="0.58"')}</g>`
          : '';
      const parts = [
        `<defs><clipPath id="${id}-av">${shapeEl(avShape, ar, '#fff')}</clipPath>`,
        `<clipPath id="${id}-bg"><rect width="${w}" height="${h}" rx="32"/></clipPath></defs>`,
        `<g clip-path="url(#${id}-bg)"><rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
        `<g transform="translate(${acx},${acy})">${borderSvg}${shapeEl(avShape, ar, P.cardAlt)}${avatar ? `<g clip-path="url(#${id}-av)">${drawFramedImage(avatar, imgW, ar * 2, avImgOpts)}</g>` : `<text y="11" text-anchor="middle" font-family="${FONT_DISP}" font-size="30" font-weight="800" fill="${P.a1}">${initial}</text>`}</g>`,
        `<g transform="translate(${acx - 30},${acy - 28})"><circle r="12" fill="${P.card}"/><circle r="9.5" fill="${P.c1}"/>${icon('github', 0, 0, 11, P.a1)}</g>`,
        `<g transform="translate(${((w - pill.w) / 2).toFixed(1)},110)">${pill.svg}</g>`,
        `<text x="${w / 2}" y="158" text-anchor="middle" font-family="${FONT_DISP}" font-size="19" font-weight="800" fill="${P.ink}">${esc(name)}</text>`,
      ];
      const c1 = pillChip(0, 0, 26, `${num(data.repos)} repos`, P.cardAlt, P.ink, 'book', null, P.a1);
      const c2 = pillChip(0, 0, 26, `${num(data.followers)} flw`, P.cardAlt, P.ink, 'group', null, P.a3);
      const rw = c1.w + 6 + c2.w;
      const sx = (w - rw) / 2;
      parts.push(`<g transform="translate(${sx.toFixed(1)},${h - 46})">${c1.svg}</g>`);
      parts.push(`<g transform="translate(${(sx + c1.w + 6).toFixed(1)},${h - 46})">${c2.svg}</g>`);
      parts.push('</g>');
      return parts.join('');
    }

    const snug = w < 480;
    // Note: name truncation kept consistent with previous behavior for standard widths
    const name = truncate(rawName, w - (snug ? 156 : 210), 32);
    const bio = (opts.bio !== undefined && opts.bio !== null ? opts.bio : data.bio || '').trim();
    const ar = snug ? 44 : 56;
    const imgW = avShape === 'pill' ? ar * 2.36 : ar * 2;
    const acx = snug ? 68 : 88, acy = h / 2;
    const tx = snug ? 134 : 172;
    const bioLines = wrapLines(bio || 'Building things with code & Material You.', w - tx - 24, 13, 2);
    const borderSvg = avBorder === 'ring'
      ? shapeEl(avShape, ar + 5, P.a1, spin)
      : avBorder === 'double'
        ? `<g transform="translate(5,5)">${shapeEl(avShape, ar, P.a1, 'opacity="0.58"')}</g>`
        : '';

    const parts = [
      `<defs><clipPath id="${id}-av">${shapeEl(avShape, ar, '#fff')}</clipPath>`,
      `<clipPath id="${id}-bg"><rect width="${w}" height="${h}" rx="32"/></clipPath></defs>`,
      `<g clip-path="url(#${id}-bg)">`,
      `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
      `<g transform="translate(${w - 36},28)"><path d="${shapePath('clover', 68)}" fill="${P.c1}" opacity="${P.surface === 'caelestia' ? '0.28' : '0.48'}"/></g>`,
      `<g transform="translate(${acx},${acy})">`,
      borderSvg,
      shapeEl(avShape, ar, P.cardAlt),
      avatar
        ? `<g clip-path="url(#${id}-av)">${drawFramedImage(avatar, imgW, ar * 2, avImgOpts)}</g>`
        : `<text y="15" text-anchor="middle" font-family="${FONT_DISP}" font-size="${snug ? 36 : 44}" font-weight="800" fill="${P.a1}">${initial}</text>`,
      '</g>',
      `<g transform="translate(${acx - ar + 12},${acy - ar + 12})"><circle r="14" fill="${P.card}"/><circle r="11.5" fill="${P.c1}"/>${icon('github', 0, 0, 13, P.a1)}</g>`,
    ];

    const pillText = truncate(opts.greeting || handle, w - tx - 28, 11.5);
    const topPill = pillChip(tx, 32, 28, pillText, P.c1, P.onC1, 'sparkle');
    parts.push(`<circle cx="${tx - 9}" cy="56" r="3.2" fill="${P.c1}"/>`);
    parts.push(`<circle cx="${tx - 16}" cy="62" r="2" fill="${P.c1}" opacity="0.7"/>`);
    parts.push(topPill.svg);

    const nameSize = snug ? 22 : name.length > 18 ? 26 : 32;
    parts.push(`<text x="${tx}" y="${snug ? 90 : 96}" font-family="${FONT_DISP}" font-size="${nameSize}" font-weight="800" letter-spacing="-0.6" fill="${P.ink}">${esc(name)}</text>`);
    bioLines.forEach((line, i) => parts.push(`<text x="${tx}" y="${(snug ? 114 : 120) + i * 19}" font-family="${FONT_UI}" font-size="13" fill="${P.muted}">${esc(line)}</text>`));

    const chips = [
      { label: `${num(data.repos)} repos`, icon: 'book', bg: P.cardAlt, fg: P.ink, ic: P.a1 },
      { label: `${num(data.followers)} followers`, icon: 'group', bg: P.cardAlt, fg: P.ink, ic: P.a3 },
    ];
    if (data.location) chips.push({ label: truncate(data.location, 140, 12), icon: 'pin', bg: P.c2, fg: P.onC2, ic: P.onC2 });
    else if (data.company) chips.push({ label: truncate(data.company.replace(/^@/, ''), 140, 12), icon: 'work', bg: P.c2, fg: P.onC2, ic: P.onC2 });
    else if (data.sinceYear) chips.push({ label: `since ${data.sinceYear}`, icon: 'calendar', bg: P.c2, fg: P.onC2, ic: P.onC2 });
    if (w > 640 && data.stars) chips.push({ label: `${num(data.stars)} stars`, icon: 'star', bg: P.c4, fg: P.onC4, ic: P.onC4 });

    let cx = tx;
    const cy = h - 56;
    for (const ch of chips) {
      const built = pillChip(cx, cy, 30, ch.label, ch.bg, ch.fg, ch.icon, null, ch.ic);
      if (cx + built.w > w - 18) break;
      parts.push(built.svg);
      cx += built.w + 8;
    }
    parts.push('</g>');
    return parts.join('');
  }

  /** Segmented radial ring (end-4 / illogical-impulse Hyprland widget aesthetic). */
  function segmentedRing(r, segs, pct, activeCol, trackCol, sw = 4.6) {
    const lit = Math.max(1, Math.round(clamp(pct, 0.05, 1) * segs));
    const step = (Math.PI * 2) / segs;
    const gap = 0.14;
    const out = [];
    for (let i = 0; i < segs; i++) {
      const a0 = -Math.PI / 2 + i * step + gap;
      const a1 = -Math.PI / 2 + (i + 1) * step - gap;
      const x0 = r * Math.cos(a0), y0 = r * Math.sin(a0);
      const x1 = r * Math.cos(a1), y1 = r * Math.sin(a1);
      out.push(`<path d="M${x0.toFixed(1)},${y0.toFixed(1)}A${r.toFixed(1)},${r.toFixed(1)} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}" fill="none" stroke="${i < lit ? activeCol : trackCol}" stroke-width="${sw}" stroke-linecap="round"/>`);
    }
    return out.join('');
  }

  /** Semi-circular speedometer arc with a crisp indicator knob at the active tip (centered at 0,0). */
  function meterGauge(r, sw, pct, track, fill, knobOuter, knobInner, spanDeg = 200) {
    const p = clamp(pct, 0.04, 1);
    const startDeg = 270 - spanDeg / 2;
    const endDeg = startDeg + spanDeg;
    const valDeg = startDeg + spanDeg * p;
    const arcD = (a0Deg, a1Deg) => {
      const a0 = (a0Deg * Math.PI) / 180, a1 = (a1Deg * Math.PI) / 180;
      const x0 = r * Math.cos(a0), y0 = r * Math.sin(a0);
      const x1 = r * Math.cos(a1), y1 = r * Math.sin(a1);
      const large = Math.abs(a1Deg - a0Deg) > 180 ? 1 : 0;
      return `M${x0.toFixed(1)},${y0.toFixed(1)}A${r.toFixed(1)},${r.toFixed(1)} 0 ${large} 1 ${x1.toFixed(1)},${y1.toFixed(1)}`;
    };
    const vr = (valDeg * Math.PI) / 180;
    const kx = r * Math.cos(vr), ky = r * Math.sin(vr);
    return [
      `<path d="${arcD(startDeg, endDeg)}" fill="none" stroke="${track}" stroke-width="${sw}" stroke-linecap="round"/>`,
      `<path d="${arcD(startDeg, valDeg)}" fill="none" stroke="${fill}" stroke-width="${sw}" stroke-linecap="round"/>`,
      `<circle cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="${(sw * 0.72).toFixed(1)}" fill="${knobOuter}"/>`,
      `<circle cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="${(sw * 0.44).toFixed(1)}" fill="${knobInner}"/>`,
    ].join('');
  }

  /** Renders the Rank card in 7 expressive variants (Pixel / Android 16 / Caelestia / Illogical Impulse / Nothing). */
  function drawRankTile(tw, th, rank, rShape, style, P, anim, dStyle, id, wide = false) {
    const spin = anim && SPIN_SHAPES.has(rShape) ? ' class="spin-slow"' : '';
    const pctInt = Math.round(rank.pct * 100);
    const out = [];

    if (wide) {
      const cy = th / 2;
      if (style === 'arc') {
        const rr = Math.min(40, cy - 18);
        const dh = rank.label.length > 1 ? rr * 0.56 : rr * 0.68;
        out.push(`<rect width="${tw.toFixed(1)}" height="${th}" rx="32" fill="${P.card}"/>`);
        out.push(`<g transform="translate(${26 + rr},${cy + 2})">${arcGauge(rr, 8, rank.pct, P.well, P.a1, 78)}${drawDigits(rank.label, 0, -dh / 2, dh, P.ink, 'center', 4.2, dStyle)}<text y="${(rr + 2).toFixed(1)}" text-anchor="middle" font-family="${FONT_MONO}" font-size="9.5" font-weight="800" fill="${P.a1}">${pctInt}%</text></g>`);
        const rx = 26 + rr * 2 + 18;
        out.push(`<g transform="translate(${rx + 8},${cy - 22})">${shapeEl(rShape, 7, P.a1)}</g>`);
        out.push(`<text x="${rx + 22}" y="${cy - 18}" font-family="${FONT_UI}" font-size="10.5" font-weight="800" letter-spacing="1.4" fill="${P.a1}">RANK</text>`);
        out.push(`<text x="${rx}" y="${cy + 6}" font-family="${FONT_DISP}" font-size="20" font-weight="800" fill="${P.ink}">${rank.tier}</text>`);
        out.push(`<text x="${rx}" y="${cy + 24}" font-family="${FONT_UI}" font-size="11" fill="${P.muted}">${rank.top} · GitHub</text>`);
        return out.join('');
      }
      if (style === 'liquid') {
        const rr = Math.min(44, cy - 14);
        const liqLvl = 0.28 + rank.pct * 0.50;
        const dh = rank.label.length > 1 ? rr * 0.58 : rr * 0.72;
        out.push(`<rect width="${tw.toFixed(1)}" height="${th}" rx="32" fill="${P.card}"/>`);
        out.push(`<g transform="translate(${24 + rr},${cy})">${liquidShape(rShape, rr, liqLvl, P.cardAlt, P.a1, id + '-wlq', anim)}${drawDigits(rank.label, 0, -dh / 2 + 2, dh, liqLvl >= 0.48 ? P.onA1 : P.ink, 'center', 4.3, dStyle)}</g>`);
        const rx = 24 + rr * 2 + 16;
        out.push(`<text x="${rx}" y="${cy - 18}" font-family="${FONT_UI}" font-size="10.5" font-weight="800" letter-spacing="1.4" fill="${P.muted}">RANK · ${pctInt}%</text>`);
        const tp = pillChip(rx, cy - 10, 24, rank.tier, P.c1, P.onC1, 'sparkle');
        out.push(tp.svg);
        out.push(wavyProgress(rx, cy + 26, Math.max(60, tw - rx - 20), rank.pct, P, id + '-wwv', anim, { amp: 2.8, strokeWidth: 2.6, thumb: false }));
        return out.join('');
      }
      if (style === 'impulse') {
        const rr = Math.min(39, cy - 18);
        const dh = rank.label.length > 1 ? rr * 0.56 : rr * 0.68;
        out.push(`<rect x="0.7" y="0.7" width="${(tw - 1.4).toFixed(1)}" height="${th - 1.4}" rx="28" fill="${P.card}" stroke="${P.line}" stroke-width="1.4"/>`);
        out.push(`<g transform="translate(${24 + rr},${cy})">${segmentedRing(rr, 16, rank.pct, P.a1, P.well, 4.4)}${drawDigits(rank.label, 0, -dh / 2, dh, P.ink, 'center', 4.1, dStyle)}</g>`);
        const rx = 24 + rr * 2 + 16;
        out.push(`<circle cx="${rx + 4}" cy="${cy - 22}" r="3.2" fill="${P.a4}"/>`);
        out.push(`<text x="${rx + 13}" y="${cy - 18}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1" fill="${P.a1}">RANK // ${rank.tier}</text>`);
        out.push(`<text x="${rx}" y="${cy + 3}" font-family="${FONT_MONO}" font-size="11.5" fill="${P.muted}">${rank.top} (${pctInt}%)</text>`);
        const segs = 10, bw = Math.min(9.5, (tw - rx - 22 - (segs - 1) * 3.5) / segs);
        const lit = Math.round(rank.pct * segs);
        for (let i = 0; i < segs; i++) {
          out.push(`<rect x="${(rx + i * (bw + 3.5)).toFixed(1)}" y="${cy + 16}" width="${bw.toFixed(1)}" height="10" rx="4" fill="${i < lit ? P.a1 : P.well}"/>`);
        }
        return out.join('');
      }
      if (style === 'meter') {
        const rr = Math.min(42, cy - 12), cx = 24 + rr, my = cy + 12;
        const dh = rank.label.length > 1 ? 22 : 28;
        out.push(`<rect width="${tw.toFixed(1)}" height="${th}" rx="32" fill="${P.card}"/>`);
        out.push(`<g transform="translate(${cx},${my})">${meterGauge(rr, 8.5, rank.pct, P.well, P.a1, P.card, P.a4, 204)}${drawDigits(rank.label, 0, -dh * 0.65, dh, P.ink, 'center', 4.3, dStyle)}</g>`);
        const rx = cx + rr + 18, barW = Math.max(64, tw - rx - 22);
        out.push(`<g transform="translate(${rx + 7},${cy - 22})">${shapeEl(rShape, 6.5, P.a4)}</g>`);
        out.push(`<text x="${rx + 20}" y="${cy - 18}" font-family="${FONT_UI}" font-size="10.5" font-weight="800" letter-spacing="1.4" fill="${P.muted}">RANK · ${pctInt}%</text>`);
        out.push(`<text x="${rx}" y="${cy + 7}" font-family="${FONT_DISP}" font-size="21" font-weight="800" fill="${P.ink}">${rank.tier}</text>`);
        const fillW = Math.max(12, barW * rank.pct);
        out.push(`<rect x="${rx}" y="${cy + 20}" width="${barW.toFixed(1)}" height="8" rx="4" fill="${P.well}"/>`);
        out.push(`<rect x="${rx}" y="${cy + 20}" width="${fillW.toFixed(1)}" height="8" rx="4" fill="${P.a1}"/>`);
        out.push(`<circle cx="${(rx + fillW - 4).toFixed(1)}" cy="${cy + 24}" r="3.5" fill="${P.a4}"/>`);
        return out.join('');
      }
      if (style === 'matrix') {
        const rr = Math.min(40, cy - 16), cx = 24 + rr;
        out.push(`<rect x="0.7" y="0.7" width="${(tw - 1.4).toFixed(1)}" height="${th - 1.4}" rx="32" fill="${P.card}" stroke="${P.line}" stroke-width="1.2"/>`);
        const dots = 20, lit = Math.round(rank.pct * dots);
        for (let i = 0; i < dots; i++) {
          const a = -Math.PI / 2 + (i / dots) * Math.PI * 2;
          out.push(`<circle cx="${(cx + rr * Math.cos(a)).toFixed(1)}" cy="${(cy + rr * Math.sin(a)).toFixed(1)}" r="${i < lit ? 3.2 : 1.9}" fill="${i < lit ? P.a1 : P.line}"/>`);
        }
        const dh = rank.label.length > 1 ? 20 : 25;
        out.push(drawDigits(rank.label, cx, cy - dh / 2, dh, P.ink, 'center', 4.1, 'dots'));
        const rx = cx + rr + 18;
        out.push(`<text x="${rx}" y="${cy - 18}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.2" fill="${P.a1}">RANK // ${rank.top}</text>`);
        out.push(drawDigits(`${pctInt}%`, rx, cy - 8, 22, P.ink, 'left', 4.0, 'dots'));
        const rowDots = 10, rowLit = Math.round(rank.pct * rowDots);
        for (let i = 0; i < rowDots; i++) {
          out.push(`<circle cx="${(rx + 4 + i * 11).toFixed(1)}" cy="${cy + 26}" r="${i < rowLit ? 3.5 : 2.1}" fill="${i < rowLit ? P.a4 : P.line}"/>`);
        }
        return out.join('');
      }
      if (style === 'crest') {
        const rr = Math.min(40, cy - 16), cx = 28 + rr;
        const dh = rank.label.length > 1 ? rr * 0.56 : rr * 0.68;
        out.push(`<rect width="${tw.toFixed(1)}" height="${th}" rx="32" fill="${P.card}"/>`);
        out.push(`<g transform="translate(${cx},${cy})">${shapeEl(rShape, rr + 6, P.c1)}<g transform="translate(4,4)">${shapeEl(rShape, rr, P.a3, 'opacity="0.45"')}</g>${shapeEl(rShape, rr, P.a1)}${drawDigits(rank.label, 0, -dh / 2, dh, P.onA1, 'center', 4.4, dStyle)}</g>`);
        out.push(`<g transform="translate(${cx + rr + 2},${cy - rr + 4})"><path d="${sparklePath(7)}" fill="${P.a4}"/></g>`);
        const rx = cx + rr + 18;
        out.push(`<text x="${rx}" y="${cy - 18}" font-family="${FONT_UI}" font-size="10.5" font-weight="800" letter-spacing="1.4" fill="${P.muted}">RANK BADGE</text>`);
        out.push(`<text x="${rx}" y="${cy + 5}" font-family="${FONT_DISP}" font-size="21" font-weight="800" fill="${P.ink}">${rank.tier}</text>`);
        const pChip = pillChip(rx, cy + 14, 24, `${pctInt}% · ${rank.top}`, P.c1, P.onC1);
        out.push(pChip.svg);
        return out.join('');
      }
      // Default 'dial' wide
      const rr = Math.min(48, cy - 16);
      out.push(`<rect width="${tw.toFixed(1)}" height="${th}" rx="32" fill="${P.card}"/>`);
      out.push(`<g transform="translate(${24 + rr},${cy})">${shapeEl(rShape, rr, P.a1, spin)}${drawDigits(rank.label, 0, -rr * 0.34, rr * 0.72, P.onA1, 'center', 4.5, dStyle)}</g>`);
      const rx = 24 + rr * 2 + 18;
      out.push(`<text x="${rx}" y="${cy - 8}" font-family="${FONT_UI}" font-size="11" font-weight="800" letter-spacing="1.4" fill="${P.a1}">RANK</text>`);
      out.push(`<text x="${rx}" y="${cy + 10}" font-family="${FONT_UI}" font-size="12" fill="${P.muted}">GitHub score</text>`);
      out.push(`<rect x="${rx}" y="${cy + 20}" width="72" height="7" rx="3.5" fill="${P.cardAlt}"/>`);
      out.push(`<rect x="${rx}" y="${cy + 20}" width="${(72 * rank.pct).toFixed(1)}" height="7" rx="3.5" fill="${P.a1}"/>`);
      return out.join('');
    }

    // Compact (Small & Normal) tile: tw x th
    const cx = tw / 2, cy = th / 2;
    const dialR = Math.min(tw / 2 - 2, th / 2 - 2, 66);

    if (style === 'arc') {
      const rr = Math.min(tw / 2 - 20, th / 2 - 22, 46);
      const dh = rank.label.length > 1 ? rr * 0.56 : rr * 0.72;
      out.push(`<rect width="${tw.toFixed(1)}" height="${th}" rx="32" fill="${P.card}"/>`);
      out.push(`<g transform="translate(${cx.toFixed(1)},${(cy - 2).toFixed(1)})">`);
      out.push(shapeEl(rShape, rr * 0.74, P.c1, 'opacity="0.45"'));
      out.push(arcGauge(rr, 8.5, rank.pct, P.well, P.a1, 78));
      out.push(drawDigits(rank.label, 0, -dh / 2, dh, P.ink, 'center', 4.3, dStyle));
      out.push('</g>');
      const pw = Math.min(tw - 28, 74);
      out.push(`<rect x="${(cx - pw / 2).toFixed(1)}" y="${th - 30}" width="${pw}" height="20" rx="10" fill="${P.c1}"/>`);
      out.push(`<text x="${cx.toFixed(1)}" y="${th - 16.5}" text-anchor="middle" font-family="${FONT_MONO}" font-size="9.5" font-weight="800" letter-spacing="1" fill="${P.onC1}">RANK ${pctInt}%</text>`);
      return out.join('');
    }

    if (style === 'liquid') {
      const rr = Math.min(tw / 2 - 16, th / 2 - 16, 50);
      const liqLvl = 0.28 + rank.pct * 0.50;
      const dh = rank.label.length > 1 ? rr * 0.58 : rr * 0.72;
      out.push(`<rect width="${tw.toFixed(1)}" height="${th}" rx="32" fill="${P.card}"/>`);
      out.push(`<g transform="translate(${cx.toFixed(1)},${(cy + 4).toFixed(1)})">`);
      out.push(liquidShape(rShape, rr, liqLvl, P.cardAlt, P.a1, id + '-rlq', anim));
      out.push(drawDigits(rank.label, 0, -dh / 2 + 2, dh, liqLvl >= 0.48 ? P.onA1 : P.ink, 'center', 4.3, dStyle));
      out.push('</g>');
      out.push(`<g transform="translate(${(tw - 30).toFixed(1)},22)"><rect x="-24" y="-11" width="48" height="22" rx="11" fill="${P.card}"/><rect x="-22" y="-9" width="44" height="18" rx="9" fill="${P.c3}"/><text y="3.5" text-anchor="middle" font-family="${FONT_MONO}" font-size="9" font-weight="800" letter-spacing="0.8" fill="${P.onC3}">RANK</text></g>`);
      return out.join('');
    }

    if (style === 'impulse') {
      const rr = Math.min(tw / 2 - 22, th / 2 - 30, 36);
      const dh = rank.label.length > 1 ? rr * 0.58 : rr * 0.74;
      out.push(`<rect x="0.7" y="0.7" width="${(tw - 1.4).toFixed(1)}" height="${th - 1.4}" rx="28" fill="${P.card}" stroke="${P.line}" stroke-width="1.4"/>`);
      out.push(`<circle cx="18" cy="20" r="3" fill="${P.a4}"/>`);
      out.push(`<text x="26" y="23.5" font-family="${FONT_MONO}" font-size="9.5" font-weight="700" letter-spacing="1" fill="${P.muted}">RANK</text>`);
      out.push(`<g transform="translate(${(tw - 22).toFixed(1)},20)">${shapeEl(rShape, 9, P.c1)}${icon('sparkle', 0, 0, 9, P.a1)}</g>`);
      out.push(`<g transform="translate(${cx.toFixed(1)},${(cy + 3).toFixed(1)})">${segmentedRing(rr, 16, rank.pct, P.a1, P.well, 4.4)}${drawDigits(rank.label, 0, -dh / 2, dh, P.ink, 'center', 4.2, dStyle)}</g>`);
      out.push(`<text x="${cx.toFixed(1)}" y="${th - 11}" text-anchor="middle" font-family="${FONT_MONO}" font-size="9" font-weight="700" letter-spacing="0.9" fill="${P.a1}">${rank.tier} · ${pctInt}%</text>`);
      return out.join('');
    }

    if (style === 'meter') {
      const rr = Math.min(tw / 2 - 18, th / 2 - 22, 46);
      const my = cy + 12;
      const dh = rank.label.length > 1 ? 24 : 30;
      out.push(`<rect width="${tw.toFixed(1)}" height="${th}" rx="32" fill="${P.card}"/>`);
      out.push(`<g transform="translate(${(cx - 22).toFixed(1)},21)">${shapeEl(rShape, 5.5, P.a4)}</g>`);
      out.push(`<text x="${(cx - 10).toFixed(1)}" y="24.5" font-family="${FONT_UI}" font-size="9.5" font-weight="800" letter-spacing="1.4" fill="${P.muted}">RANK</text>`);
      out.push(`<g transform="translate(${cx.toFixed(1)},${my.toFixed(1)})">${meterGauge(rr, 8.5, rank.pct, P.well, P.a1, P.card, P.a4, 204)}${drawDigits(rank.label, 0, -dh * 0.65, dh, P.ink, 'center', 4.4, dStyle)}</g>`);
      const pw = Math.min(tw - 22, 92);
      out.push(`<rect x="${(cx - pw / 2).toFixed(1)}" y="${th - 31}" width="${pw}" height="21" rx="10.5" fill="${P.c1}"/>`);
      out.push(`<text x="${cx.toFixed(1)}" y="${th - 17}" text-anchor="middle" font-family="${FONT_MONO}" font-size="9" font-weight="800" letter-spacing="0.8" fill="${P.onC1}">${rank.tier} · ${pctInt}%</text>`);
      return out.join('');
    }

    if (style === 'matrix') {
      const rr = Math.min(tw / 2 - 20, th / 2 - 24, 44);
      out.push(`<rect x="0.7" y="0.7" width="${(tw - 1.4).toFixed(1)}" height="${th - 1.4}" rx="32" fill="${P.card}" stroke="${P.line}" stroke-width="1.2"/>`);
      const dots = 20, lit = Math.round(rank.pct * dots);
      for (let i = 0; i < dots; i++) {
        const a = -Math.PI / 2 + (i / dots) * Math.PI * 2;
        out.push(`<circle cx="${(cx + rr * Math.cos(a)).toFixed(1)}" cy="${(cy - 4 + rr * Math.sin(a)).toFixed(1)}" r="${i < lit ? 3.1 : 1.8}" fill="${i < lit ? P.a1 : P.line}"/>`);
      }
      out.push(`<g transform="translate(${cx.toFixed(1)},${(cy - 4 - rr).toFixed(1)})">${shapeEl(rShape, 4.5, P.a4)}</g>`);
      const dh = rank.label.length > 1 ? 22 : 28;
      out.push(drawDigits(rank.label, cx, cy - 4 - dh / 2, dh, P.ink, 'center', 4.1, 'dots'));
      out.push(`<text x="${cx.toFixed(1)}" y="${th - 13}" text-anchor="middle" font-family="${FONT_MONO}" font-size="9" font-weight="700" letter-spacing="1.2" fill="${P.a1}">RANK·${pctInt}%</text>`);
      return out.join('');
    }

    if (style === 'crest') {
      const rr = Math.min(tw / 2 - 22, th / 2 - 24, 44);
      out.push(`<rect width="${tw.toFixed(1)}" height="${th}" rx="32" fill="${P.card}"/>`);
      out.push(`<g transform="translate(${cx.toFixed(1)},${(cy - 8).toFixed(1)})">`);
      out.push(shapeEl(rShape, rr + 6, P.c1));
      out.push(`<g transform="translate(4,4)">${shapeEl(rShape, rr, P.a3, 'opacity="0.45"')}</g>`);
      out.push(shapeEl(rShape, rr, P.a1));
      const dh = rank.label.length > 1 ? rr * 0.56 : rr * 0.72;
      out.push(drawDigits(rank.label, 0, -dh / 2, dh, P.onA1, 'center', 4.4, dStyle));
      out.push('</g>');
      out.push(`<g transform="translate(${(cx + rr + 2).toFixed(1)},${(cy - rr - 4).toFixed(1)})"><path d="${sparklePath(7)}" fill="${P.a4}"/></g>`);
      out.push(`<g transform="translate(${(cx - rr - 4).toFixed(1)},${(cy + rr - 14).toFixed(1)})"><path d="${sparklePath(5)}" fill="${P.a3}"/></g>`);
      const pw = Math.min(tw - 20, 88);
      out.push(`<rect x="${(cx - pw / 2).toFixed(1)}" y="${th - 30}" width="${pw}" height="22" rx="11" fill="${P.cardAlt}" stroke="${P.card}" stroke-width="2.5"/>`);
      out.push(`<text x="${cx.toFixed(1)}" y="${th - 15.5}" text-anchor="middle" font-family="${FONT_UI}" font-size="9" font-weight="800" letter-spacing="1.1" fill="${P.ink}">RANK · ${rank.tier}</text>`);
      return out.join('');
    }

    // Default 'dial' (Pixel Clock)
    out.push(`<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)})">`);
    out.push(shapeEl(rShape, dialR, P.a1, spin));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const r1 = dialR * (i % 3 === 0 ? 0.72 : 0.77), r2 = dialR * 0.84;
      out.push(`<line x1="${(r1 * Math.cos(a)).toFixed(1)}" y1="${(r1 * Math.sin(a)).toFixed(1)}" x2="${(r2 * Math.cos(a)).toFixed(1)}" y2="${(r2 * Math.sin(a)).toFixed(1)}" stroke="${P.onA1}" stroke-width="${i % 3 === 0 ? 2.2 : 1.3}" stroke-linecap="round" opacity="0.4"/>`);
    }
    out.push(`<text y="${(-dialR * 0.34).toFixed(1)}" text-anchor="middle" font-family="${FONT_UI}" font-size="${dialR < 58 ? 9 : 10}" font-weight="700" letter-spacing="1.5" fill="${P.onA1}" opacity="0.72">RANK</text>`);
    out.push(drawDigits(rank.label, 0, -dialR * 0.22, dialR * 0.62, P.onA1, 'center', 4.5, dStyle));
    out.push(`<rect x="${(-dialR * 0.34).toFixed(1)}" y="${(dialR * 0.5).toFixed(1)}" width="${(dialR * 0.68).toFixed(1)}" height="7" rx="3.5" fill="${P.onA1}" opacity="0.16"/>`);
    out.push(`<rect x="${(-dialR * 0.34).toFixed(1)}" y="${(dialR * 0.5).toFixed(1)}" width="${(dialR * 0.68 * rank.pct).toFixed(1)}" height="7" rx="3.5" fill="${P.onA1}" opacity="0.72"/>`);
    out.push('</g>');
    return out.join('');
  }

  /** Rank + Stars + Commits/Forks trio (adapts across Small, Normal, and Wide strip). */
  function blockHeroSide(w, h, data, opts, P, anim, dStyle) {
    const rank = computeRank(data);
    const rShape = normShape(opts.rankShape, 'cookie');
    const rawStyle = opts.rankStyle === 'capsule' ? 'meter' : opts.rankStyle;
    const rStyle = RANK_STYLE_IDS.has(rawStyle) ? rawStyle : 'dial';
    const id = uid(`sd-${data.login}-${w}-${rStyle}-${rShape}-${P.card}`);
    const effDigits = rStyle === 'matrix' ? 'dots' : dStyle;
    const tileStroke = (rStyle === 'impulse' || rStyle === 'matrix') ? ` stroke="${P.line}" stroke-width="1.3"` : '';
    const tileRx = rStyle === 'impulse' ? 28 : 32;
    const starStr = num(data.stars);
    const hasCommits = data.hasGraph;
    const pillVal = num(hasCommits ? data.commits : data.forks);
    const pillLabel = hasCommits ? 'COMMITS' : 'FORKS';
    const pillSub = hasCommits ? 'past year' : 'total forks';
    const gap = 12;
    const out = [];

    if (w > 620) {
      // Wide: 3 crisp equal horizontal tiles side-by-side
      const tw = (w - gap * 2) / 3;
      const cy = h / 2;
      // 1) Rank wide card
      out.push(drawRankTile(tw, h, rank, rShape, rStyle, P, anim, dStyle, id, true));
      // 2) Stars wide card
      out.push(`<g transform="translate(${(tw + gap).toFixed(1)},0)"><rect x="0.7" y="0.7" width="${(tw - 1.4).toFixed(1)}" height="${h - 1.4}" rx="${tileRx}" fill="${P.card}"${tileStroke}/>`);
      out.push(`<g transform="translate(52,${cy})">${shapeEl('clover', 26, P.a4)}${icon('star', 0, 0, 22, P.onA4)}</g>`);
      out.push(drawDigits(starStr, 96, cy - 22, 34, P.ink, 'left', 4.4, effDigits));
      out.push(`<text x="96" y="${cy + 26}" font-family="${rStyle === 'impulse' || rStyle === 'matrix' ? FONT_MONO : FONT_UI}" font-size="11" font-weight="800" letter-spacing="1.4" fill="${P.muted}">TOTAL STARS</text></g>`);
      // 3) Commits/Forks wide pill
      out.push(`<g transform="translate(${((tw + gap) * 2).toFixed(1)},0)"><rect x="0.7" y="0.7" width="${(tw - 1.4).toFixed(1)}" height="${h - 1.4}" rx="${Math.min(h / 2, 48)}" fill="${P.card}"${tileStroke}/>`);
      out.push(`<g transform="translate(52,${cy})"><circle r="26" fill="${P.a3}"/>${icon(hasCommits ? 'commit' : 'fork', 0, 0, 22, P.onA3)}</g>`);
      out.push(drawDigits(pillVal, 96, cy - 22, 34, P.ink, 'left', 4.3, effDigits));
      out.push(`<text x="96" y="${cy + 26}" font-family="${rStyle === 'impulse' || rStyle === 'matrix' ? FONT_MONO : FONT_UI}" font-size="11" font-weight="800" letter-spacing="1.3" fill="${P.a3}">${pillLabel} · ${pillSub.toUpperCase()}</text></g>`);
      return out.join('');
    }

    // Small / Normal: 2 top tiles + 1 bottom pill scaled smoothly to w x h
    const botH = Math.min(76, Math.max(66, Math.round(h * 0.33)));
    const topH = h - botH - gap;
    const cellW = (w - gap) / 2;

    // 1) Rank tile (7 selectable variants)
    out.push(drawRankTile(cellW, topH, rank, rShape, rStyle, P, anim, dStyle, id, false));

    // 2) Stars squircle
    const sdh = starStr.length > 3 ? 28 : cellW < 140 ? 32 : 38;
    out.push(`<g transform="translate(${(cellW + gap).toFixed(1)},0)">`);
    out.push(`<rect x="0.7" y="0.7" width="${(cellW - 1.4).toFixed(1)}" height="${topH - 1.4}" rx="${tileRx}" fill="${P.card}"${tileStroke}/>`);
    out.push(`<g transform="translate(${(cellW - 30).toFixed(1)},32)">${shapeEl('clover', 18, P.a4)}${icon('star', 0, 0, 16, P.onA4)}</g>`);
    out.push(drawDigits(starStr, 18, topH * 0.4, sdh, P.ink, 'left', 4.4, effDigits));
    out.push(`<text x="18" y="${topH - 22}" font-family="${rStyle === 'impulse' || rStyle === 'matrix' ? FONT_MONO : FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.4" fill="${P.muted}">STARS</text>`);
    out.push('</g>');

    // 3) Bottom pill
    const dh = pillVal.length > 4 || w < 290 ? 26 : 32;
    const py = topH + gap, pcy = botH / 2;
    out.push(`<g transform="translate(0,${py})">`);
    out.push(`<rect x="0.7" y="0.7" width="${w - 1.4}" height="${botH - 1.4}" rx="${botH / 2}" fill="${P.card}"${tileStroke}/>`);
    out.push(`<g transform="translate(${pcy + 2},${pcy})"><circle r="${pcy - 13}" fill="${P.a3}"/>${icon(hasCommits ? 'commit' : 'fork', 0, 0, 20, P.onA3)}</g>`);
    const px = pcy * 2 + 2;
    out.push(drawDigits(pillVal, px, pcy - dh / 2, dh, P.ink, 'left', 4.3, effDigits));
    const vx = px + digitsWidth(pillVal, dh, effDigits) + 10;
    out.push(`<text x="${vx.toFixed(1)}" y="${pcy - 2}" font-family="${rStyle === 'impulse' || rStyle === 'matrix' ? FONT_MONO : FONT_UI}" font-size="10.5" font-weight="800" letter-spacing="1.2" fill="${P.a3}">${pillLabel}</text>`);
    out.push(`<text x="${vx.toFixed(1)}" y="${pcy + 14}" font-family="${FONT_UI}" font-size="10.5" fill="${P.muted}">${pillSub}</text>`);
    if (w >= 290) out.push(`<g transform="translate(${w - 30},${pcy})"><path d="${sparklePath(9)}" fill="${P.a1}" opacity="0.78"/></g>`);
    out.push('</g>');

    return out.join('');
  }

  /** Top Languages card (414x224 or 840x224) — supports liquid (Caelestia), rings, dots (Nothing), blocks (Pixel). */
  function blockLangs(w, h, data, opts, P, anim, dStyle) {
    const id = uid(`lang-${data.login}-${w}-${P.card}`);
    const style = ['liquid', 'rings', 'dots', 'blocks'].includes(opts.langsStyle) ? opts.langsStyle : 'liquid';
    const langs = (data.languages || []).slice(0, 5);
    const pal = [P.a1, P.a4, P.a5, P.a3, P.a2];
    const onPal = [P.onA1, P.onA4, P.onA5, P.onA3, P.onA2];
    const top = langs[0] || { name: 'None yet', pct: 0 };
    const topPct = Math.round(top.pct || 0);
    const out = [`<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`];

    if (style === 'liquid') {
      out.push(`<text x="24" y="36" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5" fill="${P.muted}">TOP LANGUAGES</text>`);
      const maxC = w <= 310 ? 2 : w > 620 ? 5 : 3;
      const count = Math.min(maxC, Math.max(langs.length, 1));
      const shapes = ['pentagon', 'squircle', 'hexagon', 'clover', 'cookie'];
      const pad = 22, cellW = (w - pad * 2) / count;
      const r = Math.min(cellW * 0.43, w > 620 ? 50 : 48, (h - 92) / 2);
      const cy = 48 + (h - 80) / 2;
      for (let i = 0; i < count; i++) {
        const l = langs[i] || { name: '—', pct: 0 };
        const pct = Math.round(l.pct || 0);
        const cx = pad + cellW * (i + 0.5);
        const lid = langToId(l.name);
        out.push(`<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)})">`);
        out.push(liquidShape(shapes[i % shapes.length], r, pct / 100, P.cardAlt, pal[i % pal.length], `${id}-${i}`, anim));
        if (langs[i]) out.push(drawLogo(lid, 0, -r * 0.42, Math.max(14, r * 0.36), pct >= 68 ? onPal[i % onPal.length] : P.ink, opts.logos));
        out.push(drawDigits(`${pct}%`, 0, -r * 0.04, Math.max(16, r * 0.44), pct >= 44 ? onPal[i % onPal.length] : P.ink, 'center', 4.1, dStyle));
        if (i === 0 && langs.length) {
          out.push(`<g transform="translate(${(r * 0.62).toFixed(1)},${(-r * 0.72).toFixed(1)})"><rect x="-15" y="-11" width="30" height="22" rx="11" fill="${P.card}"/><rect x="-13" y="-9" width="26" height="18" rx="9" fill="${P.a1}"/><text y="4" text-anchor="middle" font-family="${FONT_MONO}" font-size="10" font-weight="800" fill="${P.onA1}">#1</text></g>`);
        }
        out.push('</g>');
        out.push(`<text x="${cx.toFixed(1)}" y="${h - 20}" text-anchor="middle" font-family="${FONT_UI}" font-size="11.5" font-weight="600" fill="${P.ink}">${esc(truncate(l.name, cellW - 8, 11.5))}</text>`);
      }
      return out.join('');
    }

    if (style === 'rings') {
      out.push(`<text x="24" y="36" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5" fill="${P.muted}">TOP LANGUAGES</text>`);
      const maxC = w <= 310 ? 2 : w > 620 ? 5 : 3;
      const count = Math.min(maxC, Math.max(langs.length, 1));
      const pad = 22, cellW = (w - pad * 2) / count;
      const r = Math.min(cellW * 0.36, 42, (h - 96) / 2);
      const cy = 46 + (h - 82) / 2;
      for (let i = 0; i < count; i++) {
        const l = langs[i] || { name: '—', pct: 0 };
        const pct = Math.round(l.pct || 0);
        const cx = pad + cellW * (i + 0.5);
        out.push(`<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)})">`);
        out.push(arcGauge(r, 8, pct / 100, P.cardAlt, pal[i % pal.length], 76));
        if (langs[i]) out.push(drawLogo(langToId(l.name), 0, -2, Math.max(16, r * 0.56), pal[i % pal.length], opts.logos));
        out.push(`<text y="${(r + 4).toFixed(1)}" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${P.ink}">${pct}%</text>`);
        out.push('</g>');
        out.push(`<text x="${cx.toFixed(1)}" y="${h - 20}" text-anchor="middle" font-family="${FONT_UI}" font-size="11.5" font-weight="600" fill="${P.muted}">${esc(truncate(l.name, cellW - 8, 11.5))}</text>`);
      }
      return out.join('');
    }

    if (w <= 330) {
      out.push(`<text x="22" y="34" font-family="${FONT_UI}" font-size="10" font-weight="700" letter-spacing="1.4" fill="${P.muted}">TOP LANGUAGES</text>`);
      out.push(`<text x="22" y="56" font-family="${FONT_DISP}" font-size="17" font-weight="800" fill="${P.ink}">${esc(truncate(top.name, w - 120, 17))}</text>`);
      out.push(drawDigits(`${topPct}%`, w - 22, 28, 30, P.a1, 'right', 4.3, dStyle));
      const cols = style === 'dots' ? 6 : 5, rows = 3, total = cols * rows;
      const colors = [];
      langs.forEach((l, i) => {
        const n = Math.max(1, Math.round((l.pct / 100) * total));
        for (let k = 0; k < n && colors.length < total; k++) colors.push(pal[i % pal.length]);
      });
      while (colors.length < total) colors.push(P.well);
      const step = Math.min(34, (w - 44) / cols), r = step * 0.4;
      const gx = (w - (cols - 1) * step) / 2, gy = 86;
      const shs = ['circle', 'squircle', 'cookie', 'gem', 'arch'];
      let idx = 0;
      for (let rr = 0; rr < rows; rr++) {
        for (let cc = 0; cc < cols; cc++) {
          const col = colors[idx];
          if (style === 'dots') out.push(`<circle cx="${(gx + cc * step).toFixed(1)}" cy="${(gy + rr * step).toFixed(1)}" r="${r.toFixed(1)}" fill="${col}"/>`);
          else out.push(`<g transform="translate(${(gx + cc * step).toFixed(1)},${(gy + rr * step).toFixed(1)})">${shapeEl(shs[idx % shs.length], r, col)}</g>`);
          idx++;
        }
      }
      out.push(wavyProgress(22, h - 18, w - 44, Math.max(0.08, topPct / 100), P, id, anim, { amp: 2.6, strokeWidth: 2.6, thumb: false }));
      return out.join('');
    }

    out.push(`<text x="26" y="36" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5" fill="${P.muted}">TOP LANGUAGES</text>`);
    out.push(`<text x="26" y="59" font-family="${FONT_DISP}" font-size="19" font-weight="800" fill="${P.ink}">${esc(truncate(top.name, 178, 19))}</text>`);
    out.push(drawDigits(`${topPct}%`, 24, 68, 44, P.a1, 'left', 4.5, dStyle));

    const legendShapes = ['circle', 'pill', 'diamond', 'squircle', 'cookie'];
    langs.slice(0, 4).forEach((l, i) => {
      const ly = 132 + i * 16;
      out.push(`<g transform="translate(32,${ly - 4})">${shapeEl(legendShapes[i], 4.6, pal[i % pal.length])}</g>`);
      out.push(`<text x="45" y="${ly}" font-family="${FONT_UI}" font-size="11.5" font-weight="600" fill="${P.ink}">${esc(truncate(l.name, 110, 11.5))}</text>`);
      out.push(`<text x="190" y="${ly}" text-anchor="end" font-family="${FONT_MONO}" font-size="11" fill="${P.muted}">${Math.round(l.pct)}%</text>`);
    });
    if (!langs.length) out.push(`<text x="26" y="142" font-family="${FONT_UI}" font-size="12" fill="${P.muted}">No public code stats yet</text>`);

    if (style === 'dots') {
      const cols = w > 620 ? 12 : w < 380 ? 5 : 6, rows = 4, total = cols * rows;
      const colors = [];
      langs.forEach((l, i) => {
        const n = Math.max(1, Math.round((l.pct / 100) * total));
        for (let k = 0; k < n && colors.length < total; k++) colors.push(pal[i % pal.length]);
      });
      while (colors.length < total) colors.push(P.well);
      const step = w > 620 ? 34 : 26, r = w > 620 ? 13.5 : 10.5;
      const gx = w - 28 - cols * step + r, gy = 48 + r;
      let idx = 0;
      for (let c = 0; c < cols; c++) {
        for (let row = 0; row < rows; row++) {
          out.push(`<circle cx="${(gx + c * step).toFixed(1)}" cy="${(gy + row * step).toFixed(1)}" r="${r}" fill="${colors[idx++]}"/>`);
        }
      }
      out.push(wavyProgress(26, h - 18, w - 52, Math.max(0.08, topPct / 100), P, id, anim, { amp: 2.8, strokeWidth: 2.8, thumb: false }));
      return out.join('');
    }

    // 'blocks' — Pixel stacked geometric shapes (10-slot)
    const SLOTS = 10, slotColors = [];
    langs.forEach((l, i) => {
      const n = Math.max(1, Math.round((l.pct / 100) * SLOTS));
      for (let k = 0; k < n && slotColors.length < SLOTS; k++) slotColors.push(pal[i % pal.length]);
    });
    while (slotColors.length < SLOTS) slotColors.push(P.well);
    const bx = w - 180;
    const blockDefs = [
      { x: bx + 32, y: 158, r: 22, s: 'circle' },
      { x: bx + 84, y: 158, r: 22, s: 'squircle' },
      { x: bx + 134, y: 158, r: 20, s: 'cookie' },
      { x: bx + 32, y: 112, r: 22, s: 'gem' },
      { x: bx + 84, y: 112, r: 21, s: 'circle' },
      { x: bx + 134, y: 112, r: 21, s: 'arch' },
      { x: bx + 58, y: 66, kind: 'widepill', w: 94, h: 38 },
      { x: bx + 134, y: 66, r: 20, s: 'squircle' },
      { x: bx + 38, y: 31, kind: 'widepill', w: 54, h: 20 },
      { x: bx + 106, y: 31, kind: 'widepill', w: 66, h: 20 },
    ];
    blockDefs.forEach((b, i) => {
      const col = slotColors[i] || P.well;
      if (b.kind === 'widepill') out.push(`<rect x="${b.x - b.w / 2}" y="${b.y - b.h / 2}" width="${b.w}" height="${b.h}" rx="${b.h / 2}" fill="${col}"/>`);
      else out.push(`<g transform="translate(${b.x},${b.y})">${shapeEl(b.s, b.r, col)}</g>`);
    });
    out.push(wavyProgress(26, h - 18, w - 52, Math.max(0.08, topPct / 100), P, id, anim, { amp: 2.8, strokeWidth: 2.8, thumb: false }));
    return out.join('');
  }

  /** Stats card (414x224 or 840x224) — supports bento, gauges (image 3), liquid (image 2), matrix (image 1). */
  function blockStats(w, h, data, opts, P, anim, dStyle) {
    const id = uid(`st-${data.login}-${w}-${P.card}`);
    const style = ['bento', 'gauges', 'liquid', 'matrix'].includes(opts.statsStyle) ? opts.statsStyle : 'bento';
    const heading = truncate(stripMd(opts.statsTitle) || 'GITHUB STATS', w - 140, 11).toUpperCase();
    const out = [`<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`];
    out.push(`<text x="26" y="36" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5" fill="${P.muted}">${esc(heading)}</text>`);
    const modePill = pillChip(0, 0, 26, data.hasGraph ? 'LIVE' : 'PUBLIC', P.c2, P.onC2, 'bolt');
    out.push(`<g transform="translate(${w - modePill.w - 22},19)">${modePill.svg}</g>`);

    const items = data.hasGraph
      ? [
          { val: num(data.stars), raw: data.stars, max: 200, label: 'STARS', bg: P.c1, fg: P.onC1, acc: P.a1, onAcc: P.onA1, ic: 'star', r: 24 },
          { val: num(data.commits), raw: data.commits, max: 1000, label: 'COMMITS', bg: P.a3, fg: P.onA3, acc: P.a3, onAcc: P.onA3, ic: 'commit', r: 30, invert: true },
          { val: num(data.prs), raw: data.prs, max: 100, label: 'PULL REQS', bg: P.cardAlt, fg: P.ink, acc: P.a5, onAcc: P.onA5, ic: 'pr', r: 28 },
          { val: num(data.followers), raw: data.followers, max: 200, label: 'FOLLOWERS', bg: P.c4, fg: P.onC4, acc: P.a4, onAcc: P.onA4, ic: 'group', r: 24 },
        ]
      : [
          { val: num(data.stars), raw: data.stars, max: 200, label: 'STARS', bg: P.c1, fg: P.onC1, acc: P.a1, onAcc: P.onA1, ic: 'star', r: 24 },
          { val: num(data.repos), raw: data.repos, max: 60, label: 'REPOS', bg: P.a1, fg: P.onA1, acc: P.a1, onAcc: P.onA1, ic: 'book', r: 30, invert: true },
          { val: num(data.forks), raw: data.forks, max: 100, label: 'FORKS', bg: P.cardAlt, fg: P.ink, acc: P.a3, onAcc: P.onA3, ic: 'fork', r: 28 },
          { val: num(data.followers), raw: data.followers, max: 200, label: 'FOLLOWERS', bg: P.c4, fg: P.onC4, acc: P.a4, onAcc: P.onA4, ic: 'group', r: 24 },
        ];

    const logPct = (v, m) => clamp(Math.log10((v || 0) + 1.5) / Math.log10(m + 2), 0.14, 0.94);

    const isSmall = w <= 310;
    const isWide = w > 620 && h <= 176;
    const cols = isWide ? 4 : 2;
    const rows = isWide ? 1 : 2;

    if (style === 'gauges') {
      const pad = 18, gap = 10, gw = (w - pad * 2 - gap * (cols - 1)) / cols, topY = 54;
      const th = (h - topY - pad - gap * (rows - 1)) / rows;
      items.forEach((it, i) => {
        const x = pad + (i % cols) * (gw + gap), y = topY + Math.floor(i / cols) * (th + gap);
        const rr = isSmall ? 16 : 21;
        out.push(`<g transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><rect width="${gw.toFixed(1)}" height="${th.toFixed(1)}" rx="22" fill="${P.cardAlt}"/>`);
        out.push(`<g transform="translate(${isSmall ? 26 : 35},${(th / 2).toFixed(1)})">${arcGauge(rr, isSmall ? 4.4 : 5.2, logPct(it.raw, it.max), P.well, it.acc, 72)}${icon(it.ic, 0, 0, isSmall ? 13 : 16, it.acc)}</g>`);
        const tx = isSmall ? 50 : 68;
        out.push(drawDigits(it.val, tx, th / 2 - 20, isSmall ? 17 : it.val.length > 4 ? 20 : 24, P.ink, 'left', 4.1, dStyle));
        out.push(`<text x="${tx}" y="${(th / 2 + 19).toFixed(1)}" font-family="${FONT_UI}" font-size="${isSmall ? 8.2 : 9.5}" font-weight="800" letter-spacing="0.9" fill="${P.muted}">${esc(truncate(it.label, gw - tx - 8, isSmall ? 8.2 : 9.5))}</text></g>`);
      });
      return out.join('');
    }

    if (style === 'liquid') {
      const shapes = ['pentagon', 'squircle', 'hexagon', 'clover'];
      if (isSmall) {
        const pad = 18, cellW = (w - pad * 2) / 2, cellH = (h - 56) / 2, r = Math.min(cellW * 0.38, cellH * 0.38, 34);
        items.forEach((it, i) => {
          const cx = pad + (i % 2 + 0.5) * cellW, cy = 48 + (Math.floor(i / 2) + 0.44) * cellH;
          const p = logPct(it.raw, it.max);
          out.push(`<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)})">${liquidShape(shapes[i], r, p, P.cardAlt, it.acc, `${id}-${i}`, anim)}${drawDigits(it.val, 0, -9, 17, p >= 0.44 ? it.onAcc : P.ink, 'center', 4.0, dStyle)}</g>`);
          out.push(`<text x="${cx.toFixed(1)}" y="${(cy + r + 13).toFixed(1)}" text-anchor="middle" font-family="${FONT_UI}" font-size="8.5" font-weight="800" letter-spacing="0.8" fill="${P.muted}">${it.label}</text>`);
        });
        return out.join('');
      }
      const pad = 20, cellW = (w - pad * 2) / 4, r = Math.min(cellW * 0.42, (h - 92) / 2, 50), cy = 48 + (h - 82) / 2;
      items.forEach((it, i) => {
        const cx = pad + cellW * (i + 0.5);
        const p = logPct(it.raw, it.max);
        const fg = p >= 0.44 ? it.onAcc : P.ink;
        out.push(`<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)})">`);
        out.push(liquidShape(shapes[i], r, p, P.cardAlt, it.acc, `${id}-${i}`, anim));
        out.push(icon(it.ic, 0, -r * 0.42, 14, p >= 0.68 ? it.onAcc : P.muted));
        out.push(drawDigits(it.val, 0, 0, it.val.length > 3 ? 16 : 20, fg, 'center', 4.0, dStyle));
        out.push('</g>');
        out.push(`<text x="${cx.toFixed(1)}" y="${h - 20}" text-anchor="middle" font-family="${FONT_UI}" font-size="9.5" font-weight="800" letter-spacing="1" fill="${P.muted}">${it.label}</text>`);
      });
      return out.join('');
    }

    if (style === 'matrix') {
      if (isSmall) {
        const pad = 16, rw = w - pad * 2;
        items.forEach((it, i) => {
          const py = 54 + i * 39;
          const alt = i === 0;
          out.push(`<g transform="translate(${pad},${py})"><rect width="${rw}" height="33" rx="16.5" fill="${alt ? P.a1 : P.cardAlt}"/>`);
          out.push(icon(it.ic, 18, 16.5, 14, alt ? P.onA1 : it.acc));
          out.push(`<text x="34" y="20" font-family="${FONT_MONO}" font-size="9.5" font-weight="700" letter-spacing="0.8" fill="${alt ? P.onA1 : P.muted}">${it.label}</text>`);
          out.push(drawDigits(it.val, rw - 14, 8.5, 15, alt ? P.onA1 : P.ink, 'right', 3.9, 'dots'));
          out.push('</g>');
        });
        return out.join('');
      }
      const cx = w < 380 ? 86 : 104, cy = 48 + (h - 60) / 2, rr = Math.min(54, (h - 80) / 2);
      const dots = 24, filled = Math.round(logPct(items[0].raw, items[0].max) * dots);
      for (let i = 0; i < dots; i++) {
        const a = -Math.PI / 2 + (i / dots) * Math.PI * 2;
        out.push(`<circle cx="${(cx + rr * Math.cos(a)).toFixed(1)}" cy="${(cy + rr * Math.sin(a)).toFixed(1)}" r="${i < filled ? 4.2 : 2.6}" fill="${i < filled ? P.a1 : P.line}"/>`);
      }
      out.push(drawDigits(items[0].val, cx, cy - 17, 26, P.ink, 'center', 4.2, 'dots'));
      out.push(`<text x="${cx}" y="${(cy + 24).toFixed(1)}" text-anchor="middle" font-family="${FONT_MONO}" font-size="9.5" font-weight="700" letter-spacing="1.1" fill="${P.a1}">${items[0].label}</text>`);
      const rx = cx + rr + 24, rw = w - rx - 20;
      const stepY = Math.min(48, (h - 66) / 3);
      items.slice(1).forEach((it, i) => {
        const py = 54 + i * stepY, ph = Math.min(40, stepY - 7);
        const alt = i === 0;
        out.push(`<g transform="translate(${rx.toFixed(1)},${py.toFixed(1)})"><rect width="${rw.toFixed(1)}" height="${ph.toFixed(1)}" rx="${(ph / 2).toFixed(1)}" fill="${alt ? P.a1 : P.cardAlt}"/>`);
        out.push(icon(it.ic, 20, ph / 2, 15, alt ? P.onA1 : it.acc));
        out.push(`<text x="38" y="${(ph / 2 + 3.8).toFixed(1)}" font-family="${FONT_MONO}" font-size="9.5" font-weight="700" letter-spacing="0.9" fill="${alt ? P.onA1 : P.muted}">${it.label}</text>`);
        out.push(drawDigits(it.val, rw - 14, ph / 2 - 8, 16, alt ? P.onA1 : P.ink, 'right', 3.9, 'dots'));
        out.push('</g>');
      });
      return out.join('');
    }

    const pad = 18, gap = 10, gw = (w - pad * 2 - gap * (cols - 1)) / cols, topY = 54;
    const th = (h - topY - pad - gap * (rows - 1)) / rows;
    items.forEach((it, i) => {
      const x = pad + (i % cols) * (gw + gap), y = topY + Math.floor(i / cols) * (th + gap);
      const dh = isSmall ? 18 : it.val.length > 4 ? 22 : 26;
      const icBg = it.invert ? it.onAcc : it.acc;
      const icFg = it.invert ? it.acc : it.onAcc;
      out.push(`<g transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><rect width="${gw.toFixed(1)}" height="${th.toFixed(1)}" rx="${it.r}" fill="${it.bg}"/>`);
      if (!isSmall) {
        out.push(`<g transform="translate(${(gw - 26).toFixed(1)},${(th / 2).toFixed(1)})">${shapeEl(i === 1 ? 'cookie' : i === 3 ? 'clover' : 'circle', 15.5, icBg)}${icon(it.ic, 0, 0, 14.5, icFg)}</g>`);
      }
      out.push(drawDigits(it.val, isSmall ? 14 : 18, th / 2 - 20, dh, it.fg, 'left', 4.2, dStyle));
      out.push(`<text x="${isSmall ? 14 : 18}" y="${(th / 2 + 20).toFixed(1)}" font-family="${FONT_UI}" font-size="${isSmall ? 8.5 : 10}" font-weight="800" letter-spacing="1.1" fill="${it.fg}" opacity="0.76">${it.label}</text></g>`);
    });
    return out.join('');
  }

  /** Activity & Streak + Contribution Heatmap (adapts to Small, Normal, Wide). */
  function blockActivity(w, data, opts, P, anim, dStyle, targetH = null) {
    const showStreak = opts.showStreak !== false;
    const showGraph = opts.showGraph !== false;
    const id = uid(`act-${data.login}-${w}-${showStreak}-${showGraph}-${P.card}`);
    const g = data.hasGraph;
    const leftVal = g ? `${data.longestStreak || 0}d` : num(data.forks);
    const leftLbl = g ? 'BEST' : 'FORKS';
    const midVal = g ? `${data.currentStreak || 0}d` : `${data.repos || 0}`;
    const midLbl = g ? 'STREAK' : 'REPOS';
    const rightVal = g ? num(data.totalContributions) : `${data.sinceYear ? Math.max(1, new Date().getUTCFullYear() - data.sinceYear) : 1}y`;
    const rightLbl = g ? 'TOTAL' : 'AGE';
    const ratio = g ? clamp((data.currentStreak || 1) / Math.max(data.longestStreak || 14, 14), 0.14, 0.92) : 0.62;

    if (!showStreak && !showGraph) return { svg: '', h: 0 };

    if (w <= 620) {
      const h = targetH || 224;
      const out = [
        `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
        `<text x="24" y="34" font-family="${FONT_UI}" font-size="10" font-weight="700" letter-spacing="1.4" fill="${P.muted}">${showStreak ? (g ? 'STREAK &amp; ACTIVITY' : 'ACTIVITY PULSE') : (g ? 'CONTRIBUTION GRAPH' : 'TOP REPOS')}</text>`,
      ];
      if (showStreak && !showGraph) {
        const pw = Math.min(200, w - 44);
        out.push(`<g transform="translate(${((w - pw) / 2).toFixed(1)},48)"><rect width="${pw}" height="52" rx="26" fill="${P.a1}"/>${icon(g ? 'fire' : 'bolt', 26, 26, 20, P.onA1)}${drawDigits(midVal, 44, 13, 25, P.onA1, 'left', 4.3, dStyle)}<text x="${pw - 18}" y="30" text-anchor="end" font-family="${FONT_UI}" font-size="9.5" font-weight="800" fill="${P.onA1}" opacity="0.76">${midLbl}</text></g>`);
        out.push(`<g transform="translate(${(w * 0.34).toFixed(1)},142)">${shapeEl('cookie', 28, P.a5)}<text y="1" text-anchor="middle" font-family="${FONT_DISP}" font-size="13" font-weight="800" fill="${P.onA5}">${esc(leftVal)}</text><text y="13" text-anchor="middle" font-family="${FONT_UI}" font-size="7.5" font-weight="800" fill="${P.onA5}" opacity="0.72">${leftLbl}</text></g>`);
        out.push(`<g transform="translate(${(w * 0.66).toFixed(1)},142)">${shapeEl('cookie', 28, P.a3)}<text y="1" text-anchor="middle" font-family="${FONT_DISP}" font-size="13" font-weight="800" fill="${P.onA3}">${esc(rightVal)}</text><text y="13" text-anchor="middle" font-family="${FONT_UI}" font-size="7.5" font-weight="800" fill="${P.onA3}" opacity="0.72">${rightLbl}</text></g>`);
        out.push(wavyProgress(24, h - 22, w - 48, ratio, P, id, anim, { amp: 3.2, strokeWidth: 3 }));
        return { svg: out.join(''), h };
      }
      if (!showStreak && showGraph) {
        if (g && Array.isArray(data.weeks) && data.weeks.length) {
          const maxWks = Math.max(10, Math.floor((w - 48) / 15));
          const weeks = data.weeks.slice(-maxWks);
          const cell = 11, gap = 4, cols = weeks.length;
          const gx = (w - (cols * cell + (cols - 1) * gap)) / 2, gy = 54 + (h - 76 - 101) / 2;
          const levels = [P.well, P.c1, P.a2, P.a1, P.a4];
          weeks.forEach((wk, wi) => (wk.contributionDays || []).slice(0, 7).forEach((day, di) => {
            const c = day.contributionCount || 0;
            const lv = c === 0 ? 0 : c <= 2 ? 1 : c <= 5 ? 2 : c <= 10 ? 3 : 4;
            out.push(`<rect x="${(gx + wi * (cell + gap)).toFixed(1)}" y="${(gy + di * (cell + gap)).toFixed(1)}" width="${cell}" height="${cell}" rx="3.5" fill="${levels[lv]}"/>`);
          }));
        } else {
          const repos = (data.topRepos || []).slice(0, 8), count = Math.max(repos.length, 6);
          const barColors = [P.a1, P.a3, P.a4, P.a5, P.a2];
          const maxS = Math.max(1, ...repos.map(r => (r.stars || 0) + 1));
          const bw = Math.min(28, Math.floor((w - 52 - (count - 1) * 10) / count));
          const sx = (w - (count * bw + (count - 1) * 10)) / 2;
          for (let i = 0; i < count; i++) {
            const r = repos[i], frac = r ? clamp(Math.log10((r.stars || 0) + 2) / Math.log10(maxS + 2), 0.28, 1) : 0;
            const bh = Math.max(bw, Math.round(frac * (h - 90)));
            out.push(`<rect x="${sx + i * (bw + 10)}" y="56" width="${bw}" height="${h - 90}" rx="${bw / 2}" fill="${P.well}"/>`);
            if (r) out.push(`<rect x="${sx + i * (bw + 10)}" y="${h - 34 - bh}" width="${bw}" height="${bh}" rx="${bw / 2}" fill="${barColors[i % barColors.length]}"/>`);
          }
        }
        return { svg: out.join(''), h };
      }
      const compact = w < 330;
      if (compact) {
        const pw = w - 44;
        out.push(`<g transform="translate(22,46)"><rect width="${pw}" height="44" rx="22" fill="${P.a1}"/>${icon(g ? 'fire' : 'bolt', 22, 22, 18, P.onA1)}${drawDigits(midVal, 38, 11, 21, P.onA1, 'left', 4.2, dStyle)}<text x="${pw - 14}" y="26" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" font-weight="800" fill="${P.onA1}" opacity="0.78">${leftVal} · ${rightVal}</text></g>`);
      } else {
        const cx = w / 2, pw = Math.min(180, w - 160);
        out.push(`<g transform="translate(${(cx - pw / 2 - 36).toFixed(1)},68)">${shapeEl('cookie', 24, P.a5)}<text y="1" text-anchor="middle" font-family="${FONT_DISP}" font-size="12" font-weight="800" fill="${P.onA5}">${esc(leftVal)}</text><text y="12" text-anchor="middle" font-family="${FONT_UI}" font-size="7" font-weight="800" fill="${P.onA5}" opacity="0.72">${leftLbl}</text></g>`);
        out.push(`<g transform="translate(${(cx - pw / 2).toFixed(1)},44)"><rect width="${pw}" height="48" rx="24" fill="${P.a1}"/>${icon(g ? 'fire' : 'bolt', 24, 24, 19, P.onA1)}${drawDigits(midVal, 42, 12, 23, P.onA1, 'left', 4.2, dStyle)}<text x="${pw - 16}" y="28" text-anchor="end" font-family="${FONT_UI}" font-size="9.5" font-weight="800" fill="${P.onA1}" opacity="0.76">${midLbl}</text></g>`);
        out.push(`<g transform="translate(${(cx + pw / 2 + 36).toFixed(1)},68)">${shapeEl('cookie', 24, P.a5)}<text y="1" text-anchor="middle" font-family="${FONT_DISP}" font-size="12" font-weight="800" fill="${P.onA5}">${esc(rightVal)}</text><text y="12" text-anchor="middle" font-family="${FONT_UI}" font-size="7" font-weight="800" fill="${P.onA5}" opacity="0.72">${rightLbl}</text></g>`);
      }
      out.push(wavyProgress(22, 108, w - 44, ratio, P, id, anim, { amp: 2.8, strokeWidth: 2.6 }));
      if (g && Array.isArray(data.weeks) && data.weeks.length) {
        const cell = 8.5, gap = 3, cols = Math.max(10, Math.floor((w - 44) / (cell + gap)));
        const weeks = data.weeks.slice(-cols);
        const gx = (w - (weeks.length * cell + (weeks.length - 1) * gap)) / 2, gy = 124;
        const levels = [P.well, P.c1, P.a2, P.a1, P.a4];
        weeks.forEach((wk, wi) => (wk.contributionDays || []).slice(0, 7).forEach((day, di) => {
          const c = day.contributionCount || 0;
          const lv = c === 0 ? 0 : c <= 2 ? 1 : c <= 5 ? 2 : c <= 10 ? 3 : 4;
          out.push(`<rect x="${(gx + wi * (cell + gap)).toFixed(1)}" y="${(gy + di * (cell + gap)).toFixed(1)}" width="${cell}" height="${cell}" rx="2.5" fill="${levels[lv]}"/>`);
        }));
      } else {
        const repos = (data.topRepos || []).slice(0, 8), count = Math.max(repos.length, 6);
        const barColors = [P.a1, P.a3, P.a4, P.a5, P.a2];
        const maxS = Math.max(1, ...repos.map(r => (r.stars || 0) + 1));
        const bw = Math.min(24, Math.floor((w - 52 - (count - 1) * 8) / count));
        const sx = (w - (count * bw + (count - 1) * 8)) / 2;
        for (let i = 0; i < count; i++) {
          const r = repos[i], frac = r ? clamp(Math.log10((r.stars || 0) + 2) / Math.log10(maxS + 2), 0.3, 1) : 0;
          const bh = Math.max(bw, Math.round(frac * 64));
          out.push(`<rect x="${sx + i * (bw + 8)}" y="132" width="${bw}" height="68" rx="${bw / 2}" fill="${P.well}"/>`);
          if (r) out.push(`<rect x="${sx + i * (bw + 8)}" y="${200 - bh}" width="${bw}" height="${bh}" rx="${bw / 2}" fill="${barColors[i % barColors.length]}"/>`);
        }
      }
      return { svg: out.join(''), h };
    }

    // Graph-only full-width heatmap (up to 46 weeks)
    if (!showStreak && showGraph) {
      const h = 166;
      const out = [
        `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
        `<text x="28" y="34" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5" fill="${P.muted}">${g ? 'CONTRIBUTION GRAPH' : 'TOP REPOS ACTIVITY'}</text>`,
      ];
      const badge = pillChip(0, 0, 24, g ? `${num(data.totalContributions)} total` : `${data.repos || 0} repos`, P.c1, P.onC1, 'bolt');
      out.push(`<g transform="translate(${w - badge.w - 24},18)">${badge.svg}</g>`);
      if (g && Array.isArray(data.weeks) && data.weeks.length) {
        const weeks = data.weeks.slice(-46);
        const cell = 11.5, gap = 4.2, cols = weeks.length;
        const gx = (w - (cols * cell + (cols - 1) * gap)) / 2, gy = 48;
        const levels = [P.well, P.c1, P.a2, P.a1, P.a4];
        weeks.forEach((wk, wi) => {
          (wk.contributionDays || []).slice(0, 7).forEach((day, di) => {
            const c = day.contributionCount || 0;
            const lv = c === 0 ? 0 : c <= 2 ? 1 : c <= 5 ? 2 : c <= 10 ? 3 : 4;
            out.push(`<rect x="${(gx + wi * (cell + gap)).toFixed(1)}" y="${(gy + di * (cell + gap)).toFixed(1)}" width="${cell}" height="${cell}" rx="${lv === 4 ? 5.75 : lv >= 2 ? 4 : 3}" fill="${levels[lv]}"/>`);
          });
        });
      } else {
        const repos = (data.topRepos || []).slice(0, 14);
        const barColors = [P.a1, P.a3, P.a4, P.a5, P.a2];
        const maxS = Math.max(1, ...repos.map(r => (r.stars || 0) + 1));
        const count = Math.max(repos.length, 10);
        const bw = Math.min(34, Math.floor((w - 56 - (count - 1) * 12) / count));
        const sx = (w - (count * bw + (count - 1) * 12)) / 2;
        for (let i = 0; i < count; i++) {
          const r = repos[i];
          const frac = r ? clamp(Math.log10((r.stars || 0) + 2) / Math.log10(maxS + 2), 0.25, 1) : 0;
          const bh = Math.max(bw, Math.round(frac * 86));
          const bx = sx + i * (bw + 12);
          out.push(`<rect x="${bx}" y="54" width="${bw}" height="86" rx="${bw / 2}" fill="${P.well}"/>`);
          if (r) out.push(`<rect x="${bx}" y="${140 - bh}" width="${bw}" height="${bh}" rx="${bw / 2}" fill="${barColors[i % barColors.length]}"/>`);
        }
      }
      return { svg: out.join(''), h };
    }

    // Streak-only wide sleek player bar (image 1/3 vibe)
    if (showStreak && !showGraph) {
      const h = 124;
      const out = [
        `<rect width="${w}" height="${h}" rx="34" fill="${P.card}"/>`,
        `<text x="28" y="34" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5" fill="${P.muted}">${g ? 'ACTIVITY &amp; STREAK' : 'ACTIVITY PULSE'}</text>`,
      ];
      // Left scalloped pill, center hero pill, right scalloped pill
      out.push(`<g transform="translate(64,72)">${shapeEl('cookie', 30, P.a5)}<text y="1" text-anchor="middle" font-family="${FONT_DISP}" font-size="14" font-weight="800" fill="${P.onA5}">${esc(leftVal)}</text><text y="13" text-anchor="middle" font-family="${FONT_UI}" font-size="7.5" font-weight="800" fill="${P.onA5}" opacity="0.72">${leftLbl}</text></g>`);
      out.push(`<g transform="translate(108,44)"><rect width="204" height="56" rx="28" fill="${P.a1}"/>${icon(g ? 'fire' : 'bolt', 30, 28, 22, P.onA1)}${drawDigits(midVal, 52, 14, 28, P.onA1, 'left', 4.3, dStyle)}<text x="184" y="32" text-anchor="end" font-family="${FONT_UI}" font-size="10" font-weight="800" letter-spacing="1.1" fill="${P.onA1}" opacity="0.76">${midLbl}</text></g>`);
      out.push(`<g transform="translate(356,72)">${shapeEl('cookie', 30, P.a3)}<text y="1" text-anchor="middle" font-family="${FONT_DISP}" font-size="14" font-weight="800" fill="${P.onA3}">${esc(rightVal)}</text><text y="13" text-anchor="middle" font-family="${FONT_UI}" font-size="7.5" font-weight="800" fill="${P.onA3}" opacity="0.72">${rightLbl}</text></g>`);
      // Wide flowing wavy progress bar on right
      out.push(wavyProgress(416, 72, w - 448, ratio, P, id, anim, { amp: 4, strokeWidth: 3.4 }));
      return { svg: out.join(''), h };
    }

    // Both ON: split player + 24-week heatmap (840x158)
    const h = 158;
    const out = [
      `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
      `<text x="28" y="34" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5" fill="${P.muted}">${g ? 'ACTIVITY &amp; STREAK' : 'ACTIVITY PULSE'}</text>`,
      `<g transform="translate(56,74)">${shapeEl('cookie', 27, P.a5)}<text y="1" text-anchor="middle" font-family="${FONT_DISP}" font-size="${leftVal.length > 4 ? 12 : 14}" font-weight="800" fill="${P.onA5}">${esc(leftVal)}</text><text y="13" text-anchor="middle" font-family="${FONT_UI}" font-size="7.5" font-weight="800" letter-spacing="0.8" fill="${P.onA5}" opacity="0.72">${leftLbl}</text></g>`,
      `<g transform="translate(96,46)"><rect width="184" height="56" rx="28" fill="${P.a1}"/>${icon(g ? 'fire' : 'bolt', 30, 28, 22, P.onA1)}${drawDigits(midVal, 50, 14, midVal.length > 4 ? 22 : 28, P.onA1, 'left', 4.3, dStyle)}<text x="164" y="32" text-anchor="end" font-family="${FONT_UI}" font-size="10" font-weight="800" letter-spacing="1.1" fill="${P.onA1}" opacity="0.76">${midLbl}</text></g>`,
      `<g transform="translate(320,74)">${shapeEl('cookie', 27, P.a5)}<text y="1" text-anchor="middle" font-family="${FONT_DISP}" font-size="${rightVal.length > 4 ? 12 : 14}" font-weight="800" fill="${P.onA5}">${esc(rightVal)}</text><text y="13" text-anchor="middle" font-family="${FONT_UI}" font-size="7.5" font-weight="800" letter-spacing="0.8" fill="${P.onA5}" opacity="0.72">${rightLbl}</text></g>`,
      wavyProgress(28, 128, 320, ratio, P, id, anim, { amp: 3.6, strokeWidth: 3.2 }),
    ];

    const rx = 382, rw = w - rx - 24;
    out.push(`<rect x="${rx}" y="18" width="${rw}" height="${h - 36}" rx="24" fill="${P.cardAlt}"/>`);
    if (g && Array.isArray(data.weeks) && data.weeks.length) {
      const weeks = data.weeks.slice(-24);
      const cols = weeks.length, cell = 12, gap = 4;
      const gx = rx + (rw - (cols * cell + (cols - 1) * gap)) / 2;
      const gy = 18 + (h - 36 - (7 * cell + 6 * gap)) / 2;
      const levels = [P.well, P.c1, P.a2, P.a1, P.a4];
      weeks.forEach((wk, wi) => {
        (wk.contributionDays || []).slice(0, 7).forEach((day, di) => {
          const c = day.contributionCount || 0;
          const lv = c === 0 ? 0 : c <= 2 ? 1 : c <= 5 ? 2 : c <= 10 ? 3 : 4;
          out.push(`<rect x="${(gx + wi * (cell + gap)).toFixed(1)}" y="${(gy + di * (cell + gap)).toFixed(1)}" width="${cell}" height="${cell}" rx="${lv === 4 ? 6 : lv >= 2 ? 4.5 : 3.5}" fill="${levels[lv]}"/>`);
        });
      });
    } else {
      const repos = (data.topRepos || []).slice(0, 10);
      out.push(`<text x="${rx + 20}" y="42" font-family="${FONT_UI}" font-size="10" font-weight="700" letter-spacing="1.2" fill="${P.muted}">TOP REPOS ACTIVITY</text>`);
      const barColors = [P.a1, P.a3, P.a4, P.a5, P.a2];
      const maxS = Math.max(1, ...repos.map(r => (r.stars || 0) + 1));
      const count = Math.max(repos.length, 8);
      const bw = Math.floor((rw - 40 - (count - 1) * 10) / count);
      for (let i = 0; i < count; i++) {
        const r = repos[i];
        const frac = r ? clamp(Math.log10((r.stars || 0) + 2) / Math.log10(maxS + 2), 0.25, 1) : 0;
        const bh = Math.max(bw, Math.round(frac * 68));
        const bx = rx + 20 + i * (bw + 10);
        out.push(`<rect x="${bx}" y="54" width="${bw}" height="68" rx="${bw / 2}" fill="${P.well}"/>`);
        if (r) out.push(`<rect x="${bx}" y="${122 - bh}" width="${bw}" height="${bh}" rx="${bw / 2}" fill="${barColors[i % barColors.length]}"/>`);
      }
    }
    return { svg: out.join(''), h };
  }

  /** Quote card (340x204). */
  function blockQuote(w, h, text, handle, P) {
    const clean = stripMd(text) || 'Whatever you are, be a good one.';
    const lines = wrapLines(clean, w - 84, 17, 4);
    const startY = h / 2 - (lines.length * 24) / 2 + 16;
    const out = [
      `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
      quoteMark(42, 46, 0.92, P.a1, false),
      quoteMark(w - 42, h - 46, 0.92, P.a1, true),
    ];
    lines.forEach((line, i) => {
      out.push(`<text x="${w / 2}" y="${(startY + i * 24).toFixed(1)}" text-anchor="middle" font-family="${FONT_DISP}" font-size="17" font-weight="600" fill="${P.ink}">${esc(line)}</text>`);
    });
    if (handle) out.push(`<text x="28" y="${h - 22}" font-family="${FONT_UI}" font-size="11" font-weight="600" fill="${P.muted}">@${esc(handle)}</text>`);
    return out.join('');
  }

  /** About card — Material You icon bullets (max 4, 2x2 grid when Wide!). */
  function blockAbout(w, h, title, items, opts, P) {
    const heading = stripLeadEmoji(stripMd(title)) || 'About';
    const bulletStyle = ['icons', 'shapes', 'dots'].includes(opts.bullet) ? opts.bullet : 'icons';
    const raw = (items || []).map(s => stripMd(String(s).replace(/^[-*]\s+/, '').replace(/^\[[ xX]\]\s*/, ''))).filter(Boolean).slice(0, 4);
    const out = [
      `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
      `<text x="26" y="40" font-family="${FONT_DISP}" font-size="17" font-weight="800" fill="${P.a1}">${esc(truncate(heading, w - 92, 17))}</text>`,
      `<g transform="translate(${w - 36},36)">${shapeEl('clover', 16, P.c1)}${icon('sparkle', 0, 0, 14, P.a1)}</g>`,
    ];
    const bShapes = ['circle', 'cookie', 'clover', 'hexagon'];
    const bBg = [P.c1, P.c3, P.c4, P.c2];
    const bFg = [P.a1, P.a3, P.a4, P.a5];
    const isWide = w > 620;
    const isSmall = w <= 310;
    const fs = isSmall ? 12 : 13.5;
    const drawBullet = (item, i, bx, by, maxW) => {
      const icName = bulletIconFor(item, i);
      const clean = stripLeadEmoji(item) || item;
      if (bulletStyle === 'shapes') {
        out.push(`<g transform="translate(${bx + 8},${by - 4})">${shapeEl(bShapes[i % 4], 6, bFg[i % 4])}</g>`);
        out.push(`<text x="${bx + 24}" y="${by + 1}" font-family="${FONT_UI}" font-size="${fs}" font-weight="500" fill="${P.ink}">${esc(truncate(clean, maxW - 24, fs))}</text>`);
      } else if (bulletStyle === 'dots') {
        out.push(`<rect x="${bx}" y="${by - 7}" width="13" height="6" rx="3" fill="${bFg[i % 4]}"/>`);
        out.push(`<text x="${bx + 22}" y="${by + 1}" font-family="${FONT_UI}" font-size="${fs}" font-weight="500" fill="${P.ink}">${esc(truncate(clean, maxW - 22, fs))}</text>`);
      } else {
        out.push(`<g transform="translate(${bx + 10},${by - 4})">${shapeEl(bShapes[i % 4], 10, bBg[i % 4])}${icon(icName, 0, 0, 11.5, bFg[i % 4])}</g>`);
        out.push(`<text x="${bx + 28}" y="${by + 1}" font-family="${FONT_UI}" font-size="${fs}" font-weight="500" fill="${P.ink}">${esc(truncate(clean, maxW - 28, fs))}</text>`);
      }
    };
    if (isWide) {
      const colW = (w - 72) / 2;
      raw.forEach((item, i) => drawBullet(item, i, 26 + (i % 2) * (colW + 20), 78 + Math.floor(i / 2) * 38, colW));
    } else {
      const rowH = Math.min(34, (h - 76) / Math.max(raw.length, 4));
      raw.forEach((item, i) => drawBullet(item, i, 24, 72 + i * rowH, w - 48));
    }
    if (!raw.length) out.push(`<text x="26" y="84" font-family="${FONT_UI}" font-size="13" fill="${P.muted}">Add bullet points in the About section.</text>`);
    return out.join('');
  }

  /** Parse compact Quick Settings / Rice Specs list from Array or URL string `icon~label~value~active|...`. */
  function parseSpecsItems(raw) {
    const cleanField = s => stripMd(String(s || '')).trim();
    if (Array.isArray(raw)) {
      return raw.map(it => {
        if (!it || typeof it !== 'object') return null;
        const label = cleanField(it.label).slice(0, 24);
        const value = cleanField(it.value).slice(0, 36);
        if (!label && !value) return null;
        return {
          icon: ICONS[it.icon] ? it.icon : 'sparkle',
          label: label || value,
          value: value || label,
          active: Boolean(it.active),
        };
      }).filter(Boolean).slice(0, 6);
    }
    const str = String(raw || '').trim();
    if (!str) return [];
    return str.split('|').map(tok => {
      const t = tok.trim();
      if (!t) return null;
      const parts = t.split('~');
      if (parts.length >= 3) {
        const iconKey = ICONS[parts[0].trim()] ? parts[0].trim() : 'sparkle';
        const label = cleanField(parts[1]).slice(0, 24);
        const value = cleanField(parts[2]).slice(0, 36);
        const active = parts[3] === '1' || parts[3] === 'true';
        if (!label && !value) return null;
        return { icon: iconKey, label: label || value, value: value || label, active };
      }
      const sep = t.indexOf(':');
      if (sep > 0) {
        const label = cleanField(t.slice(0, sep)).slice(0, 24);
        const value = cleanField(t.slice(sep + 1)).slice(0, 36);
        if (!label && !value) return null;
        return { icon: 'sparkle', label: label || value, value: value || label, active: false };
      }
      const value = cleanField(t).slice(0, 36);
      return value ? { icon: 'sparkle', label: 'Spec', value, active: false } : null;
    }).filter(Boolean).slice(0, 6);
  }

  function serializeSpecsItems(items) {
    const clean = s => String(s || '').replace(/[|~]/g, ' ').replace(/\s+/g, ' ').trim();
    return parseSpecsItems(items)
      .map(it => `${it.icon}~${clean(it.label)}~${clean(it.value)}~${it.active ? '1' : '0'}`)
      .join('|');
  }

  /** Android 16 Quick Settings / Hyprland Rice Specs card (adapts to Small / Normal / Wide).
      specsStyle: 'tiles' (Android 16 QS pills) | 'fetch' (Hyprland spec sheet) | 'pills' (Waybar capsules) */
  function blockSpecs(w, h, title, items, opts, P) {
    const heading = stripLeadEmoji(stripMd(title)) || 'Quick settings';
    const list = parseSpecsItems(items);
    const style = ['tiles', 'fetch', 'pills'].includes(opts.specsStyle) ? opts.specsStyle : 'tiles';
    const isWide = w > 620;
    const isSmall = w <= 360;
    const padX = isSmall ? 18 : 24;

    if (!list.length) {
      return [
        `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
        `<text x="${padX}" y="40" font-family="${FONT_DISP}" font-size="17" font-weight="800" fill="${P.a1}">${esc(truncate(heading, w - padX * 2, 17))}</text>`,
        `<text x="${padX}" y="82" font-family="${FONT_UI}" font-size="13" fill="${P.muted}">Add setup tiles in the Setup / Specs section.</text>`,
      ].join('');
    }

    // ---- Style 2: Hyprland / Caelestia Fetch Spec Sheet ----
    if (style === 'fetch') {
      const dots = [P.a1, P.a2, P.a3, P.a4, P.a5, P.c1];
      const out = [
        `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
        `<circle cx="${padX + 6}" cy="28" r="4.8" fill="${P.a1}"/>`,
        `<circle cx="${padX + 20}" cy="28" r="4.8" fill="${P.a3}"/>`,
        `<circle cx="${padX + 34}" cy="28" r="4.8" fill="${P.a4}"/>`,
        `<text x="${padX + 50}" y="32" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${P.muted}">${esc(truncate((heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'specs') + '@rice', w - padX * 2 - 120, 11.5))}</text>`,
      ];
      const tag = pillChip(0, 0, 22, `${list.length} specs`, P.cardAlt, P.a1);
      if (w > 300) out.push(`<g transform="translate(${w - padX - tag.w},17)">${tag.svg}</g>`);
      out.push(`<line x1="${padX}" y1="46" x2="${w - padX}" y2="46" stroke="${P.line}" stroke-width="1"/>`);

      const cols = w >= 480 && list.length > 3 ? 2 : 1;
      const shown = cols === 1 ? list.slice(0, isSmall ? 4 : 5) : list.slice(0, 6);
      const rows = Math.ceil(shown.length / cols);
      const gapX = 18;
      const colW = (w - padX * 2 - (cols - 1) * gapX) / cols;
      const bodyTop = 62;
      const bodyBot = h - 34;
      const rowStep = Math.min(34, (bodyBot - bodyTop) / Math.max(rows, 1));
      const keyW = isSmall ? 54 : 68;
      const fs = isSmall ? 11 : 12;

      shown.forEach((it, i) => {
        const col = cols === 2 ? Math.floor(i / rows) : 0;
        const row = cols === 2 ? (i % rows) : i;
        const rx = padX + col * (colW + gapX);
        const ry = bodyTop + row * rowStep + rowStep * 0.45;
        const icCol = it.active ? P.a1 : P.a3;
        const icBg = it.active ? P.c1 : P.cardAlt;
        out.push(`<g transform="translate(${(rx + 10).toFixed(1)},${(ry - 3).toFixed(1)})"><circle r="10" fill="${icBg}"/>${icon(it.icon, 0, 0, 11.5, icCol)}</g>`);
        out.push(`<text x="${(rx + 28).toFixed(1)}" y="${(ry + 1).toFixed(1)}" font-family="${FONT_MONO}" font-size="${fs}" font-weight="700" fill="${it.active ? P.a1 : P.muted}">${esc(truncate(it.label.toUpperCase(), keyW - 4, fs))}</text>`);
        out.push(`<text x="${(rx + 28 + keyW).toFixed(1)}" y="${(ry + 1).toFixed(1)}" font-family="${FONT_MONO}" font-size="${fs}" fill="${P.muted}">:</text>`);
        const valX = rx + 28 + keyW + 10;
        out.push(`<text x="${valX.toFixed(1)}" y="${(ry + 1).toFixed(1)}" font-family="${FONT_UI}" font-size="${fs + 0.5}" font-weight="600" fill="${P.ink}">${esc(truncate(it.value, Math.max(40, rx + colW - valX), fs + 0.5))}</text>`);
      });

      const dotY = h - 18;
      dots.forEach((c, i) => out.push(`<circle cx="${padX + 8 + i * 20}" cy="${dotY}" r="5.5" fill="${c}"/>`));
      if (w > 340) {
        out.push(`<text x="${w - padX}" y="${dotY + 3.5}" text-anchor="end" font-family="${FONT_MONO}" font-size="10" font-weight="600" fill="${P.muted}">MATERIAL YOU · RICE</text>`);
      }
      return out.join('');
    }

    // ---- Style 3: Illogical Impulse / Waybar Capsules ----
    if (style === 'pills') {
      const shapes = ['cookie', 'hexagon', 'clover', 'circle', 'squircle', 'star4'];
      const actBg = [P.c1, P.c3, P.c4, P.c2];
      const actFg = [P.onC1, P.onC3, P.onC4, P.onC2];
      const actIcBg = [P.a1, P.a3, P.a4, P.a2];
      const actIcFg = [P.onA1, P.onA3, P.onA4, P.onA2];
      const out = [
        `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
        `<text x="${padX}" y="38" font-family="${FONT_DISP}" font-size="17" font-weight="800" fill="${P.a1}">${esc(truncate(heading, w - padX * 2 - 72, 17))}</text>`,
      ];
      const cntPill = pillChip(0, 0, 24, `${list.length} items`, P.cardAlt, P.muted);
      out.push(`<g transform="translate(${w - padX - cntPill.w},20)">${cntPill.svg}</g>`);

      const ch = isSmall ? 34 : 40;
      const gapX = 8, gapY = 8;
      const maxX = w - padX;
      const maxChipW = maxX - padX;
      let cx = padX, cy = 58;
      const chips = [];
      let actIdx = 0;

      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const lblFs = isSmall ? 10 : 10.5;
        const valFs = isSmall ? 11.5 : 12.5;
        const lblW = Math.round(measure(it.label.toUpperCase(), lblFs));
        const valText = truncate(it.value, maxChipW - 64 - lblW, valFs);
        const valW = Math.round(measure(valText, valFs));
        const cw = Math.min(maxChipW, Math.round(44 + lblW + 10 + valW + 16));
        if (cx + cw > maxX && cx > padX) {
          cx = padX;
          cy += ch + gapY;
        }
        if (cy + ch > h - 10) break;
        let bg = P.cardAlt, fg = P.ink, subFg = P.muted, icBg = P.well, icFg = P.a1, stroke = ` stroke="${P.line}" stroke-width="1"`;
        if (it.active) {
          const ai = actIdx++ % actBg.length;
          bg = actBg[ai]; fg = actFg[ai]; subFg = actFg[ai]; icBg = actIcBg[ai]; icFg = actIcFg[ai]; stroke = '';
        }
        const badgeR = isSmall ? 12 : 14;
        const badgeCx = ch / 2;
        const lblX = ch + 4;
        const valX = lblX + lblW + 8;
        chips.push([
          `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)})">`,
          `<rect x="0.5" y="0.5" width="${(cw - 1).toFixed(1)}" height="${ch - 1}" rx="${(ch - 1) / 2}" fill="${bg}"${stroke}/>`,
          `<g transform="translate(${badgeCx},${ch / 2})">${shapeEl(shapes[i % shapes.length], badgeR, icBg)}${icon(it.icon, 0, 0, isSmall ? 12.5 : 14, icFg)}</g>`,
          `<text x="${lblX}" y="${ch / 2 + 3.6}" font-family="${FONT_MONO}" font-size="${lblFs}" font-weight="700" fill="${subFg}" opacity="${it.active ? '0.78' : '1'}">${esc(it.label.toUpperCase())}</text>`,
          `<text x="${valX}" y="${ch / 2 + 4.2}" font-family="${FONT_UI}" font-size="${valFs}" font-weight="700" fill="${fg}">${esc(valText)}</text>`,
          '</g>',
        ].join(''));
        cx += cw + gapX;
      }
      const usedH = chips.length ? (cy + ch - 58) : ch;
      const dy = Math.max(0, (h - 58 - 16 - usedH) / 2);
      out.push(dy > 1 ? `<g transform="translate(0,${dy.toFixed(1)})">${chips.join('')}</g>` : chips.join(''));
      return out.join('');
    }

    // ---- Style 1 (Default): Android 16 / Pixel Quick Settings Pill Tiles ----
    const activeCount = list.filter(it => it.active).length;
    const statusText = activeCount > 0 ? `${activeCount} active` : `${list.length} tiles`;
    const statusPill = pillChip(0, 0, 24, statusText, P.c1, P.onC1, 'sparkle');
    const out = [
      `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
      `<text x="${padX}" y="38" font-family="${FONT_DISP}" font-size="17" font-weight="800" fill="${P.a1}">${esc(truncate(heading, w - padX * 2 - statusPill.w - 10, 17))}</text>`,
      `<g transform="translate(${w - padX - statusPill.w},20)">${statusPill.svg}</g>`,
    ];

    const shown = isSmall ? list.slice(0, 4) : list.slice(0, 6);
    const cols = isWide ? (shown.length <= 3 ? shown.length : shown.length === 4 ? 2 : 3) : isSmall ? 1 : 2;
    const rows = Math.ceil(shown.length / cols);
    const topY = 56;
    const botPad = 18;
    const gapX = isSmall ? 8 : 10;
    const gapY = rows >= 3 ? 8 : 10;
    const availW = w - padX * 2;
    const availH = h - topY - botPad;
    const tileW = (availW - (cols - 1) * gapX) / cols;
    const rawTileH = (availH - (rows - 1) * gapY) / rows;
    const tileH = Math.min(isWide ? 58 : 54, Math.max(32, rawTileH));
    const totalGridH = rows * tileH + (rows - 1) * gapY;
    const startY = topY + Math.max(0, (availH - totalGridH) / 2);
    const rx = Math.min(28, tileH / 2);

    const activeStyles = [
      { bg: P.a1, fg: P.onA1, sub: P.onA1, subOp: '0.78', icBg: P.onA1, icBgOp: '0.16', icFg: P.onA1, dot: P.onA1 },
      { bg: P.c1, fg: P.onC1, sub: P.onC1, subOp: '0.72', icBg: P.a1, icBgOp: '1', icFg: P.onA1, dot: P.a1 },
      { bg: P.c3, fg: P.onC3, sub: P.onC3, subOp: '0.72', icBg: P.a3, icBgOp: '1', icFg: P.onA3, dot: P.a3 },
    ];
    let actIdx = 0;

    shown.forEach((it, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const tx = padX + col * (tileW + gapX);
      const ty = startY + row * (tileH + gapY);
      const compactTile = tileH < 42;
      const showToggle = tileW >= 190 && !compactTile;
      const iconR = compactTile ? 12 : Math.min(18, tileH * 0.34);
      const iconCx = compactTile ? 19 : 26;
      const textX = compactTile ? 38 : 52;
      const textMaxW = Math.max(48, tileW - textX - (showToggle ? 30 : 12));

      let st;
      if (it.active) {
        st = activeStyles[actIdx++ % activeStyles.length];
      } else {
        st = { bg: P.cardAlt, fg: P.ink, sub: P.muted, subOp: '1', icBg: P.well, icBgOp: '1', icFg: P.a1, dot: P.line };
      }

      out.push(`<g transform="translate(${tx.toFixed(1)},${ty.toFixed(1)})">`);
      out.push(`<rect width="${tileW.toFixed(1)}" height="${tileH.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${st.bg}"/>`);
      out.push(`<circle cx="${iconCx}" cy="${(tileH / 2).toFixed(1)}" r="${iconR.toFixed(1)}" fill="${st.icBg}" opacity="${st.icBgOp}"/>`);
      out.push(icon(it.icon, iconCx, tileH / 2, compactTile ? 13 : 16, st.icFg));

      if (compactTile) {
        const lblFs = 10.5, valFs = 11.5;
        const lbl = truncate(it.label, 58, lblFs);
        const lblW = measure(lbl, lblFs);
        out.push(`<text x="${textX}" y="${(tileH / 2 + 3.8).toFixed(1)}" font-family="${FONT_UI}" font-size="${lblFs}" font-weight="600" fill="${st.sub}" opacity="${st.subOp}">${esc(lbl)}</text>`);
        const vx = textX + lblW + 7;
        out.push(`<text x="${vx.toFixed(1)}" y="${(tileH / 2 + 4).toFixed(1)}" font-family="${FONT_DISP}" font-size="${valFs}" font-weight="700" fill="${st.fg}">${esc(truncate(it.value, Math.max(36, tileW - vx - 12), valFs))}</text>`);
      } else {
        const valFs = tileH >= 50 ? 13.5 : 12.5;
        const lblFs = 10.5;
        out.push(`<text x="${textX}" y="${(tileH * 0.43).toFixed(1)}" font-family="${FONT_DISP}" font-size="${valFs}" font-weight="700" fill="${st.fg}">${esc(truncate(it.value, textMaxW, valFs))}</text>`);
        out.push(`<text x="${textX}" y="${(tileH * 0.74).toFixed(1)}" font-family="${FONT_UI}" font-size="${lblFs}" font-weight="600" fill="${st.sub}" opacity="${st.subOp}">${esc(truncate(it.label, textMaxW, lblFs))}</text>`);
      }

      if (showToggle) {
        const gx = tileW - 22;
        const gy = tileH / 2;
        if (it.active) {
          out.push(`<circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="4" fill="${st.dot}"/>`);
        } else {
          out.push(`<circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="3.6" fill="none" stroke="${P.line}" stroke-width="1.6"/>`);
        }
      }
      out.push('</g>');
    });
    return out.join('');
  }

  /** Tech stack card (240..840 x auto, optional minH) — Material You monochrome official logos!
      stackStyle: 'pills' | 'tiles' | 'icons' · stackShape: 'mix' | <shape> */
  function blockStack(w, title, skills, opts, P, minH = 0) {
    const heading = stripLeadEmoji(stripMd(title)) || 'Tech stack';
    const list = (skills || []).filter(Boolean).slice(0, 32);
    const style = ['pills', 'tiles', 'icons'].includes(opts.stackStyle) ? opts.stackStyle : 'pills';
    const shapeOpt = opts.stackShape || 'mix';
    const chipBg = [P.c1, P.c2, P.c3, P.c4, P.cardAlt];
    const chipFg = [P.onC1, P.onC2, P.onC3, P.onC4, P.ink];
    const accCol = [P.a1, P.a2, P.a3, P.a4, P.a5];
    const mixShapes = ['cookie', 'hexagon', 'squircle', 'clover', 'circle', 'arch', 'pentagon', 'octagon', 'gem'];
    const pickShape = i => (shapeOpt === 'mix' ? mixShapes[i % mixShapes.length] : normShape(shapeOpt, 'squircle'));
    const padX = w <= 320 ? 20 : 28;
    const topY = 62;

    const items = [];
    let natH = 124;
    let contentH = 0;

    if (style === 'tiles' || style === 'icons') {
      const isTiles = style === 'tiles';
      const tileR = isTiles ? 26 : 24;
      const cellW = isTiles ? 78 : 62;
      const cellH = isTiles ? 80 : 60;
      const cols = Math.max(1, Math.floor((w - padX * 2) / cellW));
      const rowCols = list.length > 0 && list.length < cols ? list.length : cols;
      const startX = padX + ((w - padX * 2) - rowCols * cellW) / 2;
      list.forEach((id, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const cx = startX + col * cellW + cellW / 2;
        const cy = topY + row * cellH + tileR + 4;
        const sh = pickShape(i);
        const bg = chipBg[i % chipBg.length], fg = accCol[i % accCol.length];
        items.push(`<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)})">${shapeEl(sh, tileR, bg)}${drawLogo(id, 0, 0, isTiles ? 24 : 22, fg, opts.logos)}</g>`);
        if (isTiles) {
          const lbl = truncate(SKILL_LABEL[id] || id, cellW - 6, 10.5);
          items.push(`<text x="${cx.toFixed(1)}" y="${(cy + tileR + 15).toFixed(1)}" text-anchor="middle" font-family="${FONT_UI}" font-size="10.5" font-weight="600" fill="${P.muted}">${esc(lbl)}</text>`);
        }
      });
      const rows = Math.max(1, Math.ceil(list.length / cols));
      contentH = rows * cellH;
      natH = Math.max(132, topY + contentH + 22);
    } else {
      // 'pills' with monochrome Material You logo inside tiny shape badge
      const startX = padX, maxX = w - padX, maxPillW = Math.max(88, maxX - startX), gapX = 8, gapY = 8, ch = 38;
      let cx = startX, cy = topY;
      list.forEach((id, i) => {
        const rawLabel = SKILL_LABEL[id] || id;
        const label = truncate(rawLabel, maxPillW - 56, 12.5);
        const tw = measure(label, 12.5);
        const cw = Math.min(maxPillW, Math.round(40 + tw + 16));
        if (cx + cw > maxX && cx > startX) { cx = startX; cy += ch + gapY; }
        const bg = chipBg[i % chipBg.length], fg = chipFg[i % chipFg.length], ac = accCol[i % accCol.length];
        items.push(`<g transform="translate(${cx},${cy})"><rect width="${cw}" height="${ch}" rx="${ch / 2}" fill="${bg}"/><g transform="translate(20,${ch / 2})">${drawLogo(id, 0, 0, 17, ac, opts.logos)}</g><text x="38" y="${ch / 2 + 4.3}" font-family="${FONT_UI}" font-size="12.5" font-weight="600" fill="${fg}">${esc(label)}</text></g>`);
        cx += cw + gapX;
      });
      contentH = list.length ? (cy + ch - topY) : ch;
      natH = Math.max(124, topY + contentH + 24);
    }

    const h = Math.max(natH, clamp(Number(minH) || 0, 0, 480));
    const dy = list.length ? Math.max(0, (h - topY - 22 - contentH) / 2) : 0;
    const bodyItems = dy > 1 ? `<g transform="translate(0,${dy.toFixed(1)})">${items.join('')}</g>` : items.join('');
    const countPill = pillChip(0, 0, 26, `${list.length} tools`, P.cardAlt, P.muted);
    const titleMax = Math.max(60, w - padX * 2 - countPill.w - 10);
    const out = [
      `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
      `<text x="${padX}" y="40" font-family="${FONT_DISP}" font-size="17" font-weight="800" fill="${P.a1}">${esc(truncate(heading, titleMax, 17))}</text>`,
      `<g transform="translate(${w - countPill.w - Math.max(18, padX - 2)},20)">${countPill.svg}</g>`,
      bodyItems,
    ];
    return { svg: out.join(''), h };
  }

  /* ==========================================================================
     PUBLIC RENDERERS
     ========================================================================== */

  /* ---------------- 12-column universal & Bento layout packer ---------------- */
  const BENTO_IDS = ['hero', 'side', 'langs', 'stats', 'activity', 'quote', 'about', 'specs'];
  const ID_TO_CODE = { hero: 'h', side: 'r', langs: 'l', stats: 's', activity: 'a', quote: 'q', about: 'b', specs: 'k' };
  const CODE_TO_ID = Object.fromEntries(Object.entries(ID_TO_CODE).map(([k, v]) => [v, k]));
  const FULL_IDS = [...BENTO_IDS, 'images', 'stack', 'repos', 'socials', 'footer'];
  const FULL_TO_CODE = { ...ID_TO_CODE, images: 'i', stack: 't', repos: 'p', socials: 'o', footer: 'f' };
  const CODE_TO_FULL = Object.fromEntries(Object.entries(FULL_TO_CODE).map(([k, v]) => [v, k]));
  const SIZE_SPAN = { s: 4, m: 6, l: 12 };
  const DEFAULT_BENTO = [
    { id: 'hero', size: 'm' },
    { id: 'side', size: 's' },
    { id: 'langs', size: 'm' },
    { id: 'stats', size: 'm' },
    { id: 'activity', size: 'l' },
    { id: 'quote', size: 's' },
    { id: 'about', size: 'm' },
    { id: 'specs', size: 'l' },
  ];
  const DEFAULT_FULL = [
    ...DEFAULT_BENTO,
    { id: 'images', size: 's' },
    { id: 'stack', size: 'm' },
    { id: 'repos', size: 'l' },
    { id: 'socials', size: 'l' },
    { id: 'footer', size: 'l' },
  ];

  function parseLayoutList(input, allowedIds, codeMap, defaults, strict = false) {
    const seen = new Set();
    const out = [];
    if (Array.isArray(input) && input.length) {
      for (const it of input) {
        if (!it || !allowedIds.includes(it.id) || seen.has(it.id)) continue;
        seen.add(it.id);
        out.push({ id: it.id, size: SIZE_SPAN[it.size] ? it.size : 'm' });
      }
      if (!strict) for (const d of defaults) if (!seen.has(d.id)) out.push({ ...d });
      return out;
    }
    if (typeof input === 'string' && input.trim()) {
      for (const tok of input.split(',')) {
        const [rawId, rawSz] = tok.trim().toLowerCase().split(':');
        const id = codeMap[rawId] || (allowedIds.includes(rawId) ? rawId : null);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push({ id, size: SIZE_SPAN[rawSz] ? rawSz : 'm' });
      }
      if (!strict) for (const d of defaults) if (!seen.has(d.id)) out.push({ ...d });
      return out;
    }
    return strict ? [] : defaults.map(d => ({ ...d }));
  }

  function parseBentoLayout(input, strict = false) {
    return parseLayoutList(input, BENTO_IDS, CODE_TO_ID, DEFAULT_BENTO, strict);
  }

  function serializeBentoLayout(list, strict = false) {
    return parseBentoLayout(list, strict).map(it => `${ID_TO_CODE[it.id]}:${it.size}`).join(',');
  }

  function parseFullLayout(input, strict = false) {
    return parseLayoutList(input, FULL_IDS, CODE_TO_FULL, DEFAULT_FULL, strict);
  }

  function serializeFullLayout(list, strict = false) {
    return parseFullLayout(list, strict).map(it => `${FULL_TO_CODE[it.id]}:${it.size}`).join(',');
  }

  function preferredTileHeight(id, w, showStreak, showGraph) {
    if (w > 620) {
      if (id === 'hero') return 210;
      if (id === 'side') return 128;
      if (id === 'langs') return 204;
      if (id === 'stats') return 156;
      if (id === 'activity') return showStreak && showGraph ? 158 : showStreak ? 124 : 166;
      if (id === 'quote') return 132;
      if (id === 'about') return 146;
      if (id === 'specs') return 196;
    }
    if (id === 'quote' || id === 'about') return 204;
    if (id === 'specs') return 224;
    return 224;
  }

  function packGridRows(items, W = 840, gap = 12) {
    const rawRows = [];
    let cur = [], sum = 0;
    for (const it of items) {
      const sp = SIZE_SPAN[it.size] || 6;
      if (cur.length && sum + sp > 12) { rawRows.push({ items: cur, sum }); cur = []; sum = 0; }
      cur.push({ ...it, base: sp });
      sum += sp;
    }
    if (cur.length) rawRows.push({ items: cur, sum });

    const rows = [];
    const colUnit = (W - gap * 11) / 12;
    for (const rr of rawRows) {
      const spans = rr.items.map(it => Math.floor((it.base * 12) / rr.sum));
      let rem = 12 - spans.reduce((a, b) => a + b, 0);
      // Keep compact side/images at 4 cols (272px) beside hero/stack at 8 cols (556px)
      if (rr.items.length === 2 && rr.sum === 10) {
        const iSmall = rr.items[0].base === 4 ? 0 : 1;
        const iMed = 1 - iSmall;
        if ((rr.items[iSmall].id === 'side' || rr.items[iSmall].id === 'images')
          && (rr.items[iMed].id === 'hero' || rr.items[iMed].id === 'stack')) {
          spans[iSmall] = 4;
          spans[iMed] = 8;
          rem = 0;
        }
      }
      if (rem > 0) {
        const order = rr.items.map((it, i) => ({ i, frac: (it.base * 12) / rr.sum - spans[i] })).sort((a, b) => b.frac - a.frac);
        for (let k = 0; k < rem; k++) spans[order[k % order.length].i]++;
      }
      let x = 0;
      const placed = rr.items.map((it, i) => {
        const span = spans[i];
        const w = i === rr.items.length - 1 ? Math.round(W - x) : Math.round(span * colUnit + (span - 1) * gap);
        const entry = { id: it.id, size: it.size, span, x: Math.round(x), w };
        x += w + gap;
        return entry;
      });
      rows.push({ items: placed });
    }
    return rows;
  }

  function packBentoRows(layout, hideSet, W = 840, gap = 12, showStreak = true, showGraph = true, strict = false) {
    const items = parseBentoLayout(layout, strict).filter(it => !hideSet.has(it.id));
    const grid = packGridRows(items, W, gap);
    const rows = [];
    let y = 0;
    for (const gr of grid) {
      const h = Math.max(...gr.items.map(p => preferredTileHeight(p.id, p.w, showStreak, showGraph)));
      rows.push({ y, h, items: gr.items });
      y += h + gap;
    }
    return { rows, totalH: Math.max(120, y - gap) };
  }

  function renderBlockById(id, w, h, data, opts, P, anim, digits, showStreak, showGraph) {
    const quoteText = opts.quote || data.bio || 'Whatever you are, be a good one.';
    const aboutItems = Array.isArray(opts.about) ? opts.about : String(opts.about || '').split(/\||\n/).filter(Boolean);
    const specsItems = parseSpecsItems(opts.specs || opts.sp);
    switch (id) {
      case 'hero': return blockProfile(w, h, data, opts, P, anim);
      case 'side': return blockHeroSide(w, h, data, opts, P, anim, digits);
      case 'langs': return blockLangs(w, h, data, opts, P, anim, digits);
      case 'stats': return blockStats(w, h, data, opts, P, anim, digits);
      case 'activity': return blockActivity(w, data, { ...opts, showStreak, showGraph }, P, anim, digits, h).svg;
      case 'quote': return blockQuote(w, h, quoteText, data.login, P);
      case 'about': return blockAbout(w, h, opts.aboutTitle || 'About', aboutItems, opts, P);
      case 'specs': return blockSpecs(w, h, opts.specsTitle || 'Quick settings', specsItems, opts, P);
      default: return '';
    }
  }

  function renderTile(id, w, h, data, opts = {}) {
    const { P, anim, digits } = themeFrom(opts);
    const hide = new Set(String(opts.hide || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
    const body = renderBlockById(id, w, h, data, opts, P, anim, digits, !hide.has('streak'), !hide.has('graph'));
    return wrapSvg(w, h, id, body, { anim, P });
  }

  function renderBento(data, opts = {}) {
    const { P, anim, digits } = themeFrom(opts);
    const rawHide = new Set(String(opts.hide || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
    const showStreak = !rawHide.has('streak');
    const showGraph = !rawHide.has('graph');
    const hide = new Set(rawHide);
    if (hide.has('hero')) hide.add('side');
    if (!showStreak && !showGraph) hide.add('activity');
    if (!parseSpecsItems(opts.specs || opts.sp).length) hide.add('specs');

    const W = 840, gap = 12;
    const strict = opts.only === true || opts.only === '1';
    const packed = packBentoRows(opts.layout || opts.ly, hide, W, gap, showStreak, showGraph, strict);
    if (!packed.rows.length) return renderHero(data, opts);
    const parts = [];
    for (const row of packed.rows) {
      for (const it of row.items) {
        parts.push(`<g transform="translate(${it.x},${row.y})">${renderBlockById(it.id, it.w, row.h, data, opts, P, anim, digits, showStreak, showGraph)}</g>`);
      }
    }
    return wrapSvg(W, packed.totalH, `${data.name || data.login || 'GitHub'} — Material You Bento`, parts.join(''), { anim, P, frame: opts.frame === true || opts.frame === '1' });
  }

  function renderHero(data, opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 840, 240, 840);
    const h = clamp(Number(opts.h) || (w > 620 ? 210 : 224), 140, 420);
    return wrapSvg(w, h, `${data.name || data.login} header`, blockProfile(w, h, data, opts, P, anim), { anim, P });
  }

  function renderStats(data, opts = {}) {
    const { P, anim, digits } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 414, 240, 840);
    const h = clamp(Number(opts.h) || (w > 620 ? 156 : 224), 130, 420);
    return wrapSvg(w, h, `${data.login} GitHub stats`, blockStats(w, h, data, opts, P, anim, digits), { anim, P });
  }

  function renderLangs(data, opts = {}) {
    const { P, anim, digits } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 414, 240, 840);
    const h = clamp(Number(opts.h) || (w > 620 ? 204 : 224), 140, 420);
    return wrapSvg(w, h, `${data.login} top languages`, blockLangs(w, h, data, opts, P, anim, digits), { anim, P });
  }

  function renderStreak(data, opts = {}) {
    const { P, anim, digits } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 840, 240, 840);
    const hide = new Set(String(opts.hide || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
    const showStreak = opts.showStreak !== false && !hide.has('streak');
    const showGraph = opts.showGraph !== false && !hide.has('graph');
    const targetH = Number(opts.h) ? clamp(Number(opts.h), 120, 420) : undefined;
    const act = blockActivity(w, data, { ...opts, showStreak, showGraph }, P, anim, digits, targetH);
    return wrapSvg(w, act.h || 124, `${data.login} activity and streak`, act.svg, { anim, P });
  }

  function renderQuote(data, opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 414, 240, 840);
    const h = clamp(Number(opts.h) || (w > 620 ? 132 : 204), 120, 420);
    const text = opts.quote || data.bio || 'Whatever you are, be a good one.';
    return wrapSvg(w, h, 'Quote', blockQuote(w, h, text, data.login, P), { anim, P });
  }

  function renderAbout(data, opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 414, 240, 840);
    const h = clamp(Number(opts.h) || (w > 620 ? 146 : 204), 120, 420);
    const items = Array.isArray(opts.about) ? opts.about : String(opts.about || '').split(/\||\n/).filter(Boolean);
    return wrapSvg(w, h, opts.aboutTitle || 'About', blockAbout(w, h, opts.aboutTitle || 'About', items, opts, P), { anim, P });
  }

  function renderSpecs(opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 840, 240, 840);
    const h = clamp(Number(opts.h) || (w > 620 ? 196 : 224), 120, 420);
    const items = parseSpecsItems(opts.specs || opts.sp);
    const title = opts.specsTitle || opts.title || 'Quick settings';
    return wrapSvg(w, h, title, blockSpecs(w, h, title, items, opts, P), { anim, P });
  }

  function renderStack(opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 840, 240, 840);
    const minH = Number(opts.h) ? clamp(Number(opts.h), 0, 480) : 0;
    const skills = Array.isArray(opts.skills) ? opts.skills : String(opts.skills || '').split(',').map(s => s.trim()).filter(Boolean);
    const { svg, h } = blockStack(w, opts.title || 'Tech stack', skills, opts, P, minH);
    return wrapSvg(w, h, opts.title || 'Tech stack', svg, { anim, P });
  }

  function renderRepo(repo, opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = 414, h = 156;
    const name = truncate(repo.name || 'repository', 260, 18);
    const desc = wrapLines(repo.description || 'No description provided yet.', w - 56, 13, 2);
    const hKey = uid(name);
    const shape = SHAPES[(hKey.charCodeAt(2) || 0) % SHAPES.length];
    const accents = [{ bg: P.a1, fg: P.onA1 }, { bg: P.a3, fg: P.onA3 }, { bg: P.a4, fg: P.onA4 }, { bg: P.a5, fg: P.onA5 }];
    const ac = accents[(hKey.charCodeAt(3) || 1) % accents.length];
    const out = [
      `<rect width="${w}" height="${h}" rx="32" fill="${P.card}"/>`,
      `<g transform="translate(46,44)">${shapeEl(shape, 19, ac.bg)}${icon('book', 0, 0, 17, ac.fg)}</g>`,
      `<text x="78" y="42" font-family="${FONT_DISP}" font-size="18" font-weight="800" fill="${P.ink}">${esc(name)}</text>`,
      `<text x="78" y="59" font-family="${FONT_MONO}" font-size="10.5" fill="${P.muted}">${esc(repo.owner || opts.u || 'github')}</text>`,
      `<g transform="translate(${w - 38},40)"><circle r="16" fill="${P.cardAlt}"/>${icon('arrowUR', 0, 0, 16, P.a1)}</g>`,
    ];
    desc.forEach((line, i) => out.push(`<text x="28" y="${84 + i * 18}" font-family="${FONT_UI}" font-size="13" fill="${P.muted}">${esc(line)}</text>`));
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

  /** Clickable social badge — FIXED Primary / Tonal / Brand color modes! */
  function renderSocial(opts = {}) {
    const { P, anim } = themeFrom(opts);
    const key = String(opts.type || 'link').toLowerCase();
    const meta = SOCIAL_MAP[key] || { label: opts.label || key, color: '' };
    const label = truncate(opts.label || meta.label || 'Link', 120, 13);
    const colorMode = opts.colorMode || opts.cm || 'material';
    const shape = normShape(opts.shape, 'pill');

    let bg = P.a1, fg = P.onA1, stroke = '', badgeBg = P.onA1, badgeFg = P.a1;
    if (colorMode === 'tonal') {
      bg = P.c1; fg = P.onC1; stroke = ` stroke="${P.a1}" stroke-width="1.5" stroke-opacity="0.55"`;
      badgeBg = P.a1; badgeFg = P.onA1;
    } else if (colorMode === 'brand') {
      const rawHex = meta.color ? '#' + meta.color.replace('#', '') : P.a1;
      const isBlack = rawHex.toLowerCase() === '#000000' || rawHex.toLowerCase() === '#0a0a0a';
      bg = isBlack && P.dark ? '#1c1c21' : rawHex;
      fg = M3.contrastOn(bg);
      stroke = isBlack && P.dark ? ' stroke="#464652" stroke-width="1.4"' : '';
      badgeBg = fg === '#ffffff' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.14)';
      badgeFg = fg;
    }

    if (opts.compact === true || opts.compact === '1') {
      const s = 68;
      const tileShape = shape === 'pill' ? 'squircle' : shape;
      const body = `<g transform="translate(${s / 2},${s / 2})">${shapeEl(tileShape, 28, bg, stroke)}${icon(key, 0, 0, 23, colorMode === 'tonal' ? P.a1 : fg)}</g>`;
      return wrapSvg(s, s, label, body, { anim, P });
    }
    const h = 44;
    const w = Math.max(108, Math.round(48 + measure(label, 13) + 18));
    const iconShape = shape === 'pill' ? 'circle' : shape;
    const body = `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="21" fill="${bg}"${stroke}/>
      <g transform="translate(22,${h / 2})">${shapeEl(iconShape, 13.5, badgeBg)}${icon(key, 0, 0, 14.5, badgeFg)}</g>
      <text x="46" y="${h / 2 + 4.5}" font-family="${FONT_UI}" font-size="13" font-weight="700" fill="${fg}">${esc(label)}</text>`;
    return wrapSvg(w, h, label, body, { anim, P });
  }

  /** Material 3 Expressive Profile Views capsule (shared pill style with Footer). */
  function renderViews(count, opts = {}) {
    const { P, anim, digits } = themeFrom(opts);
    const label = truncate(stripMd(opts.label || 'Profile views') || 'Profile views', 180, 12.5);
    const rawCount = String(count == null || count === '' ? '1+' : count).trim();
    const canDrawDigits = /^[0-9.,+kKmM ]+$/.test(rawCount);
    const shape = normShape(opts.shape, 'cookie');
    const spin = anim && SPIN_SHAPES.has(shape) ? ' class="spin-slow"' : '';
    const h = 46;
    const labelW = Math.round(measure(label, 12.5));
    const numH = 14;
    const numW = canDrawDigits ? Math.round(digitsWidth(rawCount, numH, digits)) : Math.round(measure(rawCount, 12.5));
    const pillPadL = 22, pillPadR = 12;
    const countPillW = Math.max(46, pillPadL + numW + pillPadR);
    const leftBadgeCx = 23;
    const labelX = 46;
    const countPillX = labelX + labelW + 12;
    const w = countPillX + countPillW + 8;

    const parts = [
      `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${(h - 2) / 2}" fill="${P.card}" stroke="${P.line}" stroke-width="1.5"/>`,
      `<g transform="translate(${leftBadgeCx},${h / 2})">${shapeEl(shape, 14, P.a1, spin)}${icon('eye', 0, 0, 14.5, P.onA1)}</g>`,
      `<text x="${labelX}" y="${h / 2 + 4.3}" font-family="${FONT_UI}" font-size="12.5" font-weight="700" fill="${P.ink}">${esc(label)}</text>`,
      `<g transform="translate(${countPillX},8)">`,
      `<rect width="${countPillW}" height="30" rx="15" fill="${P.c1}"/>`,
      `<circle cx="11.5" cy="15" r="3.4" fill="${P.a4}"/>`,
      canDrawDigits
        ? drawDigits(rawCount, pillPadL, 8, numH, P.onC1, 'left', 4.1, digits)
        : `<text x="${pillPadL}" y="19.3" font-family="${FONT_MONO}" font-size="12.5" font-weight="700" fill="${P.onC1}">${esc(rawCount)}</text>`,
      '</g>',
    ];
    return wrapSvg(w, h, `${label}: ${rawCount}`, parts.join(''), { anim, P });
  }

  function renderFooter(opts = {}) {
    const { P, anim } = themeFrom(opts);
    const w = clamp(Number(opts.w) || 840, 240, 840), h = 48;
    const showWave = opts.wave !== false && opts.wave !== '0';
    const id = uid(`ft-${opts.text || ''}-${w}-${P.card}`);
    const maxCapW = showWave && w > 360 ? Math.min(540, w - 120) : w - 12;
    const textMax = Math.max(80, maxCapW - 76);
    const text = truncate(stripMd(opts.text) || 'Thanks for stopping by', textMax, 13.5);
    const textW = Math.round(measure(text, 13.5));
    const capH = 42;
    const capW = Math.min(maxCapW, Math.max(124, textW + 74));
    const capX = (w - capW) / 2;
    const capY = (h - capH) / 2;
    const sideW = Math.max(0, capX - 22);
    const parts = [];
    if (showWave && sideW >= 20) {
      parts.push(wavyProgress(10, h / 2, sideW, 1, P, id + 'l', anim, { amp: 3.2, strokeWidth: 2.6, thumb: false, color: P.a1 }));
      parts.push(wavyProgress(capX + capW + 12, h / 2, sideW, 1, P, id + 'r', anim, { amp: 3.2, strokeWidth: 2.6, thumb: false, color: P.a3 }));
    }
    parts.push(`<g transform="translate(${capX.toFixed(1)},${capY})">`);
    parts.push(`<rect x="0.75" y="0.75" width="${(capW - 1.5).toFixed(1)}" height="${capH - 1.5}" rx="${(capH - 1.5) / 2}" fill="${P.card}" stroke="${P.line}" stroke-width="1.5"/>`);
    parts.push(`<g transform="translate(21,${capH / 2})">${shapeEl('clover', 13, P.a1)}${icon('sparkle', 0, 0, 12.5, P.onA1)}</g>`);
    parts.push(`<text x="${(42 + (capW - 68) / 2).toFixed(1)}" y="${capH / 2 + 4.6}" text-anchor="middle" font-family="${FONT_UI}" font-size="13.5" font-weight="700" fill="${P.ink}">${esc(text)}</text>`);
    parts.push(`<g transform="translate(${(capW - 17).toFixed(1)},${capH / 2})"><path d="${sparklePath(5.5)}" fill="${P.a3}"/></g>`);
    parts.push('</g>');
    return wrapSvg(w, h, text, parts.join(''), { anim, P });
  }

  /** Framed custom image widget (18 M3 Expressive shapes + wide Caelestia media banner, with pan & zoom). */
  function renderImage(imageDataUri, opts = {}) {
    const { P, anim } = themeFrom(opts);
    const uri = safeDataUri(imageDataUri);
    const frameOpt = opts.imgFrame || opts.shape || 'hexagon';
    const isBanner = frameOpt === 'banner';
    const shape = isBanner ? 'squircle' : normShape(frameOpt, 'hexagon');
    const border = ['ring', 'none', 'double', 'card'].includes(opts.border) ? opts.border : 'ring';
    const caption = truncate(stripMd(opts.caption || ''), 280, 13);
    const sizeKey = opts.size || 'md';
    const imgPosOpts = { fit: opts.fit, posX: opts.posX, posY: opts.posY, zoom: opts.zoom };
    const id = uid(`img-${shape}-${border}-${sizeKey}-${caption}-${P.card}`);

    if (isBanner) {
      // Wide Caelestia media-backdrop card (like `Kicking Cars` in image 2)
      const w = sizeKey === 'sm' ? 320 : sizeKey === 'md' ? 414 : sizeKey === 'wide' ? 620 : 840;
      const h = sizeKey === 'full' ? 240 : sizeKey === 'wide' ? 200 : 170;
      const pad = border === 'ring' ? 6 : 0;
      const iw = w - pad * 2, ih = h - pad * 2;
      const out = [
        `<defs><clipPath id="${id}-c"><rect x="${pad}" y="${pad}" width="${iw}" height="${ih}" rx="30"/></clipPath>`,
        `<linearGradient id="${id}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${P.card}" stop-opacity="0.05"/><stop offset="100%" stop-color="${P.card}" stop-opacity="0.82"/></linearGradient></defs>`,
      ];
      if (border === 'double') out.push(`<rect x="6" y="6" width="${w - 6}" height="${h - 6}" rx="32" fill="${P.c1}"/>`);
      if (border === 'ring') out.push(`<rect width="${w}" height="${h}" rx="34" fill="${P.a1}"/>`);
      out.push(`<g clip-path="url(#${id}-c)"><rect x="${pad}" y="${pad}" width="${iw}" height="${ih}" fill="${P.cardAlt}"/>`);
      if (uri) out.push(`<g transform="translate(${(pad + iw / 2).toFixed(1)},${(pad + ih / 2).toFixed(1)})">${drawFramedImage(uri, iw, ih, imgPosOpts)}</g>`);
      else out.push(icon('image', w / 2, h / 2 - (caption ? 10 : 0), 46, P.muted));
      if (caption) {
        out.push(`<rect x="${pad}" y="${pad}" width="${iw}" height="${ih}" fill="url(#${id}-g)"/>`);
        const capPill = pillChip(0, 0, 32, caption, P.card, P.ink, 'sparkle', P.a1, P.onA1);
        out.push(`<g transform="translate(${pad + 18},${h - pad - 48})">${capPill.svg}</g>`);
      }
      out.push('</g>');
      return wrapSvg(w, h, caption || 'Framed image', out.join(''), { anim: false, P });
    }

    const baseSize = sizeKey === 'sm' ? 200 : sizeKey === 'wide' ? 380 : sizeKey === 'full' ? 460 : 280;
    const isCard = border === 'card';
    const isPill = shape === 'pill';
    const w = baseSize;
    const capH = caption && isCard ? 36 : 0;
    const h = baseSize + capH;
    const cx = w / 2, cy = baseSize / 2;
    const margin = isCard ? 26 : border === 'ring' ? 18 : border === 'double' ? 20 : 10;
    const r = baseSize / 2 - margin;
    // Tilt pill frame -45deg (diagonal M3 Expressive capsule) while keeping the photo upright
    const frameRot = isPill ? ' rotate(-45)' : '';
    const innerRot = isPill ? ' transform="rotate(45)"' : '';
    const imgSpan = isPill ? r * 2.38 : r * 2;
    const pillD = isPill ? rectPath(r * 2.24, r * 1.44, r * 0.72) : null;
    const ringD = isPill ? rectPath((r + 8) * 2.24, (r + 8) * 1.44, (r + 8) * 0.72) : null;
    const fEl = (fill, extra = '') => (isPill ? `<path d="${pillD}" fill="${fill}" ${extra}/>` : shapeEl(shape, r, fill, extra));
    const rEl = (fill, extra = '') => (isPill ? `<path d="${ringD}" fill="${fill}" ${extra}/>` : shapeEl(shape, r + 9, fill, extra));
    const spin = anim && border === 'ring' && SPIN_SHAPES.has(shape) ? ' class="spin-slow"' : '';
    const out = [`<defs><clipPath id="${id}-c">${fEl('#fff')}</clipPath></defs>`];

    if (isCard) out.push(`<rect width="${w}" height="${h}" rx="34" fill="${P.card}"/>`);
    if (border === 'double') out.push(`<g transform="translate(${cx + 7},${cy + 7})${frameRot}">${fEl(P.a1, 'opacity="0.55"')}</g>`);
    if (border === 'ring') out.push(`<g transform="translate(${cx},${cy})${frameRot}">${rEl(P.a1, spin)}</g>`);
    out.push(`<g transform="translate(${cx},${cy})${frameRot}">`);
    out.push(fEl(P.cardAlt));
    if (uri) out.push(`<g clip-path="url(#${id}-c)"><g${innerRot}>${drawFramedImage(uri, imgSpan, imgSpan, imgPosOpts)}</g></g>`);
    else out.push(`<g${innerRot}>${icon('image', 0, 0, Math.round(r * 0.55), P.muted)}</g>`);
    out.push('</g>');

    if (caption) {
      if (isCard) {
        out.push(`<text x="${cx}" y="${baseSize + 18}" text-anchor="middle" font-family="${FONT_UI}" font-size="13" font-weight="600" fill="${P.ink}">${esc(caption)}</text>`);
      } else {
        const capPill = pillChip(0, 0, 28, caption, P.card, P.ink, 'sparkle', P.a1, P.onA1);
        out.push(`<g transform="translate(${((w - capPill.w) / 2).toFixed(1)},${baseSize - 34})">${capPill.svg}</g>`);
      }
    }
    return wrapSvg(w, h, caption || 'Framed image', out.join(''), { anim, P });
  }

  /** Standalone animated profile avatar SVG (photo + M3 shape + border + spin animation ONLY — no card). */
  function renderAvatar(imageDataUri, opts = {}) {
    const { P, anim } = themeFrom(opts);
    const uri = safeDataUri(imageDataUri);
    const avShape = normShape(opts.avatarShape || opts.shape, 'hexagon');
    const avBorder = ['ring', 'double', 'none'].includes(opts.avatarBorder || opts.border)
      ? (opts.avatarBorder || opts.border)
      : 'ring';
    const avImgOpts = {
      fit: opts.avatarFit || opts.fit,
      posX: opts.avatarX ?? opts.posX,
      posY: opts.avatarY ?? opts.posY,
      zoom: opts.avatarZoom ?? opts.zoom,
    };
    const size = clamp(Number(opts.w || opts.size) || 240, 96, 480);
    const cx = size / 2, cy = size / 2;
    const pad = avShape === 'pill' ? 28 : (avBorder === 'ring' ? 14 : avBorder === 'double' ? 16 : 8);
    const ar = size / 2 - pad;
    const imgW = avShape === 'pill' ? ar * 2.36 : ar * 2;
    const spin = anim && avBorder === 'ring' && SPIN_SHAPES.has(avShape) ? ' class="spin-slow"' : '';
    const id = uid(`av-${avShape}-${avBorder}-${size}-${P.a1}`);
    const rawName = opts.name || opts.u || 'U';
    const initial = esc((String(rawName).trim()[0] || 'U').toUpperCase());

    const borderSvg = avBorder === 'ring'
      ? shapeEl(avShape, ar + 7, P.a1, spin)
      : avBorder === 'double'
        ? `<g transform="translate(7,7)">${shapeEl(avShape, ar, P.a1, 'opacity="0.58"')}</g>`
        : '';

    const body = [
      `<defs><clipPath id="${id}-av">${shapeEl(avShape, ar, '#fff')}</clipPath></defs>`,
      `<g transform="translate(${cx},${cy})">`,
      borderSvg,
      shapeEl(avShape, ar, P.cardAlt),
      uri
        ? `<g clip-path="url(#${id}-av)">${drawFramedImage(uri, imgW, ar * 2, avImgOpts)}</g>`
        : `<text y="${(ar * 0.34).toFixed(1)}" text-anchor="middle" font-family="${FONT_DISP}" font-size="${Math.round(ar * 0.92)}" font-weight="800" fill="${P.a1}">${initial}</text>`,
      '</g>',
    ].join('');
    return wrapSvg(size, size, opts.title || 'Profile avatar', body, { anim, P });
  }

  function renderError(message, opts = {}) {
    const { P } = themeFrom(opts);
    const w = 480, h = 116;
    const lines = wrapLines(message || 'Unable to load GitHub data.', w - 96, 13, 2);
    const body = [
      `<rect width="${w}" height="${h}" rx="28" fill="${P.card}"/>`,
      `<g transform="translate(46,${h / 2})">${shapeEl('cookie', 22, P.a4)}${icon('bolt', 0, 0, 20, P.onA4)}</g>`,
      `<text x="82" y="46" font-family="${FONT_DISP}" font-size="16" font-weight="800" fill="${P.ink}">READYOU</text>`,
      ...lines.map((l, i) => `<text x="82" y="${66 + i * 18}" font-family="${FONT_UI}" font-size="12.5" fill="${P.muted}">${esc(l)}</text>`),
    ].join('');
    return wrapSvg(w, h, 'Error', body, { anim: false, P });
  }

  const api = {
    renderBento, renderTile, renderHero, renderStats, renderLangs, renderStreak,
    renderQuote, renderAbout, renderSpecs, renderStack, renderRepo, renderSocial,
    renderViews, renderFooter, renderImage, renderAvatar, renderError,
    parseSpecsItems, serializeSpecsItems,
    BENTO_IDS, FULL_IDS, DEFAULT_BENTO, DEFAULT_FULL,
    parseBentoLayout, serializeBentoLayout, parseFullLayout, serializeFullLayout,
    packGridRows, packBentoRows, preferredTileHeight,
    SHAPES, shapePath, langToId, normSeed, normVariant,
  };
  global.Widgets = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
