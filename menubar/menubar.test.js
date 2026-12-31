import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cli, kangentic, room } from '../test/help.js';
import { Watch } from '../src/watch.js';
import { serve } from '../src/server.js';

test('both sources of menu figures include the same fields', async t => {
  kangentic(room(t)).db.close();
  const watch = new Watch();
  await watch.find();
  for (const s of watch.state.values()) watch.read(s);
  const server = await serve(watch, { port: 0 });
  t.after(() => server.close());
  const page = await (await fetch('http://127.0.0.1:' + server.address().port + '/api/projects')).json();
  const status = JSON.parse(cli(['status', '--json']).out);
  for (const source of [status, page]) {
    assert.deepEqual(source.problems, []);
    const [p] = source.projects;
    for (const key of 'slug name done total doing working waiting you last problem'.split(' ')) {
      assert.ok(key in p, key);
      assert.deepEqual(p[key], status.projects[0][key]);
    }
    assert.equal(p.waiting, 2);
  }
});
