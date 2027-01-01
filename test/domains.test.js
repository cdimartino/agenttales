import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import * as domains from '../tools/check-domains.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const template = () => read('infra/domains.yml');
const resource = name => template().split('  ' + name + ':\n')[1].split(/\n  \w/)[0];

test('only named records, no account or key, and all three zones survive stack deletion', () => {
  const yaml = template();
  assert.doesNotMatch(yaml, /\*|\\052|\d{12}|AKIA/);
  assert.equal(yaml.match(/Type: AWS::Route53::HostedZone/g).length, 3);
  for (const zone of ['Dev', 'Org', 'Cc']) {
    const block = resource(zone + 'Zone');
    assert.match(block, /DeletionPolicy: RetainExceptOnCreate/);
    assert.match(block, /UpdateReplacePolicy: Retain/);
    assert.match(block, new RegExp('Name: agenttales\\.' + zone.toLowerCase()));
  }
});

test('zones alone cannot publish Pages addresses or start certificate validation', () => {
  const yaml = template();
  assert.match(yaml, /^  PublishSite: !Not \[!Equals \[!Ref Stage, zones\]\]$/m);
  assert.match(resource('Pages'), /^    Condition: PublishSite$/m);
  assert.match(yaml, /^  Redirect: !Equals \[!Ref Stage, redirects\]$/m);
  for (const name of ['RedirectCertificate', 'SendToSite', 'Redirects', 'OrgAliases'])
    assert.match(resource(name), /^    Condition: Redirect$/m, name);
});

test('only .org and its www use the redirect stage and Check needs no .cc servers', () => {
  const redirects = template().split('  RedirectCertificate:')[1].split('Outputs:')[0];
  assert.doesNotMatch(redirects, /agenttales\.cc|CcZone|CcAliases/);
  assert.match(redirects, /Aliases: \[agenttales\.org, www\.agenttales\.org\]/);
  assert.match(resource('Check'), /--dev .* --org /);
  assert.doesNotMatch(resource('Check'), /--cc|CcZone/);
});

test('the three zones publish the mail rules accepted by the checker', () => {
  for (const zone of ['Dev', 'Org', 'Cc']) {
    const f = facts(zone.toLowerCase());
    const records = resource(zone + 'Records');
    const values = [...records.matchAll(/ResourceRecords: \['"?([^"']+)"?'\]/g)].map(match => match[1]);
    const { mx, txt, dmarc } = f.answers[0];
    assert.deepEqual(values, [mx[0], txt[0], dmarc[0]], zone);
  }
});

test('the redirect resources carry the stack name for scoped access', () => {
  for (const name of ['RedirectCertificate', 'SendToSite', 'Redirects']) {
    assert.match(resource(name), /^      Tags:\n        - Key: AgentTalesStack\n          Value: !Ref 'AWS::StackName'$/m, name);
  }
});

test('the deployed function keeps the path and unparsed query on the fixed HTTPS host', () => {
  const code = template().match(/FunctionCode: \|\n((?:        .*\n)+)/)[1];
  const redirect = runInNewContext(code + '\nhandler');
  for (const [uri, query] of [['/a%20b', 'y=%2F&z=1&flag&e='], ['/', undefined], ['//other.example/x', '']]) {
    const response = redirect({ request: { uri, rawQueryString: () => query } });
    assert.equal(response.statusCode, 301);
    assert.equal(response.headers.location.value, 'https://agenttales.dev' + uri + (query ? '?' + query : ''));
    assert.equal(response.headers['cache-control'].value, 'public, max-age=3600');
  }
});

const servers = ['com', 'net', 'org', 'co.uk'].map((t, i) => 'ns-' + i + '.awsdns-01.' + t);
const otherServers = servers.map(name => name.replace('awsdns-01', 'awsdns-02'));
const expected = { github: 'sample', dev: servers, org: servers, cc: servers };
const target = 'https://agenttales.dev/a%20check/x?y=%2F&z=1';
const page = { status: 200, body: '<title>Home | AgentTales</title>' };
const cert = { authorized: true, days: 90 };
const redirect = { status: 301, location: target };
const absent = { a: [], aaaa: [], www: [], www6: [] };

function facts(tld = 'dev') {
  const dev = tld === 'dev';
  const records = {
    mx: ['0 .'], txt: ['v=spf1 -all', 'other'], dmarc: ['v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s'],
    challenge: ['token'], wildcard: false,
    a: dev ? [108,109,110,111].map(n => '185.199.' + n + '.153') : ['192.0.2.1'],
    aaaa: dev ? [0,1,2,3].map(n => '2606:50c0:800' + n + '::153') : ['2001:db8::1'],
    www: dev ? ['sample.github.io'] : ['192.0.2.1'], www6: dev ? [] : ['2001:db8::1'],
  };
  return {
    tld, registry: { servers: servers.map(s => s.toUpperCase() + '.').reverse(), signed: false },
    answers: servers.map(server => ({ server, ns: servers, ...structuredClone(records) })),
    claim: page,
    hosts: [dev ? page : redirect, redirect].map(reply => ({ https: { ...reply, cert }, http: redirect })),
  };
}
function check(f, what, state, index = 0, comparison = expected) {
  const lines = domains.judge([f], comparison).filter(row => row.what === what);
  assert.equal(lines[index]?.state, state, JSON.stringify(lines));
  if (state !== 'right') assert.match(lines[index].say, /step \d+/);
  return lines[index].say;
}

function pausedOrg() {
  const f = facts('org');
  for (const a of f.answers) Object.assign(a, absent, { wwwAlias: [] });
  f.hosts = [{}, {}];
  return f;
}

test('L1 and the stack Check mark .org and .cc later while the .dev site stays live', () => {
  const cc = { tld: 'cc', registry: { servers: ['launch2.spaceship.net', 'launch1.spaceship.net'] } };
  for (const options of [{ github: 'sample' }, expected]) {
    const rows = domains.judge([facts(), pausedOrg(), cc], options);
    const report = domains.report(rows);
    assert.equal(report.code, 0, report.text);
    assert.deepEqual(rows.filter(r => r.state === 'later').map(r => r.name),
      ['agenttales.org', 'www.agenttales.org', 'agenttales.cc']);
    assert.match(report.text, /agenttales[.]org[^]*later.*L3/);
    assert.equal(rows.filter(r => r.what === 'certificate').length, 2);
  }
});

test('paused .org still fails on unsafe DNS, a partial publication or missing evidence', () => {
  for (const options of [{}, expected]) {
    for (const change of [{ ns: 'REFUSED' }, { ns: otherServers }, { mx: [] },
      { txt: ['v=spf1 +all'] }, { dmarc: [] }, { wildcard: true }, { wwwAlias: ['other.test'] },
      { www6: ['2001:db8::1'] }, { a: ['192.0.2.4'] }]) {
      const f = pausedOrg();
      Object.assign(f.answers[2], change);
      assert.equal(domains.report(domains.judge([f], options)).code, 1, JSON.stringify(change));
    }
    for (const key of ['ns', 'mx', 'a', 'aaaa', 'www', 'www6', 'wwwAlias']) {
      const f = pausedOrg();
      f.answers[1][key] = null;
      assert.equal(domains.report(domains.judge([f], options)).code, 2, key);
    }
    const f = pausedOrg();
    f.registry.signed = true;
    check(f, 'name servers', 'wrong', 0, options);
  }
});

test('if .org addresses appear, validate both names and every redirect again', () => {
  const cc = { tld: 'cc', registry: { servers: ['launch2.spaceship.net', 'launch1.spaceship.net'] } };
  const rows = domains.judge([facts(), facts('org'), cc], expected);
  assert.equal(rows.filter(row => row.what === 'certificate').length, 4);
  assert.equal(rows.filter(row => row.what === 'HTTP redirect').length, 2);
  assert.equal(rows.filter(row => row.what === 'HTTPS redirect').length, 3);
  assert.equal(rows.filter(row => row.state === 'later').length, 1);
  const report = domains.report(rows);
  assert.match(report.text, /agenttales[.]cc\s+later.*L2/);
  assert.equal(report.code, 0, report.text);
});

test('deferring .cc cannot conceal a missing, unexpected or unsafe delegation', () => {
  for (const registry of ['missing', { servers: [] }, { servers: ['other.test'] },
    { servers: [servers[0], 'launch2.spaceship.net'] }, { servers }, { servers, signed: true }]) {
    const rows = domains.judge([{ ...facts('cc'), registry }]);
    assert.equal(domains.report(rows).code, 1);
  }
  check({ ...facts('cc'), registry: null }, 'name servers', "couldn't look");
});

test('registry, parking, mismatched or mixed delegations and stale DNSSEC', () => {
  const f = facts();
  for (const registry of ['missing', { signed: true, servers }, { servers: servers.slice(1) },
    { servers: [...servers, 'another.test'] }]) {
    f.registry = registry;
    check(f, 'name servers', 'wrong');
  }
  f.registry = { servers: ['parking.test'] };
  check(f, 'name servers', 'waiting');
  check(f, 'mail', 'right'); // inspect the new servers before switching
  f.registry = null;
  check(f, 'name servers', "couldn't look");
});

test('four agreeing Amazon servers are wrong if the stack assigned another set', () => {
  const f = facts('org');
  check(f, 'name servers', 'wrong', 0, { ...expected, org: otherServers });
});

test('one server giving a different delegation is wrong even when the registry matches', () => {
  const f = facts('org');
  f.answers[3].ns = otherServers;
  check(f, 'name servers', 'wrong');
});

test('one or all refusing the zone is dangerous even without expected servers', () => {
  for (const tld of ['dev', 'org', 'cc']) {
    const f = facts(tld);
    for (const a of f.answers) {
      a.ns = 'REFUSED';
      assert.match(check(f, 'name servers', 'wrong', 0, {}), /step 0/);
    }
    if (tld === 'cc') continue;
    check(f, 'mail', 'waiting');
    check(f, 'no wildcard', 'waiting');
    if (tld === 'dev') check(f, 'ownership', 'waiting');
  }
});

test('without the stack output, explain the limits even for matching records', () => {
  const f = facts();
  assert.match(check(f, 'name servers', 'right', 0, {}), /Check/);
  f.answers.forEach(a => Object.assign(a, { mx: [], txt: [], dmarc: [] }));
  check(f, 'name servers', 'waiting', 0, {});
});

test('every server must have null MX, a single SPF denial, rejecting DMARC and no wildcard', () => {
  const f = facts();
  for (const bad of [{ mx: ['0 .', '10 other.test'] }, { txt: ['v=spf1 +all'] },
    { txt: ['v=spf1 -all','v=spf1 ~all'] }, { dmarc: [] }, { dmarc: ['v=DMARC1; p=none'] }]) {
    const g = structuredClone(f);
    Object.assign(g.answers[3], bad);
    check(g, 'mail', 'wrong');
  }
  f.answers[2].wildcard = true;
  check(f, 'no wildcard', 'wrong');
  f.answers[2].challenge = [];
  check(f, 'ownership', 'wrong');
});

test('Pages has to be claimed before even one address is published', () => {
  const f = facts();
  f.claim = { status: 404, body: "There isn't a GitHub Pages site here." };
  check(f, 'claimed', 'wrong');
  f.answers.forEach(a => Object.assign(a, absent));
  check(f, 'claimed', 'waiting');
  check(f, 'site records', 'waiting');
  check(f, 'certificate', 'waiting');
  check(f, 'page', 'waiting');
  f.claim = { status: 301, location: 'https://agenttales.dev/' };
  check(f, 'claimed', 'right');
  f.claim = { status: 200, body: '<title>Other</title>AgentTales' };
  check(f, 'claimed', 'wrong');
  f.answers[0].a = ['192.0.2.1'];
  check(f, 'site records', 'wrong');
});

test('no missing or additional Pages records or incorrect www target', () => {
  for (const change of [{ aaaa: [] }, { www: ['other.github.io'] }, { a: [...facts().answers[0].a, '192.0.2.1'] }]) {
    const f = facts();
    Object.assign(f.answers[0], change);
    check(f, 'site records', 'wrong');
  }
  for (const ip of [...facts().answers[0].a, ...facts().answers[0].aaaa]) assert.ok(template().includes(ip));
});

test('redirect records need both families on both names', () => {
  const f = facts('org');
  f.answers[0].www6 = [];
  check(f, 'redirect records', 'wrong');
  f.answers[1].a = [];
  check(f, 'redirect records', 'wrong');
});

test('issuing, expiring, mismatched and untrusted certificates and incorrect pages', () => {
  const f = facts();
  const https = f.hosts[0].https;
  https.cert = { authorized: false, github: true, days: 30 };
  check(f, 'certificate', 'waiting');
  check(f, 'page', 'waiting');
  for (const bad of [{ ...cert, days: 14 }, { ...cert, days: -1 }, { ...cert, authorized: false }]) {
    https.cert = bad;
    check(f, 'certificate', 'wrong');
  }
  https.cert = cert;
  https.status = 404;
  check(f, 'page', 'wrong');
  https.status = 200;
  https.body = '<title>Other</title>';
  check(f, 'page', 'wrong');
});

test('an untrusted certificate cannot establish that the page or redirect is right', () => {
  const f = facts();
  for (const host of f.hosts) host.https.cert = { ...cert, authorized: false };
  check(f, 'page', "couldn't look");
  check(f, 'HTTPS redirect', "couldn't look");
});

test('reject temporary, two-hop, off-site and lossy redirects', () => {
  for (const reply of [{ ...redirect, status: 302 }, ...['https://agenttales.org/', 'https://other.test/',
    target.split('?')[0], target.replace('%2F', '%252F')].map(location => ({ status: 301, location }))]) {
    const f = facts('org');
    f.hosts[1] = { http: reply, https: { ...reply, cert } };
    check(f, 'HTTP redirect', 'wrong', 1);
    check(f, 'HTTPS redirect', 'wrong', 1);
  }
});

test('missing evidence from a failed lookup stays unknown', () => {
  const f = facts();
  f.answers[1].ns = null;
  f.claim = null;
  f.hosts[0].https = null;
  for (const what of ['name servers','claimed','certificate','page']) check(f, what, "couldn't look");
  f.answers[1].ns = servers;
  f.answers[1].mx = null;
  check(f, 'mail', "couldn't look");
  check(f, 'name servers', "couldn't look", 0, {});
});

test('only four distinct AWS servers per flag and valid GitHub owners are accepted', () => {
  assert.deepEqual(domains.options(['--org', servers.join(','), '--github', 'Sample']).org, servers);
  for (const args of [['--dev', servers.slice(1).join(',')], ['--cc', [...servers.slice(1), servers[1]].join(',')],
    ['--cc', [...servers.slice(1), 'localhost'].join(',')], ['--github', 'not.a.user'], ['--bad']])
    assert.throws(() => domains.options(args));
});

test('reports use plain text and separate an incomplete run from a wrong answer', () => {
  for (const [state, code] of [['right', 0], ['waiting', 2], ["couldn't look", 2], ['wrong', 1]]) {
    const report = domains.report([{ name: 'example.test', what: 'DNS', state, say: 'try\x1b[2J\nagain\u202e' }]);
    assert.equal(report.code, code);
    assert.doesNotMatch(report.text, /\x1b|\u202e|\nagain/);
    assert.match(report.text, /example\.test/);
  }
});

test('the owner walkthrough is recorded for L1', () => {
  assert.match(read('docs/open.md'), /^\| S5 \| [^|]*domains\.md[^|]*\| [^|]*\bL1\b[^|]*\|$/m);
});

test('the launch guide stops at site and keeps the paused redirect stage out of commands', () => {
  const doc = read('docs/domains.md');
  const stages = template().match(/AllowedValues: \[([^\]]+)\]/)[1].split(', ');
  const commands = doc.replace(/\\\n\s*/g, ' ').match(/^aws cloudformation deploy .+$/gm);
  assert.equal(commands.length, 2);
  for (const command of commands) {
    for (const param of ['Stage', 'GitHubOwner', 'GitHubChallenge']) assert.ok(command.includes(param + '='));
  }
  const used = [...doc.matchAll(/Stage=(\w+)/g)].map(match => match[1]);
  assert.deepEqual(used, stages.filter(stage => stage !== 'redirects'));
  for (const stage of used) assert.ok(stages.includes(stage));
});

test('each reference from the checker has a step in the guide', () => {
  const doc = read('docs/domains.md');
  const pending = facts();
  pending.answers.forEach(a => Object.assign(a, absent));
  const bad = facts();
  bad.claim = null;
  bad.hosts[0].https.status = 404;
  const refused = facts('org');
  refused.answers.forEach(a => { a.ns = 'REFUSED'; });
  const scenarios = [pending, bad, refused, { ...pending, registry: { servers: [] } },
    { ...bad, hosts: [{ https: null }, {}] }];
  const steps = new Set(domains.judge(scenarios, expected).map(r => r.say.match(/step (\d+)/)?.[1]).filter(Boolean));
  assert.deepEqual([...steps].sort(), ['0','1','3','4','6','7','8','9']);
  for (const step of steps) assert.match(doc, new RegExp('^## ' + step + ' ', 'm'));
});

test('delegation and rollback instructions cannot accidentally publish an unclaimed site', () => {
  const doc = read('docs/domains.md');
  const start = doc.split('## 1 ')[0];
  assert.ok(start.includes('DNSSEC') && start.indexOf('DNSSEC') < start.indexOf('Nameservers → Change'));
  assert.match(doc.split('## 4 ')[1].split('## 5 ')[0], /DNSSEC/);
  const undo = doc.split('## Going back')[1];
  assert.match(undo, /ParameterKey=='Stage'/);
  assert.match(undo, /Only from `redirects`.*step 7/);
  assert.match(undo, /Only from `site`.*step 3/);
  assert.ok(undo.includes('copy the GitHub TXT') && undo.indexOf('copy the GitHub TXT') < undo.indexOf('Restore Spaceship'));
});

test('a narrow terminal keeps each explanation together below its label', () => {
  const output = domains.report([{ name: 'example.test', what: 'name servers', state: 'waiting', say: 'Check the registry.' }], 48);
  assert.match(output.text, /name servers\n +Check the registry/);
});

test('resuming after withdrawal still allows cached Pages addresses to expire', () => {
  const rollback = read('docs/domains.md').split('## Going back')[1];
  assert.match(rollback, /Already at `zones`.*site records.*five minutes.*remove.*github\.io/);
});

test('DNSSEC can wait on the old provider but blocks even a partial switch', () => {
  const f = facts();
  f.registry = { signed: true, servers: ['parking.test'] };
  const text = check(f, 'name servers', 'waiting');
  assert.match(text, /DNSSEC.*step 4/);
  assert.doesNotMatch(text, /unsafe/i);
  f.registry.servers.push(servers[0]);
  assert.match(check(f, 'name servers', 'wrong'), /DNSSEC/);
});

test('let cached DS records expire before changing servers', () => {
  const step = read('docs/domains.md').split('## 4 ')[1].split('## 5 ')[0];
  assert.match(step, /turn off DNSSEC[^]*wait[^]*DS[^]*Nameservers → Change/i);
});

test('check the parent DNS answers as well as the registry report before starting the wait', () => {
  const step = read('docs/domains.md').split('## 4 ')[1].split('## 5 ')[0];
  assert.match(step, /DNSSEC → Disable[^]*Check[^]*step 0[^]*ANSWER: 0[^]*30 minutes[^]*1 hour[^]*24 hours[^]*L2/);
});

test('the DNSSEC check obtains both complete parent lists even with an empty local resolver answer', () => {
  const doc = read('docs/domains.md');
  for (const tld of ['dev','org'])
    assert.ok(doc.includes('dig @a.root-servers.net ' + tld + '. NS +norecurse +noall +authority'));
  assert.match(doc, /empty list/i);
});

test('verify ownership independently and check the live preview before claiming the name', () => {
  const steps = read('docs/domains.md').split(/^## \d+ · /m).slice(1);
  assert.doesNotMatch(steps.slice(1, 6).join('\n'), /OWNER\.github\.io|Finish the public site/);
  assert.match(steps[6], /OWNER\.github\.io\/agenttales\/[^]*Custom domain/);
  assert.match(steps[1], /aws sts get-caller-identity[^]*aws route53/);
  assert.ok(steps[5].includes('cloudformation:GetTemplateSummary'));
  assert.ok(steps[5].includes('aws cloudformation get-template-summary --stack-name agenttales-domains'));
});
