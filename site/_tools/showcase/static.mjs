// Serve only files in the given public folder, on an ephemeral loopback port.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { once } from 'node:events';

export async function serveFiles(folder, visit) {
  const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml',
    webp: 'image/webp', png: 'image/png', mp4: 'video/mp4', wav: 'audio/wav' };
  const server = http.createServer((req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
    const file = path.join(folder, name);
    if (!/^[\w./-]+$/.test(name) || name.includes('..') || !fs.statSync(file, { throwIfNoEntry: false })?.isFile())
      return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': types[name.split('.').pop()] }).end(fs.readFileSync(file));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await visit('http://127.0.0.1:' + server.address().port + '/'); }
  finally { server.close(); server.closeAllConnections(); }
}
