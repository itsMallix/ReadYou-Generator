'use strict';

/**
 * Vercel Serverless Function — renders dynamic Material 3 Expressive SVG widgets.
 * Routed from /api/:widget -> /api/render?widget=:widget via vercel.json.
 */

const Widgets = require('../js/widgets.js');
const { getUserData, getRepoData, validUser, validRepo } = require('./_github.js');

const CACHE_OK = 'public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400';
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
    anim: q.anim !== '0' && q.anim !== 'false',
    frame: q.frame === '1' || q.frame === 'true',
  };

  try {
    // Pure static / param-only widgets (no GitHub API call needed)
    if (widget === 'stack') {
      return sendSvg(res, Widgets.renderStack({ ...theme, title: cap(q.title, 48), skills: cap(q.skills, 400) }), 200, CACHE_STATIC);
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
      return sendSvg(res, Widgets.renderFooter({ ...theme, text: cap(q.text, 120) }), 200, CACHE_STATIC);
    }
    if (widget === 'about' && !q.u) {
      return sendSvg(res, Widgets.renderAbout({ login: '' }, {
        ...theme, w: cap(q.width || q.cw, 6), aboutTitle: cap(q.title, 48), about: cap(q.about, 600),
      }), 200, CACHE_STATIC);
    }
    if (widget === 'quote' && !q.u) {
      return sendSvg(res, Widgets.renderQuote({ login: '' }, {
        ...theme, w: cap(q.width || q.cw, 6), quote: cap(q.quote || q.text, 240),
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
          repos: (d.topRepos || []).map(r => ({
            name: r.name,
            stargazers_count: r.stars || 0,
            forks_count: r.forks || 0,
            description: r.description || '',
            language: r.language || '',
            fork: false,
            pushed_at: null,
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
    const USER_WIDGETS = new Set(['bento', 'hero', 'stats', 'langs', 'streak', 'quote', 'about', 'repo']);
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
    const includeAvatar = (widget === 'hero') || (widget === 'bento' && !hide.split(',').includes('hero'));
    const data = await getUserData(u, { includeAvatar });

    const opts = {
      ...theme,
      u,
      name: cap(q.name, 64),
      bio: q.bio !== undefined ? cap(q.bio, 180) : undefined,
      greeting: cap(q.greeting, 48),
      quote: cap(q.quote, 220),
      about: cap(q.about, 600),
      aboutTitle: cap(q.aboutTitle || q.title, 48),
      hide: cap(q.hide, 80),
      w: cap(q.width || q.cw, 6),
    };

    switch (widget) {
      case 'bento': return sendSvg(res, Widgets.renderBento(data, opts));
      case 'hero': return sendSvg(res, Widgets.renderHero(data, opts));
      case 'stats': return sendSvg(res, Widgets.renderStats(data, opts));
      case 'langs': return sendSvg(res, Widgets.renderLangs(data, opts));
      case 'streak': return sendSvg(res, Widgets.renderStreak(data, opts));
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
