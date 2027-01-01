import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
function files(dir = root) {
  if (dir === root && fs.existsSync(path.join(root, '.git')))
    return execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (['.git', 'build', '.kangentic', 'node_modules'].includes(entry.name)) return [];
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? files(file) : entry.isFile() ? [path.relative(root, file)] : [];
  });
}

test('retired demo names and files occur only in finished card history', () => {
  const projects = ['paper:boats', 'borrowing:shed', 'photo:attic'].map(s => s.replace(':', '[- _/\\\\]*'));
  const assets = {
    png: 'calendar mobile-dates mobile-shelf shelf choosing-a-sail first-boat night patterns rain-on-the-pond three-boats-racing doubles',
    mp4: 'race borrow', wav: 'frogs rain', svg: 'boat fold night pond slide slides tag tools',
  };
  const names = Object.entries(assets).flatMap(([ext, stems]) => stems.split(' ').map(s => s + '\\.' + ext));
  const old = new RegExp([...projects, 'examples[/\\\\](?:demo|make)[/\\\\]', ...names.map(n => '(?<![\\w-])' + n + '\\b')].join('|'), 'i');
  const found = [];
  for (const name of files()) {
    const file = path.join(root, name);
    if (!fs.existsSync(file) || !fs.lstatSync(file).isFile()) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (/^cards[/\\\\]/.test(name) && (/^state: done$/m.test(text) || /^cards[/\\\\]S7-/.test(name))) continue;
    const match = old.exec(name) || old.exec(text);
    if (match) found.push(name + ' → ' + match[0]);
  }
  assert.deepEqual(found, []);
});

test('published text contains no personal home paths or email addresses', () => {
  const home = /~\/Source\/|\/(?:Users|home)\/(?!lee\b|x\b|linuxbrew\b|я(?=\/))[\p{L}\d._-]/u;
  const address = /[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|[\w-]+\.local(?![.\w]| =)/gi;
  const found = [];
  for (const name of files()) {
    const file = path.join(root, name);
    if (!fs.existsSync(file) || !fs.lstatSync(file).isFile()) continue;
    const bytes = fs.readFileSync(file);
    if (bytes.includes(0)) continue;
    let text = name + '\n' + bytes.toString().replaceAll('\\', '/');
    // Preserve the upstream ISC notice. Still scan every other line, including duplicates.
    if (/^site[/\\]count\.js$/.test(name))
      text = text.replace(/^Copyright © Martin Tournoij <martin@arp242\.net>\r?$/m, '');
    const emails = text.match(address) ?? [];
    if (home.test(text) || emails.some(s => !s.endsWith('@example.test') &&
        !['git@github.com', 'b@secret.test'].includes(s))) found.push(name);
  }
  assert.deepEqual(found, []);
});
