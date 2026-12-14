// Local preview + editing server. Run: npm start. Listens on this computer only.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 8080;
const HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
const ALLOWED = /^content\/(articles\/[a-z0-9-]+\.json|img\/[a-z0-9-]+\.(png|jpg|jpeg|webp|gif|svg))$/;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.xml': 'application/xml', '.txt': 'text/plain' };

const build = () => execFileSync(process.execPath, [path.join(ROOT, 'build.js')], { stdio: 'inherit' });
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
const json = (res, data, code = 200) => send(res, code, JSON.stringify(data));
const safe = (p) => { if (!ALLOWED.test(p)) throw new Error('Path not allowed: ' + p); return path.join(ROOT, p); };

// asks GitHub whether this token may write to the repository
async function canWrite(auth) {
  if (!/^Bearer \S+$/.test(auth || '')) return false;
  const r = await fetch('https://api.github.com/repos/ChoiceBetween/ChoiceBetween', { headers: { Authorization: auth, 'User-Agent': 'choicebetween-admin' } });
  return r.ok && !!(await r.json()).permissions?.push;
}

async function api(req, res, url) {
  if (url.pathname === '/api/ping') return json(res, { local: true });
  if (url.pathname === '/api/articles') return json(res, fs.readdirSync(path.join(ROOT, 'content', 'articles')));
  if (url.pathname === '/api/file') {
    const f = safe(url.searchParams.get('path') || '');
    return fs.existsSync(f) ? json(res, { text: fs.readFileSync(f, 'utf8') }) : json(res, { message: 'Not found' }, 404);
  }
  if (url.pathname === '/api/commit' && req.method === 'POST') {
    // only the dashboard on this server may write files
    const origin = req.headers.origin;
    if (!HOSTS.some((h) => origin === 'http://' + h) || req.headers['content-type'] !== 'application/json') return json(res, { message: 'Forbidden' }, 403);
    if (!(await canWrite(req.headers.authorization))) return json(res, { message: 'A valid GitHub token is required' }, 401);
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const { writes = [], deletes = [] } = JSON.parse(Buffer.concat(chunks));
    const files = writes.map((w) => [safe(w.path), Buffer.from(w.b64, 'base64')]);
    const gone = deletes.map(safe);
    for (const [f, data] of files) fs.writeFileSync(f, data);
    for (const f of gone) fs.rmSync(f, { force: true });
    build();
    return json(res, { ok: true });
  }
  json(res, { message: 'Not found' }, 404);
}

build();
http.createServer(async (req, res) => {
  try {
    if (!HOSTS.includes(req.headers.host)) return send(res, 403, 'Forbidden', 'text/plain');
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    let f = path.join(OUT, decodeURIComponent(url.pathname));
    if (f !== OUT && !f.startsWith(OUT + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) {
      if (!url.pathname.endsWith('/')) { res.writeHead(301, { Location: url.pathname + '/' }); return res.end(); }
      f = path.join(f, 'index.html');
    }
    if (!fs.existsSync(f)) return send(res, 404, fs.readFileSync(path.join(OUT, '404.html')), TYPES['.html']);
    send(res, 200, fs.readFileSync(f), TYPES[path.extname(f)] || 'application/octet-stream');
  } catch (e) { json(res, { message: e.message }, 500); }
}).listen(PORT, '127.0.0.1', () => console.log(`Site:  http://localhost:${PORT}\nAdmin: http://localhost:${PORT}/admin/`));
