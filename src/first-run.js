import fs from 'node:fs';
import path from 'node:path';
import { configFile, loadConfig } from './config.js';
import { boards, short } from './boards/index.js';

export { short };

export function me() {
  const file = path.resolve(process.argv[1] || path.join(import.meta.dirname, '../bin/agenttales.js'));
  const parts = file.split(path.sep);
  const cache = parts.lastIndexOf('_npx');
  if (cache !== -1) {
    try {
      const manifest = parts.slice(0, cache + 2).join(path.sep) + path.sep + 'package.json';
      const source = JSON.parse(fs.readFileSync(manifest, 'utf8')).dependencies?.agenttales;
      if (/^git(?:hub:|[+:])/.test(source)) return 'npx --allow-git=root github:cdimartino/agenttales';
    } catch { /* Older or incomplete caches may lack a manifest. */ }
    return 'npx agenttales';
  }
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!path.isAbsolute(dir)) continue;
    try {
      const exe = path.join(dir, process.platform === 'win32' ? 'agenttales.cmd' : 'agenttales');
      fs.accessSync(exe, fs.constants.X_OK);
      if (fs.statSync(exe).isFile()) return 'agenttales';
    } catch { /* Try the next folder. */ }
  }
  const quoted = process.platform === 'win32' ? file : file.replace(/["$`\\]/g, '\\$&');
  return 'node "' + quoted + '"';
}

const place = file => ({ where: short(file), there: fs.existsSync(file) });
export function looked(config) {
  const command = me();
  const tools = boards.map(b => {
    const start = b.start || (b.detects ? 'Run {add} in a project that uses ' + b.name + '.' : b.name + ' projects appear by themselves.');
    let places = [];
    try { places = (b.look?.(config) || []).map(place); } catch { /* Keep the directions available. */ }
    return { name: b.name, places, start: start.replace('{add}', () => command + ' add') };
  });
  return { tools, folders: config.folders.map(place), command };
}

export function lines({ tools, folders, command }, hasBoards = false) {
  const show = p => '  ' + p.where + (p.there ? ' (found)' : ' (not found)');
  return [hasBoards ? 'No boards are showing.' : 'No boards were found yet.', 'Folders you added' + (folders.length ? '' : ' (none yet)'), ...folders.map(show),
    ...tools.flatMap(b => [b.name, ...b.places.map(show), '  ' + b.start]),
    'Try three made-up projects with ' + command + ' demo'].join('\n');
}

export function settings() {
  try {
    const file = configFile(), info = fs.statSync(file, { throwIfNoEntry: false });
    if (info) {
      if (!info.isFile()) throw Error();
      fs.accessSync(file, fs.constants.R_OK);
    }
    const config = loadConfig();
    if (!Array.isArray(config.folders) || config.folders.some(f => typeof f !== 'string' || !path.isAbsolute(f)) ||
        typeof config.projects !== 'object' || Array.isArray(config.projects)) throw Error();
    return config;
  } catch {
    throw Error('Check ' + short(configFile()) + '. Repair it or move it aside, then run ' + me() + ' doctor.');
  }
}

export function notices(watch) {
  const messages = watch.problems.map(p => p.board + ': ' + p.problem);
  for (const x of watch.left) {
    const where = x.where ? ' (' + x.where + ')' : '';
    messages.push(x.name + where + ': ' + x.reason + ' ' + x.fix + (x.command ? ' ' + me() + ' ' + x.command : ''));
  }
  if (!watch.state.size && watch.looked) messages.push(lines(watch.looked, watch.left.length));
  return messages;
}
