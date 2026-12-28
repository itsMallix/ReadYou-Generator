/* READYOU — markdown generator
   Supports:
   - pixel:   dynamic Material 3 Expressive SVG widgets served by Vercel (/api/*)
   - classic: third-party cards (github-readme-stats, streak-stats, shields.io) */
(function (global) {
  'use strict';

  const { SOCIALS, CARD_THEMES } = global.RY_DATA;
  const DEFAULT_GRS = 'https://github-readme-stats.vercel.app';
  const PLACEHOLDER_API = 'https://your-readyou.vercel.app';
  const VARIANT_SHORT = { tonalSpot: 'ts', vibrant: 'vb', expressive: 'ex', fidelity: 'fd', monochrome: 'mo' };
  const SHAPES = ['cookie', 'hexagon', 'clover', 'flower', 'pentagon', 'octagon', 'squircle', 'arch', 'gem', 'pill'];
  const OS_IDS = ['arch', 'hyprland', 'nix', 'linux', 'ubuntu', 'debian', 'kali', 'apple', 'windows'];

  const hx = c => String(c || '').replace('#', '').toLowerCase();
  const enc = encodeURIComponent;
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const tpl = (str, ctx) => String(str || '').replace(/\{(\w+)\}/g, (m, k) => (ctx[k] != null ? ctx[k] : m));
  const qs = obj => Object.entries(obj)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${enc(v)}`).join('&');
  const badgeText = s => enc(String(s).replace(/-/g, '--').replace(/_/g, '__'));
  const stripLeadEmoji = s => String(s || '').replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\u2600-\u27BF\s]+/u, '').trim();

  function socialUrl(meta, raw) {
    const v = raw.trim();
    if (/^(https?:|mailto:)/i.test(v)) return v;
    return meta.url.replace('{v}', v.replace(/^@/, ''));
  }

  function resolveApiBase(s) {
    const custom = (s.style && s.style.apiBase || '').trim().replace(/\/+$/, '');
    if (custom) return custom;
    if (typeof location !== 'undefined' && location.protocol === 'https:') return location.origin;
    return PLACEHOLDER_API;
  }

  function grsColors(P) {
    return {
      bg_color: hx(P.surfaceContainer), title_color: hx(P.primary), text_color: hx(P.onSurfaceVariant),
      icon_color: hx(P.tertiary), ring_color: hx(P.primary), border_color: hx(P.outlineVariant),
    };
  }

  /** Build the list of widget specs for Pixel SVG mode (used for both Markdown & live preview). */
  function pixelSpecs(s, P, runtime = {}) {
    const u = (s.username || '').trim() || 'octocat';
    const profile = (s.cache && s.cache.profile) || {};
    const name = (s.name || '').trim();
    const bio = (s.header.bio || '').trim();
    const ctx = { name: name || profile.name || u, username: u, location: profile.location || '', company: (profile.company || '').replace(/^@/, '') };
    const seed = hx(s.style.seed);
    const v = VARIANT_SHORT[s.style.variant] || 'ts';
    const sf = s.style.surface && s.style.surface !== 'caelestia' ? s.style.surface : undefined;
    const dg = s.style.digits && s.style.digits !== 'round' ? s.style.digits : undefined;
    const anim = s.style.animate === false ? '0' : undefined;
    const frame = s.style.frame ? '1' : undefined;
    const baseParams = { seed, v, sf, dg, anim };

    // Optional widget shape/style overrides (omit defaults to keep URLs short)
    const av = s.header.avatarShape && s.header.avatarShape !== 'hexagon' ? s.header.avatarShape : undefined;
    const avFit = s.header.avatarFit === 'contain' ? 'contain' : undefined;
    const avBd = s.header.avatarBorder && s.header.avatarBorder !== 'ring' ? s.header.avatarBorder : undefined;
    const avXNum = Math.round(Number(s.header.avatarX) || 0);
    const avYNum = Math.round(Number(s.header.avatarY) || 0);
    const avZNum = Math.round(Number(s.header.avatarZoom) || 100);
    const avX = avXNum !== 0 ? String(avXNum) : undefined;
    const avY = avYNum !== 0 ? String(avYNum) : undefined;
    const avZ = avZNum !== 100 ? String(avZNum) : undefined;
    const isCustomAvatar = s.header.avatarSource === 'custom';
    const customAvatarUrl = isCustomAvatar ? (s.header.avatarUrl || '').trim() : '';
    const isLocalAvatarOnly = Boolean(isCustomAvatar && !customAvatarUrl && runtime && runtime.hasLocalAvatar);
    // Keep all cards live via Vercel! If a local custom photo was picked, point avSrc to the uploaded ./assets/avatar.svg in the profile repo
    const avSrc = customAvatarUrl || (isLocalAvatarOnly ? `https://raw.githubusercontent.com/${enc(u)}/${enc(u)}/HEAD/assets/avatar.svg` : undefined);
    const rk = s.header.rankShape && s.header.rankShape !== 'cookie' ? s.header.rankShape : undefined;
    const rs = s.header.rankStyle && s.header.rankStyle !== 'dial' ? (s.header.rankStyle === 'capsule' ? 'meter' : s.header.rankStyle) : undefined;
    const hs = s.header.heroStyle && s.header.heroStyle !== 'card' ? s.header.heroStyle : undefined;
    const ss = s.stats.style && s.stats.style !== 'bento' ? s.stats.style : undefined;
    const ls = s.stats.langsStyle && s.stats.langsStyle !== 'liquid' ? s.stats.langsStyle : undefined;
    const bl = s.about.bullet && s.about.bullet !== 'icons' ? s.about.bullet : undefined;
    const os = hs === 'fetch' ? OS_IDS.find(id => (s.skills.list || []).includes(id)) : undefined;

    // Only pass name/bio overrides when they differ from GitHub's fetched profile so widgets stay dynamic
    const nameParam = (name && name !== (profile.name || profile.login || '')) ? name : undefined;
    const bioParam = (bio && bio !== (profile.bio || '').replace(/\s+/g, ' ').trim()) ? bio : undefined;
    const quoteText = tpl((s.header.quote || '').trim(), ctx);
    const aboutItems = String(s.about.text || '').split('\n').map(l => l.trim().replace(/^[-*]\s+/, '')).filter(Boolean).map(l => tpl(l, ctx)).slice(0, 4);
    const aboutParam = aboutItems.length ? aboutItems.join('|') : undefined;
    const aboutTitle = stripLeadEmoji(s.about.title) || 'About';
    const statsTitleRaw = stripLeadEmoji(s.stats.title) || 'GitHub stats';
    const statsTitle = statsTitleRaw.toLowerCase() !== 'github stats' ? statsTitleRaw : undefined;

    const showHero = Boolean(s.header.enabled);
    const showQuote = showHero && s.header.quoteEnabled !== false;
    const showStats = Boolean(s.stats.enabled && s.stats.card);
    const showLangs = Boolean(s.stats.enabled && s.stats.langs);
    const showStreak = Boolean(s.stats.enabled && s.stats.streak);
    const showGraph = Boolean(s.stats.enabled && s.stats.graph);
    const showAbout = Boolean(s.about.enabled && aboutItems.length > 0);
    const W = global.Widgets;
    const rawSpecs = (s.specs && s.specs.enabled && Array.isArray(s.specs.items)) ? s.specs.items : [];
    const specsParam = rawSpecs.length ? W.serializeSpecsItems(rawSpecs) : undefined;
    const showSpecs = Boolean(s.specs && s.specs.enabled && specsParam);
    const specsTitleRaw = stripLeadEmoji(s.specs && s.specs.title) || 'Quick settings';
    const specsTitle = specsTitleRaw.toLowerCase() !== 'quick settings' ? specsTitleRaw : undefined;
    const sps = s.specs && s.specs.style && s.specs.style !== 'tiles' ? s.specs.style : undefined;

    const rawImages = (s.images && s.images.enabled && Array.isArray(s.images.list)) ? s.images.list : [];
    const imgItems = rawImages.map((im, i) => {
      const isBanner = im.shape === 'banner';
      const isGhAvatar = im.source === 'github';
      const wAttr = isBanner
        ? (im.size === 'full' ? '100%' : im.size === 'wide' ? '74%' : im.size === 'md' ? '49%' : '38%')
        : (im.size === 'full' ? '460' : im.size === 'wide' ? '380' : im.size === 'sm' ? '200' : '280');
      return {
        widget: 'image',
        alt: (im.caption || '').trim() || (isGhAvatar ? `${ctx.name} avatar` : `Framed image ${i + 1}`),
        width: wAttr,
        localId: im.id,
        localFile: `image-${i + 1}.svg`,
        isLocalOnly: !isGhAvatar && !((im.url || '').trim()),
        params: {
          seed, v, sf, anim,
          u: isGhAvatar ? u : undefined,
          src: isGhAvatar ? undefined : ((im.url || '').trim() || undefined),
          shape: im.shape && im.shape !== 'hexagon' ? im.shape : undefined,
          bd: im.border && im.border !== 'ring' ? im.border : undefined,
          sz: im.size && im.size !== 'md' ? im.size : undefined,
          cap: (im.caption || '').trim() || undefined,
          fit: im.fit === 'contain' ? 'contain' : undefined,
          ix: Math.round(Number(im.posX) || 0) !== 0 ? String(Math.round(Number(im.posX) || 0)) : undefined,
          iy: Math.round(Number(im.posY) || 0) !== 0 ? String(Math.round(Number(im.posY) || 0)) : undefined,
          iz: Math.round(Number(im.zoom) || 100) !== 100 ? String(Math.round(Number(im.zoom) || 100)) : undefined,
        },
      };
    });

    const showStack = Boolean(s.skills && s.skills.enabled && s.skills.list.length);
    const stackTitle = stripLeadEmoji(s.skills && s.skills.title) || 'Tech stack';
    const st = s.skills && s.skills.style && s.skills.style !== 'pills' ? s.skills.style : undefined;
    const sh = st && st !== 'pills' && s.skills.shape && s.skills.shape !== 'mix' ? s.skills.shape : undefined;

    const repoItems = (s.repos && s.repos.enabled && s.repos.list.length)
      ? s.repos.list.map(r => ({
        widget: 'repo', alt: r, href: `https://github.com/${u}/${r}`, width: '49%',
        params: { seed, v, sf, anim, u, repo: r },
      }))
      : [];

    const activeSocials = (s.socials && s.socials.enabled)
      ? SOCIALS.filter(m => (s.socials.links[m.key] || '').trim())
      : [];
    const socialItems = activeSocials.map((m, i) => ({
      widget: 'social', alt: m.label, href: socialUrl(m, s.socials.links[m.key]),
      params: {
        seed, v, sf, anim, type: m.key,
        shape: SHAPES[i % SHAPES.length],
        cm: s.socials.colorMode !== 'material' ? s.socials.colorMode : undefined,
        compact: s.socials.compact ? '1' : undefined,
      },
    }));

    const ft = s.extras && s.extras.enabled ? tpl((s.extras.footerText || '').trim(), ctx) : '';
    const showFooter = Boolean(s.extras && s.extras.enabled && (s.extras.footerWave || ft));

    const visibleMap = {
      hero: showHero,
      side: showHero,
      langs: showLangs,
      stats: showStats,
      activity: showStreak || showGraph,
      quote: showQuote,
      about: showAbout,
      specs: showSpecs,
      images: imgItems.length > 0,
      stack: showStack,
      repos: repoItems.length > 0,
      socials: socialItems.length > 0,
      footer: showFooter,
    };

    const bentoSet = new Set(W.BENTO_IDS);
    const ordered = W.parseFullLayout(s.style && s.style.bentoLayout).filter(it => visibleMap[it.id]);
    const packedRows = W.packGridRows(ordered, 840, 12);

    const imageAspect = im => {
      if (im.shape === 'banner') {
        const bw = im.size === 'sm' ? 320 : im.size === 'wide' ? 620 : im.size === 'full' ? 840 : 414;
        const bh = im.size === 'full' ? 240 : im.size === 'wide' ? 200 : 170;
        return bh / bw;
      }
      const base = im.size === 'sm' ? 200 : im.size === 'wide' ? 380 : im.size === 'full' ? 460 : 280;
      const capH = (im.caption || '').trim() && im.border === 'card' ? 36 : 0;
      return (base + capH) / base;
    };
    const estimateCellHeight = cell => {
      if (bentoSet.has(cell.id)) return W.preferredTileHeight(cell.id, cell.w, showStreak, showGraph);
      if (cell.id === 'images') {
        const k = rawImages.length || 1;
        const perW = k === 1 ? cell.w : (cell.w - (k - 1) * 8) / k;
        const maxR = Math.max(...rawImages.map(imageAspect));
        return Math.min(340, Math.max(140, Math.round(perW * maxR)));
      }
      if (cell.id === 'stack') return 140;
      if (cell.id === 'repos') return Math.round((Math.min(cell.w, 414) / 414) * 156);
      if (cell.id === 'socials') return s.socials.compact ? 68 : 44;
      if (cell.id === 'footer') return 48;
      return 160;
    };
    const buildSingleItem = (id, w, h, widthAttr) => {
      switch (id) {
        case 'hero':
          return {
            widget: 'hero', alt: `${ctx.name} header`, width: widthAttr,
            hasLocalAvatarNote: isLocalAvatarOnly, localFile: 'avatar.svg', localKind: 'profile',
            params: { ...baseParams, u, av, avSrc, avFit, avBd, avX, avY, avZ, hs, os, name: nameParam, bio: bioParam, cw: w !== 840 ? w : undefined, ch: h !== (w > 620 ? 210 : 224) ? h : undefined },
          };
        case 'side':
          return { widget: 'side', alt: 'Rank and stars', width: widthAttr, params: { ...baseParams, u, rk, rs, cw: w !== 272 ? w : undefined, ch: h !== (w > 620 ? 128 : 224) ? h : undefined } };
        case 'langs':
          return { widget: 'langs', alt: 'Top languages', width: widthAttr, params: { ...baseParams, u, ls, cw: w !== 414 ? w : undefined, ch: h !== (w > 620 ? 204 : 224) ? h : undefined } };
        case 'stats':
          return { widget: 'stats', alt: statsTitleRaw, width: widthAttr, params: { ...baseParams, u, ss, statsTitle, cw: w !== 414 ? w : undefined, ch: h !== (w > 620 ? 156 : 224) ? h : undefined } };
        case 'activity':
          if (showStreak && showGraph) return { widget: 'streak', alt: 'Activity and streak', width: widthAttr, params: { ...baseParams, u, cw: w !== 840 ? w : undefined, ch: w <= 620 && h !== 224 ? h : undefined } };
          if (showStreak) return { widget: 'streak', alt: 'GitHub streak', width: widthAttr, params: { ...baseParams, u, hide: 'graph', cw: w !== 840 ? w : undefined, ch: w <= 620 && h !== 224 ? h : undefined } };
          return { widget: 'graph', alt: 'Contribution graph', width: widthAttr, params: { ...baseParams, u, cw: w !== 840 ? w : undefined, ch: w <= 620 && h !== 224 ? h : undefined } };
        case 'quote':
          return { widget: 'quote', alt: 'Quote', width: widthAttr, params: { ...baseParams, u, quote: quoteText || undefined, cw: w !== 414 ? w : undefined, ch: h !== (w > 620 ? 132 : 204) ? h : undefined } };
        case 'about':
          return { widget: 'about', alt: aboutTitle, width: widthAttr, params: { ...baseParams, u, title: aboutTitle, about: aboutParam, bl, cw: w !== 414 ? w : undefined, ch: h !== (w > 620 ? 146 : 204) ? h : undefined } };
        case 'specs':
          return { widget: 'specs', alt: specsTitleRaw, width: widthAttr, params: { seed, v, sf, anim, title: specsTitle, sp: specsParam, sps, cw: w !== 840 ? w : undefined, ch: h !== (w > 620 ? 196 : 224) ? h : undefined } };
        case 'stack':
          return { widget: 'stack', alt: stackTitle, width: widthAttr, params: { seed, v, sf, anim, title: stackTitle, skills: s.skills.list.join(','), st, sh, cw: w !== 840 ? w : undefined, ch: h || undefined } };
        case 'footer':
          return { widget: 'footer', alt: ft || 'Footer', width: widthAttr, params: { seed, v, sf, anim, text: ft || 'Thanks for stopping by', wave: s.extras.footerWave ? undefined : '0', cw: w !== 840 ? w : undefined } };
        default:
          return null;
      }
    };

    const fullRows = packedRows.map(pr => {
      const isMulti = pr.items.length > 1;
      const isPureBento = pr.items.every(it => bentoSet.has(it.id));
      const rowH = isPureBento
        ? Math.max(...pr.items.map(it => W.preferredTileHeight(it.id, it.w, showStreak, showGraph)))
        : isMulti
          ? Math.min(340, Math.max(120, Math.max(...pr.items.map(estimateCellHeight))))
          : estimateCellHeight(pr.items[0]);

      const cells = pr.items.map(it => {
        const pct = it.span === 12 ? '100%' : Math.floor((it.span / 12) * 97) + '%';
        const isBento = bentoSet.has(it.id);
        const h = isBento ? rowH : (it.id === 'stack' ? (isMulti ? rowH : 0) : rowH);
        if (it.id === 'images') {
          const k = imgItems.length;
          const iPct = k === 1 ? pct : Math.floor(((it.span / 12) * 95) / k) + '%';
          return { ...it, h, pct, kind: 'images', isBento: false, items: imgItems.map(x => ({ ...x, width: isMulti ? iPct : x.width })), rawItems: imgItems };
        }
        if (it.id === 'repos') {
          const rCols = repoItems.length > 1 && it.span >= 7 ? 2 : 1;
          const rPct = rCols === 1 ? pct : Math.floor(((it.span / 12) * 95) / rCols) + '%';
          return { ...it, h, pct, kind: 'repos', isBento: false, items: repoItems.map(x => ({ ...x, width: isMulti ? rPct : x.width })), rawItems: repoItems };
        }
        if (it.id === 'socials') {
          return { ...it, h, pct, kind: 'socials', isBento: false, items: socialItems.map(x => ({ ...x })), rawItems: socialItems };
        }
        const item = buildSingleItem(it.id, it.w, h, pct);
        return { ...it, h, pct, kind: 'single', isBento, item, items: [item] };
      });
      return { isPureBento, h: rowH, items: cells };
    });

    const hide = [];
    if (!showHero) hide.push('hero');
    if (!showStats) hide.push('stats');
    if (!showLangs) hide.push('langs');
    if (!showStreak) hide.push('streak');
    if (!showGraph) hide.push('graph');
    if (!showQuote) hide.push('quote');
    if (!showAbout) hide.push('about');
    if (!showSpecs) hide.push('specs');

    const visibleBentoIds = new Set(W.BENTO_IDS.filter(id => visibleMap[id]));
    const defaultVisibleBento = W.DEFAULT_BENTO.filter(d => visibleBentoIds.has(d.id)).map(d => `${d.id}:${d.size}`).join(',');
    const rows = [];
    const mergeBento = s.style.layout !== 'modular';
    let bentoBuf = [];

    const flushBento = () => {
      if (!bentoBuf.length) return;
      const chunkKey = bentoBuf.map(c => `${c.id}:${c.size}`).join(',');
      const isDefault = chunkKey === defaultVisibleBento;
      const isPartial = bentoBuf.length < visibleBentoIds.size;
      const has = id => bentoBuf.some(c => c.id === id);
      const hasHero = has('hero');
      rows.push({
        kind: 'single',
        item: {
          widget: 'bento', alt: `${ctx.name}'s Material You GitHub bento`, width: '100%',
          hasLocalAvatarNote: hasHero && isLocalAvatarOnly, localFile: 'avatar.svg', localKind: hasHero ? 'profile' : undefined,
          params: {
            ...baseParams, u, frame, av, rk, rs: has('side') ? rs : undefined, hs, ss, ls, bl, os,
            avSrc: hasHero ? avSrc : undefined,
            avFit: hasHero ? avFit : undefined,
            avBd: hasHero ? avBd : undefined,
            avX: hasHero ? avX : undefined,
            avY: hasHero ? avY : undefined,
            avZ: hasHero ? avZ : undefined,
            ly: isDefault ? undefined : W.serializeBentoLayout(bentoBuf, true),
            only: isPartial ? '1' : undefined,
            name: hasHero ? nameParam : undefined,
            bio: hasHero ? bioParam : undefined,
            statsTitle: showStats && has('stats') ? statsTitle : undefined,
            quote: showQuote && quoteText && has('quote') ? quoteText : undefined,
            about: showAbout && has('about') ? aboutParam : undefined,
            aboutTitle: showAbout && aboutTitle !== 'About' && has('about') ? aboutTitle : undefined,
            sp: showSpecs && has('specs') ? specsParam : undefined,
            sps: showSpecs && has('specs') ? sps : undefined,
            spTitle: showSpecs && has('specs') ? specsTitle : undefined,
            hide: hide.length ? hide.join(',') : undefined,
          },
        },
      });
      bentoBuf = [];
    };

    for (const fr of fullRows) {
      if (mergeBento && fr.isPureBento) {
        bentoBuf.push(...fr.items);
        continue;
      }
      flushBento();
      if (fr.items.length === 1) {
        const c = fr.items[0];
        if (c.kind === 'images') rows.push({ kind: 'images', items: c.rawItems });
        else if (c.kind === 'repos') rows.push({ kind: 'repos', items: c.rawItems });
        else if (c.kind === 'socials') rows.push({ kind: 'socials', items: c.rawItems });
        else rows.push({ kind: 'single', item: c.item });
      } else {
        rows.push({ kind: 'mixed', cells: fr.items });
      }
    }
    flushBento();

    if (s.extras && s.extras.enabled && s.extras.visitor) {
      const vLabelRaw = (s.extras.visitorLabel || '').trim();
      const vLabel = vLabelRaw && vLabelRaw.toLowerCase() !== 'profile views' ? vLabelRaw : undefined;
      rows.push({
        kind: 'visitor',
        item: {
          widget: 'views',
          alt: vLabelRaw || 'Profile views',
          params: { ...baseParams, u, label: vLabel },
        },
      });
    }

    return { rows, fullRows, u, ctx };
  }

  function buildPixel(s, P, runtime = {}) {
    const base = resolveApiBase(s);
    const { rows, u } = pixelSpecs(s, P, runtime);
    const A = s.style.align === 'left' ? 'left' : 'center';
    const mode = s.style.assetMode || 'dark';

    const urlFor = (item, m) => `${base}/api/${item.widget}?${qs({ ...item.params, mode: m })}`;
    const imgTag = item => {
      if (item.isLocalOnly && item.localFile) {
        const w = item.width ? ` width="${item.width}"` : '';
        return `<img${w} src="./assets/${esc(item.localFile)}" alt="${esc(item.alt)}" />`;
      }
      const w = item.width ? ` width="${item.width}"` : '';
      if (mode === 'auto') {
        return [
          '<picture>',
          `<source media="(prefers-color-scheme: dark)" srcset="${esc(urlFor(item, 'dark'))}" />`,
          `<source media="(prefers-color-scheme: light)" srcset="${esc(urlFor(item, 'light'))}" />`,
          `<img${w} src="${esc(urlFor(item, 'dark'))}" alt="${esc(item.alt)}" />`,
          '</picture>',
        ].join('');
      }
      return `<img${w} src="${esc(urlFor(item, mode))}" alt="${esc(item.alt)}" />`;
    };
    const wrapLink = item => item.href ? `<a href="${esc(item.href)}">${imgTag(item)}</a>` : imgTag(item);

    const out = ['<!-- Generated with READYOU · Material 3 Expressive dynamic SVG widgets -->', ''];
    for (const row of rows) {
      if (row.kind === 'single') {
        if (row.item.hasLocalAvatarNote) {
          out.push(`<!-- Custom profile photo: click Download avatar.svg in Header (photo & animation only) and upload it to ./assets/avatar.svg in your ${u}/${u} repo — all cards stay live via Vercel! -->`);
        }
        out.push(`<p align="${A}">`, `  ${imgTag(row.item)}`, '</p>', '');
      } else if (row.kind === 'visitor') {
        out.push(`<p align="${A}">`, `  ${imgTag(row.item)}`, '</p>', '');
      } else if (row.kind === 'mixed') {
        const allItems = row.cells.flatMap(c => c.items);
        if (allItems.some(it => it.hasLocalAvatarNote)) {
          out.push(`<!-- Custom profile photo: click Download avatar.svg in Header (photo & animation only) and upload it to ./assets/avatar.svg in your ${u}/${u} repo — all cards stay live via Vercel! -->`);
        }
        if (allItems.some(it => it.isLocalOnly && it.widget === 'image')) {
          out.push('<!-- Local framed image(s): click Download SVG in the editor and upload to ./assets/ in your repo -->');
        }
        out.push(`<p align="${A}">`);
        allItems.forEach(it => out.push(`  ${wrapLink(it)}`));
        out.push('</p>', '');
      } else if (row.kind === 'images') {
        const locals = row.items.filter(it => it.isLocalOnly);
        if (locals.length) out.push(`<!-- Local framed image(s): click Download SVG in the editor and upload to ./assets/ in your repo -->`);
        out.push(`<p align="${A}">`);
        row.items.forEach(it => out.push(`  ${imgTag(it)}`));
        out.push('</p>', '');
      } else {
        out.push(`<p align="${A}">`);
        row.items.forEach(it => out.push(`  ${wrapLink(it)}`));
        out.push('</p>', '');
      }
    }

    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  function buildClassic(s, P) {
    const u = (s.username || '').trim() || 'your-username';
    const name = (s.name || '').trim() || u;
    const profile = (s.cache && s.cache.profile) || {};
    const ctx = { name, username: u, location: profile.location || '', company: (profile.company || '').replace(/^@/, '') };
    const A = s.style.align === 'left' ? 'left' : 'center';
    const dark = s.style.assetMode !== 'light';
    const mat = s.style.cardTheme === 'material';
    const preset = CARD_THEMES[s.style.cardTheme] || CARD_THEMES.default;
    const base = (s.stats.base || DEFAULT_GRS).trim().replace(/\/+$/, '');
    const grs = mat ? grsColors(P) : { theme: preset.grs };
    const out = [];
    const push = (...lines) => out.push(...lines);

    push('<!-- Generated with READYOU · a Material You GitHub profile README generator -->', '');

    if (s.header.enabled) {
      if (s.header.banner) {
        const banner = qs({
          type: s.header.bannerType, height: 200, section: 'header', text: name, fontSize: 52,
          color: mat ? `0:${hx(P.primaryContainer)},100:${hx(P.tertiaryContainer)}` : 'gradient',
          fontColor: mat ? hx(P.onPrimaryContainer) : 'ffffff', fontAlignY: 36, animation: 'fadeIn',
        });
        push(`<img width="100%" src="https://capsule-render.vercel.app/api?${banner}" alt="header" />`, '');
      }
      const greeting = tpl(s.header.greeting, ctx).trim();
      const bio = tpl(s.header.bio, ctx).trim();
      if (greeting) push(`<h1 align="${A}">${esc(greeting)}</h1>`, '');
      if (bio) push(`<h3 align="${A}">${esc(bio)}</h3>`, '');

      const lines = String(s.header.lines || '').split('\n').map(l => tpl(l.trim(), ctx)).filter(Boolean);
      if (s.header.typing && lines.length) {
        const color = mat ? hx(P.primary) : dark ? '58a6ff' : '0969da';
        const q = qs({ font: 'Rubik', weight: 500, size: 22, duration: 3200, pause: 900, color, center: A === 'center', vCenter: true, width: 600 });
        push(`<p align="${A}">`,
          `  <a href="https://git.io/typing-svg"><img src="https://readme-typing-svg.demolab.com?${q}&lines=${lines.map(enc).join(';')}" alt="Typing SVG" /></a>`,
          '</p>', '');
      }
    }

    if (s.about.enabled) {
      const items = String(s.about.text || '').split('\n').map(l => l.trim().replace(/^[-*]\s+/, '')).filter(Boolean);
      if (items.length) push(`## ${s.about.title}`, '', ...items.map(i => `- ${tpl(i, ctx)}`), '');
    }

    if (s.specs && s.specs.enabled && Array.isArray(s.specs.items)) {
      const spItems = s.specs.items.filter(it => (it.label || '').trim() || (it.value || '').trim());
      if (spItems.length) {
        const badges = spItems.map(it => {
          const lbl = badgeText((it.label || 'Spec').trim());
          const val = badgeText((it.value || '').trim() || (it.label || '').trim());
          const c = it.active ? hx(P.primary) : hx(P.secondaryContainer);
          const lc = hx(P.surfaceContainerHighest);
          return `  <img src="https://img.shields.io/badge/${lbl}-${val}-${c}?style=for-the-badge&labelColor=${lc}" alt="${esc(it.label || it.value)}" />`;
        });
        push(`## ${s.specs.title || 'Quick settings'}`, '', `<p align="${A}">`, ...badges, '</p>', '');
      }
    }

    if (s.skills.enabled && s.skills.list.length) {
      const q = `i=${s.skills.list.join(',')}&perline=${s.skills.perline}&theme=${dark ? 'dark' : 'light'}`;
      push(`## ${s.skills.title}`, '',
        `<p align="${A}">`,
        `  <a href="https://skillicons.dev"><img src="https://skillicons.dev/icons?${q}" alt="Tech stack" /></a>`,
        '</p>', '');
    }

    if (s.socials.enabled) {
      const badges = SOCIALS.filter(m => (s.socials.links[m.key] || '').trim()).map(m => {
        let color = m.color, logoColor = 'white';
        if (s.socials.colorMode === 'material') { color = hx(P.primary); logoColor = hx(P.onPrimary); }
        if (s.socials.colorMode === 'tonal') { color = hx(P.secondaryContainer); logoColor = hx(P.onSecondaryContainer); }
        const q = qs({ style: s.socials.style, logo: m.logo, logoColor });
        return `  <a href="${esc(socialUrl(m, s.socials.links[m.key]))}"><img src="https://img.shields.io/badge/${badgeText(m.label)}-${color}?${q}" alt="${m.label}" /></a>`;
      });
      if (badges.length) push(`## ${s.socials.title}`, '', `<p align="${A}">`, ...badges, '</p>', '');
    }

    if (s.stats.enabled) {
      const top = [], rows = [];
      if (s.stats.card) {
        const q = qs({ username: u, show_icons: true, hide_border: true, include_all_commits: s.stats.allCommits, count_private: true, rank_icon: 'github', border_radius: 20, ...grs });
        top.push(`  <img height="170" src="${base}/api?${q}" alt="GitHub stats" />`);
      }
      if (s.stats.langs) {
        const q = qs({ username: u, layout: 'compact', langs_count: 8, hide_border: true, border_radius: 20, ...grs });
        top.push(`  <img height="170" src="${base}/api/top-langs/?${q}" alt="Top languages" />`);
      }
      if (s.stats.streak) {
        const st = mat ? {
          background: hx(P.surfaceContainer), ring: hx(P.primary), fire: hx(P.tertiary), currStreakNum: hx(P.onSurface),
          sideNums: hx(P.onSurface), currStreakLabel: hx(P.primary), sideLabels: hx(P.onSurfaceVariant), dates: hx(P.outline), stroke: hx(P.outlineVariant),
        } : { theme: preset.streak };
        rows.push(`  <img src="https://streak-stats.demolab.com?${qs({ user: u, hide_border: true, border_radius: 20, ...st })}" alt="GitHub streak" />`);
      }
      if (s.stats.graph) {
        const gr = mat ? {
          bg_color: hx(P.surfaceContainer), color: hx(P.onSurfaceVariant), title_color: hx(P.primary),
          line: hx(P.primary), point: hx(P.tertiary), area_color: hx(P.primary),
        } : { theme: preset.graph };
        rows.push(`  <img width="100%" src="https://github-readme-activity-graph.vercel.app/graph?${qs({ username: u, area: true, hide_border: true, radius: 20, custom_title: `${name}'s contribution graph`, ...gr })}" alt="Activity graph" />`);
      }
      if (s.stats.trophy) {
        const tq = qs({ username: u, theme: mat ? (dark ? 'onedark' : 'flat') : preset.trophy, 'no-frame': true, 'no-bg': mat ? true : '', 'margin-w': 8, row: 1, column: 6 });
        rows.push(`  <img src="https://github-profile-trophy.vercel.app/?${tq}" alt="Trophies" />`);
      }
      const all = [...top];
      rows.forEach(r => { if (all.length) all.push('  <br/>'); all.push(r); });
      if (all.length) push(`## ${s.stats.title}`, '', '<div align="center">', ...all, '</div>', '');
    }

    if (s.repos.enabled && s.repos.list.length) {
      push(`## ${s.repos.title}`, '', '<div align="center">');
      s.repos.list.forEach(r => {
        const q = qs({ username: u, repo: r, hide_border: true, border_radius: 20, ...grs });
        push(`  <a href="https://github.com/${u}/${r}"><img src="${base}/api/pin/?${q}" alt="${esc(r)}" /></a>`);
      });
      push('</div>', '');
    }

    if (s.extras.enabled) {
      const foot = [];
      if (s.extras.visitor) {
        const q = qs({ username: u, label: 'Profile views', color: mat ? hx(P.primary) : '0e75b6', style: 'for-the-badge' });
        foot.push(`<p align="center"><img src="https://komarev.com/ghpvc/?${q}" alt="Profile views" /></p>`, '');
      }
      const ft = tpl(s.extras.footerText, ctx).trim();
      if (ft) foot.push(`<p align="center"><i>${esc(ft)}</i></p>`, '');
      if (s.extras.footerWave) {
        const q = qs({
          type: s.header.bannerType || 'waving', height: 120, section: 'footer',
          color: mat ? `0:${hx(P.tertiaryContainer)},100:${hx(P.primaryContainer)}` : 'gradient',
        });
        foot.push(`<img width="100%" src="https://capsule-render.vercel.app/api?${q}" alt="footer" />`, '');
      }
      if (foot.length) push('---', '', ...foot);
    }

    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  function build(s, P, runtime = {}) {
    return (s.style && s.style.renderer === 'classic') ? buildClassic(s, P) : buildPixel(s, P, runtime);
  }

  global.Gen = { build, pixelSpecs, resolveApiBase, DEFAULT_GRS, PLACEHOLDER_API };
})(typeof window !== 'undefined' ? window : globalThis);
