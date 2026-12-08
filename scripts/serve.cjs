"use strict";
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = fs.realpathSync(path.resolve(__dirname, '..'));
const port = process.env.PORT == null || process.env.PORT === '' ? 4173 : Number(process.env.PORT);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid preview port.');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8' };
function publicPath(file) {
  const relative = path.relative(root, file), parts = relative.split(path.sep);
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative) && !parts.some(p => p.startsWith('.')) && (['index.html', 'manifest.webmanifest'].includes(relative) || parts.length > 1 && ['assets', 'samples'].includes(parts[0]));
}
const server = http.createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Frame-Options', 'DENY');
  const fail = (status, message) => { res.statusCode = status; res.end(message); };
  if (!['GET', 'HEAD'].includes(req.method)) { res.setHeader('Allow', 'GET, HEAD'); return fail(405, 'Method Not Allowed'); }
  try {
    const raw = decodeURIComponent((req.url || '/').split('?')[0]);
    if (raw.includes('\0')) return fail(400, 'Bad request');
    if (raw.split(/[\\/]/).some(p => p === '..' || p.startsWith('.'))) return fail(403, 'Forbidden');
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname), file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
    if (!publicPath(file)) return fail(403, 'Forbidden');
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return fail(404, 'Not found');
    const realFile = fs.realpathSync(file);
    if (!publicPath(realFile)) return fail(403, 'Forbidden');
    res.setHeader('Content-Type', types[path.extname(realFile).toLowerCase()] || 'text/plain; charset=utf-8');
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(realFile);
    stream.once('error', () => { if (!res.headersSent) fail(500, 'Read failed'); else res.destroy(); });
    res.once('close', () => stream.destroy());
    stream.once('open', () => stream.pipe(res));
  } catch { fail(400, 'Bad request'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Local: http://127.0.0.1:${server.address().port}`));
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
