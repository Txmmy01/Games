#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .git/hooks
cp scripts/post-merge .git/hooks/post-merge
chmod +x .git/hooks/post-merge
git pull --ff-only
npm install --omit=dev
sudo systemctl restart poisonpulse-games
echo "Fertig. Künftige Updates werden mit git pull installiert und neu gestartet."
