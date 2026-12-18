'use strict';
const fs = require('node:fs');
const path = require('node:path');

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self' data: blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  'Cache-Control': 'no-store'
};
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2'
};

function createHttpHandler({ publicDir, getHealth }) {
  const root = fs.realpathSync(path.resolve(publicDir));
  return function handle(req, res) {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { 'Allow': 'GET, HEAD', ...SECURITY_HEADERS });
      return res.end('Method not allowed');
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      res.writeHead(400, SECURITY_HEADERS);
      return res.end('Bad request');
    }
    if (pathname === '/health') {
      const health = typeof getHealth === 'function' ? getHealth() : { ok: true };
      const body = JSON.stringify(health);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      return res.end(req.method === 'HEAD' ? undefined : body);
    }
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const file = path.resolve(root, relative || 'index.html');
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403, SECURITY_HEADERS);
      return res.end('Forbidden');
    }
    fs.realpath(file, (realError, realFile) => {
      if (realError) {
        res.writeHead(404, SECURITY_HEADERS);
        return res.end(req.method === 'HEAD' ? undefined : 'Not found');
      }
      // Lexical path checks alone do not stop a symlink inside public/ from
      // pointing outside the public root. Verify the resolved filesystem path.
      if (realFile !== root && !realFile.startsWith(root + path.sep)) {
        res.writeHead(403, SECURITY_HEADERS);
        return res.end(req.method === 'HEAD' ? undefined : 'Forbidden');
      }
      fs.readFile(realFile, (error, data) => {
        if (error) {
          res.writeHead(404, SECURITY_HEADERS);
          return res.end(req.method === 'HEAD' ? undefined : 'Not found');
        }
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(realFile).toLowerCase()] || 'application/octet-stream',
          'Content-Length': data.length,
          ...SECURITY_HEADERS
        });
        return res.end(req.method === 'HEAD' ? undefined : data);
      });
    });
  };
}

module.exports = { createHttpHandler, MIME };
