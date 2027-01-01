import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { links, online, problems, update } from '../tools/links.js';

const root = path.resolve(import.meta.dirname, '..');
function copy(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'addresses-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  for (const file of fs.readdirSync(root)) {
    if (['.git', '.kangentic', 'node_modules', 'build'].includes(file)) continue;
    fs.cpSync(path.join(root, file), path.join(dir, file), { recursive: true });
  }
  return dir;
}
const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8');
const write = (dir, file, text) => fs.writeFileSync(path.join(dir, file), text);

test('one list supplies outside addresses, checks are read only and writes settle', t => {
  assert.deepEqual(problems(root), []);
  const dir = copy(t);
  const page = 'site/index.html';
  const original = read(dir, page);
  const list = JSON.parse(read(dir, 'links.json'));
  list.github = 'https://github.com/' + path.basename(dir) + '/another';
  write(dir, 'links.json', JSON.stringify(list));
  assert.match(problems(dir).join('\n'), /index.html:\d+ stale/);
  assert.equal(read(dir, page), original);
  update(dir);
  assert.ok(read(dir, page).includes(links(dir).guides));
  assert.ok(read(dir, 'src/first-run.js').includes('npx --allow-git=root github:' + new URL(list.github).pathname.slice(1)));
  const demo = 'npx github:' + new URL(list.github).pathname.slice(1) + ' demo';
  for (const file of ['README.md', page, 'site/features.html', 'docs/guide/getting-started.md'])
    assert.ok(read(dir, file).includes(demo), file);
  assert.deepEqual(problems(dir), []);
  assert.deepEqual(update(dir), []);
  for (const [extra, message] of [
    ['<a href="https://example.org">', /unlisted/],
    ['<a data-link="unknown" href="">', /unknown/],
    ['<a href="" data-link="github">', /malformed/],
  ]) {
    write(dir, page, original + extra);
    assert.match(problems(dir).join('\n'), message);
  }
  for (const value of ['http://example.org', 'https://example.org/"x', 'https://example.org/<x>']) {
    write(dir, 'links.json', JSON.stringify({ ...list, node: value }));
    assert.throws(() => links(dir), /Invalid node/);
  }
});

test('named definitions, form links and package fields follow the list', t => {
  const dir = copy(t);
  const form = '.github/ISSUE_TEMPLATE/config.yml';
  const host = path.basename(dir).toLowerCase();
  const origin = 'https://' + host + '.example.org';
  for (const [key, value] of [
    ['github', 'https://github.com/' + host + '/agenttales'],
    ['npm', origin + '/package'],
    ['beads', origin + '/board'],
    ['site', 'https://new.' + host + '.example.org'],
  ]) {
    const list = JSON.parse(read(dir, 'links.json'));
    const old = list[key];
    list[key] = value;
    write(dir, 'links.json', JSON.stringify(list));
    assert.ok(problems(dir).some(s => s.includes('stale')), key);
    update(dir);
    const pkg = JSON.parse(read(dir, 'package.json'));
    assert.ok(read(dir, 'docs/launch.md').includes(list.npm));
    assert.equal(pkg.homepage, list.site);
    assert.equal(pkg.repository.url, 'git+' + list.github + '.git');
    assert.equal(pkg.bugs, links(dir).issues);
    assert.ok(read(dir, form).includes(links(dir).discussions));
    assert.ok(read(dir, 'docs/launch.md').includes(links(dir).preview));
    assert.ok(read(dir, 'SECURITY.md').includes(links(dir).report));
    assert.ok(read(dir, 'docs/guide/beads.md').includes(list.beads));
    for (const file of fs.readdirSync(dir, { recursive: true })) {
      if (!/\.(?:md|html|json|yml|xml|txt|js)$/.test(file)) continue;
      const name = file.replaceAll('\\', '/');
      if (/^(cards\/|kangentic\.json|infra\/domains.yml|docs\/domains.md|test\/domains.test.js)/.test(name)) continue;
      assert.ok(!read(dir, file).includes(old), file);
    }
    const errors = problems(dir);
    if (key === 'site') {
      assert.equal(errors.length, 1);
      assert.match(errors[0], /domain itself is changing/);
    } else assert.deepEqual(errors, []);
  }
});

for (const owner of ['agenttales', 'chris']) {
  test('the GitHub account can share a name with the product or author: ' + owner, t => {
    const dir = copy(t);
    const list = JSON.parse(read(dir, 'links.json'));
    const profile = 'github.com/' + owner;
    const pages = owner + '.github.io';
    list.github = 'https://' + profile + '/agenttales';
    write(dir, 'links.json', JSON.stringify(list));
    update(dir);
    assert.deepEqual(problems(dir), []);
    assert.deepEqual(update(dir), []);
    assert.equal(JSON.parse(read(dir, 'package.json')).repository.url, 'git+' + list.github + '.git');
    assert.ok(read(dir, 'docs/launch.md').includes('https://' + pages + '/agenttales/'));

    write(dir, 'extra.md', [profile, pages, 'git@github.com:' + owner + '/agenttales.git',
      '@' + owner, profile + '-other', 'other-' + pages].join('\n'));
    write(dir, 'owner.js', "const owner = '" + owner + "';");
    assert.deepEqual(problems(dir).map(error => error.split(' ')[0]).sort(),
      ['extra.md:1', 'extra.md:2', 'extra.md:3', 'extra.md:4', 'owner.js:1']);
  });
}

test('strays, unused and missing names, files and anchors are reported at their source', t => {
  const dir = copy(t);
  const { github, beads, site } = links(dir);
  const owner = github.split('/')[3];
  for (const value of [github, 'git+' + github + '.git', owner, owner + '.github.io', site, beads + '/']) {
    write(dir, 'extra.md', 'Heading\n' + value);
    assert.match(problems(dir).join('\n'), /extra.md:2 stray/);
  }
  write(dir, 'extra.md', new URL(site).hostname + ' ' + beads + '/issues');
  assert.deepEqual(problems(dir), []);
  write(dir, 'extra.md', '[page][missing]\n[node]: broken\n[bad](docs/plan.md#gone)\n[bad](missing.md)');
  const errors = problems(dir).join('\n');
  for (const part of ['undefined missing','unused node','plan.md#gone','missing.md']) assert.ok(errors.includes(part), errors);
  const list = JSON.parse(read(dir, 'links.json'));
  list.agents += '#not-there';
  list.extra = 'https://example.org/unused';
  write(dir, 'links.json', JSON.stringify(list));
  fs.renameSync(path.join(dir, 'docs/guide'), path.join(dir, 'moved'));
  const more = problems(dir).join('\n');
  for (const part of ['docs/guide','agents.md#not-there','unused extra']) assert.ok(more.includes(part), part);
});

test('page addresses follow the site through the demo and search indexes', t => {
  const dir = copy(t);
  const site = 'https://' + path.basename(dir).toLowerCase() + '.example.org';
  write(dir, 'links.json', JSON.stringify({ ...JSON.parse(read(dir, 'links.json')), site }));
  update(dir);
  const urls = links(dir);
  const pages = ['home','features','demo','ridgeline','stockwell','switchover'];
  for (const key of pages) {
    const file = 'site/' + urls[key].slice(site.length + 1).replace(/(^|\/)$/, '$1index.html');
    const html = read(dir, file);
    assert.ok(html.includes('rel="canonical" data-link="' + key + '" href="' + urls[key] + '"'), file);
    assert.ok(html.includes(urls.share));
    assert.ok(read(dir, 'site/sitemap.xml').includes('<loc>' + urls[key] + '</loc>'));
  }
  assert.ok(read(dir, 'site/robots.txt').includes(site + '/sitemap.xml'));
});

test('online checks separate missing destinations from refusals and timeouts', async () => {
  const urls = { ok: 'https://example.org/ok', refused: 'https://example.org/refused',
    timed: 'https://example.org/timed', missing: 'https://example.org/missing' };
  const get = async (url, options) => {
    assert.equal(options.credentials, 'omit');
    if (url === urls.timed) throw Error('timeout');
    return new Response(null, { status: url === urls.ok ? 200 : url === urls.missing ? 404 : 403 });
  };
  const results = [];
  assert.equal(await online(urls, get, line => results.push(line)), 1);
  assert.match(results.join('\n'), /works .*ok/);
  assert.match(results.join('\n'), /not there .*missing/);
  for (const key of ['refused', 'timed']) assert.ok(results.some(line => line.includes("couldn't tell") && line.includes(key)));
  delete urls.missing;
  assert.equal(await online(urls, get, () => {}), 2);
  assert.equal(await online({ ok: urls.ok }, get, () => {}), 0);
});

test('a missing package field or an inline address in a form cannot slip past the check', t => {
  const dir = copy(t);
  const pkg = JSON.parse(read(dir, 'package.json'));
  delete pkg.bugs;
  pkg.funding = { url: 'https://example.org/support' };
  write(dir, 'package.json', JSON.stringify(pkg, null, 2));
  const file = '.github/ISSUE_TEMPLATE/bug.yml';
  write(dir, file, read(dir, file) + '\n# ' + links(dir).npm);
  const errors = problems(dir).join('\n');
  assert.match(errors, /bug.yml:\d+ stray/);
  assert.match(errors, /package.json:\d+ missing bugs/);
  assert.doesNotMatch(errors, /package.json:\d+ stale/);
});

test('published addresses cannot be written through a link', { skip: process.platform === 'win32' }, t => {
  const dir = copy(t);
  const file = path.join(dir, 'site/robots.txt');
  fs.unlinkSync(file);
  fs.mkdirSync(path.join(dir, 'build'));
  write(dir, 'build/target', 'untouched');
  fs.symlinkSync(path.join(dir, 'build/target'), file);
  assert.throws(() => update(dir), /robots.txt/);
});
