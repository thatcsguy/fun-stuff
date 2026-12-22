#!/bin/sh
# Builds hanabi/index.html from src/. Never hand-edit index.html.
cd "$(dirname "$0")"
{
  cat src/00_head.html
  echo '<script>'
  cat src/10_rules.js src/20_knowledge.js src/25_levels.js src/30_conventions.js src/40_policy.js src/50_explain.js src/60_review.js src/65_export.js src/80_storage.js src/81_voice.js
  echo 'globalThis.H.SOUND_DATA = {'
  for s in discard play strike end; do echo "  $s: '$(base64 < sounds/$s.mp3 | tr -d '\r\n')',"; done
  echo '};'
  cat src/82_sounds.js src/70_ui.js src/99_main.js
  echo '</script>'
  echo '</body></html>'
} > index.html
echo "built index.html ($(wc -c < index.html) bytes)"
