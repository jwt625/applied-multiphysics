#!/bin/sh
# Put exactly the listed files, with their content from the audited clean tree, into the git index.
# The working copy is not touched, so other agents' unfinished edits stay out and stay safe. Does not commit.
# Usage, from the repo root: sh .claude/skills/release-site/scripts/stage-list.sh <clean tree> <file list> <sha256 list>
tree=$1; list=$2; sums=$3
[ -d "$tree" ] && [ -f "$list" ] && [ -f "$sums" ] || { echo "usage: $0 <clean tree> <file list> <sha256 list>"; exit 2; }
sums=$(cd "$(dirname "$sums")" && pwd)/$(basename "$sums")
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "HEAD is not origin/main"; exit 1; }
[ -z "$(git diff --cached --name-only)" ] || { echo "the index already holds changes"; exit 1; }
(cd "$tree" && shasum -a 256 -c "$sums" 2>/dev/null | grep -v ': OK$') && { echo "clean tree differs from the audited hashes"; exit 1; }
[ "$(sed -E 's/^[0-9a-f]+ [ *]//' "$sums" | sort)" = "$(sort "$list")" ] || { echo "file list and hash list differ"; exit 1; }
while IFS= read -r f; do
  mode=100644; [ -x "$tree/$f" ] && mode=100755
  blob=$(git hash-object -w --path="$f" "$tree/$f") && git update-index --add --cacheinfo "$mode,$blob,$f" || exit 1
done < "$list"
git diff --cached --name-only | sort > "$list.index"; sort -u "$list" > "$list.sorted"
echo "staged but not listed:"; comm -13 "$list.sorted" "$list.index"
echo "listed but unchanged against HEAD:"; comm -23 "$list.sorted" "$list.index"
rm "$list.index" "$list.sorted"
git diff --cached --stat | tail -1
