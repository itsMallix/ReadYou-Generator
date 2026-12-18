/* README You — markdown generator
   Supports:
   - pixel:   dynamic Material 3 Expressive SVG widgets served by Vercel (/api/*)
   - classic: third-party cards (github-readme-stats, streak-stats, shields.io) */
(function (global) {
  'use strict';

  const { SOCIALS, CARD_THEMES } = global.RY_DATA;
  const DEFAULT_GRS = 'https://github-readme-stats.vercel.app';
  const PLACEHOLDER_API = 'https://your-readme-you.vercel.app';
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
  function pixelSpecs(s, P) {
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
    const rk = s.header.rankShape && s.header.rankShape !== 'cookie' ? s.header.rankShape : undefined;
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
    const rows = [];

    if (s.style.layout !== 'modular') {
      const hide = [];
      if (!showHero) hide.push('hero');
      if (!showStats) hide.push('stats');
      if (!showLangs) hide.push('langs');
      if (!showStreak) hide.push('streak');
      if (!showGraph) hide.push('graph');
      if (!showQuote) hide.push('quote');
      if (!showAbout) hide.push('about');
      if (hide.length < 7) {
        const defLy = 'h:m,r:s,l:m,s:m,a:l,q:s,b:m';
        const curLy = (s.style && s.style.bentoLayout && global.Widgets)
          ? global.Widgets.serializeBentoLayout(s.style.bentoLayout)
          : '';
        rows.push({
          kind: 'single',
          item: {
            widget: 'bento', alt: `${ctx.name}'s Material You GitHub bento`, width: '100%',
            params: {
              ...baseParams, u, frame, av, rk, hs, ss, ls, bl, os,
              ly: curLy && curLy !== defLy ? curLy : undefined,
              name: nameParam, bio: bioParam,
              statsTitle: showStats ? statsTitle : undefined,
              quote: showQuote && quoteText ? quoteText : undefined,
              about: showAbout ? aboutParam : undefined,
              aboutTitle: showAbout && aboutTitle !== 'About' ? aboutTitle : undefined,
              hide: hide.length ? hide.join(',') : undefined,
            },
          },
        });
      }
    } else {
      if (showHero) {
        rows.push({
          kind: 'single',
          item: { widget: 'hero', alt: `${ctx.name} header`, width: '100%', params: { ...baseParams, u, av, hs, os, name: nameParam, bio: bioParam } },
        });
      }
      const statPair = [];
      if (showLangs) statPair.push({ widget: 'langs', alt: 'Top languages', width: showStats ? '49%' : '100%', params: { ...baseParams, u, ls, cw: showStats ? undefined : 840 } });
      if (showStats) statPair.push({ widget: 'stats', alt: statsTitleRaw, width: showLangs ? '49%' : '100%', params: { ...baseParams, u, ss, statsTitle, cw: showLangs ? undefined : 840 } });
      if (statPair.length) rows.push({ kind: 'row', items: statPair });

      if (showStreak && showGraph) {
        rows.push({ kind: 'single', item: { widget: 'streak', alt: 'Activity and streak', width: '100%', params: { ...baseParams, u } } });
      } else if (showStreak) {
        rows.push({ kind: 'single', item: { widget: 'streak', alt: 'GitHub streak', width: '100%', params: { ...baseParams, u, hide: 'graph' } } });
      } else if (showGraph) {
        rows.push({ kind: 'single', item: { widget: 'graph', alt: 'Contribution graph', width: '100%', params: { ...baseParams, u } } });
      }

      const textPair = [];
      if (showQuote) textPair.push({ widget: 'quote', alt: 'Quote', width: showAbout ? '49%' : '100%', params: { ...baseParams, u, quote: quoteText || undefined, cw: showAbout ? undefined : 840 } });
      if (showAbout) textPair.push({ widget: 'about', alt: aboutTitle, width: showQuote ? '49%' : '100%', params: { ...baseParams, u, title: aboutTitle, about: aboutParam, bl, cw: showQuote ? undefined : 840 } });
      if (textPair.length) rows.push({ kind: 'row', items: textPair });
    }

    // Framed custom images / gallery
    if (s.images && s.images.enabled && Array.isArray(s.images.list) && s.images.list.length) {
      const imgItems = s.images.list.map((im, i) => {
        const isBanner = im.shape === 'banner';
        const wAttr = isBanner
          ? (im.size === 'full' ? '100%' : im.size === 'wide' ? '74%' : im.size === 'md' ? '49%' : '38%')
          : (im.size === 'full' ? '460' : im.size === 'wide' ? '380' : im.size === 'sm' ? '200' : '280');
        return {
          widget: 'image',
          alt: (im.caption || '').trim() || `Framed image ${i + 1}`,
          width: wAttr,
          localId: im.id,
          localFile: `image-${i + 1}.svg`,
          isLocalOnly: !((im.url || '').trim()),
          params: {
            seed, v, sf, anim,
            src: (im.url || '').trim() || undefined,
            shape: im.shape && im.shape !== 'hexagon' ? im.shape : undefined,
            bd: im.border && im.border !== 'ring' ? im.border : undefined,
            sz: im.size && im.size !== 'md' ? im.size : undefined,
            cap: (im.caption || '').trim() || undefined,
            fit: im.fit === 'contain' ? 'contain' : undefined,
          },
        };
      });
      if (imgItems.length) rows.push({ kind: 'images', items: imgItems });
    }

    if (s.skills.enabled && s.skills.list.length) {
      const stackTitle = stripLeadEmoji(s.skills.title) || 'Tech stack';
      const st = s.skills.style && s.skills.style !== 'pills' ? s.skills.style : undefined;
      const sh = st && st !== 'pills' && s.skills.shape && s.skills.shape !== 'mix' ? s.skills.shape : undefined;
      rows.push({
        kind: 'single',
        item: { widget: 'stack', alt: stackTitle, width: '100%', params: { seed, v, sf, anim, title: stackTitle, skills: s.skills.list.join(','), st, sh } },
      });
    }

    if (s.repos.enabled && s.repos.list.length) {
      rows.push({
        kind: 'repos',
        items: s.repos.list.map(r => ({
          widget: 'repo', alt: r, href: `https://github.com/${u}/${r}`, width: '49%',
          params: { seed, v, sf, anim, u, repo: r },
        })),
      });
    }

    if (s.socials.enabled) {
      const active = SOCIALS.filter(m => (s.socials.links[m.key] || '').trim());
      if (active.length) {
        rows.push({
          kind: 'socials',
          items: active.map((m, i) => ({
            widget: 'social', alt: m.label, href: socialUrl(m, s.socials.links[m.key]),
            params: {
              seed, v, sf, anim, type: m.key,
              shape: SHAPES[i % SHAPES.length],
              cm: s.socials.colorMode !== 'material' ? s.socials.colorMode : undefined,
              compact: s.socials.compact ? '1' : undefined,
            },
          })),
        });
      }
    }

    if (s.extras.enabled) {
      const ft = tpl((s.extras.footerText || '').trim(), ctx);
      if (s.extras.footerWave || ft) {
        rows.push({
          kind: 'single',
          item: {
            widget: 'footer', alt: ft || 'Footer', width: '100%',
            params: { seed, v, sf, anim, text: ft || 'Thanks for stopping by', wave: s.extras.footerWave ? undefined : '0' },
          },
        });
      }
      if (s.extras.visitor) {
        const q = qs({ username: u, label: 'Profile views', color: P ? hx(P.primary) : seed, style: 'for-the-badge' });
        rows.push({
          kind: 'visitor',
          item: { widget: 'visitor', alt: 'Profile views', src: `https://komarev.com/ghpvc/?${q}` },
        });
      }
    }

    return { rows, u, ctx };
  }

  function buildPixel(s, P) {
    const base = resolveApiBase(s);
    const { rows } = pixelSpecs(s, P);
    const A = s.style.align === 'left' ? 'left' : 'center';
    const mode = s.style.assetMode || 'dark';

    const urlFor = (item, m) => `${base}/api/${item.widget}?${qs({ ...item.params, mode: m })}`;
    const imgTag = item => {
      if (item.widget === 'image' && item.isLocalOnly) {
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

    const out = ['<!-- Generated with README You · Material 3 Expressive dynamic SVG widgets -->', ''];
    for (const row of rows) {
      if (row.kind === 'single') {
        out.push(`<p align="${A}">`, `  ${imgTag(row.item)}`, '</p>', '');
      } else if (row.kind === 'visitor') {
        out.push(`<p align="${A}"><img src="${esc(row.item.src)}" alt="Profile views" /></p>`, '');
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

    push('<!-- Generated with README You · a Material You GitHub profile README generator -->', '');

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

  function build(s, P) {
    return (s.style && s.style.renderer === 'classic') ? buildClassic(s, P) : buildPixel(s, P);
  }

  global.Gen = { build, pixelSpecs, resolveApiBase, DEFAULT_GRS, PLACEHOLDER_API };
})(typeof window !== 'undefined' ? window : globalThis);
