'use strict';

/**
 * GitHub data fetcher for Vercel Serverless Functions.
 * Uses GraphQL when GITHUB_TOKEN is set (unlocks commits, PRs, issues, streak,
 * and byte-weighted languages), otherwise falls back gracefully to public REST.
 */

const dns = require('node:dns').promises;
const net = require('node:net');

const CACHE = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;
const CACHE_MAX = 120;
const FETCH_TIMEOUT_MS = 7000;
const AVATAR_MAX_BYTES = 160 * 1024;
const EXT_IMAGE_MAX_BYTES = 1500 * 1024;
const ALLOWED_AVATAR_HOSTS = new Set([
  'avatars.githubusercontent.com',
  'avatars0.githubusercontent.com',
  'avatars1.githubusercontent.com',
  'avatars2.githubusercontent.com',
  'avatars3.githubusercontent.com',
]);

function cacheGet(key) {
  const hit = CACHE.get(key);
  if (!hit) return null;
  if (Date.now() > hit.exp) { CACHE.delete(key); return null; }
  return hit.val;
}

function cacheSet(key, val, ttl = CACHE_TTL_MS) {
  if (CACHE.size >= CACHE_MAX) {
    const oldest = CACHE.keys().next().value;
    if (oldest !== undefined) CACHE.delete(oldest);
  }
  CACHE.set(key, { val, exp: Date.now() + ttl });
}

function validUser(u) {
  return typeof u === 'string' && /^[a-zA-Z0-9-]{1,39}$/.test(u) && !u.startsWith('-') && !u.endsWith('-');
}

function validRepo(r) {
  return typeof r === 'string' && /^[a-zA-Z0-9_.-]{1,100}$/.test(r) && r !== '.' && r !== '..';
}

async function timedFetch(url, options = {}, ms = FETCH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

function apiHeaders(token) {
  const h = {
    'User-Agent': 'readyou-svg/2.0',
    'Accept': 'application/vnd.github+json',
  };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

function computeStreaks(weeks) {
  const days = [];
  for (const w of weeks || []) {
    for (const d of w.contributionDays || []) days.push(d);
  }
  if (!days.length) return { current: 0, longest: 0 };
  let longest = 0, run = 0;
  for (const d of days) {
    if ((d.contributionCount || 0) > 0) { run++; if (run > longest) longest = run; }
    else run = 0;
  }
  // Current streak: allow today (last entry) to still be 0 if yesterday was active
  let current = 0;
  let i = days.length - 1;
  if (i >= 0 && (days[i].contributionCount || 0) === 0) i--;
  for (; i >= 0; i--) {
    if ((days[i].contributionCount || 0) > 0) current++;
    else break;
  }
  return { current, longest };
}

const GQL_QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    name
    bio
    avatarUrl(size: 160)
    location
    company
    websiteUrl
    twitterUsername
    url
    createdAt
    followers { totalCount }
    following { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false) { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            contributionCount
            date
          }
        }
      }
    }
    topRepos: repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: {field: STARGAZERS, direction: DESC}) {
      nodes {
        name
        description
        stargazerCount
        forkCount
        isPrivate
        pushedAt
        primaryLanguage { name }
        languages(first: 6, orderBy: {field: SIZE, direction: DESC}) {
          edges {
            size
            node { name }
          }
        }
      }
    }
  }
}`;

async function fetchGraphQL(username, token) {
  const res = await timedFetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...apiHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: GQL_QUERY, variables: { login: username } }),
  });
  if (res.status === 401 || res.status === 403 || res.status === 429) {
    const err = new Error('GitHub API rate limit or token error');
    err.status = res.status;
    throw err;
  }
  if (!res.ok) throw Object.assign(new Error(`GitHub GraphQL error (${res.status})`), { status: res.status });
  const json = await res.json();
  if (json.errors && !json.data?.user) {
    const notFound = json.errors.some(e => e.type === 'NOT_FOUND');
    throw Object.assign(new Error(notFound ? `User "@${username}" not found.` : json.errors[0].message), { status: notFound ? 404 : 502 });
  }
  const u = json.data?.user;
  if (!u) throw Object.assign(new Error(`User "@${username}" not found.`), { status: 404 });

  const nodes = (u.topRepos?.nodes || []).filter(Boolean);
  let stars = 0, forks = 0;
  const langBytes = {};
  for (const r of nodes) {
    stars += r.stargazerCount || 0;
    forks += r.forkCount || 0;
    for (const edge of r.languages?.edges || []) {
      const name = edge?.node?.name;
      if (name) langBytes[name] = (langBytes[name] || 0) + (edge.size || 0);
    }
  }
  const totalBytes = Object.values(langBytes).reduce((a, b) => a + b, 0) || 1;
  const languages = Object.entries(langBytes)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, size]) => ({ name, pct: (size / totalBytes) * 100 }));

  const cc = u.contributionsCollection || {};
  const cal = cc.contributionCalendar || {};
  const streaks = computeStreaks(cal.weeks);

  return {
    login: u.login,
    name: u.name || u.login,
    bio: u.bio || '',
    avatarUrl: u.avatarUrl || '',
    htmlUrl: u.url || `https://github.com/${u.login}`,
    blog: u.websiteUrl || '',
    twitter: u.twitterUsername || '',
    email: '',
    createdAt: u.createdAt || null,
    location: u.location || '',
    company: u.company || '',
    sinceYear: u.createdAt ? new Date(u.createdAt).getUTCFullYear() : null,
    followers: u.followers?.totalCount || 0,
    following: u.following?.totalCount || 0,
    repos: u.repositories?.totalCount || nodes.length,
    stars,
    forks,
    prs: u.pullRequests?.totalCount || 0,
    issues: u.issues?.totalCount || 0,
    commits: (cc.totalCommitContributions || 0) + (cc.restrictedContributionsCount || 0),
    totalContributions: cal.totalContributions || 0,
    currentStreak: streaks.current,
    longestStreak: streaks.longest,
    weeks: cal.weeks || [],
    languages,
    topRepos: nodes.slice(0, 12).map(r => ({
      name: r.name,
      stars: r.stargazerCount || 0,
      forks: r.forkCount || 0,
      language: r.primaryLanguage?.name || '',
      description: r.description || '',
    })),
    allRepos: nodes.filter(r => !r.isPrivate).map(r => ({
      name: r.name,
      stars: r.stargazerCount || 0,
      forks: r.forkCount || 0,
      language: r.primaryLanguage?.name || '',
      description: r.description || '',
      pushedAt: r.pushedAt || null,
    })),
    hasGraph: true,
  };
}

async function fetchREST(username, token) {
  const base = `https://api.github.com/users/${encodeURIComponent(username)}`;
  const [ur, rr] = await Promise.all([
    timedFetch(base, { headers: apiHeaders(token) }),
    timedFetch(`${base}/repos?per_page=100&sort=pushed`, { headers: apiHeaders(token) }),
  ]);
  if (ur.status === 404) throw Object.assign(new Error(`User "@${username}" not found.`), { status: 404 });
  if (ur.status === 403 || ur.status === 429) {
    throw Object.assign(new Error('GitHub API rate limit reached. Add GITHUB_TOKEN in Vercel env vars.'), { status: 429 });
  }
  if (!ur.ok) throw Object.assign(new Error(`GitHub API error (${ur.status})`), { status: ur.status });

  const u = await ur.json();
  const reposRaw = rr.ok ? await rr.json() : [];
  const own = (Array.isArray(reposRaw) ? reposRaw : []).filter(r => !r.fork);
  let stars = 0, forks = 0;
  const langCounts = {};
  for (const r of own) {
    stars += r.stargazers_count || 0;
    forks += r.forks_count || 0;
    if (r.language) langCounts[r.language] = (langCounts[r.language] || 0) + 1;
  }
  const totalLang = Object.values(langCounts).reduce((a, b) => a + b, 0) || 1;
  const languages = Object.entries(langCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, c]) => ({ name, pct: (c / totalLang) * 100 }));
  const sorted = [...own].sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0));

  return {
    login: u.login,
    name: u.name || u.login,
    bio: u.bio || '',
    avatarUrl: u.avatar_url || '',
    htmlUrl: u.html_url || `https://github.com/${u.login}`,
    blog: u.blog || '',
    twitter: u.twitter_username || '',
    email: u.email || '',
    createdAt: u.created_at || null,
    location: u.location || '',
    company: u.company || '',
    sinceYear: u.created_at ? new Date(u.created_at).getUTCFullYear() : null,
    followers: u.followers || 0,
    following: u.following || 0,
    repos: u.public_repos || own.length,
    stars,
    forks,
    prs: 0,
    issues: 0,
    commits: 0,
    totalContributions: 0,
    currentStreak: 0,
    longestStreak: 0,
    weeks: [],
    languages,
    topRepos: sorted.slice(0, 12).map(r => ({
      name: r.name,
      stars: r.stargazers_count || 0,
      forks: r.forks_count || 0,
      language: r.language || '',
      description: r.description || '',
    })),
    allRepos: sorted.slice(0, 100).map(r => ({
      name: r.name,
      stars: r.stargazers_count || 0,
      forks: r.forks_count || 0,
      language: r.language || '',
      description: r.description || '',
      pushedAt: r.pushed_at || null,
    })),
    hasGraph: false,
  };
}

async function fetchAvatarDataUri(avatarUrl, size = 160) {
  if (!avatarUrl) return '';
  let parsed;
  try { parsed = new URL(avatarUrl); } catch { return ''; }
  if (parsed.protocol !== 'https:' || !ALLOWED_AVATAR_HOSTS.has(parsed.hostname)) return '';
  const px = size > 160 ? 320 : 160;
  parsed.searchParams.set('s', String(px));
  const maxBytes = px > 160 ? 400 * 1024 : AVATAR_MAX_BYTES;
  const key = 'av:' + parsed.toString();
  const cached = cacheGet(key);
  if (cached !== null) return cached;
  try {
    const res = await timedFetch(parsed.toString(), { headers: { 'User-Agent': 'readyou-svg/2.0' } }, 4500);
    if (!res.ok) return '';
    const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(ct)) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) return '';
    if (buf.length > maxBytes) {
      return px > 160 ? fetchAvatarDataUri(avatarUrl, 160) : '';
    }
    const uri = `data:${ct};base64,${buf.toString('base64')}`;
    cacheSet(key, uri, 60 * 60 * 1000);
    return uri;
  } catch {
    return '';
  }
}

async function getUserData(username, { includeAvatar = false, avatarSize = 160 } = {}) {
  const token = (process.env.GITHUB_TOKEN || '').trim();
  const key = `u:${username.toLowerCase()}:${token ? 'g' : 'r'}`;
  let data = cacheGet(key);
  if (!data) {
    if (token) {
      try { data = await fetchGraphQL(username, token); }
      catch (err) {
        if (err.status === 404) throw err;
        // Fallback to REST if token is invalid/missing scope
        data = await fetchREST(username, '');
      }
    } else {
      data = await fetchREST(username, '');
    }
    cacheSet(key, data);
  }
  if (includeAvatar && !data.avatarDataUri && data.avatarUrl) {
    const avatarDataUri = await fetchAvatarDataUri(data.avatarUrl, avatarSize);
    return { ...data, avatarDataUri };
  }
  return data;
}

async function getRepoData(username, repoName) {
  const token = (process.env.GITHUB_TOKEN || '').trim();
  const key = `r:${username.toLowerCase()}/${repoName.toLowerCase()}`;
  const cached = cacheGet(key);
  if (cached) return cached;
  const url = `https://api.github.com/repos/${encodeURIComponent(username)}/${encodeURIComponent(repoName)}`;
  const res = await timedFetch(url, { headers: apiHeaders(token) });
  if (res.status === 404) throw Object.assign(new Error(`Repo "${username}/${repoName}" not found.`), { status: 404 });
  if (res.status === 403 || res.status === 429) {
    throw Object.assign(new Error('GitHub API rate limit reached. Add GITHUB_TOKEN in Vercel env vars.'), { status: 429 });
  }
  if (!res.ok) throw Object.assign(new Error(`GitHub API error (${res.status})`), { status: res.status });
  const r = await res.json();
  const out = {
    owner: r.owner?.login || username,
    name: r.name || repoName,
    description: r.description || '',
    stars: r.stargazers_count || 0,
    forks: r.forks_count || 0,
    language: r.language || '',
  };
  cacheSet(key, out);
  return out;
}

function isPrivateIp(ip) {
  const fam = net.isIP(ip);
  if (fam === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || a >= 224;
  }
  if (fam === 6) {
    const low = ip.toLowerCase();
    if (low === '::' || low === '::1' || low.startsWith('fc') || low.startsWith('fd') || low.startsWith('fe80') || low.startsWith('ff')) return true;
    const mapped = low.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return false;
  }
  return true;
}

async function assertPublicHttpsUrl(rawUrl) {
  let u;
  try { u = new URL(rawUrl); } catch { throw Object.assign(new Error('Invalid image URL.'), { status: 400 }); }
  if (u.protocol !== 'https:') throw Object.assign(new Error('Only https:// image URLs are allowed.'), { status: 400 });
  if (u.username || u.password) throw Object.assign(new Error('Image URL must not include credentials.'), { status: 400 });
  const host = u.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw Object.assign(new Error('Blocked image host.'), { status: 400 });
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw Object.assign(new Error('Blocked private IP address.'), { status: 400 });
    return u.toString();
  }
  let addrs;
  try { addrs = await dns.lookup(host, { all: true }); }
  catch { throw Object.assign(new Error('Could not resolve image host.'), { status: 400 }); }
  if (!addrs.length || addrs.some(a => isPrivateIp(a.address))) {
    throw Object.assign(new Error('Blocked private image address.'), { status: 400 });
  }
  return u.toString();
}

/** SSRF-safe fetch of any public HTTPS image -> data URI (for /api/image frames). */
async function fetchExternalImageDataUri(rawUrl) {
  const clean = await assertPublicHttpsUrl(rawUrl);
  const key = 'img:' + clean;
  const cached = cacheGet(key);
  if (cached !== null) return cached;

  let cur = clean;
  let res;
  for (let hop = 0; hop < 3; hop++) {
    res = await timedFetch(cur, {
      redirect: 'manual',
      headers: { 'User-Agent': 'readyou-svg/2.0', Accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,*/*;q=0.5' },
    }, 6000);
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw Object.assign(new Error('Invalid redirect.'), { status: 400 });
      cur = await assertPublicHttpsUrl(new URL(loc, cur).toString());
      continue;
    }
    break;
  }
  if (!res || !res.ok) throw Object.assign(new Error(`Image fetch failed (${res ? res.status : 'timeout'}).`), { status: 400 });
  const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const isSvg = ct === 'image/svg+xml' || (ct === 'text/plain' && /\.svg(?:$|\?)/i.test(cur));
  if (!isSvg && !/^image\/(png|jpeg|jpg|webp|gif)$/.test(ct)) {
    throw Object.assign(new Error('URL must return a PNG, JPEG, WebP, GIF, or READYOU avatar SVG.'), { status: 400 });
  }
  const declared = Number(res.headers.get('content-length') || 0);
  if (declared > EXT_IMAGE_MAX_BYTES) throw Object.assign(new Error('Image is too large (max 1.5 MB).'), { status: 400 });
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > EXT_IMAGE_MAX_BYTES) throw Object.assign(new Error('Image is too large (max 1.5 MB).'), { status: 400 });
  let uri;
  if (isSvg) {
    // Extract embedded raster photo from an uploaded READYOU avatar.svg (never executes/inlines untrusted SVG)
    const text = buf.toString('utf8');
    const m = text.match(/\bhref="(data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+)"/i);
    if (!m || !m[1]) throw Object.assign(new Error('SVG does not contain an embedded raster photo.'), { status: 400 });
    uri = m[1];
  } else {
    uri = `data:${ct};base64,${buf.toString('base64')}`;
  }
  if (buf.length <= 400 * 1024) cacheSet(key, uri, 60 * 60 * 1000);
  return uri;
}

function parseKomarevCount(svg) {
  const s = String(svg || '');
  const attr = s.match(/(?:aria-label|<title>)[^<"]*?:\s*([0-9][0-9.,kKmM+]*)/i);
  if (attr && attr[1]) return attr[1].trim();
  const texts = [...s.matchAll(/<text[^>]*>([^<]+)<\/text>/gi)].map(m => m[1].trim());
  for (let i = texts.length - 1; i >= 0; i--) {
    if (/^[0-9][0-9.,]*[kKmM+]?$/.test(texts[i])) return texts[i];
  }
  return '';
}

async function fetchProfileViews(username, { base, peek = false } = {}) {
  const key = 'views:' + username.toLowerCase();
  if (peek) {
    const cached = cacheGet(key);
    if (cached) return cached;
  }
  const params = new URLSearchParams({ username, label: 'views', style: 'flat' });
  const baseNum = Number(base);
  if (Number.isFinite(baseNum) && baseNum > 0 && baseNum < 10_000_000) {
    params.set('base', String(Math.floor(baseNum)));
  }
  try {
    const res = await timedFetch(`https://komarev.com/ghpvc/?${params.toString()}`, {
      headers: { 'User-Agent': 'readyou-svg/2.0', Accept: 'image/svg+xml,*/*;q=0.5' },
    }, 3500);
    if (res.ok) {
      const svg = await res.text();
      const count = parseKomarevCount(svg);
      if (count) {
        cacheSet(key, count, 6 * 60 * 60 * 1000);
        return count;
      }
    }
  } catch {
    // fallback below
  }
  return cacheGet(key) || '0';
}

module.exports = {
  getUserData, getRepoData, fetchExternalImageDataUri, fetchProfileViews, parseKomarevCount,
  validUser, validRepo, computeStreaks,
};
