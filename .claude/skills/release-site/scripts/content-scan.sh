#!/bin/sh
# Search the files of a release for things that must not be published. Prints file:line, or a count for private names.
# Usage: sh .claude/skills/release-site/scripts/content-scan.sh <clean tree> <file list> [<repo with the private folders>]
tree=$1; list=$2; repo=${3:-.}
[ -d "$tree" ] && [ -f "$list" ] || { echo "usage: $0 <clean tree> <file list> [<repo>]"; exit 2; }
bad=0
text=$(mktemp) || exit 2
while IFS= read -r f; do
  [ -f "$tree/$f" ] || { echo "MISSING $f"; bad=1; continue; }
  case $f in *.webp|*.png|*.woff2|*.ico) ;; *) printf '%s\n' "$tree/$f" >> "$text" ;; esac
  case $f in *.pdf|*.key|*.env|eval-private/*|materials-private/*|references/*/*.txt|logs/*|outputs/*) echo "FORBIDDEN PATH $f"; bad=1 ;; esac
done < "$list"
look() { # name, pattern
  hits=$(tr '\n' '\0' < "$text" | xargs -0 grep -HnIE -- "$2" 2>/dev/null | sed "s#^$tree/##" | cut -c1-200)
  [ -n "$hits" ] && { echo "== $1"; printf '%s\n' "$hits" | head -20; bad=1; }
}
look "local path" "/Users/|/home/[a-z]|/private/tmp|/Volumes/|scratchpad"
look "user name of this machine" "$(whoami)"
look "secret or address" "(^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|BEGIN [A-Z ]*PRIVATE KEY|[A-Za-z0-9._%+-]+@(gmail|outlook|icloud)\."
# pictures drawn as emoji, also a plain sign with the emoji selector; ticks, arrows and other text signs are not meant
command -v perl > /dev/null || { echo "perl is needed to look for emoji"; exit 2; }
hits=$(tr '\n' '\0' < "$text" | xargs -0 perl -CSD -ne 'print "$ARGV:$.:$_" if /\p{Emoji_Presentation}|[\x{1F000}-\x{1FAFF}\x{FE0F}\x{2705}\x{2714}\x{274C}]/; close ARGV if eof' 2>/dev/null | sed "s#^$tree/##" | cut -c1-200)
[ -n "$hits" ] && { echo "== emoji"; printf '%s\n' "$hits" | head -20; bad=1; }
# names of private records: counted, never printed
if [ -d "$repo/eval-private" ]; then
  ids=$(mktemp)
  find "$repo/eval-private" -type f \( -name '*.yaml' -o -name '*.json' \) | sed 's#.*/##; s#\.[a-z.]*$##' | grep -E '^[a-z]+[0-9]{4}[a-z]?-' | sort -u > "$ids"
  if [ -s "$ids" ]; then
    n=$(tr '\n' '\0' < "$text" | xargs -0 grep -lIFf "$ids" 2>/dev/null | sed "s#^$tree/##")
    [ -n "$n" ] && { echo "== name of a private record in (check whether a public record has the same name)"; echo "$n"; bad=1; }
  fi
  rm "$ids"
fi
rm "$text"
[ $bad = 0 ] && echo "content scan: clean, $(wc -l < "$list" | tr -d ' ') files"
exit $bad
