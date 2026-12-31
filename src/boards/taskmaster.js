/** Task Master stores all tags together. Adding words to a task can start a model, so this reader takes no answers. */
import fs from 'node:fs';
import { readText as bounded } from '../read.js';
import path from 'node:path';

const config = dir => path.join(dir, '.taskmaster', 'config.json');
const tasks = dir => path.join(dir, '.taskmaster', 'tasks', 'tasks.json');
const detects = dir => fs.existsSync(config(dir)) || fs.existsSync(tasks(dir));
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const words = x => typeof x === 'string' ? x.trim() : '';
const localId = (task, i) => typeof task.id === 'number' ? String(task.id) : words(task.id) || String(i + 1);

function access(file, read) {
  try { return read(file); }
  catch (cause) {
    if (cause.code === 'ENOENT') return undefined;
    throw Error('Check that you can open the files in its .taskmaster folder', { cause });
  }
}

function json(file) {
  const text = access(file, f => bounded(f, file.endsWith('config.json') ? 1e6 : 20e6));
  if (text === undefined) return;
  let data;
  try { data = JSON.parse(text); }
  catch (cause) {
    const line = /line (\d+)/.exec(cause.message)?.[1];
    throw Error(`Check the JSON in ${path.basename(file)}${line ? ' at line ' + line : ''}`, { cause });
  }
  if (!object(data)) throw Error(`Check ${path.basename(file)}. It needs one JSON object`);
  return data;
}

function tagsIn(all) {
  const tags = Object.entries(all).filter(([, v]) => object(v) && 'tasks' in v)
    .map(([name, v]) => [name, v.tasks]);
  // Task Master uses a bare list as “master” only when there are no tags.
  if (!tags.length && 'tasks' in all) tags.push(['master', all.tasks]);
  if (!tags.length && Object.keys(all).length) throw Error('Check tasks.json. It has no list of tasks');
  for (const [tag, list] of tags) if (!Array.isArray(list))
    throw Error(`Check the tag “${tag.slice(0, 60)}” in tasks.json. Its tasks need to be a list`);
  return tags;
}

const STATUS = {
  '': ['todo'], pending: ['todo'], deferred: ['todo'], done: ['done'], completed: ['done'], cancelled: [],
  'in-progress': ['doing', 'In progress'], review: ['doing', 'Review'], blocked: ['doing', 'Blocked'],
};
function stage(task) {
  const status = words(task.status), key = status.toLowerCase();
  return Object.hasOwn(STATUS, key) ? STATUS[key] : ['doing', status];
}

export default {
  order: 40, id: 'taskmaster', name: 'Task Master', detects,
  find: c => c.folders.filter(detects).map(dir => {
    let name;
    try { name = words(json(config(dir))?.global?.projectName); } catch { /* read explains the damage */ }
    if (!name || /^task ?master$/i.test(name)) name = path.basename(dir);
    return { key: 'taskmaster:' + dir, name, path: dir };
  }),
  stamp: p => [tasks(p.path), config(p.path)].map(file => {
    const s = access(file, fs.statSync);
    return s ? `${s.mtimeMs}-${s.size}-${s.ino}` : 'none';
  }).join('|'),
  read({ path: dir }) {
    const settings = json(config(dir));
    const storage = settings?.storage, type = storage?.type || 'auto';
    if (type === 'api' || (type === 'auto' && storage?.apiEndpoint && storage.apiAccessToken))
      throw Error('Its tasks are kept online. AgentTales reads only tasks on this computer');
    const data = json(tasks(dir));
    // init writes config.json, but tasks.json appears only with the first tasks.
    if (!data && !settings) throw Error('Its .taskmaster folder can’t be found. Check that the project is still there');
    const tags = tagsIn(data || {}), several = tags.filter(([, list]) => list.length).length > 1;
    const cards = [], steps = new Set(['In progress', 'Review']), ids = new Set();
    function add(task, id, group) {
      const [state, step = ''] = stage(task);
      if (!state) return;
      let unique = id;
      for (let n = 2; ids.has(unique); n++) unique = `${id} (${n})`;
      ids.add(unique);
      const blocked = step === 'Blocked';
      if (step && !blocked) steps.add(step);
      const at = state === 'done' ? new Date(task.updatedAt ?? NaN) : NaN;
      cards.push({
        id: unique, title: words(task.title) || unique, state, step, group, working: false, summary: words(task.description),
        finishedAt: isNaN(at) ? undefined : at.toISOString(), links: [], evidence: { files: [] },
        waiting: blocked ? { text: 'This is marked “Blocked”.', links: [], act: 'When it’s settled, change its status in Task Master.' } : null,
      });
    }
    for (const [tag, list] of tags) {
      // The page groups cards by label, so distinguish parents that share a title.
      const parents = new Map();
      for (const task of list) if (task?.subtasks?.length) {
        const title = words(task.title);
        if (title) parents.set(title, (parents.get(title) || 0) + 1);
      }
      for (const [i, task] of list.entries()) {
        if (!object(task)) throw Error(`Check task ${i + 1} under “${tag.slice(0, 60)}” in tasks.json. It needs a title and status`);
        const id = (tag === 'master' ? '' : tag + ':') + localId(task, i);
        const [state] = stage(task), closed = !state || state === 'done';
        // Closing a task can leave pending subtasks behind that Task Master will never offer again.
        const parts = [], subtasks = task.subtasks ?? [];
        if (!Array.isArray(subtasks))
          throw Error(`Check task ${i + 1} in tasks.json. Its subtasks need to be a list`);
        for (const [j, sub] of subtasks.entries()) {
          if (!object(sub)) throw Error(`Check subtask ${j + 1} of task ${i + 1} in tasks.json`);
          const [part] = stage(sub);
          if (part && (!closed || part === 'done')) parts.push([sub, `${id}.${localId(sub, j)}`]);
        }
        const title = words(task.title);
        const parent = parents.get(title) > 1 ? `${title} (${localId(task, i)})` : title || id;
        const group = [several && tag, parts.length && parent].filter(Boolean).join(' · ');
        add(task, id, group);
        for (const [sub, subId] of parts) add(sub, subId, group);
      }
    }
    return { steps: [...steps], cards, ideas: 0 };
  },
};
