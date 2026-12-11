import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.map': 'application/json; charset=utf-8',
};

const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.mjs', '.json', '.svg', '.txt', '.xml', '.webmanifest', '.map']);

/** Clean URLs mapped to files on disk. Adding a page is a one-line change. */
export const PAGE_ROUTES = new Map([
  ['/', 'index.html'],
  ['/dashboard', 'dashboard.html'],
  ['/explorer', 'explorer.html'],
  ['/map', 'map.html'],
  ['/stream', 'stream.html'],
  ['/docs', 'docs.html'],
  ['/playground', 'playground.html'],
  ['/status', 'status.html'],
  ['/about', 'about.html'],
  ['/changelog', 'changelog.html'],
  ['/faq', 'faq.html'],
]);

const gzipCache = new Map();
const CACHE_LIMIT = 120;

function cacheGet(key) {
  return gzipCache.get(key);
}

function cacheSet(key, value) {
  if (gzipCache.size >= CACHE_LIMIT) {
    const first = gzipCache.keys().next().value;
    gzipCache.delete(first);
  }
  gzipCache.set(key, value);
}

function resolveFile(publicDir, pathname) {
  const route = PAGE_ROUTES.get(pathname.replace(/\/+$/, '') || '/');
  const relative = route || pathname.replace(/^\/+/, '');
  const file = path.resolve(publicDir, relative);
  const root = path.resolve(publicDir);
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  return file;
}

/**
 * Serves the static site with ETags, conditional requests, gzip and a proper
 * HTML 404 page. Anything outside the public directory is rejected.
 */
export function serveStatic(req, res, pathname, { publicDir }) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return true;
  }

  const file = resolveFile(publicDir, pathname);
  if (!file) {
    notFound(req, res, publicDir);
    return true;
  }

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      notFound(req, res, publicDir);
      return;
    }

    const ext = path.extname(file).toLowerCase();
    const etag = `"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}"`;
    const isHtml = ext === '.html';
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      ETag: etag,
      'Last-Modified': stat.mtime.toUTCString(),
      'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=0, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    };
    if (isHtml) {
      headers['Content-Security-Policy'] = [
        "default-src 'self'",
        "img-src 'self' data:",
        "style-src 'self'",
        "script-src 'self'",
        "font-src 'self'",
        "connect-src 'self'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        "object-src 'none'",
      ].join('; ');
    }

    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers);
      res.end();
      return;
    }

    const status = isHtml && path.basename(file) === '404.html' ? 404 : 200;
    const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '') && COMPRESSIBLE.has(ext) && stat.size > 1024;

    if (acceptsGzip) {
      const key = `${file}:${etag}`;
      let body = cacheGet(key);
      if (!body) {
        body = zlib.gzipSync(fs.readFileSync(file), { level: 6 });
        cacheSet(key, body);
      }
      headers['Content-Encoding'] = 'gzip';
      headers.Vary = 'Accept-Encoding';
      headers['Content-Length'] = body.length;
      res.writeHead(status, headers);
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }

    headers['Content-Length'] = stat.size;
    res.writeHead(status, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(file).pipe(res);
  });

  return true;
}

function notFound(req, res, publicDir) {
  const wantsHtml = String(req.headers.accept || '').includes('text/html');
  const page = path.join(publicDir, '404.html');
  if (wantsHtml && fs.existsSync(page)) {
    const body = fs.readFileSync(page);
    res.writeHead(404, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': body.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'Not found' }));
}
