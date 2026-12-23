# Deployment auf Ubuntu Server 24.04 LTS

Voraussetzung: Der DNS-A-Record für games.poisonpulse.de zeigt auf 5.175.176.112. Öffne TCP 22 (SSH), 80 und 443. Sichere vorhandene Daten, bevor du ein Betriebssystem neu installierst.

## 1. Pakete und Node.js 24
Installiere git, Nginx, Certbot, Compiler-Werkzeuge und Node.js 24 LTS:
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
sudo mkdir -p /var/www/poisonpulse-games
sudo chown "$USER":www-data /var/www/poisonpulse-games
git clone https://github.com/Txmmy01/Games.git /var/www/poisonpulse-games
cd /var/www/poisonpulse-games
npm install --omit=dev
cp .env.example .env
openssl rand -hex 48
nano .env
```
Trage den erzeugten Zufallswert als SESSION_SECRET ein. Setze außerdem NODE_ENV=production, HOST=127.0.0.1, PORT=3000, COOKIE_SECURE=true und DATABASE_PATH=./data/games.sqlite.

## 3. Datenbankordner und systemd
```bash
sudo mkdir -p /var/www/poisonpulse-games/data
sudo chown -R www-data:www-data /var/www/poisonpulse-games/data
sudo chown root:www-data /var/www/poisonpulse-games/.env
sudo chmod 640 /var/www/poisonpulse-games/.env
sudo cp deploy/poisonpulse-games.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now poisonpulse-games
sudo systemctl status poisonpulse-games
```
Falls Node.js nicht unter /usr/bin/node liegt, prüfe den Pfad mit `which node` und passe ExecStart in der Service-Datei an.

## 4. Nginx und HTTPS
```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/games.poisonpulse.de
sudo ln -s /etc/nginx/sites-available/games.poisonpulse.de /etc/nginx/sites-enabled/games.poisonpulse.de
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d games.poisonpulse.de
```
Certbot funktioniert erst, wenn der DNS-Eintrag korrekt ist und Port 80 von außen erreichbar ist.

## 5. Erstes Deployment und automatische Updates
Im Projektverzeichnis:
```bash
cd /var/www/poisonpulse-games
bash deploy.sh
```
Das Skript richtet den lokalen Git post-merge-Hook ein. Danach genügt für künftige Updates:
```bash
git pull
```
Nach einem erfolgreichen Pull installiert der Hook geänderte Abhängigkeiten und startet den systemd-Dienst neu. Der Linux-Benutzer, der git pull ausführt, braucht sudo-Berechtigung zum Neustart dieses Dienstes.

Die SQLite-Datenbank liegt unter data/games.sqlite und wird nicht von Git überschrieben. Sichere sie regelmäßig. Vor dem öffentlichen Betrieb Backups und Monitoring einrichten und einen Sicherheitstest durchführen.
