#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# merge-pr.sh <pr>, from the worktree of the pull request: wait for its checks, merge only if every one passed, the head
# is the local commit and the version is above that of main; then tag the merge as v<version> with its changelog entry.
set -u
pr=$1; h=$(git rev-parse HEAD); git fetch -q origin main || exit 1
[ "$(gh pr view "$pr" --json headRefOid -q .headRefOid)" = "$h" ] || { echo "stop: HEAD here is not the head of PR $pr"; exit 1; }
ver() { git show "$1:package.json" | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).version'; }
v=$(ver HEAD); old=$(ver origin/main)
[ "$v" != "$old" ] && [ "$(printf '%s\n%s\n' "$old" "$v" | sort -V | tail -1)" = "$v" ] || { echo "stop: version $v is not above $old of main"; exit 1; }
gh pr checks "$pr" --watch --interval 15 >/dev/null 2>&1 || { gh pr checks "$pr" | cut -f1,2; echo "stop: a check did not pass"; exit 1; }
gh pr merge "$pr" --squash --match-head-commit "$h" || exit 1
m=$(gh pr view "$pr" --json mergeCommit -q .mergeCommit.oid); [ -n "$m" ] || { echo "stop: no merge commit"; exit 1; }
git show "$h:CHANGELOG.md" | awk -v v="$v" '/^## /{on = ($2 == v); next} on' | gh release create "v$v" --target "$m" --title "$v" --notes-file - || exit 1
echo "merged $m as v$v"
