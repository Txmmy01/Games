# Deployment auf Ubuntu Server 24.04

Voraussetzung: Der DNS-A-Record games.poisonpulse.de zeigt auf 5.175.176.112. Ports 80 und 443 müssen erreichbar sein.

1. Installiere git, nginx, certbot, build-essential und Node.js 22 LTS.
2. Klone das Repository nach /var/www/poisonpulse-games.
3. Führe npm install --omit=dev aus und kopiere .env.example nach .env.
4. Erzeuge ein Geheimnis mit openssl rand -hex 48 und trage es als SESSION_SECRET ein. Setze NODE_ENV=production, HOST=127.0.0.1 und COOKIE_SECURE=true.
5. Richte einen systemd-Dienst namens poisonpulse-games ein, der als User www-data im Projektverzeichnis /usr/bin/node server.js startet und die .env-Datei lädt. Gib www-data Schreibrechte auf data/.
6. Konfiguriere Nginx als Reverse Proxy auf http://127.0.0.1:3000 für games.poisonpulse.de.
7. Aktiviere die Nginx-Site, teste mit nginx -t, lade Nginx neu und richte HTTPS mit certbot --nginx -d games.poisonpulse.de ein.

## Erstes Deployment
Im Projektverzeichnis mit bash deploy.sh ausführen. Das Skript richtet den lokalen Git post-merge-Hook ein, holt Updates, installiert Abhängigkeiten und startet den systemd-Dienst.

## Künftige Updates
Ab dann genügt im Projektverzeichnis:
git pull

Der Git-Hook installiert geänderte Abhängigkeiten und startet den Dienst nach einem erfolgreichen Pull automatisch neu. Der aufrufende Linux-Benutzer braucht sudo-Berechtigung zum Neustart des Dienstes.

Die SQLite-Datenbank liegt unter data/games.sqlite. Sie ist nicht Teil von Git und muss regelmäßig gesichert werden. Vor dem öffentlichen Betrieb Backups und Monitoring einrichten und einen Sicherheitstest durchführen.
