#!/usr/bin/env bash
set -euo pipefail

# Stable Luanti dedicated server on Ubuntu 24.04.
# Ubuntu's archive version is old, so use the stable PPA recommended by Luanti.
sudo apt-get update
sudo apt-get install -y software-properties-common
sudo add-apt-repository -y ppa:minetestdevs/stable
sudo apt-get update
sudo apt-get install -y minetest-server

CONF=/etc/minetest/minetest.conf
sudo install -d -o minetest -g minetest /var/lib/minetest/.minetest/worlds
sudo touch "$CONF"
sudo cp "$CONF" "${CONF}.backup.$(date +%Y%m%d%H%M%S)"

# Replace only the settings managed by this installer; keep all other settings.
for key in port server_name server_description server_address server_url server_announce motd creative_mode enable_damage; do
  sudo sed -i "/^[[:space:]]*${key}[[:space:]]*=/d" "$CONF"
done
sudo tee -a "$CONF" >/dev/null <<'EOF'
port = 30000
server_name = PoisonPulse Luanti
server_description = Die offizielle PoisonPulse Survival-Welt.
server_address = games.poisonpulse.de
server_url = https://games.poisonpulse.de
server_announce = true
motd = Willkommen auf dem PoisonPulse Luanti-Server!
creative_mode = false
enable_damage = true
EOF

sudo systemctl enable --now minetest-server
sudo systemctl restart minetest-server

if command -v ufw >/dev/null 2>&1 && sudo ufw status | grep -q "Status: active"; then
  sudo ufw allow 30000/udp
fi

echo
echo "Luanti-Server wurde installiert und gestartet."
echo "Status: sudo systemctl status minetest-server --no-pager"
echo "Logs:   sudo journalctl -u minetest-server -n 80 --no-pager"
echo "Adresse: games.poisonpulse.de"
echo "Port:    30000/UDP"
echo "WICHTIG: UDP 30000 auch in einer eventuell vorhandenen VPS-Provider-Firewall freigeben."
