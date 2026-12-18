'use strict';

/**
 * GitHub data fetcher for Vercel Serverless Functions.
 * Uses GraphQL when GITHUB_TOKEN is set (unlocks commits, PRs, issues, streak,
 * and byte-weighted languages), otherwise falls back gracefully to public REST.
 */

const CACHE = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;
const CACHE_MAX = 120;
const FETCH_TIMEOUT_MS = 7000;
const AVATAR_MAX_BYTES = 160 * 1024;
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
    'User-Agent': 'readme-you-svg/1.0',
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
    hasGraph: false,
  };
}

async function fetchAvatarDataUri(avatarUrl) {
  if (!avatarUrl) return '';
  let parsed;
  try { parsed = new URL(avatarUrl); } catch { return ''; }
  if (parsed.protocol !== 'https:' || !ALLOWED_AVATAR_HOSTS.has(parsed.hostname)) return '';
  parsed.searchParams.set('s', '160');
  const key = 'av:' + parsed.toString();
  const cached = cacheGet(key);
  if (cached !== null) return cached;
  try {
    const res = await timedFetch(parsed.toString(), { headers: { 'User-Agent': 'readme-you-svg/1.0' } }, 4500);
    if (!res.ok) return '';
    const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(ct)) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > AVATAR_MAX_BYTES) return '';
    const uri = `data:${ct};base64,${buf.toString('base64')}`;
    cacheSet(key, uri, 60 * 60 * 1000);
    return uri;
  } catch {
    return '';
  }
}

async function getUserData(username, { includeAvatar = false } = {}) {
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
    const avatarDataUri = await fetchAvatarDataUri(data.avatarUrl);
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

module.exports = { getUserData, getRepoData, validUser, validRepo, computeStreaks };
