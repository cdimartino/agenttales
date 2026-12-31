import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import file from '../src/boards/file.js';
import board from '../src/boards/kangentic.js';
import { choicesIn, signOff } from '../src/choices.js';
import { serve } from '../src/server.js';
import { collect } from '../src/shipped.js';
import { Watch } from '../src/watch.js';
import { chrome, ready } from '../tools/look.js';
import { kangentic, room } from './help.js';

const list = 'Choices:\n- Radio (recommended)\n- Infrared';
const options = [{ text: 'Radio', recommended: true }, { text: 'Infrared', recommended: false }];

test('only an explicit final list makes choices, preserving the words', () => {
  for (const words of [list, '**Choices:**\n\n* **Radio** (My Recommendation)\n* `Infrared`\n',
    'Some context\n## Choices\n1. Radio (RECOMMENDED)\n2. Infrared']) assert.deepEqual(choicesIn(words), options);
  assert.deepEqual(choicesIn('Choices:\n- **Radio (recommended)**\n- Infrared'), options);
  assert.equal(choicesIn('choices:\n- A  & B\n- Other')[0].text, 'A  & B');
});

test('separate pairs of code or bold marks stay in the answer', () => {
  const first = '`SQLite` instead of `Postgres`', second = '**Radio**, not **infrared**';
  assert.deepEqual(choicesIn(`Choices:\n- ${first} (recommended)\n- ${second}`),
    [{ text: first, recommended: true }, { text: second, recommended: false }]);
});

test('ambiguous lists and examples in code never make choices', () => {
  for (const words of ['A or B?', '- A\n- B', 'Options:\n- A\n- B', list + '\nLater', 'Choices:\n- A',
    list + '\n- C\n- D\n- E\n- F\n- G', list + '\n- Radio', list + '\n  - C', list + '\n\n- C',
    list + '\n- ' + 'x'.repeat(201), list + '\n- (recommended)', '```md\n' + list, '~~~\n' + list])
    assert.deepEqual(choicesIn(words), [], words);
});

test('board actions get no shortcuts, including on a file board', t => {
  for (const text of ['Approve pull request 4?', 'Approval?', 'Signed off?', 'Sign-off?', 'Sign‑off?', 'Move it to Review?', 'Land?', 'Merge?', 'Move the card to Done?'])
    assert.ok(signOff(text, options), text);
  for (const text of ['Approve and merge', 'Move this', 'Move to Review', 'Ship it']) assert.ok(signOff('How?', [{ text }]));
  assert.equal(signOff('Move the island? The card is here.', options), false);
  const dir = room(t);
  const cards = [{ text: 'Which?', choices: [options[0], 'Infrared'] }, { text: 'Approve?', choices: ['Yes', 'No'], act: 'See the board' },
    { text: 'Which?', choices: ['One', 'x'.repeat(201)] }].map(waiting => ({ state: 'doing', waiting }));
  fs.writeFileSync(path.join(dir, 'agenttales.json'), JSON.stringify({ cards }));
  const [a, b, c] = file.read({ path: dir }).cards;
  assert.deepEqual(a.waiting.choices, options);
  assert.deepEqual(b.waiting.choices, []);
  assert.equal(b.waiting.act, 'See the board');
  assert.deepEqual(c.waiting.choices, []);
});

const ask = (db, words, task = 'a4') => db.prepare('update memory_chunks set text=? where task_id=?').run('Assistant: ' + words, task);
const question = list + '\n\nNeeds owner: Radio or infrared?';

test('read up to the nearest assistant turn in the same document, excluding thoughts', t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  const read = () => board.read({ id: 'p1' }).cards.find(c => c.id === '4').waiting;
  assert.deepEqual(read().choices, []);
  ask(db, list + '\n\nRadio or infrared?');
  assert.deepEqual(read().choices, options);
  db.exec("alter table memory_chunks add column doc_id text; delete from memory_chunks where task_id='a4'");
  const insert = db.prepare("insert into memory_chunks values('a4','conversation','assistant',?,?,?,?)");
  const at = Date.now();
  insert.run('Assistant: I tried both.', at, 1, 'one');
  insert.run(list, at, 2, 'one');
  insert.run('Assistant: Unrelated', at, 3, 'two');
  insert.run('Needs owner: Which one?', at, 4, 'one');
  assert.deepEqual(read().choices, options);
  assert.equal(read().detail, 'I tried both.\n\n' + list + '\n\nNeeds owner: Which one?');
  db.exec("update memory_chunks set text='Assistant (thinking): consider' where seq=1");
  assert.equal(read(), null);
});

test('short board requests and verdict prefixes suppress Yes and No', t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  const lines = ['Needs you: Ship it?', 'Needs you: Move it?', 'Needs you: Put the card in Done?',
    'Needs you: Shall I accept pull request 4?', 'Verdict: Needs approval: Is this fine?',
    'Verdict: Needs sign-off. Happy with pull request 4?'];
  const unsafe = lines.filter(line => {
    ask(db, 'Choices:\n- Yes\n- No\n\n' + line);
    const { waiting } = board.read({ id: 'p1' }).cards.find(c => c.id === '4');
    return !waiting?.act || waiting.choices.length;
  });
  assert.deepEqual(unsafe, []);
  for (const text of ['Ship it', 'Move it', 'Put the card in Done', 'Accept PR 4'])
    assert.ok(signOff('Which one?', [{ text }]), text);
});

test('bare assent or refusal makes the entire list unclear', () => {
  const replies = ['Yes', 'No', 'OK', 'Go ahead', 'Okay.', 'YES!', 'No thanks', 'Sure', 'Proceed', 'Nope'];
  assert.deepEqual(replies.filter(reply => choicesIn(`Choices:\n- Radio\n- ${reply} (recommended)`).length), []);
  assert.deepEqual(choicesIn('Choices:\n- No extra charge\n- Add a fee').map(x => x.text), ['No extra charge', 'Add a fee']);
});

test('a reply followed by punctuation still rules out the list', () => {
  const replies = ['Yes, go ahead', 'Yes, do it', 'Yes, it is good', 'Yes, close the card', 'No: try later', 'OK — go on', 'Go ahead! Please'];
  assert.deepEqual(replies.filter(reply => choicesIn(`Choices:\n- ${reply}\n- Not yet`).length), []);
  assert.equal(choicesIn('Choices:\n- No extra charge\n- Add a fee').length, 2);
});

test('pull request mentions and actions that finish work give directions', t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  const actions = ['Mark it done', 'Archive the card', 'Close the task', 'Finish this card', 'Put it on main',
    'Squash it', 'Rebase onto main', 'Read PR #4', 'Look at pull request 4'];
  const requests = ['Choices:\n- Yes, go ahead\n- Not yet\n\nNeeds you: Is pull request 4 ready?',
    'Choices:\n- Squash it\n- Wait here\n\nNeeds you: Pull request 4 is ready. What next?',
    ...actions.flatMap(action => [list + '\n\nNeeds you: ' + action + '?',
      `Choices:\n- ${action}\n- Explain the problem\n\nNeeds you: What next?`])];
  assert.deepEqual(requests.filter(words => {
    ask(db, words);
    const { waiting } = board.read({ id: 'p1' }).cards.find(c => c.id === '4');
    return !waiting?.act || waiting.choices.length;
  }), []);
});

test('an explicit return or pull request action needs no column list', () => {
  for (const text of ['Send it back to Executing', 'Close the pull request']) {
    assert.ok(signOff('What next?', [{ text }]), text);
    assert.ok(signOff(text + '?', options), text);
  }
});

test('the column alone can require sign-off, even when the question sounds ordinary', t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  const columns = ['Needs approval', 'Needs sign-off', 'Waiting for approval', 'Owner sign-off', 'Owner approval'];
  const unsafe = [];
  for (const column of columns) {
    db.prepare("update swimlanes set name=? where id='r'").run(column);
    for (const items of ['Choices:\n- Yes\n- No', list]) {
      ask(db, items + '\n\nNeeds you: Is this fine?');
      const { waiting } = board.read({ id: 'p1' }).cards.find(c => c.id === '4');
      if (!waiting?.act || waiting.choices.length) unsafe.push(column);
    }
  }
  assert.deepEqual(unsafe, []);
});

test('requests about pull requests, main and board destinations give directions in either word order', t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  db.exec("insert into swimlanes(id,name,position) values('test','QA (2.0)',10)");
  const questions = ['Should pull request 4 be accepted as it is?', 'Happy with pull request 4?',
    'Should it go back to Executing?', 'Can this go in Done?', 'May I fast-forward main?', 'Push it to main?',
    'Can you sign this off?', 'Is PR 4 OK?', 'Pull request 4 good to go?', 'Back to QA (2.0)?'];
  const actions = ['Accept it as it is', 'Send it back to Executing', 'Fast-forward main',
    'Push to main', 'Sign it off', 'Put it in Done', 'Send it to QA (2.0)'];
  const check = words => {
    ask(db, words);
    return board.read({ id: 'p1' }).cards.find(c => c.id === '4').waiting;
  };
  const unsafe = [];
  for (const line of questions) {
    for (const items of ['Choices:\n- Yes\n- No', list]) {
      const waiting = check(items + '\n\nNeeds you: ' + line);
      if (!waiting?.act || waiting.choices.length) unsafe.push(line);
    }
  }
  for (const action of actions) {
    const waiting = check(`Choices:\n- ${action}\n- Explain the problem\n\nNeeds you: What next?`);
    if (!waiting?.act || waiting.choices.length) unsafe.push(action);
  }
  assert.deepEqual(unsafe, []);
  assert.deepEqual(check(list + '\n\nNeeds you: Should we go to Donegal?').choices, options);
});

test('labels inside an assistant report do not hide the final question', t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  const read = () => board.read({ id: 'p1' }).cards.find(c => c.id === '4').waiting;
  ask(db, 'I tried both.\nUser: example\nTool: example\n\n' + question);
  assert.deepEqual(read()?.choices, options);
  db.exec("update memory_chunks set role='mixed' where task_id='a4'");
  assert.equal(read(), null);
});

test('a tool result containing a question and choices is not an assistant request', t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  const read = () => board.read({ id: 'p1' }).cards.find(c => c.id === '4').waiting;
  ask(db, 'Reading a guide.\n\nTool: Read\n\nTool result: Example\n\n' + question);
  assert.equal(read(), null);
  ask(db, 'Reading a guide.\n\nTool result:\n' + question);
  assert.equal(read(), null);
  ask(db, 'Reading a guide.\n\nTool result: Example\n\nAssistant: ' + question);
  assert.deepEqual(read()?.choices, options);
});

test('a User label in a continuation of an assistant report keeps its final question', t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  db.exec("alter table memory_chunks add column doc_id text; update memory_chunks set doc_id='report' where task_id='a4'");
  ask(db, 'Report.');
  db.prepare("insert into memory_chunks values('a4','conversation','assistant',?, ?,2,'report')")
    .run('User: hello\n\n' + question, Date.now());
  const read = () => board.read({ id: 'p1' }).cards.find(c => c.id === '4').waiting;
  assert.deepEqual(read()?.choices, options);
  assert.match(read().detail, /^Report\./);
  db.exec("update memory_chunks set text='Tool result: Examples' where task_id='a4' and seq=1");
  assert.equal(read(), null);
});

test('an example question near the start of a long report does not make a card wait', t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  ask(db, question + '\n\n' + 'More detail. '.repeat(180) + 'Finished.');
  assert.equal(board.read({ id: 'p1' }).cards.find(c => c.id === '4').waiting, null);
});

test('give directions for sign-off, approval, a merged change and a waiting column', t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  const read = () => board.read({ id: 'p1' }).cards.find(c => c.id === '5').waiting;
  ask(db, question, 'a5');
  assert.deepEqual(read().choices, []);
  assert.match(read().act, /Kangentic.*card 5/);
  db.exec("alter table tasks add column pr_state text; update tasks set pr_number=4, pr_url='https://example.test/pull/4', pr_state='draft' where id='a5'");
  assert.match(read().act, /pull request 4.*approve/);
  db.exec("update tasks set pr_state='merged' where id='a5'; update swimlanes set name='Approval' where id='s'");
  assert.match(read().act, /4 is merged/);
  db.exec("update swimlanes set name='Waiting' where id='s'");
  ask(db, 'All checked.', 'a5');
  assert.match(read().act, /move card 5/);
  ask(db, 'Choices:\n- Yes\n- No\n\nNeeds you: Approve this?', 'a5');
  assert.deepEqual(read().choices, []);
  assert.ok(read().act);
});


const allowed = ['create_task', 'resume_task', 'send_session_message'];
async function site(t, prepare = db => ask(db, question), readOnly = false) {
  if (t.name.startsWith('Chrome:')) ready();
  const dir = room(t), calls = [], reply = { status: 'delivered' };
  const fake = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const { method, params } = JSON.parse(raw);
    let result = { serverInfo: { name: 'kangentic' } };
    if (method === 'tools/call') {
      const tool = params.name.replace(/^kangentic_/, ''), args = params.arguments;
      assert.ok(allowed.includes(tool));
      if (tool === 'create_task') assert.equal(args.column, 'Backlog');
      calls.push({ tool, ...args });
      if (reply.status) db.prepare('insert into session_messages_sent values(?,?,?,?)')
        .run(args.taskId, args.message, reply.status, new Date().toISOString());
      if (reply.interrupt && calls.length === 1) return reply.interrupt();
      if (reply.drop) return res.destroy();
      result = { isError: reply.refuse && tool === 'resume_task', content: [{ text: reply.text || 'ok' }] };
    }
    res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result }));
  });
  await new Promise(resolve => fake.listen(0, '127.0.0.1', resolve));
  const { db } = kangentic(dir, { url: 'http://127.0.0.1:' + fake.address().port + '/mcp' });
  const watch = new Watch();
  let server;
  t.after(() => {
    for (const s of [server, fake]) { s?.closeAllConnections(); s?.close(); }
    db.close();
  });
  prepare(db);
  await watch.find();
  const refresh = () => watch.read(watch.state.get('lamp-shop'));
  refresh();
  server = await serve(watch, { port: 0, readOnly });
  const port = server.address().port, base = 'http://127.0.0.1:' + port;
  async function restart(start = serve, listenPort = port) {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    server = await start(watch, { port: listenPort, readOnly });
  }
  const data = async () => (await fetch(base + '/api/projects/lamp-shop', { headers: { Connection: 'close' } })).json();
  const { answers } = await data();
  const choice = { choice: true, question: answers.questions?.[4] };
  async function post(body, key = answers.key) {
    const r = await fetch(base + '/api/answer', { method: 'POST',
      headers: { Connection: 'close', 'Content-Type': 'application/json', Origin: base, 'X-AgentTales-Key': key },
      body: JSON.stringify({ project: 'lamp-shop', card: '4', text: 'Radio', once: 'one', ...body }) });
    return { code: r.status, ...await r.json() };
  }
  return { base, dir, db, calls, choice, reply, post, data, refresh, restart };
}

test('trust all seven recorded statuses even when the connection breaks', async t => {
  const { reply, post } = await site(t);
  reply.drop = true;
  for (const [status, result] of Object.entries({ delivered: 'sent', delivered_from_hold: 'sent', queued: 'sent',
    held: 'held', refused: 'failed', failed: 'failed', cleared: 'failed', none: 'unsure' })) {
    reply.status = status === 'none' ? null : status;
    const record = await post({ once: status });
    assert.equal(record.state, result, status);
    if (status === 'queued') assert.match(record.say, /busy|waiting/);
  }
});

test('a failed or cancelled resume holding the message never sends it again', async t => {
  const { calls, reply, post } = await site(t);
  Object.assign(reply, { refuse: true, status: 'held' });
  assert.equal((await post()).state, 'held');
  assert.equal(calls.length, 1);
  Object.assign(reply, { status: null, text: 'It is still held' });
  assert.equal((await post({ once: 'two' })).state, 'held');
  Object.assign(reply, { refuse: false, text: 'Start was cancelled' });
  assert.equal((await post({ once: 'three' })).state, 'held');
  assert.equal(calls.length, 3);
});

test('one press can be looked up after the card moves but never reused for other words or cards', async t => {
  const { calls, post, choice, db, refresh } = await site(t);
  const sent = await post(choice);
  db.exec("update tasks set swimlane_id='d' where id='a4'");
  refresh();
  assert.equal((await post(choice)).ref, sent.ref);
  for (const change of [{ text: 'Other' }, { card: '5' }, { project: 'unknown' }]) assert.equal((await post(change)).code, 409);
  assert.equal(calls.length, 1);
});

test('only current choices can be sent, once across tabs, with typed follow-ups allowed', async t => {
  const { calls, choice, post, db, data } = await site(t);
  assert.equal((await post({ ...choice, text: 'Other' })).code, 409);
  ask(db, list + '\n\nNeeds you: Which one?');
  assert.equal((await post(choice)).code, 409);
  assert.equal(calls.length, 0);
  choice.question = (await data()).answers.questions[4];
  const both = await Promise.all([post(choice), post({ ...choice, once: 'two', text: 'Infrared' })]);
  assert.deepEqual(both.map(r => r.code).sort(), [200, 409]);
  assert.equal((await post({ ...choice, once: 'three' })).code, 409);
  assert.equal((await post({ text: 'Also', once: 'more' })).state, 'sent');
  assert.equal(calls.length, 2);
  assert.equal((await post({}, 'stale')).again, true);
});

test('settle held, queued and interrupted answers on the next page', async t => {
  const { reply, post, data, db, restart } = await site(t);
  Object.assign(reply, { refuse: true, status: 'held' });
  await post();
  reply.status = 'queued';
  await post({ once: 'two' });
  const file = path.join(process.env.AGENTTALES_HOME, 'answers.json');
  const records = JSON.parse(fs.readFileSync(file));
  records.push({ ...records[0], state: 'sending', ref: 'at-stopped', once: 'three' });
  fs.writeFileSync(file, JSON.stringify(records));
  db.exec("update session_messages_sent set status=case status when 'held' then 'delivered_from_hold' else 'cleared' end; update sessions set prompt='at-stopped' where task_id='a4'");
  await restart();
  const { sent } = (await data()).answers;
  assert.deepEqual(sent.map(a => a.state), ['sent', 'failed', 'sent']);
});

test('the only board calls are answers and backlog feedback', () => {
  const dir = path.join(import.meta.dirname, '../src');
  const src = fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  assert.deepEqual([...src.matchAll(/\bk\.call\('([^']+)'/g)].map(m => m[1]).sort(), allowed);
  assert.match(src, /call\('create_task', \{ project: p.id, column: 'Backlog'/);
  assert.doesNotMatch(src, /kangentic_\w+/);
});

let browser;
after(() => browser?.close());
async function visit(t, base, width = 1280) {
  if (!browser) {
    try { browser = await chrome(); }
    catch (e) { if (e.code === 'NO_CHROME') return t.skip(e.message); throw e; }
  }
  const p = await browser.open(base + '/p/lamp-shop', { width });
  t.after(() => p.close());
  await p.until("document.querySelector('#live')?.textContent.startsWith('Up to date')");
  assert.deepEqual(p.errors, []);
  return p;
}
const button = "document.querySelector('#ask-4 button[name=choice]')";
const box = "document.getElementById('t-4')";
const you = "document.getElementById('you').innerText";
const tick = "document.dispatchEvent(new Event('visibilitychange'))";

test('Chrome: two tabs and a double press send just the chosen words and keep the draft', async t => {
  const { base, calls, db, refresh } = await site(t);
  const p = await visit(t, base);
  if (!p) return;
  const other = await visit(t, base);
  assert.match(await p.eval(button + '?.innerText || ""'), /Radio.*recommends/s);
  await p.eval(box + '.focus()');
  await p.type('Keep this');
  await p.eval(`const choice = ${button}; choice.click(); choice.click()`);
  await p.until(`${you}.includes('You answered “Radio”') && ${you}.includes('reached')`);
  await other.eval(button + '?.click()');
  await other.until(`${you}.includes('answered')`);
  assert.equal(calls.length, 1);
  assert.match(calls[0].message, /^Radio\n\n\(Sent by/);
  assert.equal(await p.eval(box + '.value'), 'Keep this');
  assert.match(await p.eval(you), /words in the box were not sent/);
  db.exec("update tasks set swimlane_id='d' where id='a4'");
  refresh();
  await p.eval(tick);
  await p.until(`${you}.includes('What you sent') && ${you}.includes('reached')`);
});

test('Chrome: a receipt stays visible when the card still waits after its question changes', async t => {
  const { base, db, refresh } = await site(t, db => {
    db.exec("update swimlanes set name='Blocked' where id='r'");
    ask(db, question);
  });
  const p = await visit(t, base);
  if (!p) return;
  await p.eval(button + '.click()');
  await p.until(`${you}.includes('You answered “Radio”')`);
  assert.doesNotMatch(await p.eval(you), /What you sent/);
  for (const message of ['', 'Needs you: Which colour?']) {
    ask(db, message);
    refresh();
    await p.eval("import('/app.js').then(m => m.tick())");
    assert.match(await p.eval("document.getElementById('ask-4').innerText"), message ? /Which colour/ : /Blocked/);
    assert.match(await p.eval(you), /What you sent.*“Radio”.*Your answer reached the agent/s);
    assert.equal(await p.eval("document.querySelector('#ask-4 .receipt') === null"), true);
  }
});

test('Chrome: failed choices return, held and uncertain answers say so', async t => {
  const { base, reply, calls } = await site(t);
  const p = await visit(t, base);
  if (!p) return;
  assert.ok(await p.eval('!!' + button));
  reply.status = 'failed';
  await p.eval(button + '.click()');
  await p.until(`${you}.includes('never reached') && !${button}?.disabled`);
  Object.assign(reply, { refuse: true, status: 'held' });
  await p.eval(button + '.nextElementSibling.click()');
  await p.until(`${you}.includes('keeping your answer') && !${button}`);
  assert.match(calls[1].message, /^Infrared\n/);
  Object.assign(reply, { status: null, drop: true });
  await p.eval(box + '.focus()');
  await p.type('Other');
  await p.eval("document.querySelector('#ask-4 .send button').click()");
  await p.until(`${you}.includes('may not have arrived')`);
  assert.equal(calls.length, 3);
});

test('Chrome: retrying after a lost reply reuses the same press', async t => {
  const { base, calls } = await site(t, () => {});
  const p = await visit(t, base);
  if (!p) return;
  assert.equal(await p.eval('!!' + button), false);
  await p.eval(`window.posts = []; const original = window.fetch;
    window.fetch = async (...args) => {
      const response = await original(...args);
      if (args[0] === '/api/answer' && posts.push(JSON.parse(args[1].body).once) === 1) throw new TypeError('Disconnected');
      return response;
    }; ${box}.focus()`);
  await p.type('Radio');
  const submit = "document.querySelector('#ask-4 .send button').click()";
  await p.eval(submit);
  await p.until(`${you}.includes('Press again') || ${you}.includes('still here')`);
  await p.eval(submit);
  await p.until(`${you}.includes('reached')`);
  const presses = await p.eval('window.posts');
  assert.equal(presses[0], presses[1]);
  assert.equal(calls.length, 1);
});

test('Chrome: hostile choices wrap at 375 and sign-off and approval give directions only', async t => {
  const hostile = '<img src=x onerror="alert(1)">' + 'x'.repeat(150);
  const { base } = await site(t, db => {
    ask(db, question.replace('Radio (', hostile + ' ('));
    ask(db, question, 'a5');
    db.exec("update tasks set pr_number=4, pr_url='https://example.test/pull/4' where id='a5'");
    db.exec("delete from session_activity_intervals");
    ask(db, 'Choices:\n- Yes\n- No\n\nNeeds you: Approve this?', 'a3');
  });
  const p = await visit(t, base, 375);
  if (!p) return;
  assert.equal(await p.eval(button + '?.value'), hostile);
  assert.equal(await p.eval("document.querySelectorAll('#you img, #ask-5 [name=choice], #ask-3 [name=choice]').length"), 0);
  assert.equal(await p.eval("document.querySelector('#ask-5 a.button[target=_blank]')?.href"), 'https://example.test/pull/4');
  assert.equal(await p.eval("document.querySelectorAll('#you .act').length"), 2);
  assert.equal(await p.eval('document.documentElement.scrollWidth'), 375);
  assert.deepEqual(p.errors, []);
});

test('Chrome: a read-only page lists the choices without buttons', async t => {
  const { base } = await site(t, undefined, true);
  const p = await visit(t, base);
  if (!p) return;
  assert.match(await p.eval(you), /recommends/);
  assert.equal(await p.eval("document.querySelectorAll('#you button').length"), 0);
});

async function newer(dir) {
  const root = path.join(dir, 'next');
  for (const part of ['bin', 'src', 'web', 'examples', 'package.json'])
    fs.cpSync(path.join(import.meta.dirname, '..', part), path.join(root, part), { recursive: true });
  fs.appendFileSync(path.join(root, 'web/app.js'), '\nwindow.newVersion = true;\n');
  return (await import(pathToFileURL(path.join(root, 'src/server.js')))).serve;
}

for (const stored of [false, true]) {
  test(`Chrome: stop mid-send with the answer ${stored ? 'on' : 'missing from'} the board`, async t => {
    const { dir, reply, restart, calls } = await site(t);
    // Stop the old process before the stand-in replies, leaving only the on-disk record.
    const child = spawn(process.execPath, [path.join(import.meta.dirname, '../bin/agenttales.js'), '--no-open', '--port', '0']);
    const stopped = once(child, 'exit');
    t.after(async () => { if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL'); await stopped; });
    const [line] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(20000) });
    const port = Number(/localhost:(\d+)/.exec(line)[1]);
    const p = await visit(t, 'http://127.0.0.1:' + port);
    if (!p) return;
    reply.status = stored ? 'delivered' : null;
    reply.interrupt = () => child.kill('SIGKILL');
    const text = 'Keep the lamp. '.repeat(32) + 'End';
    const submit = "document.querySelector('#ask-4 .send button').click()";
    await p.eval(box + '.focus()');
    await p.type(text);
    await p.eval(submit);
    await p.until(`${you}.includes('Press again')`);
    await stopped;
    await restart(await newer(dir), port);
    await p.eval(tick);
    await p.until(`window.newVersion && !!${box} && ${you}.includes('${stored ? 'reached' : 'Look at the card'}')`);
    const receipt = await p.eval(you);
    assert.equal(await p.eval(box + '.value'), text);
    await p.eval(submit);
    await p.until("!localStorage.getItem('at:lamp-shop:4:pending')");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].message.split('\n\n')[0], text);
    assert.equal(await p.eval(box + '.value'), stored ? '' : text);
    assert.equal(await p.eval("JSON.parse(localStorage.getItem('at:lamp-shop:4'))"), stored ? null : text);
    assert.doesNotMatch(receipt, /words in the box were not sent/);
  });
}

test('Chrome: a new build waits for the dialog and typing, then restores the page and sends', async t => {
  const { base, dir, data, restart, calls } = await site(t, db => {
    ask(db, question);
    for (let n = 10; n < 50; n++) db.prepare("insert into tasks(id,display_id,title,swimlane_id,position) values(?,?,?,'d',?)")
      .run('a' + n, n, 'Lamp ' + n, n);
  });
  const [project] = board.find();
  await collect({ ...project, board }, board.read(project).cards);
  const p = await visit(t, base);
  if (!p) return;
  const version = (await data()).version;
  assert.ok(version);
  assert.equal((await (await fetch(base + '/api/projects')).json()).version, version);
  assert.equal(await p.eval("document.querySelector('meta[name=agenttales-version]').content"), version);
  await p.eval(`document.querySelector('[data-only=words]').click();
    document.querySelector('.more').click(); document.querySelector('[data-shipped]').click(); window.originalPage = true`);
  await restart(await newer(dir));
  assert.notEqual((await data()).version, version);
  const check = "import('/app.js').then(m => m.tick()).then(() => !!window.originalPage && !sessionStorage.getItem('at:place'))";
  assert.ok(await p.eval(check));
  assert.equal(await p.eval("document.querySelector('dialog').open"), true);
  await p.eval(`document.querySelector('#close').click(); document.querySelector('#ask-4 details').open = true;
    ${box}.style.height = '172px'; ${box}.focus()`);
  await p.type('Please use radio');
  const y = await p.eval(`${box}.setSelectionRange(3, 8); scrollTo(0, 720); scrollY`);
  assert.ok(await p.eval(check));
  assert.equal(await p.eval("document.activeElement.id"), 't-4');
  await p.until(`window.newVersion && !!${box} && document.activeElement === ${box}`);
  assert.deepEqual(await p.eval(`[${box}.value, ${box}.selectionStart, ${box}.selectionEnd, ${box}.offsetHeight,
    document.querySelector('#ask-4 details').open, document.querySelector('[data-only=words]').ariaPressed,
    document.querySelectorAll('[data-shipped]').length > 12]`), ['Please use radio', 3, 8, 172, true, 'true', true]);
  assert.ok(Math.abs(await p.eval('scrollY') - y) <= 4);
  await p.eval("document.querySelector('#ask-4 .send button').click()");
  await p.until(`${you}.includes('reached')`);
  assert.equal(calls.length, 1);
  assert.match(calls[0].message, /^Please use radio\n/);
});

test('Chrome: a same-build restart refreshes a stale key on the first press without reloading', async t => {
  const { base, restart, calls } = await site(t);
  const p = await visit(t, base);
  if (!p) return;
  await p.eval(`window.requests = []; const orig = fetch; window.fetch = (...args) => {
    if (args[0] === '/api/answer') requests.push(JSON.parse(args[1].body).once);
    return orig(...args);
  }`);
  await restart();
  await p.eval(`import('/page.js').then(m => { m.page.data.answers.key = 'stale'; ${button}.click(); })`);
  await p.until(`${you}.includes('reached') || ${you}.includes('out of date')`);
  const requests = await p.eval('window.requests');
  assert.equal(requests.length, 2);
  assert.equal(requests[0], requests[1]);
  assert.equal(calls.length, 1);
});

test('Chrome: drafts that cannot be saved prevent automatic reload', async t => {
  const { base, dir, restart } = await site(t);
  const p = await visit(t, base);
  if (!p) return;
  await p.eval(`${box}.value = 'Only here'; window.originalPage = true`);
  await restart(await newer(dir));
  await p.eval("import('/app.js').then(m => m.tick())");
  assert.match(await p.eval("document.getElementById('live').textContent"), /updated/);
  assert.equal(await p.eval(box + '.value'), 'Only here');
  await p.eval(`${box}.value = ''; void Object.defineProperty(window, 'sessionStorage', { value: null })`);
  await p.eval("import('/app.js').then(m => m.tick())");
  assert.equal(await p.eval('window.originalPage'), true);
  assert.match(await p.eval("document.getElementById('live').textContent"), /updated/);
});

test('Chrome: never reload twice for the same update', async t => {
  const { base, dir, restart, data } = await site(t);
  const p = await visit(t, base);
  if (!p) return;
  await restart(await newer(dir));
  const { version } = await data();
  await p.eval(`sessionStorage.setItem('at:last-update', '${version}')`);
  await p.eval("import('/app.js').then(m => m.tick())");
  assert.match(await p.eval("document.getElementById('live').textContent"), /updated/);
  assert.equal(await p.eval("sessionStorage.getItem('at:place')"), null);
});

test('Chrome: another tab changing the shared draft cannot freeze questions or an update', async t => {
  const { base, dir, db, refresh, restart, calls } = await site(t);
  const p = await visit(t, base);
  if (!p) return;
  await p.eval(box + '.focus()');
  await p.type('Keep my words');
  // This helper opens isolated Chrome contexts. A second same-origin window shares localStorage.
  await p.eval(`${box}.blur();
    const frame = document.body.appendChild(document.createElement('iframe'));
    const shared = frame.contentWindow.localStorage;
    shared.removeItem('at:lamp-shop:4')`);
  ask(db, 'Needs owner: Which lamp?');
  refresh();
  await p.eval("import('/app.js').then(m => m.tick())");
  assert.match(await p.eval(you), /Which lamp/);
  assert.equal(await p.eval(box + '.value'), 'Keep my words');
  await p.eval("shared.setItem('at:lamp-shop:4', JSON.stringify('Other draft'))");
  await restart(await newer(dir));
  await p.eval(tick);
  await p.until(`window.newVersion && !!${box}`);
  assert.equal(await p.eval(box + '.value'), 'Keep my words');
  await p.eval("document.querySelector('#ask-4 .send button').click()");
  await p.until(`${you}.includes('reached')`);
  assert.equal(calls.length, 1);
  assert.match(calls[0].message, /^Keep my words\n/);
  assert.equal(await p.eval("JSON.parse(localStorage.getItem('at:lamp-shop:4'))"), 'Other draft');
});

test('Chrome: Needs approval gives directions and the server refuses even a forged Yes choice', async t => {
  const { base, calls, post, choice } = await site(t, db => {
    db.exec("update swimlanes set name='Needs approval' where id='r'");
    ask(db, 'Choices:\n- Yes\n- No\n\nNeeds you: Is this fine?');
  });
  const p = await visit(t, base);
  if (!p) return;
  const result = await post({ ...choice, text: 'Yes' });
  assert.deepEqual([result.code, calls.length, await p.eval('!!' + button)], [409, 0, false]);
  assert.match(await p.eval("document.querySelector('#ask-4 .act').innerText"), /card 4/);
  assert.ok(await p.eval('!!' + box));
});

test('file board choices follow the same rules for bare replies, steps and moves', t => {
  const dir = room(t);
  const cards = [['Design', ['OK', 'Start over']], ['Owner approval', ['Radio', 'Infrared']],
    ['Design', ['Go back to First Draft', 'Explain the issue']]].map(([step, choices]) =>
    ({ state: 'doing', step, waiting: { text: 'What next?', choices } }));
  fs.writeFileSync(path.join(dir, 'agenttales.json'), JSON.stringify({ cards, steps: ['Design', 'First Draft'] }));
  const waiting = file.read({ path: dir }).cards.map(c => c.waiting);
  assert.deepEqual(waiting.map(w => w.choices.length), [0, 0, 0]);
  assert.ok(waiting[1].act && waiting[2].act);
});

test('a board can confirm receipt in its own words', async () => {
  const { delivery } = await import('../src/answers.js');
  const receipt = { state: 'sent', say: 'On the task.' };
  assert.equal(delivery(receipt), receipt);
});

test('Chrome: a waiting to-do card keeps the reply for its next agent after a refused start', async t => {
  const { base, reply, calls } = await site(t, db => {
    db.exec(`alter table tasks add column labels text; update tasks set labels='["waiting for Ann"]' where id='a6'`);
  });
  Object.assign(reply, { refuse: true, status: null, text: 'Cannot start here' });
  const p = await visit(t, base);
  if (!p) return;
  assert.ok(await p.eval("!!document.getElementById('t-6')"));
  assert.deepEqual(await p.eval(`[document.getElementById('next').textContent.includes('Wall lamps'),
    document.querySelector('#score').textContent.includes('1 to come')]`), [false, true], 'only the draft is still to come');
  await p.eval("document.getElementById('t-6').focus()");
  await p.type('Use brass');
  await p.eval("document.querySelector('#ask-6 .send button').click()");
  await p.until(`${you}.includes('keeping your answer')`);
  assert.deepEqual(calls.map(c => [c.tool, c.taskId]), [['resume_task', 'a6'], ['send_session_message', 'a6']]);
  assert.equal(calls[0].message, calls[1].message);
});
