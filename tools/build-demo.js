// node tools/build-demo.js [--out empty-folder]
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { links } from './links.js';
import { setUp } from '../src/demo.js';

const root = path.resolve(import.meta.dirname, '..');
const demo = path.join(root, 'site/demo');
const made = Date.UTC(2026, 0, 1, 12);
const date = step => new Date(made + step * 1000).toISOString();
const hash = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);

const example = ['href="${esc(x.url)}" target="_blank" rel="noreferrer"', 'href="#demo" data-example'];
const addresses = {
  'page.js': [example, ['/^\\/p\\/([\\w-]+)$/.exec(location.pathname)?.[1]', 'document.documentElement.dataset.slug']],
  'app.js': [['href="/"', 'href="./"']],
  'head/head.js': [['href="/"', 'href="./"']],
  'all/all.js': [['/p/${esc(p.slug)}', '${esc(p.slug)}.html']],
  'ask/ask.js': [example, ['/p/${a.p.slug}#', '${a.p.slug}.html#']],
  'looks/looks.js': [["a.pathname === '/p/'+x.slug", "a.getAttribute('href') === x.slug+'.html'"]],
  'index.html': ['app.css', 'parts.css', 'icon.svg', 'app.js'].map(file => ['"/' + file + '"', '"' + file + '"']),
};

function adapt(file, text) {
  for (const [from, to] of addresses[file] || []) {
    if (!text.includes(from)) throw Error(file + ' has changed. Check the address table for ' + from);
    text = text.replaceAll(from, () => to);
  }
  if (/["'`]\/(?!>|api\/)|url\(\s*\//.test(text))
    throw Error(file + ' has a new absolute address. Add it to the address table in tools/build-demo.js.');
  return text;
}

function write(out, name, bytes) {
  const file = path.join(out, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}

function copyPage(out, files, projects) {
  for (const name of Object.keys(addresses)) {
    if (name !== 'index.html' && !files.has('/' + name)) throw Error('Missing page file ' + name);
  }
  for (const [url, asset] of files) {
    const file = url.slice(1);
    write(out, file, adapt(file, String(asset.body())));
  }
  const policy = "default-src 'self'; connect-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'";
  const html = adapt('index.html', fs.readFileSync(path.join(root, 'web/index.html'), 'utf8'))
    .replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="${policy}">`)
    .replace('</head>', '<link rel="stylesheet" href="demo.css">\n</head>')
    .replace('<body>', `<body>
<div id="demo"><div class="in">
  <span id="demo-note" role="status"><span class="long"><strong>A demo with made-up projects.</strong> Nothing you send goes anywhere.</span><span class="short"><strong>Demo. Made-up projects.</strong> Nothing is sent.</span></span>
  <button type="button" id="restart">Start again</button>
  <a href="../" aria-label="Back to the AgentTales site">←&nbsp;<span class="long">AgentTales</span><span class="short">Site</span></a>
</div></div>
<noscript>Turn on JavaScript to try the demo.</noscript>`)
    .replace('<script type="module" src="app.js">', '<script type="module" src="demo.js"></script>\n$&');
  const urls = links();
  for (const [slug, project] of [['demo', null], ...projects]) {
    const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
    const name = project ? escape(project.name) : '';
    const title = (project ? name + ' · ' : '') + 'Browser demo · AgentTales';
    const description = project ? 'Try the AgentTales demo for ' + name + '. ' + escape(project.about)
      : 'Explore three made-up projects, see work finish and try answering a question. Nothing is sent.';
    const url = escape(urls[slug]);
    const page = html.replace('<title>AgentTales</title>', () => `<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" data-link="${slug}" href="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" data-link="${slug}" content="${url}">
<meta property="og:image" data-link="share" content="${escape(urls.share)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="AgentTales asks what your agents did last night. Ridgeline shows seven finished cards and asks when to stop sharing a walker’s location.">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="x-dns-prefetch-control" content="off">`);
    if (project) write(out, slug + '.html', page.replace('<html ', `<html data-slug="${slug}" `));
    else write(out, 'index.html', page);
  }
  for (const name of ['demo.css', 'demo.js']) fs.copyFileSync(path.join(demo, name), path.join(out, name));
}

// Keep the API's shape, but remove the builder's paths, clock and random keys.
function clean(d) {
  delete d.version;
  delete d.nudge;
  delete d.skill;
  if ('updated' in d) d.updated = date(0);
  if (d.answers) d.answers.key = 'demo';
  if (d.look) d.look.version = hash(JSON.stringify({ ...d.look, version: 0 }));
  return d;
}

function recorder(server, out) {
  const base = 'http://127.0.0.1:' + server.address().port;
  const assets = new Map(), values = new Map();
  async function get(url) {
    const response = await fetch(base + url, { redirect: 'error' });
    if (!response.ok) throw Error(url + ' returned ' + response.status);
    return response;
  }
  async function read(url) {
    let body = await (await get(url)).text();
    for (const [src, kind, key, file] of body.matchAll(/\/(shipped|look)\/([\w%-]+)\/([\w-]+\.[\w.-]+)(?:\?v=\w+)?/g)) {
      if (!assets.has(src)) {
        const bytes = Buffer.from(await (await get(src)).arrayBuffer());
        const slug = kind === 'look' ? key : key.replace(/^demo-/, '');
        const name = `${kind}/${slug}/${file}`;
        write(out, name, bytes);
        // The look checks recognise drawings by the query after the filename.
        assets.set(src, kind === 'look' ? name + '?v=' + hash(bytes) : name);
      }
      body = body.replaceAll(src, assets.get(src));
    }
    return clean(JSON.parse(body));
  }
  // Most fields don't change from one moment to the next.
  function keep(value) {
    const line = JSON.stringify(value);
    if (!values.has(line)) values.set(line, values.size);
    return values.get(line);
  }
  async function snapshot(slugs) {
    const list = await read('/api/projects'), pages = {};
    list.projects = list.projects.map(p => keep(clean(p)));
    for (const slug of slugs) {
      const data = await read('/api/projects/' + slug);
      pages[slug] = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, keep(v)]));
    }
    return { list, pages };
  }
  function finish(story) {
    write(out, 'projects.js', `export const made = ${made};
export const values = [
${[...values.keys()].join(',\n')}
];
export const story = ${JSON.stringify(story)};
`);
  }
  return { snapshot, finish };
}

const ridge = 'ridgeline', shop = 'stockwell', payments = 'switchover';
const start = { state: 'doing', step: 'Planning', working: true };
const done = summary => ({ state: 'done', working: false, summary });
const changes = [
  [],
  [[ridge, '4', { step: 'Review' }]],
  [[ridge, '9', done('The phone tells you about a turn 50 metres before it and again when you reach it. It stays quiet on straight stretches. Nobody has tried it beside a busy road.')]],
  [[ridge, '5', start]],
  [[shop, '11', done('On the first of each month you get one page showing what sold, what didn’t and what was thrown away. November’s figures matched the trial shop’s books.')]],
  [[payments, '4', { step: 'Watching' }]],
  [[ridge, '4', done('Switch between the map and pictures from above. They download with the area if you ask, and the app says how much room they need first.')], [shop, '4', start]],
  [[ridge, '5', { working: false, waiting: {
    text: 'How old can a snow report be before we stop showing it?',
    choices: [{ text: 'One day', recommended: true }, 'Three days', 'Always show it, with its age'],
  } }]],
];

async function tellStory(watch, { snapshot, finish }) {
  const file = slug => path.join(watch.state.get(slug).project.path, 'agenttales.json');
  const boards = Object.fromEntries([...watch.state.keys()].map(slug => [slug, JSON.parse(fs.readFileSync(file(slug)))]));
  const card = (slug, id) => boards[slug].cards.find(c => c.id === id);
  const story = [];
  for (const [step, edits] of changes.entries()) {
    for (const [slug, id, edit] of edits) {
      const c = Object.assign(card(slug, id), edit);
      if (edit.state === 'done') c.finishedAt = date(step);
      if (edit.step) c.startedAt = date(step);
      if (edit.waiting) c.waiting.since = date(step);
    }
    // Record every combination of answers. A sign-off still waits after a message.
    const moment = {};
    const variants = [[], ['11']];
    if (card(ridge, '5').waiting) variants.push(['5'], ['11', '5']);
    for (const answered of variants) {
      for (const [slug, state] of watch.state) {
        const board = structuredClone(boards[slug]);
        if (slug === ridge) for (const c of board.cards) {
          if (answered.includes(c.id)) {
            delete c.waiting;
            Object.assign(c, { step: 'Building', working: true, startedAt: date(step) });
          }
        }
        const json = JSON.stringify(board);
        if (json !== fs.readFileSync(file(slug), 'utf8')) fs.writeFileSync(file(slug), json);
        state.stamp = null; // Same size and timestamp can hide a change.
        watch.read(state);
        if (state.problem) throw Error(state.problem);
      }
      await watch.ship();
      moment[answered.sort().join()] = await snapshot(watch.state.keys());
    }
    story.push(moment);
  }
  finish(story);
}

async function record(dir, out) {
  const { Watch } = await import('../src/watch.js');
  const { serve, pages } = await import('../src/server.js');
  const folders = setUp(path.join(dir, 'projects'), made);
  const watch = new Watch();
  await watch.find({ folders, projects: {}, boards: {} });
  if (watch.problems.length || watch.state.size !== folders.length) throw Error('Could not find the example projects.');
  const note = 'This is a demo. Nothing will be sent.';
  for (const [slug, state] of watch.state) {
    const { board, path: folder } = state.project;
    if (!folders.includes(folder) || board.id !== 'file') throw Error('Expected an example file board.');
    state.project = { ...state.project, key: 'demo:' + slug,
      board: { ...board, name: 'a made-up board', canAnswer: true, goes: { card: note, feedback: note } } };
  }
  copyPage(out, pages(), [...watch.state].map(([slug, state]) =>
    [slug, JSON.parse(fs.readFileSync(path.join(state.project.path, 'agenttales.json')))]));
  const server = await serve(watch, { port: 0 });
  try {
    await tellStory(watch, recorder(server, out));
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

async function build(target) {
  if (target !== demo && fs.existsSync(target) && fs.readdirSync(target).length)
    throw Error('Choose an empty folder for --out.');
  const scratch = path.join(root, 'build/scratch');
  fs.mkdirSync(scratch, { recursive: true });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const dir = fs.mkdtempSync(path.join(scratch, 'demo-'));
  const stage = fs.mkdtempSync(target + '-build-');
  const out = path.join(stage, 'new'), old = path.join(stage, 'old');
  const env = process.env;
  try {
    process.env = { ...env, AGENTTALES_HOME: path.join(dir, 'home'), KANGENTIC_DATA_DIR: path.join(dir, 'none') };
    await record(dir, out);
    if (fs.existsSync(target)) fs.renameSync(target, old);
    try { fs.renameSync(out, target); }
    catch (error) {
      if (fs.existsSync(old)) fs.renameSync(old, target);
      throw error;
    }
    fs.rmSync(old, { recursive: true, force: true });
  } finally {
    process.env = env;
    fs.rmSync(dir, { recursive: true, force: true });
    if (!fs.existsSync(old)) fs.rmSync(stage, { recursive: true, force: true });
  }
}

try {
  const { values } = parseArgs({ options: { out: { type: 'string' } } });
  await build(values.out ? path.resolve(values.out) : demo);
} catch (e) {
  console.error(e.syscall === 'listen' ? 'Allow a temporary local port to build the demo.' : e.message);
  process.exitCode = 1;
}
