#!/bin/bash
# Everything that must pass before merging. A few seconds.
cd "$(dirname "$0")/.." || exit 2
node tools/plan.js check &&
  node tools/look.js --ready &&
  node --test &&
  npm pack --dry-run >/dev/null 2>&1 &&
  echo "check: all good"
