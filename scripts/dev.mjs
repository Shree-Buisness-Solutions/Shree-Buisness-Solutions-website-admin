// Local dev server for the admin app — mirrors Vercel routing, zero dependencies.
//   npm run dev  → http://localhost:3001
// Reads .env, serves /public, runs /api/*.js handlers, applies the same rewrites as vercel.json.
// With STORAGE_DRIVER=local, uploads go to ./.data/uploads (served at /uploads/...).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, extname, resolve, normalize } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
process.chdir(ROOT);

// --- load .env ---
const loaded = [];
for (const f of ['.env.local', '.env', 'env.local.txt']) { // first value wins
  if (!existsSync(join(ROOT, f))) continue;
  loaded.push(f);
  for (const line of readFileSync(join(ROOT, f), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
if (!['.env', '.env.local', 'env.local.txt'].some((f) => existsSync(join(ROOT, f)))) console.warn('\n  ⚠  No settings file found. Create .env.local from .env.example.\n');

const PORT = Number(process.env.PORT) || 3001;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon' };
const REWRITES = { '/': '/api/page?name=dashboard', '/editor': '/api/page?name=editor' };

async function toRequest(req, url) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  return new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
}

async function send(res, response) {
  const headers = {};
  response.headers.forEach((v, k) => { headers[k] = v; });
  const cookies = response.headers.getSetCookie?.() || [];
  if (cookies.length) headers['set-cookie'] = cookies;
  res.writeHead(response.status, headers);
  res.end(Buffer.from(await response.arrayBuffer()));
}

async function runApi(req, res, url) {
  const name = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
  if (name === 'upload-local') return uploadLocal(req, res, url);
  const file = join(ROOT, 'api', name + '.js');
  if (!/^[a-z0-9/_-]+$/i.test(name) || !existsSync(file)) return send(res, Response.json({ error: 'Not found' }, { status: 404 }));
  const mod = await import(pathToFileURL(file).href + '?t=' + (await stat(file)).mtimeMs);
  const fn = mod[req.method] || (mod.default && mod.default[req.method]);
  if (!fn) return send(res, Response.json({ error: 'Method not allowed' }, { status: 405 }));
  return send(res, await fn(await toRequest(req, url)));
}

// Dev-only image upload used when STORAGE_DRIVER=local.
async function uploadLocal(req, res, url) {
  const { getSession } = await import(pathToFileURL(join(ROOT, 'lib/auth.js')).href);
  const request = await toRequest(req, url);
  if (!getSession(request)) return send(res, Response.json({ error: 'Please log in.' }, { status: 401 }));
  if ((process.env.STORAGE_DRIVER || '').toLowerCase() !== 'local') return send(res, Response.json({ error: 'Local uploads are off' }, { status: 400 }));
  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') return send(res, Response.json({ error: 'No file' }, { status: 400 }));
  const ext = (extname(file.name || '') || '.jpg').toLowerCase().replace(/[^.a-z0-9]/g, '');
  const name = Date.now().toString(36) + '-' + randomBytes(4).toString('hex') + ext;
  await mkdir(join(ROOT, '.data/uploads'), { recursive: true });
  await writeFile(join(ROOT, '.data/uploads', name), Buffer.from(await file.arrayBuffer()));
  return send(res, Response.json({ secure_url: `http://localhost:${PORT}/uploads/${name}`, public_id: name, width: 0, height: 0 }));
}

async function serveStatic(res, pathname) {
  let rel = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
  let base = join(ROOT, 'public');
  if (rel.startsWith('uploads')) { base = join(ROOT, '.data'); }
  let file = join(base, rel);
  if (!file.startsWith(base)) return false;
  for (const cand of [file, file + '.html', join(file, 'index.html')]) {
    try {
      if ((await stat(cand)).isFile()) {
        res.writeHead(200, { 'Content-Type': TYPES[extname(cand).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
        res.end(await readFile(cand));
        return true;
      }
    } catch {}
  }
  return false;
}

createServer(async (req, res) => {
  try {
    let url = new URL(req.url, `http://localhost:${PORT}`);
    if (REWRITES[url.pathname]) {
      const dest = new URL(REWRITES[url.pathname], url);
      url.searchParams.forEach((v, k) => dest.searchParams.set(k, v));
      url = dest;
    }
    if (url.pathname.startsWith('/api/')) return await runApi(req, res, url);
    if (await serveStatic(res, url.pathname)) return;
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found');
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: String(e.message || e) }));
  }
}).listen(PORT, () => {
  console.log(`\n  settings from: ${loaded.join(', ') || 'none'}\n  SBS Admin — dev server\n  ➜  http://localhost:${PORT}\n  storage: ${process.env.STORAGE_DRIVER || 'cloudinary'}\n`);
});
