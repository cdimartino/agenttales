// Stage only public files, then check the same directory the workflow uploads.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { links, indexes } from './links.js';

const source = path.resolve(import.meta.dirname, '../site');
export function publish(out) {
  fs.mkdirSync(out, { recursive: true });
  assert.ok(!fs.lstatSync(out).isSymbolicLink() && !fs.readdirSync(out).length, 'Choose an empty output folder');
  fs.cpSync(source, out, { recursive: true, filter(file) {
    if (file === path.join(source, '_tools') || path.basename(file).startsWith('.')) return false;
    const stat = fs.lstatSync(file);
    assert.ok(stat.isDirectory() || stat.isFile() && stat.nlink === 1, 'Cannot publish links: ' + file);
    return true;
  } });
  // Only the Pages artifact gets the counter. Keep the generated demo untouched.
  for (const name of fs.readdirSync(out, {recursive: true}).filter(name => name.endsWith('.html'))) {
    const file = path.join(out, name);
    const demo = path.dirname(name) === 'demo';
    const notice = 'This site counts visits without cookies, and the AgentTales app collects no usage data.';
    const script = '<script defer src="' + (demo ? '../' : '') + 'count.js?v=2"></script>';
    let html = fs.readFileSync(file, 'utf8')
      .replace("connect-src 'none'; ", '')
      .replace("form-action 'none'", "form-action 'none'; connect-src https://vimrc.goatcounter.com")
      .replace('</head>', script + '\n</head>');
    if (demo) html = html.replaceAll('Nothing is sent.', 'Replies stay here.')
      .replace('</main>', '</main>\n<footer class="in"><small>' + notice + '</small></footer>');
    else html = html.replace('<!-- visits -->', '<small>' + notice + '</small>');
    fs.writeFileSync(file, html);
  }
  verify(out);
}

function metadata(head, file, url, list, titles, descriptions) {
  const one = (pattern, name) => {
    const matches = [...head.matchAll(pattern)];
    assert.equal(matches.length, 1, file + ': expected one ' + name);
    return matches[0][1];
  };
  const meta = key => one(new RegExp('<meta (?:property|name)="' + key + '"[^>]* content="([^"]+)"', 'g'), key);
  const title = one(/<title>([^<]+)<\/title>/g, 'title');
  const description = meta('description');
  assert.ok(title.includes('AgentTales') && !titles.has(title), file + ': invalid or duplicate title');
  assert.ok(description.length >= 50 && description.length <= 160 && !descriptions.has(description),
    file + ': invalid or duplicate description');
  titles.add(title);
  descriptions.add(description);
  assert.equal(one(/<link rel="canonical"[^>]* href="([^"]+)"/g, 'canonical'), url, file + ': canonical');
  for (const [key, expected] of Object.entries({
    'og:title': title, 'og:description': description, 'og:type': 'website', 'og:url': url,
    'og:image': list.share, 'og:image:width': '1200', 'og:image:height': '630', 'twitter:card': 'summary_large_image',
  })) assert.equal(meta(key), expected, file + ': ' + key);
  assert.ok(meta('og:image:alt').trim(), file + ': share picture description');
}

export function verify(out) {
  const list = links(), titles = new Set(), descriptions = new Set(), pages = [];
  const files = new Set(fs.readdirSync(out, { recursive: true })
    .filter(file => fs.lstatSync(path.join(out, file)).isFile()).map(file => file.split(path.sep).join('/')));
  const read = file => fs.readFileSync(path.join(out, file), 'utf8');
  assert.ok(files.has('index.html') && files.has('demo/index.html') && files.has('features.html'), 'missing page');
  assert.equal(list.share, list.site + '/pictures/share.png');
  const png = fs.readFileSync(path.join(out, 'pictures/share.png'));
  assert.ok(png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a','hex')) &&
    png.toString('ascii', 12, 16) === 'IHDR' && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630,
  'Expected a 1200 × 630 share PNG');

  for (const file of files) {
    if (!/\.(html|css)$/.test(file)) continue;
    const text = read(file);
    function local(address) {
      const message = file + ': invalid path ' + address;
      const [src, fragment] = decodeURIComponent(address).split('#');
      assert.ok(!/^(?:\/|[\w+.-]+:)|\\|_tools/.test(src), message);
      const target = src.split('?')[0];
      let name = target ? path.posix.join(path.posix.dirname(file), target) : file;
      if (name.endsWith('/')) name = path.posix.join(name, 'index.html');
      assert.ok(files.has(name), message);
      if (fragment) assert.ok(read(name).includes(' id="' + fragment + '"'), file + ': missing fragment ' + address);
    }
    if (file.endsWith('.css')) {
      for (const [, url] of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\)/g)) local(url);
      continue;
    }
    const url = list.home + file.replace(/index\.html$/, '');
    pages.push(url);
    metadata(text.split('</head>')[0], file, url, list, titles, descriptions);
    for (const [tag, element] of text.matchAll(/<(\w+)\b[^>]*>/g)) {
      for (const [, key, value] of tag.matchAll(/\s(href|src|poster|srcset)=["']([^"']*)["']/g)) {
        if (key === 'href' && (element === 'a' || tag.includes('rel="canonical"')) && value.startsWith('https://')) continue;
        if (key === 'srcset') for (const item of value.split(',')) local(item.trim().split(/\s/)[0]);
        else local(value);
      }
    }
  }
  for (const [file, expected] of Object.entries(indexes(pages.sort(), list)))
    assert.equal(read(path.basename(file)), expected, file);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { values } = parseArgs({ options: { out: { type: 'string' } } });
  const out = values.out ? path.resolve(values.out) : fs.mkdtempSync(path.join(os.tmpdir(), 'pages-'));
  try { publish(out); }
  finally { if (!values.out) fs.rmSync(out, { recursive: true, force: true }); }
}
