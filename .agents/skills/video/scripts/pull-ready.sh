#!/usr/bin/env bash
# usage: pull-ready.sh <branch> [<repo dir>]
# Copies video-assets/ of a cloud session branch into ~/Movies/payload-plugins-youtube (sources + ready/<slug>).
set -euo pipefail
BRANCH="$1"
REPO="${2:-$HOME/Documents/code/payload-plugins}"
DEST="$HOME/Movies/payload-plugins-youtube"
mkdir -p "$DEST"
git -C "$REPO" fetch -q origin "$BRANCH"
git -C "$REPO" archive FETCH_HEAD video-assets | tar -x -C "$DEST" --strip-components=1
ls "$DEST/ready"
