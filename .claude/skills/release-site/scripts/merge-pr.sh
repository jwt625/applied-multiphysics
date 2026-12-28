#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# merge-pr.sh <pr>, from the worktree of the pull request: wait for its checks and merge only if every one passed and the
# head is the local commit. The version decides what happens next (owner, 2026-12-27: build and deploy only on a version
# bump, several changes per release):
#   version as on main  -> merged, nothing is built or deployed; its changes wait under "## Unreleased" in CHANGELOG.md
#   version raised      -> a release: tag, GitHub release from the changelog entry, and the branch `release` moves to the
#                          merge commit; Cloudflare Pages builds that branch only
set -u
pr=$1; h=$(git rev-parse HEAD); git fetch -q origin main || exit 1
[ "$(gh pr view "$pr" --json headRefOid -q .headRefOid)" = "$h" ] || { echo "stop: HEAD here is not the head of PR $pr"; exit 1; }
ver() { git show "$1:package.json" | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).version'; }
v=$(ver HEAD); old=$(ver origin/main)
if [ "$v" != "$old" ]; then
  [ "$(printf '%s\n%s\n' "$old" "$v" | sort -V | tail -1)" = "$v" ] || { echo "stop: version $v is below $old of main"; exit 1; }
  git merge-base --is-ancestor origin/main HEAD || { echo "stop: main moved; a release is built from the newest main"; exit 1; }
  git show "HEAD:CHANGELOG.md" | grep -q '^## Unreleased' && { echo "stop: move the Unreleased entries under $v first"; exit 1; }
fi
# the watch only waits; its exit code is 0 also for a cancelled job
gh pr checks "$pr" --watch --interval 15 >/dev/null 2>&1
"$(dirname "$0")/checks-passed.sh" "$pr" "$h" || exit 1
gh pr merge "$pr" --squash --match-head-commit "$h" || exit 1
m=$(gh pr view "$pr" --json mergeCommit -q .mergeCommit.oid); [ -n "$m" ] || { echo "stop: no merge commit"; exit 1; }
# the merged branch goes from GitHub at once; worktree and local branch: clean-merged.sh
b=$(git branch --show-current); [ -z "$b" ] || git push -q --force-with-lease="refs/heads/$b:$h" origin ":refs/heads/$b" || echo "note: branch $b is still on GitHub"
[ "$v" != "$old" ] || { echo "merged $m, not released (version stays $v)"; exit 0; }
git show "$h:CHANGELOG.md" | awk -v v="$v" '/^## /{on = ($2 == v); next} on' | gh release create "v$v" --target "$m" --title "$v" --notes-file - || exit 1
# a plain push: refused when `release` holds something that is not in main
git fetch -q origin main && git push -q origin "$m:refs/heads/release" || { echo "stop: tagged v$v, but the branch release did not move: nothing is deployed"; exit 1; }
echo "merged $m, released as v$v"
