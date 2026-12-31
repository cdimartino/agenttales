/** Serves the pages to this computer only. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { pipeline } from 'node:stream';
import http from 'node:http';
import path from 'node:path';
import { sendLook } from './looks.js';
import { calm, calmly, shorten, printable } from './words.js';
import { Answers } from './answers.js';
import { fileFor } from './shipped.js';

const WEB = path.join(import.meta.dirname, '../web');
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

/** Build the address list at startup. Only the contents change on reload.
 * data.js runs in Node and is never a browser resource. */
export function pages() {
  const files = new Map(), imports = [], parts = [], styles = [];
  const entries = dir => fs.readdirSync(dir, { withFileTypes: true })
    .filter(f => /^[\w-]+(\.[\w-]+)*$/.test(f.name)).sort((a, b) => a.name.localeCompare(b.name));
  function add(file, prefix) {
    const type = TYPES[path.extname(file.name)];
    if (!file.isFile() || !type || file.name === 'data.js') return;
    const full = path.join(file.parentPath, file.name);
    files.set(prefix + file.name, { type, body: () => fs.readFileSync(full) });
  }
  for (const entry of entries(WEB)) {
    if (!entry.isDirectory()) { add(entry, '/'); continue; }
    const name = entry.name, prefix = '/' + name + '/';
    const contents = entries(path.join(WEB, name));
    if (!contents.some(f => f.isFile() && f.name === name + '.js' && f.name !== 'data.js')) continue;
    for (const file of contents) add(file, prefix);
    const id = 'part' + parts.length;
    imports.push(`import * as ${id} from '.${prefix}${name}.js';`);
    parts.push(`['${name}', ${id}]`);
    const style = files.get(prefix + name + '.css');
    if (style) styles.push(style);
  }
  const script = imports.join('\n') + '\nexport const parts = [' + parts.join(', ') + '];\n';
  files.set('/parts.js', { type: TYPES['.js'], body: () => script });
  files.set('/parts.css', { type: TYPES['.css'], body: () => styles.map(s => s.body()).join('\n') });
  return files;
}
const SAFE = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-cache', 'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin', 'X-DNS-Prefetch-Control': 'off',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self'; font-src 'self'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
};

// A new installation can have the same package number. Identify the actual program.
function versionOfFiles() {
  const root = path.dirname(WEB), hash = createHash('sha256');
  const files = ['package.json'];
  for (const dir of ['src', 'web']) {
    for (const entry of fs.readdirSync(path.join(root, dir), { recursive: true, withFileTypes: true })) {
      if (entry.isFile()) files.push(path.relative(root, path.join(entry.parentPath, entry.name)));
    }
  }
  for (const file of files.sort()) {
    const bytes = fs.readFileSync(path.join(root, file));
    hash.update(JSON.stringify([file, bytes.length])).update(bytes);
  }
  return hash.digest('hex');
}

export function serve(watch, { port, readOnly }) {
  const assets = pages(), version = versionOfFiles();
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8')
    .replace('<head>', `<head>\n<meta name="agenttales-version" content="${version}">`);
  const answers = new Answers(watch, port, readOnly);
  const server = http.createServer(async (req, res) => {
    const send = (code, type, body, more) => { res.writeHead(code, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(body), ...SAFE, ...more }); res.end(req.method === 'HEAD' ? undefined : body); };
    const json = (v, code = 200) => send(code, 'application/json; charset=utf-8', JSON.stringify(v, calmly));
    try {
      // A name that merely points at this computer is refused, so that no website can reach these pages through the browser.
      const p = server.address().port; if (![`localhost:${p}`, `127.0.0.1:${p}`].includes(req.headers.host)) return send(403, 'text/plain', 'This page is for this computer only');
      const url = req.url.split('?')[0];
      const site = req.headers['sec-fetch-site'];
      const isPage = url === '/' || /^\/p\/[\w-]+$/.test(url);
      const visit = isPage && req.method === 'GET' && req.headers['sec-fetch-mode'] === 'navigate' &&
        req.headers['sec-fetch-dest'] === 'document';
      if (site !== undefined && !['none', 'same-origin'].includes(site) && !visit)
        return json({ error: 'Open AgentTales directly' }, 403);
      if (req.method === 'POST') { if (url !== '/api/answer') return json({ error: 'Not found' }, 404); const [code, v] = await answers.post(req); return json(v, code); }
      if (!['GET', 'HEAD'].includes(req.method)) return json({ error: 'Not allowed' }, 405);
      if (url === '/api/projects') return json({ version, projects: [...watch.state.values()].map(s => ({ ...watch.summary(s), asks: (s.board?.cards || []).filter(c => c.waiting).map(c => ({ id: c.id, title: shorten(c.title, 300), text: shorten(c.waiting.text, 2000), since: c.waiting.since })) })), problems: watch.problems, left: watch.left, looked: watch.looked, launch: watch.launch });
      const m = /^\/api\/projects\/([\w-]+)$/.exec(url), s = m && watch.state.get(m[1]);
      if (m) {
        if (!s) return json({ error: 'No such project' }, 404);
        const page = watch.page(s), reply = answers.page(m[1]);
        // A shortened card id could target a different question or draft.
        if (page.cards.some(c => c.waiting && calm(shorten(c.id)) !== c.id)) reply.readOnly = true;
        return json({ ...page, version, answers: reply });
      }
      const f = /^\/shipped\/([^/]+)\/([^/]+)$/.exec(url), file = f && fileFor(decodeURIComponent(f[1]), decodeURIComponent(f[2]));
      if (file) return stream(req, res, file, send);
      if (url.startsWith('/look/')) return sendLook(url, watch, send);
      const asset = assets.get(url);
      if (asset) return send(200, asset.type, asset.body());
      if (isPage) return send(200, 'text/html; charset=utf-8', html);
      return send(404, 'text/plain', 'Not found');
    } catch (e) {
      if (e instanceof URIError) return send(404, 'text/plain', 'Not found');
      console.error(printable(e.stack || e));
      if (!res.headersSent) json({ error: 'Something went wrong. The terminal says what.' }, 500);
      else res.destroy();
    }
  });
  return new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', () => ok(server)); });
}

/** Sends part of a film when asked. Safari won't play one otherwise. */
function stream(req, res, { full, type, size, at }, send) {
  let fd;
  try {
    fd = fs.openSync(full, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    const now = fs.fstatSync(fd);
    if (!now.isFile() || now.size !== size || now.mtimeMs !== at) return send(404, 'text/plain', 'Not found');
    const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const start = r ? +r[1] : 0, end = r && r[2] ? Math.min(+r[2], size - 1) : size - 1;
    if (start > end) return send(416, 'text/plain', '', { 'Content-Range': `bytes */${size}` });
    res.writeHead(r ? 206 : 200, { ...SAFE, 'Content-Type': type, 'Content-Length': end - start + 1,
      'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=31536000, immutable',
      ...(r ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}) });
    if (req.method === 'HEAD') return res.end();
    const input = fs.createReadStream(full, { fd, start, end });
    fd = undefined; // The stream now owns it, including on a dropped connection.
    pipeline(input, res, () => {});
  } catch (e) {
    if (res.headersSent) throw e;
    return send(404, 'text/plain', 'Not found');
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}
