/* READYOU — app controller */
(function () {
  'use strict';

  const { SKILLS, LANG_MAP, SIMPLE_SLUG, SHAPES_META, RANK_STYLES, SOCIALS, SWATCHES, BANNERS, CARD_THEMES } = window.RY_DATA;
  const STORE = 'readyou:v1';
  const LEGACY_STORE = 'readme-you:v1';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const SKILL_LABEL = Object.fromEntries(SKILLS);

  const SECTIONS = [
    { id: 'header', icon: 'waving_hand', label: 'Header' },
    { id: 'about', icon: 'person', label: 'About' },
    { id: 'images', icon: 'image', label: 'Images' },
    { id: 'skills', icon: 'code_blocks', label: 'Stack' },
    { id: 'socials', icon: 'alternate_email', label: 'Socials' },
    { id: 'stats', icon: 'monitoring', label: 'Stats' },
    { id: 'repos', icon: 'folder_special', label: 'Projects' },
    { id: 'extras', icon: 'auto_awesome', label: 'Footer' },
    { id: 'style', icon: 'palette', label: 'Style' },
  ];

  const DEFAULTS = {
    username: '',
    name: '',
    header: {
      enabled: true, banner: true, bannerType: 'waving', typing: true,
      quoteEnabled: true, quote: 'Whatever you are, be a good one.',
      heroStyle: 'card', avatarShape: 'hexagon', avatarSource: 'github', avatarUrl: '', avatarFit: 'cover', avatarBorder: 'ring',
      avatarX: 0, avatarY: 0, avatarZoom: 100,
      rankShape: 'cookie', rankStyle: 'dial',
      greeting: "Hi there 👋, I'm {name}", bio: '',
      lines: 'Developer & open-source enjoyer\nRicing Linux one dotfile at a time\nAlways learning something new ✨',
    },
    about: {
      enabled: true, title: '🙋 About me', bullet: 'icons',
      text: "🔭 I'm currently working on **something awesome**\n🌱 I'm currently learning **new things every day**\n💬 Ask me about **Linux, ricing & open source**\n⚡ Fun fact: **I use Arch, btw**",
    },
    images: { enabled: true, list: [] },
    skills: { enabled: true, title: '🛠️ Tech stack', style: 'pills', shape: 'mix', list: ['js', 'ts', 'py', 'react', 'nodejs', 'git', 'linux', 'arch'], perline: 12 },
    socials: { enabled: true, title: '🌐 Connect with me', style: 'for-the-badge', colorMode: 'material', compact: false, links: Object.fromEntries(SOCIALS.map(s => [s.key, ''])) },
    stats: { enabled: true, title: '📊 GitHub stats', style: 'bento', langsStyle: 'liquid', card: true, langs: true, streak: true, graph: true, trophy: false, allCommits: true, base: window.Gen.DEFAULT_GRS },
    repos: { enabled: true, title: '📌 Featured projects', list: [] },
    extras: { enabled: true, visitor: true, visitorLabel: 'Profile views', footerWave: true, footerText: 'Thanks for stopping by ✨' },
    style: { renderer: 'pixel', layout: 'bento', bentoLayout: '', surface: 'caelestia', digits: 'round', frame: true, animate: true, fromAvatar: true, seed: '#36B5C5', variant: 'tonalSpot', mode: 'dark', assetMode: 'dark', cardTheme: 'material', align: 'center', apiBase: '' },
    cache: { profile: null, repos: [], stats: null },
  };

  /* ---------------- state ---------------- */
  const clone = o => JSON.parse(JSON.stringify(o));
  function merge(base, over) {
    if (Array.isArray(base) || typeof base !== 'object' || base === null) return over === undefined ? base : over;
    const out = { ...base };
    for (const k of Object.keys(over || {})) out[k] = k in base ? merge(base[k], over[k]) : over[k];
    return out;
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORE) || localStorage.getItem(LEGACY_STORE) || '{}';
      const out = merge(clone(DEFAULTS), JSON.parse(raw));
      if (out.header && out.header.rankStyle === 'capsule') out.header.rankStyle = 'meter';
      return out;
    } catch { return clone(DEFAULTS); }
  }
  let saveTimer;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* quota */ } }, 200);
  }
  const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  const setPath = (obj, path, val) => {
    const keys = path.split('.'); const last = keys.pop();
    keys.reduce((o, k) => (o[k] ??= {}), obj)[last] = val;
  };

  let state = load();
  let appScheme, assetScheme;
  let ghAvatarDataUri = '';
  let customAvatarDataUri = '';
  let customAvatarMode = 'none'; // 'none' | 'url' | 'file'
  let customAvatarState = 'idle'; // 'idle' | 'loading' | 'ok' | 'error'
  let customAvatarError = '';
  let customAvatarReqId = 0;
  let customAvatarTimer;
  let activeBlobs = [];
  const logoCache = {};
  const attemptedLogos = new Set();
  const localImages = {}; // runtime map: imageItem.id -> data:image/...;base64,...
  const remoteImages = {}; // runtime cache: https URL -> data:image/...;base64,...
  const pendingRemoteImages = new Set();

  function warmRemoteImage(url) {
    const u = String(url || '').trim();
    if (!u || !/^https:\/\//i.test(u) || remoteImages[u] || pendingRemoteImages.has(u)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    pendingRemoteImages.add(u);
    fetch('/api/imgdata?src=' + encodeURIComponent(u))
      .then(async r => {
        if (!r.ok || !(r.headers.get('content-type') || '').includes('application/json')) return;
        const payload = await r.json();
        if (payload && payload.dataUri) {
          remoteImages[u] = payload.dataUri;
          renderOutput(true);
        }
      })
      .catch(() => {})
      .finally(() => pendingRemoteImages.delete(u));
  }

  function hasLocalCustomAvatar() {
    return state.header.avatarSource === 'custom' && customAvatarMode === 'file' && Boolean(customAvatarDataUri);
  }
  function activeProfileAvatarUri() {
    if (state.header.avatarSource === 'custom' && customAvatarDataUri) return customAvatarDataUri;
    return ghAvatarDataUri;
  }
  function genRuntime() {
    return { hasLocalAvatar: hasLocalCustomAvatar() };
  }
  let arrangeMode = false;
  const BENTO_LABELS = {
    hero: 'Profile', side: 'Rank & Stars', langs: 'Languages', stats: 'Stats',
    activity: 'Activity', quote: 'Quote', about: 'About',
    images: 'Images', stack: 'Tech stack', repos: 'Projects', socials: 'Socials', footer: 'Footer',
  };

  /* ---------------- shapes ---------------- */
  function cookie(lobes, amp, n = 180) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const r = 50 * (1 - amp) + 50 * amp * Math.cos(lobes * t);
      pts.push(`${(50 + r * Math.cos(t)).toFixed(2)}% ${(50 + r * Math.sin(t)).toFixed(2)}%`);
    }
    return `polygon(${pts.join(',')})`;
  }
  document.documentElement.style.setProperty('--cookie', cookie(9, 0.07));
  document.documentElement.style.setProperty('--cookie-4', cookie(4, 0.16));

  /* ---------------- theme ---------------- */
  const kebab = s => s.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
  function effectivePreviewMode() {
    const st = state.style;
    if (st.assetMode === 'auto') return st.mode === 'light' ? 'light' : 'dark';
    return st.assetMode === 'light' ? 'light' : 'dark';
  }
  function applyTheme() {
    const st = state.style;
    const isClassic = st.renderer === 'classic';
    if (isClassic && st.assetMode === 'auto') st.assetMode = 'dark';
    const previewMode = effectivePreviewMode();
    appScheme = M3.scheme(st.seed, st.variant, st.mode === 'dark');
    assetScheme = M3.scheme(st.seed, st.variant, previewMode !== 'light');
    const root = document.documentElement;
    for (const [k, v] of Object.entries(appScheme)) root.style.setProperty('--md-' + kebab(k), v);
    root.dataset.mode = st.mode;
    document.body.dataset.renderer = isClassic ? 'classic' : 'pixel';
    document.body.dataset.layout = st.layout === 'modular' ? 'modular' : 'bento';
    if (isClassic && arrangeMode) { arrangeMode = false; syncArrangeBtn(); }
    $('meta[name="theme-color"]').setAttribute('content', appScheme.surface);
    $('#modeBtn .icon').textContent = st.mode === 'dark' ? 'light_mode' : 'dark_mode';
    $('#ghBox').dataset.theme = previewMode;
    const note = $('#deployNote');
    if (note) note.hidden = isClassic || Gen.resolveApiBase(state) !== Gen.PLACEHOLDER_API;
    renderSwatches();
    renderPalette();
  }

  function renderSwatches() {
    const cur = state.style.seed.toLowerCase();
    $('#swatches').innerHTML = SWATCHES.map(c =>
      `<button type="button" class="swatch" data-seed="${c}" title="${c}" aria-label="Seed ${c}"
        style="background:${M3.swatchGradient(c, state.style.variant, state.style.mode === 'dark')}"
        ${c.toLowerCase() === cur ? 'data-sel' : ''}></button>`).join('');
    $$('#swatches .swatch').forEach(b => b.classList.toggle('selected', b.hasAttribute('data-sel')));
  }

  function renderPalette() {
    const s = appScheme;
    const tile = (bg, fg, label) => `<button type="button" class="tone" data-copy="${s[bg]}" style="background:${s[bg]};color:${s[fg]}"><span>${label}</span><code>${s[bg]}</code></button>`;
    const ramp = ['surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest']
      .map(k => `<span style="background:${s[k]}" title="${k} ${s[k]}"></span>`).join('');
    $('#palette').innerHTML = [
      tile('primary', 'onPrimary', 'Primary'), tile('secondary', 'onSecondary', 'Secondary'),
      tile('tertiary', 'onTertiary', 'Tertiary'), tile('error', 'onError', 'Error'),
      tile('primaryContainer', 'onPrimaryContainer', 'Primary cont.'), tile('secondaryContainer', 'onSecondaryContainer', 'Secondary cont.'),
      tile('tertiaryContainer', 'onTertiaryContainer', 'Tertiary cont.'), tile('errorContainer', 'onErrorContainer', 'Error cont.'),
      `<div class="tone wide">${ramp}</div>`,
    ].join('');
  }

  /* ---------------- output ---------------- */
  function sampleWeeks() {
    const weeks = [];
    for (let w = 0; w < 24; w++) {
      const days = [];
      for (let d = 0; d < 7; d++) {
        const v = Math.abs(Math.sin(w * 1.7 + d * 2.3) + Math.cos(w * 0.6 - d * 1.1));
        const c = v < 0.6 ? 0 : v < 1.0 ? 2 : v < 1.35 ? 4 : v < 1.65 ? 8 : 13;
        days.push({ contributionCount: c });
      }
      weeks.push({ contributionDays: days });
    }
    return weeks;
  }
  const SAMPLE_WEEKS = sampleWeeks();

  function buildPreviewData() {
    const p = state.cache.profile;
    const repos = state.cache.repos || [];
    if (!p) {
      return {
        login: (state.username || 'octocat').trim() || 'octocat',
        name: (state.name || 'Your Name').trim() || 'Your Name',
        bio: state.header.bio || 'Ricing Linux dotfiles & crafting clean open-source tools.',
        avatarDataUri: activeProfileAvatarUri(),
        location: 'Jakarta, ID',
        company: '',
        sinceYear: 2021,
        followers: 128,
        following: 42,
        repos: 28,
        stars: 342,
        forks: 54,
        prs: 64,
        issues: 29,
        commits: 842,
        totalContributions: 1240,
        currentStreak: 14,
        longestStreak: 42,
        weeks: SAMPLE_WEEKS,
        languages: [
          { name: 'TypeScript', pct: 48 },
          { name: 'Rust', pct: 24 },
          { name: 'Python', pct: 16 },
          { name: 'CSS', pct: 12 },
        ],
        topRepos: [],
        hasGraph: true,
      };
    }
    const cs = state.cache.stats;
    let stars = 0, forks = 0;
    const langCounts = {};
    repos.forEach(r => {
      stars += r.stargazers_count || 0;
      forks += r.forks_count || 0;
      if (r.language) langCounts[r.language] = (langCounts[r.language] || 0) + 1;
    });
    const totalLang = Object.values(langCounts).reduce((a, b) => a + b, 0) || 1;
    const fallbackLangs = Object.entries(langCounts).sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([name, c]) => ({ name, pct: (c / totalLang) * 100 }));
    return {
      login: p.login,
      name: p.name || p.login,
      bio: p.bio || '',
      avatarDataUri: activeProfileAvatarUri(),
      location: p.location || '',
      company: p.company || '',
      sinceYear: p.created_at ? new Date(p.created_at).getUTCFullYear() : null,
      followers: p.followers || 0,
      following: p.following || 0,
      repos: p.public_repos || repos.length,
      stars: cs && cs.stars != null ? cs.stars : stars,
      forks: cs && cs.forks != null ? cs.forks : forks,
      prs: cs ? cs.prs || 0 : 0,
      issues: cs ? cs.issues || 0 : 0,
      commits: cs ? cs.commits || 0 : 0,
      totalContributions: cs ? cs.totalContributions || 0 : 0,
      currentStreak: cs ? cs.currentStreak || 0 : 0,
      longestStreak: cs ? cs.longestStreak || 0 : 0,
      weeks: cs && Array.isArray(cs.weeks) ? cs.weeks : [],
      languages: cs && Array.isArray(cs.languages) && cs.languages.length ? cs.languages : fallbackLangs,
      topRepos: repos.slice(0, 12).map(r => ({
        name: r.name, stars: r.stargazers_count || 0, forks: r.forks_count || 0,
        language: r.language || '', description: r.description || '',
      })),
      hasGraph: Boolean(cs && cs.hasGraph),
    };
  }

  const toQs = obj => Object.entries(obj)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

  let logoTimer;
  function ensureLogos(extraIds = []) {
    const needed = new Set([
      ...(state.skills.list || []),
      ...extraIds,
    ].map(s => String(s || '').toLowerCase().trim()).filter(id => id && !attemptedLogos.has(id)));
    if (!needed.size) return;
    const batch = [...needed].slice(0, 32);
    batch.forEach(id => attemptedLogos.add(id));
    clearTimeout(logoTimer);
    logoTimer = setTimeout(async () => {
      let added = 0;
      const tryDirect = async ids => {
        await Promise.all(ids.map(async id => {
          const slug = SIMPLE_SLUG[id] || id.replace(/[^a-z0-9]/g, '');
          if (!slug) return;
          try {
            const r = await fetch(`https://cdn.simpleicons.org/${slug}`);
            if (!r.ok) return;
            const txt = await r.text();
            const m = txt.match(/<path[^>]*\sd="([^"]+)"/i);
            if (m && m[1]) { logoCache[id] = m[1].trim(); added++; }
          } catch { /* ignore */ }
        }));
      };
      if (location.protocol === 'http:' || location.protocol === 'https:') {
        try {
          const r = await fetch('/api/icons?i=' + encodeURIComponent(batch.join(',')));
          if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) {
            const json = await r.json();
            Object.entries(json.logos || {}).forEach(([k, v]) => { if (v) { logoCache[k] = v; added++; } });
          } else {
            await tryDirect(batch);
          }
        } catch {
          await tryDirect(batch);
        }
      } else {
        await tryDirect(batch);
      }
      if (added > 0 && state.style.renderer !== 'classic') renderOutput(true);
    }, 120);
  }

  function svgBlobUrl(svg) {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    activeBlobs.push(url);
    return url;
  }

  function widgetOptsFromParams(params, mode) {
    return {
      ...params,
      mode,
      surface: params.sf,
      digits: params.dg,
      avatarShape: params.av,
      avatarFit: params.avFit,
      avatarBorder: params.avBd,
      avatarX: params.avX,
      avatarY: params.avY,
      avatarZoom: params.avZ,
      rankShape: params.rk,
      rankStyle: params.rs,
      heroStyle: params.hs,
      statsStyle: params.ss,
      langsStyle: params.ls,
      stackStyle: params.st,
      stackShape: params.sh,
      bullet: params.bl,
      colorMode: params.cm,
      w: params.cw,
      h: params.ch,
      only: params.only === '1',
      imgFrame: params.shape,
      border: params.bd,
      size: params.sz,
      caption: params.cap,
      posX: params.ix,
      posY: params.iy,
      zoom: params.iz,
      skills: params.skills || params.os,
      wave: params.wave !== '0',
      logos: logoCache,
    };
  }

  function renderPixelWidget(item, data, mode) {
    const p = widgetOptsFromParams(item.params || {}, mode);
    switch (item.widget) {
      case 'bento': return Widgets.renderBento(data, p);
      case 'hero': return Widgets.renderHero(data, p);
      case 'side': {
        const sw = Number(p.w) || 272;
        const sh = Number(p.h) || (sw > 620 ? 128 : 224);
        return Widgets.renderTile('side', sw, sh, data, p);
      }
      case 'stats': return Widgets.renderStats(data, p);
      case 'langs': return Widgets.renderLangs(data, p);
      case 'streak': return Widgets.renderStreak(data, p);
      case 'graph': return Widgets.renderStreak(data, { ...p, showStreak: false, showGraph: true });
      case 'quote': return Widgets.renderQuote(data, p);
      case 'about': return Widgets.renderAbout(data, { ...p, aboutTitle: p.title || p.aboutTitle });
      case 'stack': return Widgets.renderStack(p);
      case 'social': return Widgets.renderSocial(p);
      case 'views': return Widgets.renderViews('1,248', p);
      case 'footer': return Widgets.renderFooter(p);
      case 'image': {
        const uri = p.u && !p.src
          ? ghAvatarDataUri
          : ((p.src && remoteImages[p.src]) || localImages[item.localId] || '');
        return Widgets.renderImage(uri, p);
      }
      case 'repo': {
        const found = (state.cache.repos || []).find(r => r.name === p.repo);
        const repo = found
          ? { owner: data.login, name: found.name, description: found.description, stars: found.stargazers_count || 0, forks: found.forks_count || 0, language: found.language || '' }
          : { owner: data.login, name: p.repo, description: 'Repository card loads live data from GitHub via Vercel.', stars: 0, forks: 0, language: '' };
        return Widgets.renderRepo(repo, p);
      }
      default: return Widgets.renderError('Unknown widget', p);
    }
  }

  function syncArrangeBtn() {
    const btn = $('#arrangeBtn');
    if (!btn) return;
    btn.classList.toggle('btn-filled', arrangeMode);
    btn.classList.toggle('btn-tonal', !arrangeMode);
    btn.innerHTML = arrangeMode
      ? '<span class="icon">check</span><span class="hide-sm">Done</span>'
      : '<span class="icon">drag_indicator</span><span class="hide-sm">Arrange</span>';
  }

  function setArrangeMode(on) {
    arrangeMode = Boolean(on) && state.style.renderer !== 'classic';
    syncArrangeBtn();
    if (arrangeMode) {
      $$('[data-tab]').forEach(x => x.classList.toggle('selected', x.dataset.tab === 'preview'));
      $('#ghBox').dataset.view = 'preview';
    }
    renderOutput(true);
  }

  function updateAboutCount() {
    const el = $('#aboutCount');
    if (!el) return;
    const n = String(state.about.text || '').split('\n').map(l => l.trim()).filter(Boolean).length;
    el.textContent = n > 4 ? `${n}/4 · first 4 shown` : `${n}/4`;
    el.classList.toggle('warn', n > 4);
  }

  function makeImgEl(it, data, previewMode) {
    const img = document.createElement('img');
    img.alt = it.alt || '';
    img.draggable = false;
    if (it.widget === 'image' && it.params && it.params.src && !remoteImages[it.params.src] && (location.protocol === 'http:' || location.protocol === 'https:')) {
      warmRemoteImage(it.params.src);
      img.src = `/api/image?${toQs({ ...it.params, mode: previewMode })}`;
      img.addEventListener('error', () => {
        img.src = svgBlobUrl(Widgets.renderImage('', widgetOptsFromParams(it.params, previewMode)));
      }, { once: true });
    } else if (it.widget === 'image' && it.params && it.params.u && !it.params.src && !ghAvatarDataUri && (location.protocol === 'http:' || location.protocol === 'https:')) {
      img.src = `/api/image?${toQs({ ...it.params, mode: previewMode })}`;
      img.addEventListener('error', () => {
        img.src = svgBlobUrl(Widgets.renderImage('', widgetOptsFromParams(it.params, previewMode)));
      }, { once: true });
    } else {
      img.src = svgBlobUrl(renderPixelWidget(it, data, previewMode));
    }
    return img;
  }

  function buildArrangeBoard(fullRows, data, previewMode) {
    const wrap = document.createElement('div');
    wrap.style.width = '100%';
    const bar = document.createElement('div');
    bar.className = 'bento-bar';
    bar.innerHTML = '<span class="bento-bar-left"><span class="icon">pan_tool</span>Drag any widget to reorder · click <b>S / M / L</b> to resize</span><span class="inline-actions"><button type="button" class="btn btn-text" data-ab="reset">Reset</button><button type="button" class="btn btn-text" data-ab="done">Done</button></span>';
    wrap.appendChild(bar);

    const board = document.createElement('div');
    board.className = 'bento-board';
    let count = 0;
    for (const row of fullRows) {
      for (const cell of row.items) {
        count++;
        const tile = document.createElement('div');
        tile.className = 'bento-tile';
        tile.draggable = true;
        tile.dataset.tileId = cell.id;
        tile.style.gridColumn = `span ${cell.span}`;

        if (cell.kind === 'single') {
          if (cell.isBento) {
            tile.style.aspectRatio = `${cell.w} / ${cell.h}`;
          } else {
            tile.classList.add('auto-h', `tile-${cell.id}`);
          }
          tile.appendChild(makeImgEl(cell.item, data, previewMode));
        } else {
          tile.classList.add('composite', 'auto-h', `tile-${cell.id}`);
          if (cell.id === 'images' && cell.rawItems.length > 1) tile.classList.add('multi-img');
          if (cell.id === 'repos' && (cell.rawItems.length <= 1 || cell.span <= 6)) tile.classList.add('single-col');
          if (cell.id === 'socials' && state.socials.compact) tile.classList.add('compact');
          for (const it of cell.rawItems) tile.appendChild(makeImgEl(it, data, previewMode));
        }

        const overlay = document.createElement('div');
        overlay.className = 'bento-tile-bar';
        overlay.innerHTML = `<span class="bento-handle"><span class="icon">drag_indicator</span>${esc(BENTO_LABELS[cell.id] || cell.id)}</span>
          <span class="bento-sizes" data-sz-id="${cell.id}">
            <button type="button" data-sz="s" class="${cell.size === 's' ? 'active' : ''}" title="Small">S</button>
            <button type="button" data-sz="m" class="${cell.size === 'm' ? 'active' : ''}" title="Normal">M</button>
            <button type="button" data-sz="l" class="${cell.size === 'l' ? 'active' : ''}" title="Wide">L</button>
          </span>`;
        tile.appendChild(overlay);
        board.appendChild(tile);
      }
    }
    if (!count) {
      const empty = document.createElement('div');
      empty.className = 'bento-empty';
      empty.textContent = 'Enable at least one section to arrange widgets.';
      board.appendChild(empty);
    }
    wrap.appendChild(board);

    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-ab]'); if (!b) return;
      if (b.dataset.ab === 'done') setArrangeMode(false);
      if (b.dataset.ab === 'reset') { state.style.bentoLayout = ''; save(); renderOutput(true); snackbar('Layout reset', 'restart_alt'); }
    });
    board.addEventListener('click', e => {
      const sb = e.target.closest('[data-sz]'); if (!sb) return;
      const id = sb.closest('[data-sz-id]').dataset.szId;
      const list = Widgets.parseFullLayout(state.style.bentoLayout);
      const hit = list.find(x => x.id === id);
      if (hit) { hit.size = sb.dataset.sz; state.style.bentoLayout = Widgets.serializeFullLayout(list); save(); renderOutput(true); }
    });
    let dragId = null;
    board.addEventListener('dragstart', e => {
      if (e.target.closest('[data-sz]')) { e.preventDefault(); return; }
      const t = e.target.closest('.bento-tile'); if (!t) return;
      dragId = t.dataset.tileId;
      t.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragId);
    });
    board.addEventListener('dragover', e => {
      e.preventDefault();
      $$('.drop-over', board).forEach(x => x.classList.remove('drop-over'));
      const t = e.target.closest('.bento-tile');
      if (t && t.dataset.tileId !== dragId) t.classList.add('drop-over');
    });
    board.addEventListener('drop', e => {
      e.preventDefault();
      const t = e.target.closest('.bento-tile');
      if (dragId && t && t.dataset.tileId !== dragId) {
        const list = Widgets.parseFullLayout(state.style.bentoLayout);
        const from = list.findIndex(x => x.id === dragId);
        const to = list.findIndex(x => x.id === t.dataset.tileId);
        if (from >= 0 && to >= 0) {
          const [moved] = list.splice(from, 1);
          list.splice(to, 0, moved);
          state.style.bentoLayout = Widgets.serializeFullLayout(list);
          save(); renderOutput(true);
        }
      }
      dragId = null;
    });
    board.addEventListener('dragend', () => { dragId = null; $$('.dragging,.drop-over', board).forEach(x => x.classList.remove('dragging', 'drop-over')); });
    return wrap;
  }

  let lastMd = '', lastKey = '', previewTimer;
  function renderOutput(immediate) {
    const rt = genRuntime();
    const md = Gen.build(state, assetScheme, rt);
    const previewMode = effectivePreviewMode();
    const cs = state.cache.stats;
    // Include full local/remote image metadata so shape/border/position changes repaint immediately
    const imgSig = (state.images && state.images.list || [])
      .map(im => {
        const u = (im.url || '').trim();
        return `${im.id}:${im.source || 'custom'}:${im.shape}:${im.border}:${im.size}:${im.caption}:${im.fit || ''}:${im.posX || 0}:${im.posY || 0}:${im.zoom || 100}:${u}:${(localImages[im.id] || '').length}:${(remoteImages[u] || '').length}`;
      })
      .join(';');
    const avSig = `${state.header.avatarSource}:${state.header.avatarFit}:${state.header.avatarBorder}:${state.header.avatarX || 0}:${state.header.avatarY || 0}:${state.header.avatarZoom || 100}:${ghAvatarDataUri.length}:${customAvatarDataUri.length}`;
    const lySig = `${arrangeMode ? 'A' : 'V'}:${state.style.bentoLayout || ''}`;
    const key = `${md}|${previewMode}|${avSig}|${state.style.renderer}|${Object.keys(logoCache).length}|${imgSig}|${lySig}|${cs ? (cs.hasGraph ? 'g' : 'r') + (cs.totalContributions || 0) : 'n'}`;
    $('#ghUser').textContent = (state.username || 'username').trim() || 'username';
    if (md !== lastMd) {
      lastMd = md;
      $('#mdCode').innerHTML = highlight(md);
    }
    if (key === lastKey) return;
    lastKey = key;
    clearTimeout(previewTimer);
    const isPixel = state.style.renderer !== 'classic';
    const paint = () => {
      const el = $('#mdPreview');
      activeBlobs.forEach(u => URL.revokeObjectURL(u));
      activeBlobs = [];
      if (isPixel && window.Widgets) {
        const { rows, fullRows } = Gen.pixelSpecs(state, assetScheme, rt);
        const data = buildPreviewData();
        ensureLogos((data.languages || []).slice(0, 5).map(l => Widgets.langToId(l.name)));
        const alignCls = state.style.align === 'left' ? ' align-left' : '';
        const stack = document.createElement('div');
        stack.className = 'px-stack';
        if (arrangeMode) {
          const r = document.createElement('div');
          r.className = 'px-row single' + alignCls;
          r.appendChild(buildArrangeBoard(fullRows, data, previewMode));
          stack.appendChild(r);
          const vis = rows.find(x => x.kind === 'visitor');
          if (vis) {
            const vr = document.createElement('div');
            vr.className = 'px-row visitor' + alignCls;
            vr.appendChild(makeImgEl(vis.item, data, previewMode));
            stack.appendChild(vr);
          }
          el.replaceChildren(stack);
          return;
        }
        for (const row of rows) {
          const r = document.createElement('div');
          if (row.kind === 'single') {
            r.className = 'px-row single' + alignCls;
            r.appendChild(makeImgEl(row.item, data, previewMode));
          } else if (row.kind === 'mixed') {
            r.className = 'px-row grid12';
            for (const cell of row.cells) {
              const c = document.createElement('div');
              const cls = ['px-cell'];
              if (alignCls) cls.push('align-left');
              if (cell.id === 'images' && cell.items.length > 1) cls.push('multi-img');
              if (cell.id === 'repos' && cell.items.length > 1 && cell.span >= 7) cls.push('multi-repo');
              if (cell.id === 'socials') cls.push('socials', ...(state.socials.compact ? ['compact'] : []));
              c.className = cls.join(' ');
              c.style.gridColumn = `span ${cell.span}`;
              for (const it of cell.items) {
                const img = makeImgEl(it, data, previewMode);
                if (it.href) {
                  const a = document.createElement('a');
                  a.href = it.href; a.target = '_blank'; a.rel = 'noopener';
                  a.appendChild(img);
                  c.appendChild(a);
                } else {
                  c.appendChild(img);
                }
              }
              r.appendChild(c);
            }
          } else if (row.kind === 'visitor') {
            r.className = 'px-row visitor' + alignCls;
            r.appendChild(makeImgEl(row.item, data, previewMode));
          } else if (row.kind === 'images') {
            r.className = 'px-row images' + alignCls;
            for (const it of row.items) {
              const img = makeImgEl(it, data, previewMode);
              if (it.width && String(it.width).endsWith('%')) img.style.width = it.width;
              r.appendChild(img);
            }
          } else {
            const extra = row.kind === 'socials' ? ` socials${state.socials.compact ? ' compact' : ''}` : ' two';
            r.className = 'px-row' + extra + alignCls;
            for (const it of row.items) {
              const img = makeImgEl(it, data, previewMode);
              if (it.href) {
                const a = document.createElement('a');
                a.href = it.href; a.target = '_blank'; a.rel = 'noopener';
                a.appendChild(img);
                r.appendChild(a);
              } else {
                r.appendChild(img);
              }
            }
          }
          stack.appendChild(r);
        }
        el.replaceChildren(stack);
        return;
      }
      el.innerHTML = window.marked ? window.marked.parse(md) : miniMarkdown(md);
      $$('img', el).forEach(img => img.addEventListener('error', () => {
        const span = document.createElement('span');
        span.className = 'img-error';
        span.innerHTML = `<span class="icon" style="font-size:16px">broken_image</span>${esc(img.alt || 'image')} failed to load`;
        img.replaceWith(span);
      }, { once: true }));
    };
    immediate ? paint() : (previewTimer = setTimeout(paint, isPixel ? 70 : 350));
  }

  function highlight(md) {
    return esc(md).split('\n').map(line => {
      let l = line;
      if (/^#{1,6} /.test(l)) l = `<span class="tk-h">${l}</span>`;
      else if (/^&lt;!--/.test(l)) l = `<span class="tk-c">${l}</span>`;
      else {
        l = l.replace(/&quot;(.*?)&quot;/g, '<span class="tk-s">&quot;$1&quot;</span>')
          .replace(/(&lt;\/?[a-zA-Z0-9]+|\/?&gt;)/g, '<span class="tk-tag">$1</span>')
          .replace(/\*\*(.+?)\*\*/g, '<span class="tk-b">**$1**</span>')
          .replace(/^(- |---)/, '<span class="tk-p">$1</span>');
      }
      return `<span class="ln">${l}</span>`;
    }).join('');
  }

  // Fallback renderer if marked.js could not be loaded (offline)
  function miniMarkdown(md) {
    const inline = t => esc(t)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code>$1</code>').replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
    return md.split(/\n{2,}/).map(block => {
      const b = block.trim();
      if (!b) return '';
      if (b.startsWith('<')) return b;
      const h = b.match(/^(#{1,6}) (.*)$/);
      if (h) return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
      if (b === '---') return '<hr>';
      if (/^- /.test(b)) return '<ul>' + b.split('\n').map(l => `<li>${inline(l.replace(/^- /, ''))}</li>`).join('') + '</ul>';
      return `<p>${inline(b)}</p>`;
    }).join('\n');
  }

  /* ---------------- bindings ---------------- */
  function formatRangeVal(val, fmt) {
    const n = Math.round(Number(val) || 0);
    if (fmt === 'pos') return (n > 0 ? '+' : '') + n + '%';
    if (fmt === 'zoom') return n + '%';
    return String(val);
  }
  function setRangePct(el) {
    const min = Number(el.min), max = Number(el.max), v = Number(el.value);
    const pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
    el.style.setProperty('--pct', pct + '%');
    const out = el.dataset.bind ? $(`[data-out="${el.dataset.bind}"]`) : el.closest('.pos-row')?.querySelector('output');
    if (out) out.textContent = formatRangeVal(v, el.dataset.fmt);
  }

  function syncInputs() {
    $$('[data-bind]').forEach(el => {
      const v = getPath(state, el.dataset.bind);
      if (el.type === 'checkbox') el.checked = !!v;
      else if (document.activeElement !== el) el.value = v ?? '';
      if (el.type === 'range') setRangePct(el);
    });
    $$('[data-seg]').forEach(g => {
      const v = getPath(state, g.dataset.seg);
      $$('[data-value]', g).forEach(b => {
        b.classList.toggle('selected', b.dataset.value === v);
        b.setAttribute('aria-pressed', b.dataset.value === v);
      });
    });
    updateSectionStates();
  }

  function updateAvatarUI() {
    const isCustom = state.header.avatarSource === 'custom';
    const box = $('#customAvatarInputs');
    if (box) box.hidden = !isCustom;
    const tag = $('#avatarSourceTag');
    const dlBtn = $('#avatarDownloadSvgBtn');
    const clrBtn = $('#avatarClearBtn');
    const url = (state.header.avatarUrl || '').trim();
    const hasCustom = Boolean(customAvatarDataUri || url);
    if (dlBtn) dlBtn.hidden = !isCustom || !hasCustom;
    if (clrBtn) clrBtn.hidden = !isCustom || !hasCustom;
    if (tag) {
      tag.classList.toggle('error', customAvatarState === 'error');
      if (customAvatarState === 'loading') {
        tag.innerHTML = '<span class="icon">hourglass_top</span>Loading custom photo…';
      } else if (customAvatarState === 'error') {
        tag.innerHTML = `<span class="icon">error</span>${esc(customAvatarError || 'Could not load image')}`;
      } else if (customAvatarMode === 'file' && customAvatarDataUri) {
        tag.innerHTML = '<span class="icon">folder</span>Local file · upload downloaded SVG to ./assets/ or paste https:// URL';
      } else if (url) {
        tag.innerHTML = '<span class="icon">cloud_done</span>Live via Vercel';
      } else {
        tag.innerHTML = '<span class="icon">image</span>No custom photo yet · using GitHub avatar as fallback';
      }
    }
  }

  function extractSeedFromDataUri(dataUri, silent = false) {
    if (!dataUri) return;
    const img = new Image();
    img.onload = () => {
      try {
        const seed = M3.seedFromImage(img);
        if (!seed) { if (!silent) snackbar('Image is mostly grayscale — keeping current colors', 'palette'); }
        else { state.style.seed = seed; applyTheme(); syncInputs(); save(); renderOutput(true); }
      } catch { if (!silent) snackbar('Could not read image colors', 'error'); }
    };
    img.src = dataUri;
  }

  function loadCustomAvatarUrl(rawUrl, applySeed = false) {
    const url = String(rawUrl || '').trim();
    const reqId = ++customAvatarReqId;
    if (!url) {
      if (customAvatarMode === 'url') { customAvatarDataUri = ''; customAvatarMode = 'none'; }
      customAvatarState = 'idle';
      customAvatarError = '';
      updateAvatarUI();
      renderHero();
      if (applySeed && state.style.fromAvatar && ghAvatarDataUri) extractSeedFromDataUri(ghAvatarDataUri, true);
      renderOutput(true);
      return;
    }
    if (!/^https:\/\//i.test(url)) {
      customAvatarDataUri = '';
      customAvatarMode = 'url';
      customAvatarState = 'error';
      customAvatarError = 'URL must start with https://';
      updateAvatarUI();
      renderHero();
      renderOutput(true);
      return;
    }
    customAvatarMode = 'url';
    customAvatarState = 'loading';
    customAvatarError = '';
    updateAvatarUI();

    const finish = dataUri => {
      if (reqId !== customAvatarReqId) return;
      customAvatarDataUri = dataUri;
      customAvatarState = 'ok';
      customAvatarError = '';
      updateAvatarUI();
      renderHero();
      if (applySeed && state.style.fromAvatar) extractSeedFromDataUri(dataUri, true);
      renderOutput(true);
    };
    const fail = msg => {
      if (reqId !== customAvatarReqId) return;
      customAvatarDataUri = '';
      customAvatarState = 'error';
      customAvatarError = msg || 'Could not load image URL';
      updateAvatarUI();
      renderHero();
      renderOutput(true);
    };

    const tryDirect = () => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const max = 320;
          const sc = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * sc));
          c.height = Math.max(1, Math.round(img.height * sc));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          finish(c.toDataURL('image/png'));
        } catch {
          fail('CORS blocked preview — use dev server or Vercel URL');
        }
      };
      img.onerror = () => fail('Could not load image from URL');
      img.src = url;
    };

    if (location.protocol === 'http:' || location.protocol === 'https:') {
      fetch('/api/imgdata?src=' + encodeURIComponent(url))
        .then(async r => {
          const isJson = (r.headers.get('content-type') || '').includes('application/json');
          if (!isJson) return tryDirect();
          const payload = await r.json();
          if (!r.ok || !payload.dataUri) return fail(payload.error || `Image fetch failed (${r.status})`);
          finish(payload.dataUri);
        })
        .catch(() => tryDirect());
    } else {
      tryDirect();
    }
  }

  function bindProfileAvatar() {
    const pickBtn = $('#avatarPickBtn');
    const fileInput = $('#avatarFileInput');
    const clearBtn = $('#avatarClearBtn');
    const dlBtn = $('#avatarDownloadSvgBtn');
    if (pickBtn && fileInput) {
      pickBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        try {
          ++customAvatarReqId;
          customAvatarDataUri = await resizeFileToDataUri(file);
          customAvatarMode = 'file';
          customAvatarState = 'ok';
          customAvatarError = '';
          state.header.avatarSource = 'custom';
          state.header.avatarUrl = '';
          syncInputs();
          updateAvatarUI();
          renderHero();
          if (state.style.fromAvatar) extractSeedFromDataUri(customAvatarDataUri, true);
          save();
          renderOutput(true);
          snackbar('Custom profile photo loaded — click Download SVG to save', 'check_circle');
        } catch (err) {
          snackbar(err.message, 'error');
        } finally {
          fileInput.value = '';
        }
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        ++customAvatarReqId;
        clearTimeout(customAvatarTimer);
        customAvatarDataUri = '';
        customAvatarMode = 'none';
        customAvatarState = 'idle';
        customAvatarError = '';
        state.header.avatarUrl = '';
        syncInputs();
        updateAvatarUI();
        renderHero();
        if (state.style.fromAvatar && ghAvatarDataUri) extractSeedFromDataUri(ghAvatarDataUri, true);
        save();
        renderOutput(true);
        snackbar('Cleared custom profile photo', 'delete');
      });
    }
    const posResetBtn = $('#avatarPosResetBtn');
    if (posResetBtn) {
      posResetBtn.addEventListener('click', () => {
        state.header.avatarX = 0;
        state.header.avatarY = 0;
        state.header.avatarZoom = 100;
        syncInputs();
        renderHero();
        save();
        renderOutput(true);
      });
    }
    if (dlBtn) {
      dlBtn.addEventListener('click', () => {
        const mode = effectivePreviewMode();
        const { rows } = Gen.pixelSpecs(state, assetScheme, genRuntime());
        const findProfileItem = () => {
          for (const row of rows) {
            if (row.kind === 'single' && (row.item.widget === 'hero' || row.item.widget === 'bento')) {
              if (row.item.widget === 'hero' || row.item.localKind === 'profile') return row.item;
            }
            if (row.kind === 'mixed') {
              for (const cell of row.cells) {
                if (cell.id === 'hero' && cell.item) return cell.item;
              }
            }
          }
          return null;
        };
        const target = findProfileItem() || {
          widget: 'hero',
          localFile: 'profile.svg',
          params: {
            seed: state.style.seed.replace('#', ''),
            v: { tonalSpot: 'ts', vibrant: 'vb', expressive: 'ex', fidelity: 'fd', monochrome: 'mo' }[state.style.variant] || 'ts',
            sf: state.style.surface,
            dg: state.style.digits,
            anim: state.style.animate === false ? '0' : undefined,
            av: state.header.avatarShape,
            avFit: state.header.avatarFit,
            avBd: state.header.avatarBorder,
            avX: state.header.avatarX || undefined,
            avY: state.header.avatarY || undefined,
            avZ: state.header.avatarZoom && state.header.avatarZoom !== 100 ? state.header.avatarZoom : undefined,
            hs: state.header.heroStyle,
            name: state.name || undefined,
            bio: state.header.bio || undefined,
          },
        };
        const filename = target.localFile || (target.widget === 'bento' ? 'bento.svg' : 'profile.svg');
        const svg = renderPixelWidget(target, buildPreviewData(), mode);
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        snackbar(`Saved ${filename}`, 'download_done');
      });
    }
  }

  function updateSectionStates() {
    $$('.section[data-section]').forEach(sec => {
      const conf = state[sec.dataset.section];
      if (conf && 'enabled' in conf) sec.classList.toggle('off', !conf.enabled);
    });
    const sw = $('#stackShapeWrap');
    if (sw) sw.hidden = state.skills.style === 'pills';
    updateAvatarUI();
    updateAboutCount();
  }

  function onChange(path, fromUser = true) {
    if (path === 'style.seed' && fromUser) state.style.fromAvatar = false;
    if (path === 'style.fromAvatar' && state.style.fromAvatar) {
      const activeUri = activeProfileAvatarUri();
      if (activeUri) extractSeedFromDataUri(activeUri);
      else if (state.cache.profile) extractAvatar(state.cache.profile.avatar_url, true);
    }
    if (path === 'header.avatarSource') {
      updateAvatarUI();
      renderHero();
      if (state.header.avatarSource === 'custom' && (state.header.avatarUrl || '').trim() && customAvatarMode !== 'url') {
        loadCustomAvatarUrl(state.header.avatarUrl, state.style.fromAvatar);
      } else if (state.style.fromAvatar) {
        const activeUri = activeProfileAvatarUri();
        if (activeUri) extractSeedFromDataUri(activeUri, true);
      }
    }
    if (path === 'header.avatarUrl') {
      clearTimeout(customAvatarTimer);
      const u = (state.header.avatarUrl || '').trim();
      if (u && customAvatarMode === 'file') { customAvatarDataUri = ''; customAvatarMode = 'url'; }
      customAvatarTimer = setTimeout(() => loadCustomAvatarUrl(state.header.avatarUrl, state.style.fromAvatar), 400);
      updateAvatarUI();
    }
    if (path === 'header.avatarX' || path === 'header.avatarY' || path === 'header.avatarZoom' || path === 'header.avatarFit') {
      renderHero();
    }
    if (path === 'username' && (state.images.list || []).some(im => im.source === 'github')) renderImages();
    if (path.startsWith('style.')) { applyTheme(); syncInputs(); }
    if (path.endsWith('.enabled') || path === 'skills.style') updateSectionStates();
    if (path === 'about.text') updateAboutCount();
    save();
    renderOutput();
  }

  document.addEventListener('input', e => {
    const el = e.target;
    if (!el.matches || !el.matches('[data-bind]') || el.type === 'checkbox') return;
    const val = el.type === 'range' || el.type === 'number' ? Number(el.value) : el.value;
    setPath(state, el.dataset.bind, val);
    if (el.type === 'range') setRangePct(el);
    onChange(el.dataset.bind);
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (!el.matches || !el.matches('[data-bind]')) return;
    if (el.type === 'checkbox') { setPath(state, el.dataset.bind, el.checked); onChange(el.dataset.bind); }
    else if (el.tagName === 'SELECT') { setPath(state, el.dataset.bind, el.value); onChange(el.dataset.bind); }
  });
  document.addEventListener('click', e => {
    const segBtn = e.target.closest('[data-seg] [data-value]');
    if (segBtn) {
      const path = segBtn.closest('[data-seg]').dataset.seg;
      setPath(state, path, segBtn.dataset.value);
      syncInputs();
      onChange(path);
    }
    const sw = e.target.closest('.swatch');
    if (sw) { state.style.seed = sw.dataset.seed; state.style.fromAvatar = false; syncInputs(); onChange('style.seed', false); }
    const tone = e.target.closest('[data-copy]');
    if (tone) copyText(tone.dataset.copy, `Copied ${tone.dataset.copy}`);
  });

  /* ---------------- ripple ---------------- */
  document.addEventListener('pointerdown', e => {
    const host = e.target.closest('.ripple');
    if (!host || e.button !== 0) return;
    const r = host.getBoundingClientRect();
    const size = Math.hypot(r.width, r.height) * 2;
    const wave = document.createElement('span');
    wave.className = 'ripple-wave';
    wave.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    host.appendChild(wave);
    wave.addEventListener('animationend', () => wave.remove());
  });

  /* ---------------- nav: rail + workspaces ---------------- */
  function buildNav() {
    $('#rail').innerHTML = SECTIONS.map(s =>
      `<a class="rail-item" href="#sec-${s.id}" data-nav="${s.id}"><span class="rail-pill ripple"><span class="icon">${s.icon}</span></span>${s.label}</a>`).join('');
    $('#workspaces').innerHTML = SECTIONS.map(s =>
      `<a class="ws" href="#sec-${s.id}" data-nav="${s.id}" title="${s.label}" aria-label="${s.label}"></a>`).join('');
    const setActive = id => $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === id));
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) setActive(en.target.dataset.section); });
    }, { rootMargin: '-30% 0px -60% 0px' });
    $$('.section[data-section]').forEach(s => io.observe(s));
    setActive('header');
  }

  function flashSection(id) {
    const sec = $('#sec-' + id);
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    sec.classList.remove('flash'); void sec.offsetWidth; sec.classList.add('flash');
  }

  /* ---------------- static selects / socials ---------------- */
  function buildStatic() {
    $('#bannerSelect').innerHTML = BANNERS.map(b => `<option value="${b}">${b}</option>`).join('');
    $('#cardThemeSelect').innerHTML = Object.entries(CARD_THEMES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    const shapeOpts = SHAPES_META.map(([k, lbl]) => `<option value="${k}">${lbl}</option>`).join('');
    $('#avatarShapeSelect').innerHTML = shapeOpts;
    $('#rankShapeSelect').innerHTML = shapeOpts;
    $('#rankStyleChips').innerHTML = RANK_STYLES.map(([k, lbl, ic]) =>
      `<button type="button" class="chip ripple" data-value="${k}"><span class="icon">${ic}</span>${esc(lbl)}</button>`).join('');
    $('#stackShapeSelect').innerHTML = `<option value="mix">Mixed (varied)</option>${shapeOpts}`;
    $('#socialFields').innerHTML = SOCIALS.map(s =>
      `<label class="field field-icon"><span class="icon">${s.icon}</span><span class="field-stack"><span class="field-label">${s.label}</span><input data-bind="socials.links.${s.key}" placeholder="${esc(s.ph)}" spellcheck="false"></span></label>`).join('');
  }

  /* ---------------- framed custom images ---------------- */
  const IMG_FRAMES = [...SHAPES_META.map(([k, l]) => (k === 'pill' ? [k, 'Pill (tilted)'] : [k, l])), ['banner', 'Wide banner']];
  function renderImages() {
    const list = state.images.list || [];
    const frameOpts = cur => IMG_FRAMES.map(([k, l]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${l}</option>`).join('');
    const borderOpts = cur => [['ring', 'Ring'], ['none', 'None'], ['double', 'Double offset'], ['card', 'Card']]
      .map(([k, l]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${l}</option>`).join('');
    const sizeOpts = cur => [['sm', 'Small'], ['md', 'Medium'], ['wide', 'Wide'], ['full', 'Full']]
      .map(([k, l]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${l}</option>`).join('');
    const fitOpts = cur => [['cover', 'Fill (Cover)'], ['contain', 'Fit (Contain)']]
      .map(([k, l]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${l}</option>`).join('');
    const ghHandle = (state.username || 'octocat').trim() || 'octocat';

    $('#imageList').innerHTML = list.length
      ? list.map((im, i) => {
        const isGh = im.source === 'github';
        const hasLocal = Boolean(localImages[im.id]);
        const tag = isGh
          ? `<span class="img-tag"><span class="icon">auto_awesome</span>Auto · synced with @${esc(ghHandle)}'s GitHub avatar</span>`
          : (im.url || '').trim()
            ? '<span class="img-tag"><span class="icon">cloud_done</span>Live via Vercel</span>'
            : hasLocal
              ? '<span class="img-tag"><span class="icon">folder</span>Local file · upload downloaded SVG to ./assets/</span>'
              : '<span class="img-tag"><span class="icon">image</span>No image yet</span>';
        return `<div class="img-item" data-img-id="${esc(im.id)}">
          <div class="img-source-row">
            <div class="btn-group compact-seg">
              <button type="button" data-img-src="github" class="ripple${isGh ? ' selected' : ''}"><span class="icon">auto_awesome</span>GitHub (Auto)</button>
              <button type="button" data-img-src="custom" class="ripple${!isGh ? ' selected' : ''}"><span class="icon">image</span>Custom image</button>
            </div>
          </div>
          ${isGh ? '' : `<div class="img-item-top">
            <label class="field field-icon"><span class="icon">link</span><span class="field-stack"><span class="field-label">Image ${i + 1} URL (https://)</span><input data-img-field="url" value="${esc(im.url || '')}" placeholder="https://raw.githubusercontent.com/..." spellcheck="false"></span></label>
            <button type="button" class="btn btn-outlined ripple" data-img-pick title="Pick local file"><span class="icon">upload_file</span>File</button>
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden data-img-file>
          </div>`}
          <div class="grid-2">
            <label class="field field-select"><span class="field-label">Frame</span><select data-img-field="shape">${frameOpts(im.shape || 'hexagon')}</select></label>
            <label class="field field-select"><span class="field-label">Border</span><select data-img-field="border">${borderOpts(im.border || 'ring')}</select></label>
            <label class="field field-select"><span class="field-label">Size</span><select data-img-field="size">${sizeOpts(im.size || 'md')}</select></label>
            <label class="field field-select"><span class="field-label">Photo fit</span><select data-img-field="fit">${fitOpts(im.fit || 'cover')}</select></label>
          </div>
          <div class="pos-box">
            <div class="sub-label">
              <span>Photo position &amp; zoom</span>
              <button type="button" class="btn btn-text ripple" data-img-pos-reset><span class="icon">center_focus_strong</span>Center</button>
            </div>
            <div class="pos-grid">
              <label class="pos-row">
                <span class="pos-lbl">X</span>
                <input type="range" class="pos-range" min="-50" max="50" step="1" data-img-field="posX" data-fmt="pos" value="${Math.round(Number(im.posX) || 0)}" aria-label="Image ${i + 1} horizontal position">
                <output class="pos-val">${formatRangeVal(im.posX || 0, 'pos')}</output>
              </label>
              <label class="pos-row">
                <span class="pos-lbl">Y</span>
                <input type="range" class="pos-range" min="-50" max="50" step="1" data-img-field="posY" data-fmt="pos" value="${Math.round(Number(im.posY) || 0)}" aria-label="Image ${i + 1} vertical position">
                <output class="pos-val">${formatRangeVal(im.posY || 0, 'pos')}</output>
              </label>
              <label class="pos-row">
                <span class="pos-lbl">Zoom</span>
                <input type="range" class="pos-range" min="100" max="250" step="5" data-img-field="zoom" data-fmt="zoom" value="${Math.round(Number(im.zoom) || 100)}" aria-label="Image ${i + 1} zoom">
                <output class="pos-val">${formatRangeVal(im.zoom || 100, 'zoom')}</output>
              </label>
            </div>
          </div>
          <label class="field"><span class="field-label">Caption (optional)</span><input data-img-field="caption" value="${esc(im.caption || '')}" placeholder="My setup"></label>
          <div class="img-item-actions">
            ${tag}
            <div class="inline-actions">
              <button type="button" class="btn btn-text ripple" data-img-dl><span class="icon">download</span>Download SVG</button>
              <button type="button" class="icon-btn ripple" data-img-del title="Remove image"><span class="icon">delete</span></button>
            </div>
          </div>
        </div>`;
      }).join('')
      : '<p class="empty"><span class="icon">photo_library</span>No custom images added yet.</p>';
    const addBtn = $('#imageAddBtn');
    if (addBtn) addBtn.disabled = list.length >= 4;
    $$('#imageList input[type="range"]').forEach(setRangePct);
  }

  function resizeFileToDataUri(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.onload = () => {
        if (file.type === 'image/gif' || file.size <= 350 * 1024) return resolve(String(reader.result));
        const img = new Image();
        img.onerror = () => resolve(String(reader.result));
        img.onload = () => {
          const max = 900;
          const sc = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.86));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function bindImages() {
    $('#imageAddBtn').addEventListener('click', () => {
      if (state.images.list.length >= 4) return snackbar('You can add up to 4 images', 'block');
      const defaults = ['hexagon', 'cookie', 'clover', 'banner'];
      state.images.list.push({
        id: 'im' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        source: state.images.list.length === 0 ? 'github' : 'custom',
        url: '', shape: defaults[state.images.list.length % defaults.length], border: 'ring', size: 'md', fit: 'cover', posX: 0, posY: 0, zoom: 100, caption: '',
      });
      renderImages(); save(); renderOutput(true);
    });
    const host = $('#imageList');
    const findItem = el => {
      const card = el.closest('[data-img-id]');
      if (!card) return null;
      const idx = state.images.list.findIndex(x => x.id === card.dataset.imgId);
      return idx >= 0 ? { card, idx, item: state.images.list[idx] } : null;
    };
    const updateField = e => {
      const el = e.target;
      if (!el.matches || !el.matches('[data-img-field]')) return;
      const hit = findItem(el); if (!hit) return;
      const val = el.type === 'range' ? Number(el.value) : el.value;
      hit.item[el.dataset.imgField] = val;
      if (el.type === 'range') setRangePct(el);
      save();
      if (el.dataset.imgField === 'url') {
        const tag = $('.img-tag', hit.card);
        if (tag) tag.innerHTML = el.value.trim() ? '<span class="icon">cloud_done</span>Live via Vercel' : localImages[hit.item.id] ? '<span class="icon">folder</span>Local file · upload downloaded SVG to ./assets/' : '<span class="icon">image</span>No image yet';
      }
      renderOutput(el.tagName === 'SELECT');
    };
    host.addEventListener('input', updateField);
    host.addEventListener('change', async e => {
      const el = e.target;
      if (el.matches('[data-img-file]') && el.files && el.files[0]) {
        const hit = findItem(el); if (!hit) return;
        try {
          localImages[hit.item.id] = await resizeFileToDataUri(el.files[0]);
          hit.item.source = 'custom';
          hit.item.url = '';
          renderImages(); save(); renderOutput(true);
          snackbar('Image loaded — click Download SVG to save framed file', 'check_circle');
        } catch (err) { snackbar(err.message, 'error'); }
        return;
      }
      updateField(e);
    });
    host.addEventListener('click', async e => {
      const posReset = e.target.closest('[data-img-pos-reset]');
      if (posReset) {
        const hit = findItem(posReset); if (!hit) return;
        hit.item.posX = 0; hit.item.posY = 0; hit.item.zoom = 100;
        renderImages(); save(); renderOutput(true);
        return;
      }
      const srcBtn = e.target.closest('[data-img-src]');
      if (srcBtn) {
        const hit = findItem(srcBtn); if (!hit) return;
        hit.item.source = srcBtn.dataset.imgSrc === 'github' ? 'github' : 'custom';
        renderImages(); save(); renderOutput(true);
        return;
      }
      const pick = e.target.closest('[data-img-pick]');
      if (pick) { const hit = findItem(pick); if (hit) $('[data-img-file]', hit.card).click(); return; }
      const del = e.target.closest('[data-img-del]');
      if (del) {
        const hit = findItem(del); if (!hit) return;
        delete localImages[hit.item.id];
        state.images.list.splice(hit.idx, 1);
        renderImages(); save(); renderOutput(true);
        return;
      }
      const dl = e.target.closest('[data-img-dl]');
      if (dl) {
        const hit = findItem(dl); if (!hit) return;
        const im = hit.item;
        const filename = `image-${hit.idx + 1}.svg`;
        const mode = effectivePreviewMode();
        const opts = {
          seed: state.style.seed, variant: state.style.variant, surface: state.style.surface,
          mode, anim: state.style.animate !== false,
          imgFrame: im.shape, border: im.border, size: im.size, fit: im.fit,
          posX: im.posX || 0, posY: im.posY || 0, zoom: im.zoom || 100,
          caption: im.caption,
        };
        let svg;
        if (im.source === 'github') {
          if (ghAvatarDataUri) svg = Widgets.renderImage(ghAvatarDataUri, opts);
          else if (location.protocol === 'http:' || location.protocol === 'https:') {
            try {
              const r = await fetch(`/api/image?${toQs({
                u: (state.username || 'octocat').trim() || 'octocat',
                shape: im.shape, bd: im.border, sz: im.size, fit: im.fit,
                ix: im.posX || undefined, iy: im.posY || undefined, iz: im.zoom && im.zoom !== 100 ? im.zoom : undefined,
                cap: im.caption, seed: state.style.seed.replace('#', ''), mode, sf: state.style.surface,
              })}`);
              if (r.ok) svg = await r.text();
            } catch { /* fallback */ }
          }
        } else if ((im.url || '').trim() && (location.protocol === 'http:' || location.protocol === 'https:')) {
          const cached = remoteImages[im.url.trim()];
          if (cached) {
            svg = Widgets.renderImage(cached, opts);
          } else {
            try {
              const r = await fetch(`/api/image?${toQs({
                src: im.url.trim(), shape: im.shape, bd: im.border, sz: im.size, fit: im.fit,
                ix: im.posX || undefined, iy: im.posY || undefined, iz: im.zoom && im.zoom !== 100 ? im.zoom : undefined,
                cap: im.caption, seed: state.style.seed.replace('#', ''), mode, sf: state.style.surface,
              })}`);
              if (r.ok) svg = await r.text();
            } catch { /* fallback */ }
          }
        }
        if (!svg) svg = Widgets.renderImage(im.source === 'github' ? ghAvatarDataUri : (remoteImages[(im.url || '').trim()] || localImages[im.id] || ''), opts);
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        snackbar(`Saved ${filename}`, 'download_done');
      }
    });
  }

  /* ---------------- skills ---------------- */
  const skillIcon = id => `https://skillicons.dev/icons?i=${id}`;
  function renderSkills() {
    const sel = state.skills.list;
    $('#skillSelected').innerHTML = sel.length
      ? sel.map(id => `<button type="button" class="chip ripple" draggable="true" data-skill="${id}"><img src="${skillIcon(id)}" alt="" loading="lazy">${esc(SKILL_LABEL[id] || id)}<span class="icon trail">close</span></button>`).join('')
      : '<p class="empty"><span class="icon">info</span>Nothing selected yet — pick some below.</p>';
    const q = $('#skillSearch').value.trim().toLowerCase();
    const list = SKILLS.filter(([id, label]) => !q || id.includes(q) || label.toLowerCase().includes(q));
    $('#skillAll').innerHTML = list.length
      ? list.map(([id, label]) => {
        const on = sel.includes(id);
        return `<button type="button" class="chip ripple ${on ? 'selected' : ''}" data-skill="${id}"><img src="${skillIcon(id)}" alt="" loading="lazy">${esc(label)}${on ? '<span class="icon trail">check</span>' : ''}</button>`;
      }).join('')
      : `<p class="empty"><span class="icon">search_off</span>No skill matches “${esc(q)}”.</p>`;
  }
  function toggleSkill(id) {
    const l = state.skills.list;
    const i = l.indexOf(id);
    i >= 0 ? l.splice(i, 1) : l.push(id);
    renderSkills(); save(); renderOutput();
  }
  function bindSkills() {
    $('#skillSearch').addEventListener('input', renderSkills);
    $('#skillAll').addEventListener('click', e => { const c = e.target.closest('[data-skill]'); if (c) toggleSkill(c.dataset.skill); });
    $('#skillSelected').addEventListener('click', e => { const c = e.target.closest('[data-skill]'); if (c) toggleSkill(c.dataset.skill); });
    $('#skillsClear').addEventListener('click', () => { state.skills.list = []; renderSkills(); save(); renderOutput(); });

    // drag to reorder
    let dragId = null;
    const box = $('#skillSelected');
    box.addEventListener('dragstart', e => {
      const c = e.target.closest('[data-skill]'); if (!c) return;
      dragId = c.dataset.skill; c.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragId);
    });
    box.addEventListener('dragover', e => {
      e.preventDefault();
      $$('.drop-target', box).forEach(x => x.classList.remove('drop-target'));
      const c = e.target.closest('[data-skill]'); if (c && c.dataset.skill !== dragId) c.classList.add('drop-target');
    });
    box.addEventListener('drop', e => {
      e.preventDefault();
      const c = e.target.closest('[data-skill]');
      const l = state.skills.list;
      if (dragId && c && c.dataset.skill !== dragId) {
        l.splice(l.indexOf(dragId), 1);
        l.splice(l.indexOf(c.dataset.skill), 0, dragId);
      } else if (dragId && !c) { l.splice(l.indexOf(dragId), 1); l.push(dragId); }
      dragId = null; renderSkills(); save(); renderOutput();
    });
    box.addEventListener('dragend', () => { dragId = null; $$('.dragging,.drop-target', box).forEach(x => x.classList.remove('dragging', 'drop-target')); });
  }

  /* ---------------- repos ---------------- */
  let reposRefreshed = false;
  function renderRepos() {
    const repos = state.cache.repos || [];
    const sel = state.repos.list;
    const cnt = $('#repoCount');
    if (cnt) cnt.textContent = `${sel.length}/6`;
    const selHost = $('#repoSelected');
    if (selHost) {
      selHost.innerHTML = sel.length
        ? sel.map(name => `<button type="button" class="chip ripple no-img" data-repo="${esc(name)}"><span class="icon">book_2</span>${esc(name)}<span class="icon trail">close</span></button>`).join('')
        : '<p class="empty"><span class="icon">info</span>No repositories pinned yet — search or pick below.</p>';
    }
    const known = new Set(repos.map(r => r.name));
    const extra = sel.filter(n => !known.has(n)).map(n => ({ name: n, stargazers_count: null, language: '', description: 'Added manually' }));
    const all = [...extra, ...repos];
    const searchEl = $('#repoSearch');
    const q = searchEl ? searchEl.value.trim().toLowerCase() : '';
    const filtered = q
      ? all.filter(r => r.name.toLowerCase().includes(q)
        || (r.language || '').toLowerCase().includes(q)
        || (r.description || '').toLowerCase().includes(q))
      : all;
    $('#repoList').innerHTML = filtered.length
      ? filtered.map(r => {
        const on = sel.includes(r.name);
        const stars = r.stargazers_count != null ? `<span class="chip-count"><span class="icon">star</span>${r.stargazers_count}</span>` : '';
        return `<button type="button" class="chip ripple no-img ${on ? 'selected' : ''}" data-repo="${esc(r.name)}" title="${esc([r.language, r.description].filter(Boolean).join(' · '))}"><span class="icon">${on ? 'check' : 'book_2'}</span>${esc(r.name)}${stars}</button>`;
      }).join('')
      : all.length
        ? `<p class="empty"><span class="icon">search_off</span>No repository matches “${esc(q)}”.</p>`
        : '<p class="empty"><span class="icon">info</span>Generate a username above to list your repositories, or add one manually.</p>';
  }
  async function maybeRefreshFullRepos() {
    if (reposRefreshed) return;
    const p = state.cache.profile;
    const cur = state.cache.repos || [];
    if (!p || !p.login || cur.length > 12 || (p.public_repos || 0) <= cur.length) return;
    reposRefreshed = true;
    try {
      let raw = null;
      if (location.protocol === 'http:' || location.protocol === 'https:') {
        const r = await fetch('/api/profile?u=' + encodeURIComponent(p.login));
        if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) {
          const payload = await r.json();
          if (Array.isArray(payload.repos)) raw = payload.repos;
        }
      }
      if (!raw) {
        const r = await fetch(`https://api.github.com/users/${encodeURIComponent(p.login)}/repos?per_page=100&sort=pushed`);
        if (r.ok) raw = await r.json();
      }
      if (Array.isArray(raw) && raw.length > cur.length) {
        state.cache.repos = raw.filter(r => !r.fork && r.name.toLowerCase() !== p.login.toLowerCase())
          .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0) || new Date(b.pushed_at || 0) - new Date(a.pushed_at || 0))
          .map(r => ({ name: r.name, stargazers_count: r.stargazers_count, forks_count: r.forks_count || 0, description: r.description, language: r.language }));
        save();
        renderRepos();
      }
    } catch { reposRefreshed = false; }
  }
  function toggleRepo(name) {
    const l = state.repos.list;
    const i = l.indexOf(name);
    if (i >= 0) l.splice(i, 1);
    else if (l.length >= 6) return snackbar('You can pin up to 6 repositories', 'block');
    else l.push(name);
    renderRepos(); save(); renderOutput();
  }

  /* ---------------- hero ---------------- */
  function applyHeroImgStyle(imgEl) {
    if (!imgEl) return;
    const x = Number(state.header.avatarX) || 0;
    const y = Number(state.header.avatarY) || 0;
    const z = Math.max(100, Number(state.header.avatarZoom) || 100) / 100;
    imgEl.style.objectFit = state.header.avatarFit === 'contain' ? 'contain' : 'cover';
    imgEl.style.transform = (x || y || z !== 1) ? `translate(${(x * 0.7).toFixed(1)}%, ${(y * 0.7).toFixed(1)}%) scale(${z.toFixed(2)})` : '';
  }

  function renderHero(loading = false) {
    const p = state.cache.profile;
    const shape = $('#avatarShape'), inner = $('#avatarInner');
    const customImg = state.header.avatarSource === 'custom' && customAvatarDataUri ? customAvatarDataUri : '';
    shape.classList.toggle('loading', loading);
    if (loading) { inner.innerHTML = '<div class="loader"></div>'; return; }
    if (!p) {
      if (customImg) {
        let curImg = $('img', inner);
        if (!curImg || curImg.getAttribute('src') !== customImg) {
          inner.innerHTML = `<img src="${esc(customImg)}" alt="Custom profile photo">`;
          curImg = $('img', inner);
        }
        applyHeroImgStyle(curImg);
      } else {
        inner.innerHTML = '<span class="icon fill">person</span>';
      }
      $('#heroChips').innerHTML = '';
      return;
    }
    const desiredSrc = customImg || p.avatar_url;
    let curImg = $('img', inner);
    if (!curImg || curImg.getAttribute('src') !== desiredSrc) {
      inner.innerHTML = `<img src="${esc(desiredSrc)}" alt="${esc(p.login)}">`;
      curImg = $('img', inner);
    }
    applyHeroImgStyle(curImg);
    $('#heroEyebrow').textContent = '@' + p.login;
    $('#heroTitle').innerHTML = `<a href="${esc(p.html_url)}" target="_blank" rel="noopener">${esc(p.name || p.login)}</a>`;
    $('#heroSub').textContent = p.bio || 'No bio yet — write one in the Header section.';
    const chip = (icon, val, label) => `<span class="assist"><span class="icon">${icon}</span><b>${esc(val)}</b>${label ? ' ' + label : ''}</span>`;
    $('#heroChips').innerHTML = [
      chip('book_2', p.public_repos, 'repos'),
      chip('group', p.followers, 'followers'),
      chip('person_add', p.following, 'following'),
      p.location ? chip('location_on', p.location) : '',
    ].join('');
    $('#searchInput').value = p.login;
  }

  /* ---------------- GitHub fetch ---------------- */
  async function fetchUser(username) {
    const u = username.trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').split('/')[0];
    if (!u) return snackbar('Enter a GitHub username first', 'edit');
    const btn = $('#searchBtn');
    btn.disabled = true;
    renderHero(true);
    try {
      let profile = null, repos = [], stats = null, usedProxy = false;
      if (location.protocol === 'http:' || location.protocol === 'https:') {
        try {
          const pr = await fetch('/api/profile?u=' + encodeURIComponent(u));
          const isJson = (pr.headers.get('content-type') || '').includes('application/json');
          if (isJson) {
            const payload = await pr.json();
            if (!pr.ok) throw new Error(payload.error || 'GitHub API error ' + pr.status);
            profile = payload.profile;
            repos = Array.isArray(payload.repos) ? payload.repos : [];
            stats = payload.stats || null;
            usedProxy = true;
          }
        } catch (proxyErr) {
          // If the backend itself returned a GitHub/validation error, surface it directly
          if (!(proxyErr instanceof TypeError)) throw proxyErr;
        }
      }
      if (!usedProxy) {
        const api = 'https://api.github.com/users/' + encodeURIComponent(u);
        const [ur, rr] = await Promise.all([fetch(api), fetch(api + '/repos?per_page=100&sort=pushed')]);
        if (ur.status === 404) throw new Error(`User “${u}” not found`);
        if (ur.status === 403 || ur.status === 429) throw new Error('GitHub API rate limit reached (60 req/hour). Try again later.');
        if (!ur.ok) throw new Error('GitHub API error ' + ur.status);
        profile = await ur.json();
        repos = rr.ok ? await rr.json() : [];
      }
      applyProfile(profile, Array.isArray(repos) ? repos : [], stats);
      snackbar(`Loaded @${profile.login}`, 'check_circle');
    } catch (err) {
      snackbar(err instanceof TypeError ? 'Network error — check your connection' : err.message, 'error');
      renderHero(false);
    } finally {
      btn.disabled = false;
    }
  }

  function applyProfile(p, repos, stats = null) {
    const sameUser = state.cache.profile && state.cache.profile.login === p.login;
    const pick = ({ login, name, bio, avatar_url, html_url, location, company, blog, twitter_username, email, public_repos, followers, following, created_at }) =>
      ({ login, name, bio, avatar_url, html_url, location, company, blog, twitter_username, email, public_repos, followers, following, created_at });
    const own = repos.filter(r => !r.fork && r.name.toLowerCase() !== p.login.toLowerCase())
      .sort((a, b) => b.stargazers_count - a.stargazers_count || new Date(b.pushed_at || 0) - new Date(a.pushed_at || 0));
    state.cache.profile = pick(p);
    state.cache.repos = own.map(r => ({ name: r.name, stargazers_count: r.stargazers_count, forks_count: r.forks_count || 0, description: r.description, language: r.language }));
    state.cache.stats = stats ? { ...stats, weeks: (stats.weeks || []).slice(-24) } : null;

    state.username = p.login;
    state.name = p.name || p.login;
    state.header.bio = (p.bio || '').replace(/\s+/g, ' ').trim();

    if (!sameUser) {
      reposRefreshed = false;
      const rSearch = $('#repoSearch');
      if (rSearch) rSearch.value = '';
      state.socials.links = Object.fromEntries(SOCIALS.map(s => [s.key, '']));
      state.socials.links.website = (p.blog || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
      state.socials.links.x = p.twitter_username || '';
      state.socials.links.email = p.email || '';

      // languages -> skills
      const counts = {};
      own.forEach(r => { if (r.language) counts[r.language] = (counts[r.language] || 0) + 1; });
      const langs = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([l]) => l);
      const ids = [...new Set(langs.map(l => LANG_MAP[l]).filter(Boolean))].slice(0, 10);
      state.skills.list = [...new Set([...ids, 'git', 'github', 'linux'])];

      const about = [];
      if (p.company) about.push(`🏢 Working at **${p.company.replace(/^@/, '')}**`);
      if (p.location) about.push(`📍 Based in **${p.location}**`);
      if (langs.length) {
        const top = langs.slice(0, 3).map(l => `**${l}**`);
        about.push(`💻 Mostly writing ${top.length > 1 ? top.slice(0, -1).join(', ') + ' and ' + top.slice(-1) : top[0]}`);
      }
      about.push("🔭 I'm currently working on **something awesome**", "🌱 I'm currently learning **new things every day**", '💬 Ask me about **Linux, ricing & open source**');
      state.about.text = about.join('\n');
      state.repos.list = own.slice(0, 4).map(r => r.name);
    }

    syncInputs();
    renderHero();
    renderImages();
    renderSkills();
    renderRepos();
    ghAvatarDataUri = '';
    const useGhSeed = state.style.fromAvatar && !(state.header.avatarSource === 'custom' && (customAvatarDataUri || (state.header.avatarUrl || '').trim()));
    extractAvatar(p.avatar_url, useGhSeed);
    save();
    renderOutput(true);
    history.replaceState(null, '', '?u=' + encodeURIComponent(p.login));
  }

  function extractAvatar(url, applySeed = true) {
    if (!url) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 160;
        c.getContext('2d').drawImage(img, 0, 0, 160, 160);
        ghAvatarDataUri = c.toDataURL('image/jpeg', 0.85);
        if (applySeed) {
          const seed = M3.seedFromImage(img);
          if (!seed) snackbar('Avatar is mostly grayscale — keeping current colors', 'palette');
          else { state.style.seed = seed; applyTheme(); syncInputs(); save(); }
        }
        renderOutput(true);
      } catch { if (applySeed) snackbar('Could not read avatar colors', 'error'); }
    };
    img.onerror = () => { if (applySeed) snackbar('Could not load avatar for color extraction', 'error'); };
    img.src = url + (url.includes('?') ? '&' : '?') + 's=160';
  }

  /* ---------------- copy / download ---------------- */
  async function copyText(text, msg = 'Copied to clipboard') {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    snackbar(msg, 'content_copy');
  }
  function download() {
    const blob = new Blob([lastMd], { type: 'text/markdown;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'README.md' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    snackbar(`README.md saved — put it in ${state.username || 'username'}/${state.username || 'username'}`, 'download_done');
  }

  /* ---------------- snackbar ---------------- */
  let snackTimer;
  function snackbar(msg, icon = 'info') {
    $('#snackText').textContent = msg;
    $('#snackIcon').textContent = icon;
    const s = $('#snackbar');
    s.classList.add('show');
    clearTimeout(snackTimer);
    snackTimer = setTimeout(() => s.classList.remove('show'), 3200);
  }

  /* ---------------- clock ---------------- */
  function tick() {
    const d = new Date();
    $('#clockTime').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    $('#clockDate').textContent = d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  }

  /* ---------------- init ---------------- */
  function init() {
    buildStatic();
    buildNav();
    applyTheme();
    syncInputs();
    bindProfileAvatar();
    renderImages();
    bindImages();
    renderSkills();
    bindSkills();
    renderRepos();
    renderHero();
    renderOutput(true);
    ensureLogos();
    tick(); setInterval(tick, 10000);

    $('#searchForm').addEventListener('submit', e => { e.preventDefault(); fetchUser($('#searchInput').value); });
    $('#repoList').addEventListener('click', e => { const c = e.target.closest('[data-repo]'); if (c) toggleRepo(c.dataset.repo); });
    const rs = $('#repoSelected');
    if (rs) rs.addEventListener('click', e => { const c = e.target.closest('[data-repo]'); if (c) toggleRepo(c.dataset.repo); });
    const rSearch = $('#repoSearch');
    if (rSearch) {
      rSearch.addEventListener('input', () => { maybeRefreshFullRepos(); renderRepos(); });
      rSearch.addEventListener('focus', maybeRefreshFullRepos);
    }
    const rClear = $('#reposClear');
    if (rClear) rClear.addEventListener('click', () => { state.repos.list = []; renderRepos(); save(); renderOutput(); });
    $('#repoAddForm').addEventListener('submit', e => {
      e.preventDefault();
      const v = $('#repoAddInput').value.trim().split('/').pop();
      if (!v) return;
      if (!state.repos.list.includes(v)) toggleRepo(v);
      $('#repoAddInput').value = '';
    });
    $('#modeBtn').addEventListener('click', () => {
      state.style.mode = state.style.mode === 'dark' ? 'light' : 'dark';
      applyTheme(); syncInputs(); save();
      if (state.style.assetMode === 'auto') renderOutput(true);
    });
    $('#paletteBtn').addEventListener('click', () => flashSection('style'));
    const ab = $('#arrangeBtn');
    if (ab) ab.addEventListener('click', () => setArrangeMode(!arrangeMode));
    const aj = $('#arrangeJump');
    if (aj) aj.addEventListener('click', () => { setArrangeMode(true); $('#preview').scrollIntoView({ behavior: 'smooth' }); });
    const lr = $('#layoutResetBtn');
    if (lr) lr.addEventListener('click', () => { state.style.bentoLayout = ''; save(); renderOutput(true); snackbar('Layout reset', 'restart_alt'); });
    const dj = $('#deployJump');
    if (dj) dj.addEventListener('click', () => { flashSection('style'); const i = $('#apiBaseInput'); if (i) i.focus(); });
    if (location.protocol === 'https:') {
      const i = $('#apiBaseInput');
      if (i) i.placeholder = location.origin;
    }
    $('#copyBtn').addEventListener('click', () => copyText(lastMd, 'Markdown copied to clipboard'));
    $('#downloadBtn').addEventListener('click', download);
    $('#fab').addEventListener('click', () => $('#preview').scrollIntoView({ behavior: 'smooth' }));
    $('#resetBtn').addEventListener('click', () => {
      if (!confirm('Reset all settings and cached profile?')) return;
      localStorage.removeItem(STORE);
      localStorage.removeItem(LEGACY_STORE);
      location.href = location.pathname;
    });
    $$('[data-tab]').forEach(b => b.addEventListener('click', () => {
      $$('[data-tab]').forEach(x => x.classList.toggle('selected', x === b));
      $('#ghBox').dataset.view = b.dataset.tab;
      if (b.dataset.tab === 'code' && arrangeMode) { arrangeMode = false; syncArrangeBtn(); renderOutput(true); }
    }));

    const qp = new URLSearchParams(location.search).get('u');
    if (qp && (!state.cache.profile || state.cache.profile.login.toLowerCase() !== qp.toLowerCase())) fetchUser(qp);
    else if (state.cache.profile && state.cache.profile.avatar_url) extractAvatar(state.cache.profile.avatar_url, false);
    if (state.header.avatarSource === 'custom' && (state.header.avatarUrl || '').trim()) {
      loadCustomAvatarUrl(state.header.avatarUrl, false);
    }
  }

  init();
})();
