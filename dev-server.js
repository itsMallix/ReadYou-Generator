#!/usr/bin/env node
'use strict';

/**
 * Tiny zero-dependency local dev server.
 * Serves the static web app AND routes /api/:widget -> api/render.js (matching vercel.json).
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const apiHandler = require('./api/render.js');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 5178);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    if (url.pathname.startsWith('/api/')) {
      const widget = url.pathname.slice('/api/'.length).replace(/\/+$/, '');
      req.query = Object.fromEntries(url.searchParams.entries());
      if (widget && widget !== 'render') req.query.widget = widget;
      res.setHeader('Access-Control-Allow-Origin', '*');
      return await apiHandler(req, res);
    }

    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const full = path.resolve(ROOT, '.' + rel);
    if (!full.startsWith(ROOT + path.sep) && full !== ROOT) {
      res.statusCode = 403; return res.end('Forbidden');
    }
    if (full.startsWith(path.join(ROOT, 'api') + path.sep) || path.basename(full).startsWith('.')) {
      res.statusCode = 404; return res.end('Not found');
    }
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.statusCode = 404; return res.end('Not found');
    }
    const ext = path.extname(full).toLowerCase();
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(full).pipe(res);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Server error: ' + err.message);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`READYOU dev server listening at http://${HOST}:${PORT}/`);
});
