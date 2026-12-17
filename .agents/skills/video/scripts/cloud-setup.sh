#!/usr/bin/env bash
# usage: cloud-setup.sh   (from the payload-plugins checkout of a Linux cloud session)
# Installs ffmpeg, fonts and Chromium, builds apps/cms and starts it on :3333 as the video stand.
set -euo pipefail
ROOT="$(git rev-parse --show-toplevel)"
# DATABASE_URL must come from the environment settings (the Neon video branch), never from a checked-in or generated .env.local.
for name in DATABASE_URL PAYLOAD_SECRET VIDEO_ADMIN_EMAIL VIDEO_ADMIN_PASSWORD; do
  [ -n "${!name:-}" ] || { echo "missing env $name (cloud environment settings)"; exit 1; }
done
SUDO=""; [ "$(id -u)" = 0 ] || SUDO=sudo
export DEBIAN_FRONTEND=noninteractive
$SUDO apt-get update -qq || true
echo "ttf-mscorefonts-installer msttcorefonts/accepted-mscorefonts-eula select true" | $SUDO debconf-set-selections
command -v ffmpeg >/dev/null || $SUDO apt-get install -y -qq ffmpeg
$SUDO apt-get install -y -qq fonts-noto-color-emoji || true
$SUDO apt-get install -y -qq fonts-inter fonts-jetbrains-mono ttf-mscorefonts-installer || echo "warn: some fonts missing, check the stills"

cd "$ROOT"
bun install
CHROME_PATH="$(node -e 'console.log(require("playwright-core").chromium.executablePath())')"
[ -x "$CHROME_PATH" ] || bunx playwright-core install chromium
[ -x "$CHROME_PATH" ] || { echo "no Chromium at $CHROME_PATH"; exit 1; }
command -v ffmpeg >/dev/null || { echo "no ffmpeg"; exit 1; }

export NEXT_PUBLIC_SERVER_URL="${NEXT_PUBLIC_SERVER_URL:-http://localhost:3333}"
bunx turbo run build --filter=cms...
(cd apps/cms && nohup bunx next start --port 3333 > /tmp/stand.log 2>&1 &)
for _ in $(seq 90); do curl -sf -o /dev/null http://localhost:3333/admin/login && break; sleep 2; done
curl -sf -o /dev/null http://localhost:3333/admin/login || { echo "stand did not start, last log lines:"; tail -20 /tmp/stand.log; exit 1; }

cat > /tmp/video-env.sh <<ENV
export CHROME_PATH="$CHROME_PATH"
export VIDEO_STAND="$ROOT"
export VIDEO_KIT="$ROOT/.agents/skills/video"
ENV
echo "stand up on :3333; run: source /tmp/video-env.sh"
