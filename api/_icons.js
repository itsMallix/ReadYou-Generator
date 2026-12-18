'use strict';

/**
 * Fetches official 24x24 monochrome SVG <path d="..."/> from Simple Icons CDN
 * so tech & language logos can be cleanly tinted in Material You colors inside
 * GitHub-sandboxed <img> SVGs (which block external <image href>).
 */

const { SIMPLE_SLUG } = require('../js/data.js');

const ICON_CACHE = new Map();
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE = 300;
const TIMEOUT_MS = 3200;
const SAFE_PATH_RE = /^M[0-9eE.,+\-\sAaCcHhLlMmQqSsTtVvZz]+$/;
const SAFE_SLUG_RE = /^[a-z0-9]{1,40}$/;

function cacheGet(k) {
  const hit = ICON_CACHE.get(k);
  if (!hit) return undefined;
  if (Date.now() > hit.exp) { ICON_CACHE.delete(k); return undefined; }
  return hit.val;
}

function cacheSet(k, val, ttl = TTL_MS) {
  if (ICON_CACHE.size >= MAX_CACHE) {
    const first = ICON_CACHE.keys().next().value;
    if (first !== undefined) ICON_CACHE.delete(first);
  }
  ICON_CACHE.set(k, { val, exp: Date.now() + ttl });
}

async function fetchOne(slug) {
  if (!SAFE_SLUG_RE.test(slug)) return null;
  const cached = cacheGet(slug);
  if (cached !== undefined) return cached;

  const urls = [
    `https://cdn.simpleicons.org/${slug}`,
    `https://cdn.jsdelivr.net/npm/simple-icons@13/icons/${slug}.svg`,
  ];
  for (const url of urls) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'readme-you-svg/2.0' } });
      if (!res.ok) continue;
      const text = await res.text();
      if (text.length > 24000) continue;
      const m = text.match(/<path[^>]*\sd="([^"]+)"/i);
      const d = m && m[1] ? m[1].trim() : '';
      if (d && d.length <= 16000 && SAFE_PATH_RE.test(d)) {
        cacheSet(slug, d);
        return d;
      }
    } catch {
      // try fallback
    } finally {
      clearTimeout(t);
    }
  }
  cacheSet(slug, null, 30 * 60 * 1000);
  return null;
}

/** Resolve an array of skill IDs -> { [id]: svgPathD } in parallel. */
async function getLogos(ids) {
  const unique = [...new Set((ids || []).map(s => String(s || '').toLowerCase().trim()).filter(Boolean))].slice(0, 32);
  const out = {};
  await Promise.all(unique.map(async id => {
    const slug = SIMPLE_SLUG[id] || id.replace(/[^a-z0-9]/g, '');
    const d = await fetchOne(slug);
    if (d) out[id] = d;
  }));
  return out;
}

module.exports = { getLogos, SAFE_PATH_RE };
