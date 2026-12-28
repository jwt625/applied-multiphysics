#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# clean-merged.sh [--go]: delete what a merged pull request leaves behind: its branch on GitHub, its worktree and its local
# branch. Without --go it only lists. A branch counts as merged only if its tip is exactly the head of a merged pull
# request, so later commits are never lost. Skipped with the reason: worktrees with changed or untracked files, or with a
# process running in them. Ignored files (node_modules, builds, logs) go with the worktree.
set -u
go=${1:-}; cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")" || exit 1
git fetch -q --prune origin || exit 1
merged=$(gh pr list --state merged --limit 200 --json headRefName,headRefOid -q '.[]|.headRefName+" "+.headRefOid') || exit 1
is_merged() { case $1 in main|release) return 1;; esac; printf '%s\n' "$merged" | grep -qxF "$1 $2"; }
busy=$(lsof -a -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')

git ls-remote origin 'refs/heads/*' | sed 's#refs/heads/##' | while read -r h b; do
  is_merged "$b" "$h" || continue
  echo "GitHub branch $b"
  [ "$go" != --go ] || git push -q --force-with-lease="refs/heads/$b:$h" origin ":refs/heads/$b"
done
git for-each-ref refs/heads --format='%(refname:short) %(objectname) %(worktreepath)' | while read -r b h w; do
  is_merged "$b" "$h" || continue
  if [ -n "$w" ]; then
    [ "$w" != "$PWD" ] || { echo "skip $b: checked out in the main folder"; continue; }
    [ -z "$(git -C "$w" status --porcelain)" ] || { echo "skip $b: files not committed in $(basename "$w")"; continue; }
    ! printf '%s\n' "$busy" | grep -qE "^$w(/|\$)" || { echo "skip $b: a process runs in $(basename "$w")"; continue; }
  fi
  echo "local branch $b${w:+, worktree $(basename "$w")}"
  [ "$go" = --go ] || continue
  [ -z "$w" ] || git worktree remove "$w" || continue
  git branch -q -D "$b"
done
