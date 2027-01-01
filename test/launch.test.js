import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { browser } from '../site/_tools/browser.js';
import { links } from '../tools/links.js';
import { publish, verify } from '../tools/site.js';

const root = path.resolve(import.meta.dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('the counter sends only a public page and referring site, with storage unavailable', async t => {
  const source = read('site/count.js');
  const origin = links().site;
  function visit(host, referrer, visibilityState = 'visible') {
    const calls = [];
    const window = {fetch: async (...args) => { calls.push(args); throw Error('blocked'); }};
    window.top = window;
    const document = { visibilityState, referrer, addEventListener(_, show) { this.show = show; },
      removeEventListener() { delete this.show; },
      querySelector: () => ({href: origin + '/demo/ridgeline.html'}) };
    runInNewContext(source, { window, document, URL, navigator: {}, location: new URL(host + '/demo/ridgeline.html?name=private#answer') });
    return { calls, document, window };
  }
  for (const host of ['http://localhost:8080', new URL(links().preview).origin, origin + '.example'])
    assert.equal(visit(host, '').calls.length, 0);
  const {calls, document, window} = visit(origin, 'https://example.org/private?secret=1', 'hidden');
  assert.equal(calls.length, 0);
  window.fetch = () => assert.fail('the demo has its own fetch');
  document.visibilityState = 'visible';
  document.show();
  assert.equal(document.show, undefined);
  assert.equal(calls.length, 1);
  const [[address, options]] = calls;
  const url = new URL(address);
  assert.equal(url.origin + url.pathname, 'https://vimrc.goatcounter.com/count');
  assert.deepEqual([...url.searchParams], [['p','/' + new URL(origin).hostname + '/demo/ridgeline.html'], ['r','https://example.org']]);
  assert.equal(options.credentials, 'omit');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.referrerPolicy, 'no-referrer');
  for (const from of ['', origin + '/?text=private', 'http://127.0.0.1/private', 'file:///private'])
    assert.equal(new URL(visit(origin, from).calls[0][0]).searchParams.has('r'), false);
  // Node accepts combinations of fetch options that browsers reject before sending.
  await t.test('a real browser can send the request across origins', async t => {
    const hits = [];
    async function listen(handler) {
      const server = createServer(handler);
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      t.after(() => { server.close(); server.closeAllConnections(); });
      return 'http://127.0.0.1:' + server.address().port;
    }
    const start = await listen((_, res) => res.end('<title>Test</title>'));
    const end = await listen((req, res) => {
      hits.push([req.method, req.url, req.headers.cookie, req.headers.referer]);
      res.writeHead(204).end();
    });
    await browser(page => page(375, false, async ({call, until, evaluate}) => {
      await call('Page.navigate', {url: start});
      await until('location.origin === ' + JSON.stringify(start));
      const route = url.pathname + url.search;
      await evaluate('fetch(' + JSON.stringify(end + route) + ',' + JSON.stringify(options) + ').then(() => true)');
      assert.deepEqual(hits, [['POST', route, undefined, undefined]]);
    }), t);
  });
});

test('verify the actual Pages artifact and refuse incorrect metadata and paths', t => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-'));
  t.after(() => fs.rmSync(out, { recursive: true }));
  publish(out);
  assert.ok(!fs.existsSync(path.join(out, '_tools')));
  assert.throws(() => publish(out), /empty/);
  const title = read('site/features.html').match(/<title>(.*?)<\/title>/)[1];
  for (const [file, from, to, reason] of [
    ['index.html', /AgentTales · What did your agents do last night\?/g, title, /title/],
    ['index.html', /name="description" content="[^"]+"/, 'name="description" content="' + 'a'.repeat(161) + '"', /description/],
    ['index.html', links().home, links().features, /canonical/],
    ['index.html', 'href="demo/"', 'href="/demo/"', /path/],
    ['index.html', 'href="demo/"', 'href="_tools/test.js"', /path/],
    ['index.html', 'href="demo/"', 'href="../"', /path/],
    ['index.html', 'href="#main"', 'href="#missing"', /fragment/],
    ['sitemap.xml', /  <url>.*\n/, '', /sitemap/],
    ['sitemap.xml', '</urlset>', '<url><loc>extra</loc></url></urlset>', /sitemap/],
    ['robots.txt', 'Allow: /', 'Disallow: /', /robots/],
  ]) {
    const name = path.join(out, file);
    const original = fs.readFileSync(name, 'utf8');
    fs.writeFileSync(name, original.replace(from, to));
    assert.throws(() => verify(out), reason, to);
    fs.writeFileSync(name, original);
  }
  fs.copyFileSync(path.join(out, 'pictures/icon.png'), path.join(out, 'pictures/share.png'));
  assert.throws(() => verify(out), /1200/);
});

test('the site, README and board guides point readers to the next step', () => {
  const urls = links(), home = read('README.md');
  const site = read('site/index.html') + read('site/features.html');
  for (const key of ['github','guides','releases','issues','discussions','security','licence'])
    assert.ok(site.includes('data-link="' + key + '" href="' + urls[key] + '"'), key);
  for (const key of ['github','site','demo','releases','issues','discussions'])
    assert.ok(home.includes('][' + key + ']') && home.includes('[' + key + ']: ' + urls[key]), key);
  for (const file of fs.readdirSync(path.join(root, 'docs/guide')).filter(f => f.endsWith('.md')))
    assert.ok(home.includes('](docs/guide/' + file + ')'), file);
  for (const [name, key] of Object.entries({
    kangentic: 'kangentic', 'backlog-md': 'backlog', beads: 'beads', 'task-master': 'taskmaster', github: 'projects',
  })) assert.ok(read('docs/guide/' + name + '.md').includes('][' + key + ']'), name);
});

test('only an opted-in main build can deploy the checked artifact', () => {
  const workflow = read('.github/workflows/site.yml');
  const [build, deploy] = workflow.split('\n  deploy:');
  assert.match(build, /push: \{ branches: \[main\] \}\n  workflow_dispatch:/);
  assert.match(build, /if: vars.SITE_PAGES == 'on' && github.ref == 'refs\/heads\/main'/);
  assert.match(build, /contents: read/);
  assert.doesNotMatch(build, /: write/);
  assert.match(build, /persist-credentials: false/);
  assert.match(build, /node tools\/links.js --check[^]*node tools\/site.js --out build\/site[^]*upload-pages-artifact@[^]*path: build\/site/);
  assert.match(deploy, /needs: build[^]*pages: write[^]*id-token: write[^]*github-pages[^]*deploy-pages@/);
  assert.doesNotMatch(workflow, /secrets\b/);
  const actions = [...workflow.matchAll(/uses: (\S+)/g)];
  assert.equal(actions.length, 4);
  for (const [, action] of actions) assert.match(action, /^actions\/[\w-]+@[a-f0-9]{40}$/);
});

test('three public issue forms protect private reports and leave a blank fallback', () => {
  const template = name => read('.github/ISSUE_TEMPLATE/' + name + '.yml');
  for (const name of ['bug','new-board','idea']) {
    const form = template(name);
    for (const field of ['name','description','body']) assert.match(form, new RegExp('^' + field + ':', 'm'));
    assert.match(form, /^labels: \[(bug|enhancement)\]$/m);
    const ids = [...form.matchAll(/^    id: ([\w-]+)$/gm)].map(m => m[1]);
    assert.ok(ids.length && ids.length === new Set(ids).size);
    assert.equal(ids.length, form.match(/- type: (input|textarea|dropdown)/g).length);
  }
  assert.match(template('bug'), /public[^]*made-up board[^]*project names[^]*screenshots[^]*\[report\][^]*doctor --report/);
  assert.match(template('new-board'), /\[boards\]/);
  assert.match(template('idea'), /\[scope\]/);
  assert.match(template('config'), /^blank_issues_enabled: true\n/);
  for (const key of ['report','discussions']) assert.ok(template('config').includes('url: ' + links()[key]));
});

test('the launch checklist covers every public destination, cost and way back', () => {
  const doc = read('docs/launch.md');
  const steps = doc.split(/^## \d+ · /m).slice(1);
  assert.equal(steps.length, 8);
  for (const step of steps) {
    const body = step.split('\n## ')[0];
    for (const field of ['Where','Do','See','Cost','Undo']) assert.ok(body.includes('**' + field + '**'), body.slice(0, 60));
    assert.match(body, /\]\[|\]\(/);
  }
  assert.match(doc, /\]\(domains.md/);
  assert.doesNotMatch(doc, /aws cloudformation/i);
  const list = links();
  const table = doc.split("## Links that can’t work yet")[1].split('\n\n[')[0];
  for (const [name, url] of Object.entries(list)) {
    if ([list.github, list.npm, list.site, list.preview].some(base => url.startsWith(base))) {
      assert.ok(table.includes('][' + name + ']'), name);
      assert.ok(doc.includes('[' + name + ']: ' + url), name);
    }
  }
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.description, doc.split('## For GitHub’s About box\n\n')[1].split('\n')[0]);
  const topics = doc.match(/^Topics\n\n(.+)$/m)[1].split(', ');
  assert.deepEqual(pkg.keywords, topics);
  assert.ok(topics.length > 0 && topics.length <= 20);
  for (const topic of topics) assert.match(topic, /^[a-z0-9-]{1,50}$/);
});

test('the documented public export retains the plan but excludes the automatic board', {
  skip: !fs.existsSync(path.join(root, '.git')) && 'Export without Git metadata',
}, t => {
  const archiveStep = `git archive HEAD -- . ':!kangentic.json' ':!cards/C6-*' | tar -x -C "$public" &&`;
  const prepare = 'node "$public/tools/prepare-public.js" &&';
  assert.equal(launchStep(2).split(archiveStep + '\n' + prepare).length, 3, 'both exports must prepare the archive');
  // tar can close stdin at the end marker while Node is still writing padding.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const archive = path.join(dir, 'export.tar');
  execFileSync('git', ['archive', '--output', archive, 'HEAD', '--', '.', ':!kangentic.json', ':!cards/C6-*'], { cwd: root });
  const names = execFileSync('tar', ['-tf', archive], { encoding: 'utf8' }).split(/\r?\n/);
  assert.ok(names.includes('docs/DELIVERY.md') && names.some(name => name.startsWith('cards/G2-')));
  assert.ok(!names.includes('kangentic.json'));
  assert.ok(!names.some(name => name.startsWith('cards/C6-')));
  assert.match(read('.gitignore'), /^kangentic\.json$/m);
});

const run = 'npx agenttales';
for (const file of ['site/index.html', 'site/features.html', 'README.md', 'docs/guide/getting-started.md']) {
  test('npm launch commands in ' + file, () => {
    const text = read(file);
    assert.ok(text.includes(run + ' demo'), 'missing demo');
    assert.ok(text.includes(run + (file.endsWith('.html') ? '</code>' : '\n')), 'missing normal start');
    assert.doesNotMatch(text, /npx github:|npm install -g \.(?:$|\s)|later(?:<\/a>)? and Git/);
    if (file.endsWith('.md')) {
      assert.ok(text.includes('npm install -g agenttales'));
      assert.ok(text.includes('npx --allow-git=root github:' + new URL(links().github).pathname.slice(1)));
    }
    if (['README.md', 'site/features.html'].includes(file)) assert.ok(text.includes(links().npm));
  });
}

test('both copy buttons and the working feature point to the npm demo', () => {
  assert.deepEqual([...read('site/index.html').matchAll(/<code data-copy>([^<]+)<\/code>/g)].map(m => m[1]),
    [run + ' demo', run + ' demo']);
  assert.match(read('site/features.html'), /class="works" id="npm"/);
});

test('stop a failed export before initializing Git and check for services before delegation', () => {
  const doc = read('docs/launch.md');
  assert.match(doc, /set -o pipefail &&[^]*git archive .* &&\nnode .*prepare-public\.js" &&\ncd "\$\{public:\?\}" &&\ngit init -b main/);
  const domain = read('docs/domains.md');
  assert.match(domain.split('## 1 ·')[0], /dig .* DS/);
  assert.match(domain.split('## 4 ·')[1], /mail[^]*Nameservers → Change/);
});

const launchStep = n => read('docs/launch.md').split(/^## \d+ · /m)[n + 1];

test('start DNS verification before opening the repository', () => {
  assert.match(launchStep(1), /steps 2–5\]\(domains\.md#2--get-the-ownership-code\)/);
  assert.match(launchStep(6), /steps 6–10\]\(domains\.md#6--claim-the-name-before-publishing-addresses\)/);
});

test('check private builds and billing before making the repository public', () => {
  assert.match(launchStep(2), /empty private repository[^]*billing[^]*git push[^]*Test[^]*make it public/);
});

test('later snapshots omit the automatic board too', () => {
  const later = launchStep(2).split('Later snapshots')[1] || '';
  assert.match(later, /git archive HEAD -- \. ':!kangentic\.json'/);
});

test('verify registry commands before Pages', () => {
  assert.match(launchStep(4), /Allow npm publish/);
  const before = launchStep(5).split('SITE_PAGES')[0];
  assert.ok(before.includes('`' + run + '`') && before.includes('`' + run + ' demo`'));
});

test('the package describes replies as optional and keeps approval messages private', () => {
  assert.doesNotMatch(JSON.parse(read('package.json')).description, /read.only by default/i);
  assert.match(launchStep(2), /approval quotes[^]*before staging/);
});

test('public preparation keeps only the short CI card and strips every approval section', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'public copy '));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cards = path.join(dir, 'cards');
  const ci = 'C6-checks-on-the-homelab.md';
  const tool = path.join(dir, 'tools/prepare-public.js');
  fs.mkdirSync(path.dirname(tool));
  fs.mkdirSync(cards);
  fs.copyFileSync(path.join(root, 'tools/prepare-public.js'), tool);
  fs.copyFileSync(path.join(root, 'package.json'), path.join(dir, 'package.json'));
  for (const name of fs.readdirSync(path.join(root, 'cards')).filter(f => f.endsWith('.md') && f !== ci))
    fs.copyFileSync(path.join(root, 'cards', name), path.join(cards, name));
  const extra = path.join(cards, 'another.md');
  fs.writeFileSync(extra, 'Keep\n\n## Owner approvals\nSecret\n');
  const run = () => execFileSync(process.execPath, [tool], { cwd: dir, stdio: 'pipe' });
  const file = path.join(cards, ci);
  fs.writeFileSync(file, 'Private notes');
  assert.throws(run);
  assert.equal(fs.readFileSync(file, 'utf8'), 'Private notes');
  assert.match(fs.readFileSync(extra, 'utf8'), /Secret/);
  fs.unlinkSync(file);
  run();
  assert.equal(fs.readFileSync(extra, 'utf8'), 'Keep\n');
  const summary = fs.readFileSync(file, 'utf8');
  assert.match(summary, /# C6 · Checks on the homelab/);
  assert.match(summary, /Never add a homelab runner/);
  assert.match(summary, /## Done when[^]*Linux and macOS/);
  assert.ok(summary.length < 650);
  const privateCI = new RegExp(['ci', 'homelab'].join('-') + '|ci-[a-f0-9]{24}');
  for (const name of fs.readdirSync(cards)) {
    const text = fs.readFileSync(path.join(cards, name), 'utf8');
    assert.ok(!privateCI.test(text) && !/^## Owner approvals$/m.test(text), name);
  }
  for (const notes of [summary, fs.readFileSync(path.join(cards, 'L1-go-public.md'), 'utf8'), read('docs/open.md')])
    assert.doesNotMatch(notes, /\b(?:guest|guests|pool|pools|timer)\b|private operations guide/i);
});
