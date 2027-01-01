// Run only in the archive produced by docs/launch.md, before staging anything.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const cards = path.join(root, 'cards');
const entries = fs.readdirSync(cards, { withFileTypes: true });
if (fs.existsSync(path.join(root, 'kangentic.json')) || entries.some(e => e.name.startsWith('C6-')))
  throw Error('Use a fresh archive without the board or C6. Leave the source checkout alone.');

for (const entry of entries) {
  if (!entry.name.endsWith('.md')) continue;
  if (!entry.isFile()) throw Error('Expected a regular card file');
  const file = path.join(cards, entry.name);
  const text = fs.readFileSync(file, 'utf8');
  const start = text.search(/^## Owner approvals\s*$/m);
  if (start >= 0) fs.writeFileSync(file, text.slice(0, start).trimEnd() + '\n');
}

// Keep the plan dependency and its public result independent of the private notes.
fs.writeFileSync(path.join(cards, 'C6-checks-on-the-homelab.md'), `---
id: C6
title: Checks on the homelab
release: 0.3
size: M
needs: G2
owns: CONTRIBUTING.md, docs/open.md, cards/C6-checks-on-the-homelab.md
state: done
---
# C6 · Checks on the homelab

## Build

Check reviewed changes to the public main branch automatically on the owner’s machines. Never add a homelab runner or a self-hosted job to this repository.

## Done when

Checks run on Linux and macOS.

## Notes

Both systems passed the tests on the same public commit. The macOS scrolling check also met its performance target.
`, { flag: 'wx' });
