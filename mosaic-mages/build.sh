#!/usr/bin/env bash
# Builds mosaic-mages/index.html from src/ (one self-contained file), syntax-checks the script,
# and stamps a content hash into sw.js so the offline cache refreshes. Never hand-edit index.html.
set -euo pipefail
cd "$(dirname "$0")"
OUT=index.html
JS=(10_sim.js 20_solver.js 80_levels.js 50_render.js 60_audio.js 70_ui.js 99_tail.js)
{
  cat src/00_head.html
  for f in "${JS[@]}"; do
    printf '\n/* ==== %s ==== */\n' "$f"
    cat "src/$f"
  done
  printf '\n</script>\n</body>\n</html>\n'
} > "$OUT"
TMP=$(mktemp -d)
for f in "${JS[@]}"; do cat "src/$f"; echo; done > "$TMP/check.js"
node --check "$TMP/check.js"
rm -rf "$TMP"
if grep -q '</script' src/*.js; then echo "error: a source file contains </script" >&2; exit 1; fi
HASH=$( (sha1sum "$OUT" 2>/dev/null || shasum "$OUT") | cut -c1-10)
sed -i.bak -E "s/^var V = 'mm-[^']*';/var V = 'mm-$HASH';/" sw.js && rm -f sw.js.bak
echo "built $OUT ($(wc -c < "$OUT") bytes), sw cache mm-$HASH"
