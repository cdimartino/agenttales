// Addresses are written into named slots. A check needs no previous version.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const project = path.resolve(import.meta.dirname, '..');
export function links(root = project) {
  const list = JSON.parse(fs.readFileSync(path.join(root, 'links.json')));
  const match = /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)$/.exec(list.github);
  if (!match) throw Error('Invalid github address in links.json');
  const bases = { github: list.github, site: list.site, owner: match[1], repo: match[2] };
  for (const [name, template] of Object.entries(list)) {
    const value = template.replace(/\{(github|site|owner|repo)\}/g, (_, key) => bases[key]);
    if (!/^https:\/\/[^\s<>"'{}\\]+$/.test(value) || !URL.canParse(value) || new URL(value).username)
      throw Error('Invalid ' + name + ' in links.json');
    list[name] = value;
  }
  return list;
}

function files(root, dir = '') {
  if (!dir && fs.existsSync(path.join(root, '.git')))
    return execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' })
      .split('\0').filter(file => file && fs.existsSync(path.join(root, file)));
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(entry => {
    if (['.git', '.kangentic', 'node_modules', 'build'].includes(entry.name)) return [];
    const file = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? files(root, file) : entry.isFile() ? [file] : [];
  });
}

// History, app state and the separately managed domain setup keep literal names.
// Still check local Markdown links in these files.
const literal = /^(?:cards\/|(?:links\.json|kangentic\.json|infra\/domains\.yml|docs\/domains\.md|test\/domains\.test\.js)$)/;
const html = /^site\/(?!_tools\/).*\.html$/;
const form = /^\.github\/ISSUE_TEMPLATE\/.*\.yml$/;
const escape = text => text.replace(/[.*+?^$()|[\]\\]/g, '\\$&');

function strays(list, owner) {
  const host = new URL(list.site).host;
  const patterns = [
    // An account can also be a product, command or author name.
    "\\bowner[\"']?\\s*[:=]\\s*[\"']" + owner + "[\"']",
    '(?<![\\w.-])(?:www\\.)?github\\.com[/:]' + owner + '(?![\\w-])',
    '(?<![\\w-])' + owner + '\\.github\\.io\\b',
    '(?<![\\w-])@' + owner + '(?![\\w-])',
    '(?:\\/\\/|www\\.)' + escape(host) + '\\b', escape(host) + '/',
    ...[list.github, list.npm].filter(Boolean).map(url => escape(url.slice(8))),
  ];
  for (const url of Object.values(list)) {
    if (![list.site, list.github, list.npm].some(base => base && url.startsWith(base)))
      patterns.push(escape(url.replace(/\/$/, '')) + '/?(?![\\w/?#-])');
  }
  return new RegExp(patterns.join('|'), 'i');
}

function anchors(text) {
  const ids = new Set();
  for (const [, heading] of text.replace(/^```[^]*?^```/gm, '').matchAll(/^#+ (.+)$/gm)) {
    const stem = heading.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-');
    let id = stem;
    for (let i = 1; ids.has(id); i++) id = stem + '-' + i;
    ids.add(id);
  }
  for (const [, id] of text.matchAll(/\bid="([^"]+)"/g)) ids.add(id);
  return ids;
}

function checkTarget(root, files, from, url, report, type) {
  if (/^https?:/.test(url)) return;
  let decoded;
  try { decoded = decodeURIComponent(url); } catch { return report('invalid link ' + url); }
  const [local, id] = decoded.split('#');
  const target = local ? path.posix.join(path.posix.dirname(from), local).replace(/\/$/, '') : from;
  const directory = files.some(name => name.startsWith(target + '/'));
  if (local.startsWith('/') || !(type !== 'blob' && directory || type !== 'tree' && files.includes(target)))
    return report('missing target ' + url);
  if (id && (directory || !anchors(fs.readFileSync(path.join(root, target), 'utf8')).has(id)))
    report('missing heading ' + url);
}

function checkMarkdown(root, files, file, text, report, owner) {
  const definitions = new Map(), references = new Map();
  const body = text.replace(/^```[^]*?^```/gm, block => block.replace(/[^\n]/g, ''));
  body.split('\n').forEach((raw, i) => {
    const line = raw.replace(/`[^`]*`/g, '');
    // Catch a login on its own line, outside fenced command examples.
    if (!literal.test(file) && raw.trim().toLowerCase() === owner)
      report(i, 'stray owner. Use links.json');
    const def = /^\s*\[([\w-]+)\]:\s*(\S+)/.exec(line);
    if (def) {
      if (definitions.has(def[1])) report(i, 'duplicate ' + def[1]);
      definitions.set(def[1], i);
      checkTarget(root, files, file, def[2], message => report(i, message));
    }
    for (const [, key] of line.matchAll(/\[[^\]]*\]\[([\w-]+)\]/g)) references.set(key, i);
    for (const [, url] of line.matchAll(/(?:\]\(|(?:srcset|src|href)=")([^\s)">]+)/g))
      checkTarget(root, files, file, url, message => report(i, message));
  });
  for (const [key, i] of references) if (!definitions.has(key)) report(i, 'undefined ' + key);
  for (const [key, i] of definitions) if (!references.has(key)) report(i, 'unused ' + key);
}

// Keep the manifest's formatting and leave unrelated URL fields alone.
function manifest(text, list, used, stray, report) {
  const pkg = JSON.parse(text);
  const fields = [
    ['homepage', pkg.homepage, /("homepage"\s*:\s*)"[^"]*"/, 'site', list.site],
    ['repository.url', pkg.repository?.url, /("repository"\s*:\s*\{[^{}]*?"url"\s*:\s*)"[^"]*"/, 'github', 'git+' + list.github + '.git'],
    ['bugs', pkg.bugs, /("bugs"\s*:\s*)"[^"]*"/, 'issues', list.issues],
  ];
  let rest = text;
  for (const [key, value, pattern, name, expected] of fields) {
    if (typeof value !== 'string' || !pattern.test(text)) {
      report(0, 'missing ' + key);
      continue;
    }
    used.add(name);
    rest = rest.replace(pattern, (_, prefix) => prefix + '""');
    text = text.replace(pattern, (_, prefix) => prefix + JSON.stringify(expected));
  }
  rest.split('\n').forEach((line, i) => {
    if (stray.test(line)) report(i, 'stray address or owner. Use links.json');
  });
  return text;
}

function rewrite(file, line, list, used, stray, report) {
  let rest = line;
  function slot(pattern, value) {
    rest = rest.replace(pattern, '');
    line = line.replace(pattern, value);
  }
  function address(name) {
    if (!Object.hasOwn(list, name)) {
      report('unknown link ' + name);
      return '';
    }
    used.add(name);
    return list[name];
  }
  if (file.endsWith('.md') || html.test(file) || file === 'src/first-run.js')
    slot(/\b(npx (?:--allow-git=root )?github:)[\w-]+\/[\w.-]+\b/g,
      (_, prefix) => prefix + new URL(address('github')).pathname.slice(1));
  if (html.test(file)) {
    slot(/\bdata-link="([\w-]+)" (href|content)="[^"]*"/g, (_, name, attr) =>
      'data-link="' + name + '" ' + attr + '="' + address(name).replaceAll('&', '&amp;') + '"');
    if (/https?:\/\//i.test(rest)) report('unlisted address');
    if (/\bdata-link\b/.test(rest)) report('malformed data-link');
  }
  if (file.endsWith('.md') || form.test(file))
    slot(/^(\s*\[([\w-]+)\]:\s*)\S+/, (_, prefix, name) => prefix + address(name));
  if (form.test(file))
    slot(/^(\s*url:\s*)\S+(\s+# link: ([\w-]+))$/, (_, prefix, suffix, name) => prefix + address(name) + suffix);
  if (stray.test(rest)) report('stray address or owner. Use links.json');
  return line;
}

export function indexes(pages, list) {
  return {
    'site/sitemap.xml': ['<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...pages.map(url => '  <url><loc>' + url + '</loc></url>'), '</urlset>', ''].join('\n'),
    'site/robots.txt': 'User-agent: *\nAllow: /\nSitemap: ' + list.site + '/sitemap.xml\n',
  };
}

export function update(root = project, { check = false } = {}) {
  const list = links(root);
  const owner = list.github.split('/')[3].toLowerCase();
  const stray = strays(list, escape(owner));
  const errors = [], used = new Set(), changes = new Map();
  if (!fs.lstatSync(path.join(root, 'site')).isDirectory()) throw Error('Expected a site directory');
  const names = files(root).filter(name => fs.lstatSync(path.join(root, name)).isFile());
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const lines = read('links.json').split('\n');
  const issue = (key, message) => errors.push('links.json:' + (1 + lines.findIndex(s => s.includes('"' + key + '"'))) + ' ' + message);
  for (const [name, url] of Object.entries(list)) {
    const match = url.slice(list.github.length).match(/^\/(blob|tree)\/main\/(.+)$/);
    if (url.startsWith(list.github) && match)
      checkTarget(root, names, 'links.json', match[2], message => issue(name, message), match[1]);
  }
  const pages = names.filter(file => html.test(file)).map(file =>
    list.site + file.slice('site'.length).replace(/\/index\.html$/, '/')).sort();
  const generated = indexes(pages, list);
  for (const [file, content] of Object.entries(generated)) {
    const stat = fs.lstatSync(path.join(root, file), { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || stat.nlink !== 1)) {
      errors.push(file + ':1 expected a regular file without links');
      continue;
    }
    if (stat && read(file) === content) continue;
    if (check) errors.push(file + ':1 stale index. Run node tools/links.js');
    else changes.set(file, content);
  }
  for (const file of names) {
    if (Object.hasOwn(generated, file)) continue;
    if (/\.(?:png|jpe?g|webp|mp4|wav)$/.test(file)) continue;
    const before = read(file);
    const report = (i, message) => errors.push(file + ':' + (i + 1) + ' ' + message);
    let after = before;
    if (file === 'package.json') after = manifest(before, list, used, stray, report);
    else if (!literal.test(file)) after = before.split('\n').map((line, i) =>
      rewrite(file, line, list, used, stray, message => report(i, message))).join('\n');
    if (check && before !== after) {
      const lines = before.split('\n');
      after.split('\n').forEach((line, i) => {
        if (lines[i] !== line) report(i, 'stale address. Run node tools/links.js');
      });
    }
    if (file.endsWith('.md') || form.test(file)) checkMarkdown(root, names, file, after, report, owner);
    if (before !== after) changes.set(file, after);
  }
  for (const name of Object.keys(list)) if (!used.has(name)) issue(name, 'unused ' + name);
  if (check) {
    if (!read('infra/domains.yml').includes('Name: ' + new URL(list.site).hostname + '\n'))
      issue('site', 'The domain itself is changing. Follow docs/domains.md and update infra/domains.yml.');
    return errors;
  }
  if (errors.length) throw Error(errors.join('\n'));
  for (const [file, text] of changes) fs.writeFileSync(path.join(root, file), text);
  return [...changes.keys()];
}

export function problems(root = project) {
  return update(root, { check: true });
}

export async function online(list = links(), get = fetch, print = console.log) {
  let missing = false, uncertain = false;
  for (const [key, url] of Object.entries(list)) {
    let result = "couldn't tell", status = 'no response';
    try {
      const response = await get(url, { credentials: 'omit', signal: AbortSignal.timeout(10000) });
      status = response.status;
      const login = response.redirected && /\/login\b|\/signin\b|\/sign-in\b/.test(response.url);
      if (response.ok && !login) result = 'works';
      if (status === 404 || status === 410) result = 'not there';
      await response.body?.cancel();
    } catch { /* A network failure doesn't show that the address is wrong. */ }
    if (result === 'not there') missing = true;
    if (result === "couldn't tell") uncertain = true;
    print(result + ' (' + status + ') ' + key + ' ' + url);
  }
  return missing ? 1 : uncertain ? 2 : 0;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const option = process.argv[2];
    if (process.argv.length > 3 || option && !['--online', '--check'].includes(option))
      throw Error('Usage: node tools/links.js [--check | --online]');
    if (option === '--online') process.exitCode = await online();
    else {
      const result = update(project, { check: option === '--check' });
      if (result.length) console.log(result.join('\n'));
      if (option && result.length) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
