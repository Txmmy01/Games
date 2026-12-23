# Deployment auf Ubuntu Server 24.04 LTS

Voraussetzung: Der DNS-A-Record für games.poisonpulse.de zeigt auf 5.175.176.112. Öffne TCP 22 (SSH), 80 und 443. Sichere vorhandene Daten, bevor du ein Betriebssystem neu installierst.

## 1. Pakete und Node.js 24
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git nginx certbot python3-certbot-nginx build-essential curl
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
node -v
npm -v
```

## 2. Projekt holen und konfigurieren
```bash
sudo mkdir -p /var/www/games
sudo chown "$USER":www-data /var/www/games
git clone https://github.com/Txmmy01/Games.git /var/www/games
cd /var/www/games
npm install --omit=dev
cp .env.example .env
SECRET=$(openssl rand -hex 48)
sed -i "s/CHANGE_ME_TO_A_LONG_RANDOM_SECRET/$SECRET/" .env
```

Die SESSION_SECRET wird automatisch mit einem kryptografisch zufälligen Wert gesetzt. Prüfe die übrigen Einstellungen in `.env`, aber poste den Inhalt niemals öffentlich.

## 3. Datenbankordner und systemd
```bash
sudo mkdir -p /var/www/games/data
sudo chown -R www-data:www-data /var/www/games
sudo chown root:www-data /var/www/games/.env
sudo chmod 640 /var/www/games/.env
sudo cp deploy/poisonpulse-games.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now poisonpulse-games
sudo systemctl status poisonpulse-games --no-pager
```

## 4. Nginx und HTTPS
```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/games.poisonpulse.de
sudo ln -sfn /etc/nginx/sites-available/games.poisonpulse.de /etc/nginx/sites-enabled/games.poisonpulse.de
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d games.poisonpulse.de
```
Certbot funktioniert erst, wenn der DNS-Eintrag korrekt ist und Port 80 von außen erreichbar ist.

## 5. Erstes Deployment und automatische Updates
Im Projektverzeichnis:
```bash
cd /var/www/games
bash deploy.sh
```
Das Skript richtet den lokalen Git post-merge-Hook ein. Danach genügt für künftige Updates `git pull`. Nach einem erfolgreichen Pull installiert der Hook geänderte Abhängigkeiten und startet den systemd-Dienst neu. Der Linux-Benutzer, der git pull ausführt, braucht sudo-Berechtigung zum Neustart dieses Dienstes.

Die SQLite-Datenbank liegt unter `data/games.sqlite` und wird nicht von Git überschrieben. Sichere sie regelmäßig. Vor dem öffentlichen Betrieb Backups und Monitoring einrichten und einen Sicherheitstest durchführen.


## Admin chat command
Set `ADMIN_COMMAND_PASSWORD` to a new random secret in the server `.env` file. Do not commit the real value to GitHub. Generate one with `openssl rand -hex 32`. Example syntax: `/cookieclicker:cookiesgive player:USERNAME anzahl:1mrd password:YOUR_ADMIN_SECRET`. The secret is checked server-side and the command itself is not broadcast to chat.
