#!/bin/bash
# Lands a finished card's branch on the local main. Run it in the card's worktree. Pushes nothing.
#
#   tools/land.sh [base]      base is main unless named
#
# Exit 0: landed. 2: not ready, and nothing was changed. 3: it clashes with main, and was put back as it was. 4: a check failed after the rebase.
set -uo pipefail
base=${1:-main}
stop() { echo "land: $2" >&2; exit "$1"; }

top=$(git rev-parse --show-toplevel) || exit 2
cd "$top" || exit 2
branch=$(git symbolic-ref --quiet --short HEAD) || stop 2 "this worktree is on no branch"
[ "$branch" != "$base" ] || stop 2 "this is $base itself. Run it in the card's worktree"
git rev-parse --verify --quiet "refs/heads/$base" >/dev/null || stop 2 "there is no branch called $base"
[ -z "$(git status --porcelain)" ] || stop 2 "there are changes that are not committed"
[ "$(git rev-list --count "$base..HEAD")" -gt 0 ] || stop 2 "there is nothing here that $base does not have"

before=$(git rev-parse HEAD)
if ! said=$(git rebase --quiet "$base" 2>&1); then
  clash=$(git diff --name-only --diff-filter=U | tr '\n' ' ')
  git rebase --abort >/dev/null 2>&1
  [ -n "$clash" ] || stop 2 "Git could not move the branch, and it is not a clash. In a sandbox, run this again with leave to write the main folder's .git. Git said: $(echo "$said" | head -3)"
  stop 3 "it clashes with $base in: ${clash}. Nothing was changed"
fi
# Do not take Git's word for it: a blocked rebase has been seen to report success
git merge-base --is-ancestor "$base" HEAD || stop 2 "Git did not move the branch onto $base, and it is not a clash. In a sandbox, run this again with leave to write the main folder's .git"
[ "$(git rev-parse HEAD)" = "$before" ] || echo "land: moved onto the newest $base"

tools/check.sh || stop 4 "a check fails on the newest $base"

# main is usually checked out in the main folder: move that along with it. If it is not checked out anywhere, move the branch alone
home=$(git worktree list --porcelain | awk -v b="branch refs/heads/$base" '/^worktree /{w=substr($0,10)} $0==b{print w}')
if [ -n "$home" ]; then git -C "$home" merge --quiet --ff-only "$branch" || stop 2 "$home has changes in the way. Leave them alone, and tell their owner"
else git fetch --quiet . "$branch:$base" || stop 2 "could not move $base"; fi
git merge-base --is-ancestor "$branch" "$base" || stop 2 "$base did not move"
echo "land: $branch is on $base at $(git rev-parse --short "$base")"
