#!/usr/bin/env bash
set -euo pipefail

# Luanti dedicated server for Ubuntu VPS.
# The Snap package currently ships Minetest Game and manages its own service.
sudo apt-get update
sudo apt-get install -y snapd
sudo snap install luanti-server --edge

sudo snap set luanti-server port=30000
sudo snap set luanti-server world=world
sudo snap set luanti-server game=minetest

# Open the Luanti game port over UDP if UFW is installed and active.
if command -v ufw >/dev/null 2>&1 && sudo ufw status | grep -q "Status: active"; then
  sudo ufw allow 30000/udp
fi

echo
echo "Luanti Server Paket wurde installiert und konfiguriert."
echo "Prüfe den Dienst mit: sudo snap services luanti-server"
echo "Serveradresse: games.poisonpulse.de"
echo "Port: 30000/UDP"
echo "WICHTIG: Falls dein VPS-Anbieter eine externe Firewall hat, dort UDP 30000 ebenfalls freigeben."
