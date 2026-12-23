#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
git pull --ff-only
npm install --omit=dev
sudo systemctl restart poisonpulse-games
