'use strict';

/**
 * Vercel Serverless Function — renders dynamic Material 3 Expressive SVG widgets.
 * Routed from /api/:widget -> /api/render?widget=:widget via vercel.json.
 */

const Widgets = require('../js/widgets.js');
const { getUserData, getRepoData, fetchExternalImageDataUri, fetchProfileViews, validUser, validRepo } = require('./_github.js');
const { getLogos } = require('./_icons.js');

const CACHE_OK = 'public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400';
const CACHE_IMAGE = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';
const CACHE_STATIC = 'public, max-age=86400, s-maxage=604800';
const CACHE_ERR = 'public, max-age=120, s-maxage=120';

function parseQuery(req) {
  const out = {};
  if (req.url) {
    const sp = new URL(req.url, 'http://localhost').searchParams;
    for (const [k, v] of sp.entries()) out[k] = v;
  }
  if (req.query && typeof req.query === 'object') {
    for (const [k, v] of Object.entries(req.query)) {
      if (v !== undefined) out[k] = Array.isArray(v) ? v[0] : String(v);
    }
  }
  return out;
}

const cap = (s, max) => (s == null ? undefined : String(s).slice(0, max));

function sendSvg(res, svg, status = 200, cache = CACHE_OK) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline';");
  res.end(svg);
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  const q = parseQuery(req);
  const widget = String(q.widget || q.w || 'bento').toLowerCase().trim();

  const theme = {
    seed: q.seed,
    v: q.v || q.variant,
    mode: q.mode === 'light' ? 'light' : 'dark',
    surface: cap(q.sf || q.surface, 16),
    digits: cap(q.dg || q.digits, 12),
    anim: q.anim !== '0' && q.anim !== 'false',
    frame: q.frame === '1' || q.frame === 'true',
  };

  try {
    // Pure static / param-only widgets (no GitHub API call needed)
    if (widget === 'icons') {
      const ids = String(q.i || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 32);
      const logos = ids.length ? await getLogos(ids) : {};
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', CACHE_STATIC);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(JSON.stringify({ logos }));
      return;
    }
    if (widget === 'imgdata') {
      const sendJson = (code, body, cache = 'no-store') => {
        res.statusCode = code;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', cache);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(JSON.stringify(body));
      };
      const src = cap((q.src || '').trim(), 2048);
      if (!src) return sendJson(400, { error: 'Missing ?src= parameter.' });
      try {
        const dataUri = await fetchExternalImageDataUri(src);
        return sendJson(200, { dataUri }, CACHE_IMAGE);
      } catch (err) {
        const code = err && err.status >= 400 && err.status < 600 ? err.status : 400;
        return sendJson(code, { error: err.message || 'Could not load image.' });
      }
    }
    if (widget === 'image') {
      const src = cap((q.src || '').trim(), 2048);
      const u = (q.u || q.username || '').trim();
      const imgOpts = {
        ...theme,
        imgFrame: cap(q.shape || q.imgFrame, 20),
        border: cap(q.border || q.bd, 16),
        caption: cap(q.caption || q.cap, 80),
        size: cap(q.size || q.sz, 10),
        fit: cap(q.fit, 10),
        posX: cap(q.ix ?? q.posX, 6),
        posY: cap(q.iy ?? q.posY, 6),
        zoom: cap(q.iz ?? q.zoom, 6),
      };
      if (src) {
        const dataUri = await fetchExternalImageDataUri(src);
        return sendSvg(res, Widgets.renderImage(dataUri, imgOpts), 200, CACHE_IMAGE);
      }
      if (validUser(u)) {
        const userData = await getUserData(u, { includeAvatar: true, avatarSize: 320 });
        return sendSvg(res, Widgets.renderImage(userData.avatarDataUri || '', imgOpts), 200, CACHE_OK);
      }
      return sendSvg(res, Widgets.renderImage('', imgOpts), 200, CACHE_ERR);
    }
    if (widget === 'avatar') {
      const src = cap((q.avSrc || q.src || '').trim(), 2048);
      const u = (q.u || q.username || '').trim();
      const avOpts = {
        ...theme,
        u,
        name: cap(q.name, 64),
        avatarShape: cap(q.av || q.shape || q.avatarShape, 16),
        avatarBorder: cap(q.avBd || q.bd || q.avatarBorder, 12),
        avatarFit: cap(q.avFit || q.fit || q.avatarFit, 12),
        avatarX: cap(q.avX ?? q.ix ?? q.posX, 6),
        avatarY: cap(q.avY ?? q.iy ?? q.posY, 6),
        avatarZoom: cap(q.avZ ?? q.iz ?? q.zoom, 6),
        w: cap(q.width || q.cw || q.sz, 6),
      };
      if (src) {
        const dataUri = await fetchExternalImageDataUri(src);
        return sendSvg(res, Widgets.renderAvatar(dataUri, avOpts), 200, CACHE_IMAGE);
      }
      if (validUser(u)) {
        const userData = await getUserData(u, { includeAvatar: true, avatarSize: 320 });
        return sendSvg(res, Widgets.renderAvatar(userData.avatarDataUri || '', { ...avOpts, name: avOpts.name || userData.name || u }), 200, CACHE_OK);
      }
      return sendSvg(res, Widgets.renderAvatar('', avOpts), 200, CACHE_ERR);
    }
    if (widget === 'stack') {
      const skillStr = cap(q.skills, 400) || '';
      const ids = skillStr.split(',').map(s => s.trim()).filter(Boolean);
      const logos = ids.length ? await getLogos(ids) : {};
      return sendSvg(res, Widgets.renderStack({
        ...theme, title: cap(q.title, 48), skills: skillStr,
        stackStyle: cap(q.st || q.stackStyle, 12),
        stackShape: cap(q.sh || q.stackShape, 16),
        w: cap(q.width || q.cw, 6),
        h: cap(q.height || q.ch, 6),
        logos,
      }), 200, CACHE_STATIC);
    }
    if (widget === 'social') {
      return sendSvg(res, Widgets.renderSocial({
        ...theme,
        type: cap(q.type, 24),
        label: cap(q.label, 32),
        shape: cap(q.shape, 16),
        colorMode: cap(q.colorMode || q.cm, 16),
        compact: q.compact === '1',
      }), 200, CACHE_STATIC);
    }
    if (widget === 'footer') {
      return sendSvg(res, Widgets.renderFooter({ ...theme, text: cap(q.text, 120), wave: q.wave !== '0', w: cap(q.width || q.cw, 6) }), 200, CACHE_STATIC);
    }
    if (widget === 'specs' || widget === 'qs') {
      return sendSvg(res, Widgets.renderSpecs({
        ...theme,
        specsTitle: cap(q.spTitle || q.specsTitle || q.title, 48),
        specs: cap(q.sp || q.specs, 600),
        specsStyle: cap(q.sps || q.specsStyle, 12),
        w: cap(q.width || q.cw, 6),
        h: cap(q.height || q.ch, 6),
      }), 200, CACHE_STATIC);
    }
    if (widget === 'views' || widget === 'visitor') {
      const u = (q.u || q.username || '').trim();
      const wantJson = q.format === 'json' || q.json === '1';
      if (!validUser(u)) {
        if (wantJson) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Invalid GitHub username.' }));
          return;
        }
        return sendSvg(res, Widgets.renderError('Missing or invalid ?u=username parameter.', theme), 400, CACHE_ERR);
      }
      const peek = q.peek === '1' || wantJson;
      const count = await fetchProfileViews(u, { base: q.base, peek });
      if (wantJson) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(JSON.stringify({ username: u, count }));
        return;
      }
      return sendSvg(res, Widgets.renderViews(count, {
        ...theme,
        label: cap(q.label, 32),
        shape: cap(q.shape, 16),
      }), 200, 'no-cache, no-store, max-age=0, must-revalidate');
    }
    if (widget === 'about' && !q.u) {
      return sendSvg(res, Widgets.renderAbout({ login: '' }, {
        ...theme, w: cap(q.width || q.cw, 6), h: cap(q.height || q.ch, 6), aboutTitle: cap(q.title, 48), about: cap(q.about, 600),
        bullet: cap(q.bl || q.bullet, 12),
      }), 200, CACHE_STATIC);
    }
    if (widget === 'quote' && !q.u) {
      return sendSvg(res, Widgets.renderQuote({ login: '' }, {
        ...theme, w: cap(q.width || q.cw, 6), h: cap(q.height || q.ch, 6), quote: cap(q.quote || q.text, 240),
      }), 200, CACHE_STATIC);
    }
    if (widget === 'health') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ ok: true, hasToken: Boolean((process.env.GITHUB_TOKEN || '').trim()) }));
      return;
    }

    if (widget === 'profile') {
      const sendJson = (code, body, cache = 'no-store') => {
        res.statusCode = code;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', cache);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(JSON.stringify(body));
      };
      const u = (q.u || q.username || '').trim();
      if (!validUser(u)) return sendJson(400, { error: 'Invalid GitHub username.' });
      try {
        const d = await getUserData(u, { includeAvatar: false });
        return sendJson(200, {
          profile: {
            login: d.login,
            name: d.name,
            bio: d.bio,
            avatar_url: d.avatarUrl,
            html_url: d.htmlUrl || `https://github.com/${d.login}`,
            location: d.location,
            company: d.company,
            blog: d.blog || '',
            twitter_username: d.twitter || '',
            email: d.email || '',
            public_repos: d.repos,
            followers: d.followers,
            following: d.following,
            created_at: d.createdAt || null,
          },
          repos: (d.allRepos || d.topRepos || []).map(r => ({
            name: r.name,
            stargazers_count: r.stars || 0,
            forks_count: r.forks || 0,
            description: r.description || '',
            language: r.language || '',
            fork: false,
            pushed_at: r.pushedAt || null,
          })),
          stats: {
            stars: d.stars,
            forks: d.forks,
            prs: d.prs,
            issues: d.issues,
            commits: d.commits,
            totalContributions: d.totalContributions,
            currentStreak: d.currentStreak,
            longestStreak: d.longestStreak,
            weeks: (d.weeks || []).slice(-24),
            languages: d.languages || [],
            hasGraph: Boolean(d.hasGraph),
          },
        }, 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600');
      } catch (err) {
        const code = err && err.status >= 400 && err.status < 600 ? err.status : 500;
        return sendJson(code, { error: code === 500 ? 'Temporary error fetching GitHub data.' : err.message });
      }
    }

    // Widgets that require a GitHub username
    const USER_WIDGETS = new Set(['bento', 'hero', 'side', 'stats', 'langs', 'streak', 'graph', 'quote', 'about', 'repo']);
    if (!USER_WIDGETS.has(widget)) {
      return sendSvg(res, Widgets.renderError(`Unknown widget "${cap(widget, 24)}".`, theme), 404, CACHE_ERR);
    }

    const u = (q.u || q.username || '').trim();
    if (!validUser(u)) {
      return sendSvg(res, Widgets.renderError('Missing or invalid ?u=username parameter.', theme), 400, CACHE_ERR);
    }

    if (widget === 'repo') {
      const repoName = (q.repo || '').trim();
      if (!validRepo(repoName)) {
        return sendSvg(res, Widgets.renderError('Missing or invalid ?repo=name parameter.', theme), 400, CACHE_ERR);
      }
      const repo = await getRepoData(u, repoName);
      return sendSvg(res, Widgets.renderRepo(repo, { ...theme, u }));
    }

    const hide = String(q.hide || '').toLowerCase();
    const hideSet = new Set(hide.split(',').filter(Boolean));
    const bentoOnly = q.only === '1' || q.only === 'true';
    const rawLy = cap(q.ly || q.layout, 120);
    const bentoSet = widget === 'bento' && bentoOnly
      ? new Set(Widgets.parseBentoLayout(rawLy, true).map(x => x.id))
      : null;
    const bentoHas = id => !hideSet.has(id) && (!bentoSet || bentoSet.has(id));
    const heroVisible = (widget === 'hero') || (widget === 'bento' && bentoHas('hero'));
    const customAvatarUrl = heroVisible ? cap((q.avSrc || q.avatar || '').trim(), 2048) : '';
    const includeAvatar = heroVisible && !customAvatarUrl;
    const [baseData, customUri] = await Promise.all([
      getUserData(u, { includeAvatar }),
      customAvatarUrl ? fetchExternalImageDataUri(customAvatarUrl).catch(() => '') : Promise.resolve(''),
    ]);
    let data = baseData;
    if (customAvatarUrl) {
      if (customUri) {
        data = { ...data, avatarDataUri: customUri };
      } else {
        const fb = await getUserData(u, { includeAvatar: true }).catch(() => null);
        if (fb && fb.avatarDataUri) data = { ...data, avatarDataUri: fb.avatarDataUri };
      }
    }

    // Fetch monochrome logos for languages (liquid/rings) and fetch-style hero
    const logoIds = [];
    const langsStyle = cap(q.ls || q.langsStyle, 12) || 'liquid';
    const heroStyle = cap(q.hs || q.heroStyle, 12) || 'card';
    if ((widget === 'langs' || (widget === 'bento' && bentoHas('langs'))) && (langsStyle === 'liquid' || langsStyle === 'rings')) {
      (data.languages || []).slice(0, 5).forEach(l => logoIds.push(Widgets.langToId(l.name)));
    }
    if ((widget === 'hero' || (widget === 'bento' && bentoHas('hero'))) && heroStyle === 'fetch') {
      if (q.os) logoIds.push(cap(q.os, 24));
      if (data.languages && data.languages[0]) logoIds.push(Widgets.langToId(data.languages[0].name));
    }
    const logos = logoIds.length ? await getLogos(logoIds) : {};

    const opts = {
      ...theme,
      u,
      name: cap(q.name, 64),
      bio: q.bio !== undefined ? cap(q.bio, 180) : undefined,
      greeting: cap(q.greeting, 48),
      quote: cap(q.quote, 220),
      about: cap(q.about, 600),
      aboutTitle: cap(q.aboutTitle || q.title, 48),
      specs: cap(q.sp || q.specs, 600),
      specsStyle: cap(q.sps || q.specsStyle, 12),
      specsTitle: cap(q.spTitle || q.specsTitle, 48),
      statsTitle: cap(q.statsTitle || q.stTitle, 48),
      hide: cap(q.hide, 80),
      ly: rawLy,
      only: bentoOnly,
      w: cap(q.width || q.cw, 6),
      h: cap(q.height || q.ch, 6),
      avatarShape: cap(q.av || q.avatarShape, 16),
      avatarFit: cap(q.avFit || q.avatarFit, 12),
      avatarBorder: cap(q.avBd || q.avatarBorder, 12),
      avatarX: cap(q.avX ?? q.avatarX, 6),
      avatarY: cap(q.avY ?? q.avatarY, 6),
      avatarZoom: cap(q.avZ ?? q.avatarZoom, 6),
      rankShape: cap(q.rk || q.rankShape, 16),
      rankStyle: cap(q.rs || q.rankStyle, 16),
      heroStyle,
      statsStyle: cap(q.ss || q.statsStyle, 12),
      langsStyle,
      bullet: cap(q.bl || q.bullet, 12),
      skills: cap(q.os || q.skills, 64),
      logos,
    };

    switch (widget) {
      case 'bento': return sendSvg(res, Widgets.renderBento(data, opts));
      case 'hero': return sendSvg(res, Widgets.renderHero(data, opts));
      case 'side': {
        const sw = Math.min(840, Math.max(240, Number(opts.w) || 272));
        const sh = Math.min(420, Math.max(100, Number(opts.h) || (sw > 620 ? 128 : 224)));
        return sendSvg(res, Widgets.renderTile('side', sw, sh, data, opts));
      }
      case 'stats': return sendSvg(res, Widgets.renderStats(data, opts));
      case 'langs': return sendSvg(res, Widgets.renderLangs(data, opts));
      case 'streak': return sendSvg(res, Widgets.renderStreak(data, opts));
      case 'graph': return sendSvg(res, Widgets.renderStreak(data, { ...opts, showStreak: false, showGraph: true }));
      case 'quote': return sendSvg(res, Widgets.renderQuote(data, opts));
      case 'about': return sendSvg(res, Widgets.renderAbout(data, opts));
      default:
        return sendSvg(res, Widgets.renderError(`Unknown widget "${cap(widget, 24)}".`, theme), 404, CACHE_ERR);
    }
  } catch (err) {
    const status = err && err.status >= 400 && err.status < 600 ? err.status : 500;
    const msg = status === 500 ? 'Temporary error fetching GitHub data.' : err.message;
    // Return 200 for error SVGs only if caller expects inline img? GitHub Camo displays error SVGs with 200,
    // and drops 4xx/5xx into broken images. Using 200 + short cache keeps README clean on transient limits.
    const httpStatus = (status === 404 || status === 429 || status === 502) ? 200 : status;
    return sendSvg(res, Widgets.renderError(msg, theme), httpStatus, CACHE_ERR);
  }
};
