/** Public checks for docs/domains.md. Nothing here uses provider credentials. */
import { Resolver } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIPv4 } from 'node:net';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { links } from './links.js';

const owner = links().github.split('/')[3];
const site = new URL(links().site).hostname;
const path = '/a%20check/x?y=%2F&z=1';
const pages4 = [108, 109, 110, 111].map(n => '185.199.' + n + '.153');
const pages6 = [0, 1, 2, 3].map(n => '2606:50c0:800' + n + '::153');
const normalize = s => s.toLowerCase().replace(/\.$/, '');
const amazon = s => /^ns-\d+\.awsdns-\d+\.(com|net|org|co\.uk)$/.test(normalize(s));
const same = (a, b) => a.length === b.length && new Set(a).size === a.length && b.every(s => a.includes(s));
const ourPage = reply => reply.status === 200 && /<title\b[^>]*>[^<]*AgentTales[^<]*<\/title>/i.test(reply.body);
const unknown = "couldn't look";

function mail(a) {
  return same(a.mx, ['0 .']) && same(a.txt.filter(t => /^v=spf1\b/i.test(t)), ['v=spf1 -all']) &&
    same(a.dmarc, ['v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s']);
}

// null means a failed observation. An empty DNS answer is a successful observation.
export function judge(facts, expected = {}) {
  const rows = [];
  for (const { tld, registry, answers, claim, hosts } of facts) {
    const name = 'agenttales.' + tld, dev = name === site;
    const add = (what, state, say, step, host = name) => rows.push({
      name: host, what, state, say: say + (state === 'right' || state === 'later' ? '' : ' See step ' + step + '.'),
    });
    const wanted = expected[tld];
    const listed = registry?.servers?.map(normalize) ?? [];
    // L1 leaves .cc at the registrar. Fail closed on an unexpected
    // delegation, including even one Route 53 server left behind.
    if (tld === 'cc') {
      if (!registry) add('name servers', unknown, 'Registry unavailable. Retry.', 0);
      else if (same(listed, ['launch1.spaceship.net', 'launch2.spaceship.net']))
        add('name servers', 'later', 'At Spaceship until L2.');
      else add('name servers', 'wrong', 'Expected the two Spaceship servers until L2.', 0);
      continue;
    }
    const aws = listed.filter(amazon);
    const active = answers.filter(a => Array.isArray(a.ns) && a.ns.length);
    const refused = answers.filter(a => a.ns === 'REFUSED');
    const failed = answers.some(a => a.ns == null);
    const missing = fields => failed || active.some(a => fields.some(field => a[field] == null));
    const mailUnknown = missing(['mx', 'txt', 'dmarc']);
    const mailOK = active.length && !mailUnknown && active.every(mail);
    const ns = (state, say, step = 4) => add('name servers', state, say, step);
    if (!registry) ns(unknown, 'Registry unavailable. Retry.', 0);
    else if (registry === 'missing') ns('wrong', 'The registry has no such domain.', 0);
    else if (registry.signed && !aws.length) ns('waiting', 'No Route 53 delegation yet. DNSSEC is on. Turn it off before switching.');
    else if (registry.signed) ns('wrong', 'DNSSEC is on at the registry. These zones are unsigned.', 0);
    else if (!aws.length) ns('waiting', 'No Route 53 delegation yet.');
    else if (aws.length !== 4 || listed.length !== 4 || (wanted && !same(listed, wanted)))
      ns('wrong', 'The registry needs exactly the four servers for this zone.');
    else if (refused.length) ns('wrong', refused.length + ' of 4 refuse this zone. Unsafe delegation!', 0);
    else if (failed || answers.length !== 4) ns(unknown, 'A server did not answer. Retry.');
    else if (active.length !== 4 || active.some(a => !same(a.ns.map(normalize), listed)))
      ns('wrong', 'Servers disagree about who serves this zone.');
    else if (wanted) ns('right', 'All four match the stack and answer.');
    else if (mailUnknown) ns(unknown, 'Could not confirm the mail records.');
    else if (!mailOK) ns('waiting', 'Servers answer without our mail records. Use the stack Check command.', 3);
    else ns('right', 'All answer. To confirm whose zone this is, run the stack Check command.');

    function record(what, fields, ok, good, bad, pending = false, step = 3) {
      if (missing(fields) || (!registry && !wanted)) add(what, unknown, 'Lookup failed. Retry.', step);
      else if (!active.length || pending) add(what, 'waiting', 'Not published yet.', step);
      else if (ok) add(what, 'right', good);
      else add(what, 'wrong', bad, step);
    }
    record('mail', ['mx', 'txt', 'dmarc'], mailOK, 'Null MX, SPF and DMARC match.', 'Check MX, SPF and DMARC.');
    record('no wildcard', ['wildcard'], active.every(a => !a.wildcard),
      'A made-up name has no records.', 'Remove the wildcard.');
    const fields = dev ? ['a', 'aaaa', 'www'] : ['a', 'aaaa', 'www', 'www6'];
    const published = active.some(a => fields.some(field => a[field]?.length));
    const records = dev ? 'site records' : 'redirect records';
    const step = dev ? 7 : 9;
    // L3 pauses only the web addresses. Keep auditing the delegated zone above.
    // A CNAME can look like an empty A/AAAA answer on an authoritative server.
    if (tld === 'org' && !published && active.length === 4 && !missing(fields)) {
      if (active.some(a => a.wwwAlias?.length)) {
        add(records, 'wrong', 'Unexpected www alias during the pause.', step);
      } else if (active.some(a => a.wwwAlias === null)) {
        add(records, unknown, 'Could not check the www alias. Retry.', step);
      } else {
        for (const host of [name, 'www.' + name])
          rows.push({ name: host, what: 'redirect', state: 'later', say: 'Paused until L3.' });
      }
      continue;
    }
    if (dev) {
      record('ownership', ['challenge'], active.every(a => a.challenge?.some(Boolean)),
        'Challenge present. Confirm Verified on GitHub.', 'Restore the GitHub challenge.', !published && active.every(a => !a.challenge?.length));
      if (!claim) add('claimed', unknown, 'Pages did not answer. Retry.', 6);
      else if (ourPage(claim) || ([301, 302, 307, 308].includes(claim.status) && claim.location === 'https://' + site + '/'))
        add('claimed', 'right', 'Pages recognizes the name. Confirm it in repository settings.');
      else if (claim.status === 404 && /There isn(?:'|&#39;)t a GitHub Pages site here/i.test(claim.body)) {
        if (published) add('claimed', 'wrong', 'Unclaimed with live DNS! Withdraw site records.', 6);
        else if (missing(fields) || (!registry && !wanted)) add('claimed', unknown, 'Unclaimed. DNS check failed.', 6);
        else add('claimed', 'waiting', 'Pages has no site here yet.', 6);
      } else add('claimed', 'wrong', 'Pages did not return AgentTales. Stop before publishing.', 6);
    }
    const github = normalize(expected.github ?? owner) + '.github.io';
    const correct = dev
      ? active.every(a => a.a && a.aaaa && a.www && same(a.a, pages4) && same(a.aaaa, pages6) && same(a.www, [github]))
      : active.every(a => fields.every(field => a[field]?.length));
    record(records, fields, correct, dev ? 'Pages addresses and www match.' : 'Both names have IPv4 and IPv6.',
      dev ? 'Check all eight addresses and www to ' + github + '.' : 'Check both address types on both names.', !published, step);

    for (const [index, host] of [name, 'www.' + name].entries()) {
      const { https, http } = hosts[index];
      const line = (what, state, say, fix = dev ? 8 : 9) => add(what, state, say, fix, host);
      const certificate = https?.cert;
      const pending = !published || (dev && certificate?.github && !certificate.authorized && certificate.days > 0);
      const unavailable = !published && (missing(fields) || (!registry && !wanted));
      if (unavailable || (published && !certificate)) line('certificate', unknown, 'Retry the HTTPS check.');
      else if (pending) line('certificate', 'waiting', published ? 'Pages still serves its own certificate.' : 'No records yet.', published ? 8 : step);
      else if (!certificate.authorized || !(certificate.days > 14)) line('certificate', 'wrong', 'Untrusted, wrong name or under 15 days left.');
      else line('certificate', 'right', 'Trusted for this name, ' + Math.floor(certificate.days) + ' days left.');

      for (const protocol of dev ? ['HTTPS'] : ['HTTPS', 'HTTP']) {
        const secure = protocol === 'HTTPS', reply = secure ? https : http;
        const page = host === site, what = page ? 'page' : protocol + ' redirect';
        if (unavailable) line(what, unknown, 'Retry the DNS check.', step);
        else if (!published || (secure && pending)) line(what, 'waiting', 'Needs records and a certificate.', published ? 8 : step);
        else if (!reply || (secure && !certificate?.authorized)) line(what, unknown, 'No trusted response. Check the connection.');
        else if (page) {
          if (ourPage(reply)) line(what, 'right', 'AgentTales opens over HTTPS.');
          else line(what, 'wrong', 'Expected 200 and AgentTales in the title.', 1);
        } else if (reply.status === 301 && reply.location === 'https://' + site + path)
          line(what, 'right', 'One permanent hop keeps the path and query.');
        else line(what, 'wrong', 'Expected a single 301 to ' + site + ' with the exact path and query.', step);
      }
    }
  }
  return rows;
}

const registries = {
  dev: 'https://pubapi.registry.google/rdap',
  org: 'https://rdap.publicinterestregistry.org/rdap',
  cc: 'https://tld-rdap.verisign.com/cc/v1',
};
const timeout = 8000;
const limit = 65536;

async function registration(tld, name) {
  try {
    const response = await fetch(registries[tld] + '/domain/' + name, {
      redirect: 'error', signal: AbortSignal.timeout(timeout),
    });
    if (response.status === 404) return 'missing';
    if (!response.ok) return null;
    const data = await response.json();
    if (normalize(data.ldhName) !== name || !Array.isArray(data.nameservers)) return null;
    return { servers: data.nameservers.map(ns => normalize(ns.ldhName)), signed: data.secureDNS?.delegationSigned };
  } catch { return null; }
}

// Contact public addresses directly. Never follow a DNS answer to a private service.
const reserved = new BlockList();
for (const [ip, bits] of [['0.0.0.0',8], ['10.0.0.0',8], ['100.64.0.0',10], ['127.0.0.0',8],
  ['169.254.0.0',16], ['172.16.0.0',12], ['192.168.0.0',16], ['192.0.0.0',24],
  ['198.18.0.0',15], ['224.0.0.0',3]]) reserved.addSubnet(ip, bits);
const external = ip => isIPv4(ip) && !reserved.check(ip);
const resolver = () => new Resolver({ timeout, tries: 1 });

async function inspect(server, name, github) {
  const answer = { server };
  let address;
  // Concurrent questions on a shared DNS socket can lose all but the first reply.
  function direct() {
    const dns = resolver();
    dns.setServers([address]);
    return dns;
  }
  try {
    [address] = await resolver().resolve4(server);
    if (!external(address)) return answer;
    answer.ns = await direct().resolveNs(name);
  } catch (error) {
    if (address && error.code === 'EREFUSED') answer.ns = 'REFUSED';
    return answer;
  }
  async function query(type, prefix = '') {
    try { return await direct().resolve(prefix + name, type); }
    catch (error) {
      if (['ENODATA', 'ENOTFOUND'].includes(error.code)) return [];
      return null;
    }
  }
  const txt = async prefix => (await query('TXT', prefix))?.map(chunks => chunks.join(''));
  const dev = name === site;
  const www = 'www.';
  const records = {
    mx: query('MX').then(list => list?.map(r => r.priority + ' ' + (r.exchange || '.'))),
    txt: txt(''), dmarc: txt('_dmarc.'),
    a: query('A'), aaaa: query('AAAA'),
    // NXDOMAIN means the name doesn't exist. NOERROR without A can still be a wildcard.
    wildcard: direct().resolve4('s5-probe-no-such-name.' + name).then(() => true,
      e => e.code === 'ENOTFOUND' ? false : e.code === 'ENODATA' ? true : null),
    ...dev ? {
      challenge: txt('_github-pages-challenge-' + github + '.'),
      www: query('CNAME', www).then(list => list?.map(normalize)),
    } : { www: query('A', www), www6: query('AAAA', www), wwwAlias: query('CNAME', www) },
  };
  await Promise.all(Object.entries(records).map(async ([key, promise]) => { answer[key] = await promise; }));
  return answer;
}

// Observe even a default or expired certificate, but never trust a page behind it.
// No redirects, credentials, cookies or reuse of another hostname's TLS connection.
function request(host, ip, secure, url) {
  if (!external(ip)) return null;
  return new Promise(resolve => {
    const req = (secure ? https : http).request({
      host: ip, headers: { Host: host }, path: url, agent: false,
      signal: AbortSignal.timeout(timeout),
      ...(secure && { servername: host, rejectUnauthorized: false }),
    }, response => {
      const { socket, statusCode: status, headers } = response;
      const result = { status, location: headers.location };
      if (secure) {
        const peer = socket.getPeerCertificate();
        result.cert = {
          authorized: socket.authorized,
          days: (Date.parse(peer?.valid_to) - Date.now()) / 86400000,
          github: socket.authorizationError === 'ERR_TLS_CERT_ALTNAME_INVALID' && peer?.subject?.CN === '*.github.io',
        };
      }
      const chunks = [];
      let size = 0;
      function finish() { resolve({ ...result, body: Buffer.concat(chunks).toString() }); }
      response.on('end', finish).on('error', () => resolve(null)).on('data', chunk => {
        chunks.push(chunk.subarray(0, limit - size));
        size += chunk.length;
        if (size >= limit) { finish(); response.destroy(); }
      });
    });
    req.on('error', () => resolve(null));
    req.end();
  });
}

export async function look(expected = {}) {
  const github = normalize(expected.github ?? owner);
  const claim = request(site, pages4[0], false, '/');
  return Promise.all(Object.keys(registries).map(async tld => {
    const name = 'agenttales.' + tld, dev = name === site;
    const registry = await registration(tld, name);
    if (tld === 'cc') return { tld, registry };
    const servers = expected[tld] ?? registry?.servers?.filter(amazon).slice(0, 4) ?? [];
    const answers = await Promise.all(servers.map(server => inspect(server, name, github)));
    const hosts = await Promise.all([name, 'www.' + name].map(async (host, i) => {
      const address = answers.find(a => a[i ? 'www' : 'a']?.length)?.[i ? 'www' : 'a'][0];
      const ip = dev && i && address === github + '.github.io' ? pages4[0] : address;
      const [tls, plain] = await Promise.all([
        request(host, ip, true, host === site ? '/' : path), dev ? null : request(host, ip, false, path),
      ]);
      return { https: tls, http: plain };
    }));
    return { tld, registry, answers, hosts, claim: dev ? await claim : undefined };
  }));
}

export function options(args) {
  const keys = ['dev', 'org'];
  const { values } = parseArgs({ args, options: Object.fromEntries([...keys, 'github'].map(k => [k, { type: 'string' }])) });
  if (values.github != null && !/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(values.github))
    throw Error('Invalid owner');
  for (const key of keys) {
    if (values[key] == null) continue;
    const list = values[key].split(',').map(normalize);
    if (list.length !== 4 || new Set(list).size !== 4 || !list.every(amazon)) throw Error('Invalid name servers');
    values[key] = list;
  }
  return values;
}

export function report(rows, width = process.stdout.columns ?? Infinity) {
  const lines = [];
  let last, code = 0;
  const plain = s => s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '');
  for (const { name, what, state, say } of rows) {
    if (name !== last) lines.push('\n' + plain(name));
    last = name;
    const label = '  ' + state.padEnd(14) + what;
    const detail = plain(say);
    lines.push(width < 35 + detail.length ? label + '\n    ' + detail : label.padEnd(35) + detail);
    if (state === 'wrong') code = 1;
    else if (state !== 'right' && state !== 'later' && !code) code = 2;
  }
  return { code, text: lines.join('\n') + '\n\nSteps in docs/domains.md' };
}

async function main() {
  let expected;
  try { expected = options(process.argv.slice(2)); }
  catch {
    console.error('Use node tools/check-domains.js [--github OWNER] [--dev a,b,c,d] [--org a,b,c,d] with the four Route 53 servers for each zone.');
    process.exitCode = 2;
    return;
  }
  const result = report(judge(await look(expected), expected));
  console.log(result.text);
  process.exitCode = result.code;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
