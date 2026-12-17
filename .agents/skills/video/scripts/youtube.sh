#!/usr/bin/env bash
# usage: youtube.sh <dir with config.mjs, steps.js, spec.mjs> <slug> [--skip-record]
set -euo pipefail
DIR="$(cd "$1" && pwd)"
SLUG="$2"
KIT="$(cd "$(dirname "$0")" && pwd)"
export VIDEO_KIT="${VIDEO_KIT:-$(dirname "$KIT")}"
cd "$DIR"
if [[ "${3:-}" != "--skip-record" ]]; then
  LOCK="${TMPDIR:-/tmp}/video-record.lock"
  until mkdir "$LOCK" 2>/dev/null; do sleep 3; done
  trap 'rmdir "$LOCK" 2>/dev/null || true' EXIT
  node --no-warnings "$KIT/record.mjs" config.mjs "$DIR/take" 2>/dev/null | tail -1 > record.json || true
  trap - EXIT
  rmdir "$LOCK" 2>/dev/null || true
  node -e 'const r=require("./record.json"); console.log(r.log.join("\n")); if (r.log.some(l=>!l.endsWith(": ok"))) process.exit(1)'
fi
node --no-warnings "$KIT/compose.mjs" spec.mjs take landscape "$DIR/out/$SLUG.mp4" > landscape.log 2>&1 &
LAND=$!
node --no-warnings "$KIT/compose.mjs" spec.mjs take short "$DIR/out/$SLUG-short.mp4" > short.log 2>&1
wait $LAND
cd out
ffmpeg -v error -y -i "$SLUG.mp4" -vf "fps=1/3.2,scale=640:-1,tile=4x6" -frames:v 1 sheet-landscape.jpg
ffmpeg -v error -y -i "$SLUG-short.mp4" -vf "fps=1/2.5,scale=270:-1,tile=8x2" -frames:v 1 sheet-short.jpg
cd "$DIR"
if grep -q "thumbnail:" spec.mjs; then node --no-warnings "$KIT/thumbnail.mjs" spec.mjs take "$DIR/out/$SLUG-thumbnail.png" > /dev/null; fi
cd out
for f in "$SLUG.mp4" "$SLUG-short.mp4"; do
  printf '%s ' "$f"
  ffprobe -v error -show_entries stream=width,height -show_entries format=duration -of csv=p=0 "$f" | tr '\n' ' '
  echo
done
if [ -f "$DIR/out/$SLUG-meta.md" ]; then node "$KIT/package.mjs" "$DIR" "$SLUG"; fi
