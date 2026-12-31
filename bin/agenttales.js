#!/usr/bin/env node
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 15)) {
  console.error(`AgentTales needs Node 22.15 or later. This is ${process.versions.node}.`);
  process.exit(1);
}
// node:sqlite still prints an "experimental" warning on some versions. It would only confuse here.
const warn = process.emitWarning;
process.emitWarning = (w, ...rest) => (/SQLite/.test(String(w?.message ?? w)) ? undefined : warn.call(process, w, ...rest));
const { main } = await import('../src/cli.js');
process.exitCode = await main(process.argv.slice(2));
