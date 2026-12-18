/* README You — app controller */
(function () {
  'use strict';

  const { SKILLS, LANG_MAP, SOCIALS, SWATCHES, BANNERS, CARD_THEMES } = window.RY_DATA;
  const STORE = 'readme-you:v1';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const SKILL_LABEL = Object.fromEntries(SKILLS);

  const SECTIONS = [
    { id: 'header', icon: 'waving_hand', label: 'Header' },
    { id: 'about', icon: 'person', label: 'About' },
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
      greeting: "Hi there 👋, I'm {name}", bio: '',
      lines: 'Developer & open-source enjoyer\nRicing Linux one dotfile at a time\nAlways learning something new ✨',
    },
    about: {
      enabled: true, title: '🙋 About me',
      text: "🔭 I'm currently working on **something awesome**\n🌱 I'm currently learning **new things every day**\n💬 Ask me about **Linux, ricing & open source**\n⚡ Fun fact: **I use Arch, btw**",
    },
    skills: { enabled: true, title: '🛠️ Tech stack', list: ['js', 'ts', 'py', 'react', 'nodejs', 'git', 'linux', 'arch'], perline: 12 },
    socials: { enabled: true, title: '🌐 Connect with me', style: 'for-the-badge', colorMode: 'material', compact: false, links: Object.fromEntries(SOCIALS.map(s => [s.key, ''])) },
    stats: { enabled: true, title: '📊 GitHub stats', card: true, langs: true, streak: true, graph: false, trophy: false, allCommits: true, base: window.Gen.DEFAULT_GRS },
    repos: { enabled: true, title: '📌 Featured projects', list: [] },
    extras: { enabled: true, visitor: true, footerWave: true, footerText: 'Thanks for stopping by ✨' },
    style: { renderer: 'pixel', layout: 'bento', frame: true, animate: true, fromAvatar: true, seed: '#36B5C5', variant: 'tonalSpot', mode: 'dark', assetMode: 'dark', cardTheme: 'material', align: 'center', apiBase: '' },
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
    try { return merge(clone(DEFAULTS), JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { return clone(DEFAULTS); }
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
  let avatarDataUri = '';
  let activeBlobs = [];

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
        avatarDataUri,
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
      avatarDataUri,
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

  function svgBlobUrl(svg) {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    activeBlobs.push(url);
    return url;
  }

  function renderPixelWidget(item, data, mode) {
    const p = { ...item.params, mode, colorMode: item.params.cm, w: item.params.cw };
    switch (item.widget) {
      case 'bento': return Widgets.renderBento(data, p);
      case 'hero': return Widgets.renderHero(data, p);
      case 'stats': return Widgets.renderStats(data, p);
      case 'langs': return Widgets.renderLangs(data, p);
      case 'streak': return Widgets.renderStreak(data, p);
      case 'quote': return Widgets.renderQuote(data, p);
      case 'about': return Widgets.renderAbout(data, { ...p, aboutTitle: p.title || p.aboutTitle });
      case 'stack': return Widgets.renderStack(p);
      case 'social': return Widgets.renderSocial(p);
      case 'footer': return Widgets.renderFooter(p);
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

  let lastMd = '', lastKey = '', previewTimer;
  function renderOutput(immediate) {
    const md = Gen.build(state, assetScheme);
    const previewMode = effectivePreviewMode();
    const cs = state.cache.stats;
    const key = `${md}|${previewMode}|${avatarDataUri.length}|${state.style.renderer}|${cs ? (cs.hasGraph ? 'g' : 'r') + (cs.totalContributions || 0) : 'n'}`;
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
        const { rows } = Gen.pixelSpecs(state);
        const data = buildPreviewData();
        const alignCls = state.style.align === 'left' ? ' align-left' : '';
        const stack = document.createElement('div');
        stack.className = 'px-stack';
        for (const row of rows) {
          const r = document.createElement('div');
          if (row.kind === 'single') {
            r.className = 'px-row single' + alignCls;
            const img = document.createElement('img');
            img.src = svgBlobUrl(renderPixelWidget(row.item, data, previewMode));
            img.alt = row.item.alt;
            r.appendChild(img);
          } else {
            const extra = row.kind === 'socials' ? ` socials${state.socials.compact ? ' compact' : ''}` : ' two';
            r.className = 'px-row' + extra + alignCls;
            for (const it of row.items) {
              const img = document.createElement('img');
              img.src = svgBlobUrl(renderPixelWidget(it, data, previewMode));
              img.alt = it.alt;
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
    immediate ? paint() : (previewTimer = setTimeout(paint, isPixel ? 60 : 350));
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
  function setRangePct(el) {
    const pct = ((el.value - el.min) / (el.max - el.min)) * 100;
    el.style.setProperty('--pct', pct + '%');
    const out = $(`[data-out="${el.dataset.bind}"]`);
    if (out) out.textContent = el.value;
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

  function updateSectionStates() {
    $$('.section[data-section]').forEach(sec => {
      const conf = state[sec.dataset.section];
      if (conf && 'enabled' in conf) sec.classList.toggle('off', !conf.enabled);
    });
  }

  function onChange(path, fromUser = true) {
    if (path === 'style.seed' && fromUser) state.style.fromAvatar = false;
    if (path === 'style.fromAvatar' && state.style.fromAvatar && state.cache.profile) extractAvatar(state.cache.profile.avatar_url);
    if (path.startsWith('style.')) { applyTheme(); syncInputs(); }
    if (path.endsWith('.enabled')) updateSectionStates();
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
    $('#socialFields').innerHTML = SOCIALS.map(s =>
      `<label class="field field-icon"><span class="icon">${s.icon}</span><span class="field-stack"><span class="field-label">${s.label}</span><input data-bind="socials.links.${s.key}" placeholder="${esc(s.ph)}" spellcheck="false"></span></label>`).join('');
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
  function renderRepos() {
    const repos = state.cache.repos || [];
    const sel = state.repos.list;
    const known = new Set(repos.map(r => r.name));
    const extra = sel.filter(n => !known.has(n)).map(n => ({ name: n, stargazers_count: null, description: 'Added manually' }));
    const all = [...extra, ...repos];
    $('#repoList').innerHTML = all.length
      ? all.map(r => {
        const on = sel.includes(r.name);
        const stars = r.stargazers_count != null ? `<span class="chip-count"><span class="icon">star</span>${r.stargazers_count}</span>` : '';
        return `<button type="button" class="chip ripple no-img ${on ? 'selected' : ''}" data-repo="${esc(r.name)}" title="${esc(r.description || '')}"><span class="icon">${on ? 'check' : 'book_2'}</span>${esc(r.name)}${stars}</button>`;
      }).join('')
      : '<p class="empty"><span class="icon">info</span>Generate a username above to list your repositories, or add one manually.</p>';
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
  function renderHero(loading = false) {
    const p = state.cache.profile;
    const shape = $('#avatarShape'), inner = $('#avatarInner');
    shape.classList.toggle('loading', loading);
    if (loading) { inner.innerHTML = '<div class="loader"></div>'; return; }
    if (!p) {
      inner.innerHTML = '<span class="icon fill">person</span>';
      $('#heroChips').innerHTML = '';
      return;
    }
    inner.innerHTML = `<img src="${esc(p.avatar_url)}" alt="${esc(p.login)}">`;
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
    renderSkills();
    renderRepos();
    avatarDataUri = '';
    extractAvatar(p.avatar_url, state.style.fromAvatar);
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
        avatarDataUri = c.toDataURL('image/jpeg', 0.85);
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
    renderSkills();
    renderRepos();
    renderHero();
    renderOutput(true);
    tick(); setInterval(tick, 10000);

    $('#searchForm').addEventListener('submit', e => { e.preventDefault(); fetchUser($('#searchInput').value); });
    $('#repoList').addEventListener('click', e => { const c = e.target.closest('[data-repo]'); if (c) toggleRepo(c.dataset.repo); });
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
      location.href = location.pathname;
    });
    $$('[data-tab]').forEach(b => b.addEventListener('click', () => {
      $$('[data-tab]').forEach(x => x.classList.toggle('selected', x === b));
      $('#ghBox').dataset.view = b.dataset.tab;
    }));

    const qp = new URLSearchParams(location.search).get('u');
    if (qp && (!state.cache.profile || state.cache.profile.login.toLowerCase() !== qp.toLowerCase())) fetchUser(qp);
    else if (state.cache.profile && state.cache.profile.avatar_url) extractAvatar(state.cache.profile.avatar_url, false);
  }

  init();
})();
