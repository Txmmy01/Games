# EaglercraftX 1.8 im Unblocked-Games-Portal

Die Portal-Seite liegt unter `/games/eaglercraft/` und lädt den Client ausschließlich lokal aus `/games/eaglercraft/client/index.html`. Es gibt keinen externen iframe-Host oder Redirect.

## 1. Rechtmäßigen Client bereitstellen

Das EaglercraftX-1.8-Quellprojekt dokumentiert einen Linux/macOS-Build mit Java (empfohlen Java 17). Es enthält ausdrücklich **keine** dekompilierte Minecraft-1.8-Spielquelle oder Minecraft-Ressourcen. Diese erforderlichen Eingabedateien müssen aus einer Quelle stammen, zu deren Nutzung du berechtigt bist.

Build-Dokumentation: https://github.com/EaglercraftZ-Devs/EaglercraftZ-Source/blob/master/EAGLERCRAFTX_README.md

Kopiere den vollständigen rechtmäßig erstellten Web-Build nach `games/eaglercraft/client/`. Der Einstiegspunkt muss `client/index.html` sein; alle referenzierten JS/WASM/Asset-Dateien müssen daneben liegen.

## 2. Eigenen Multiplayer-Server mit EaglerXServer betreiben

EaglerXServer ist ein Java-Plugin für Spigot, BungeeCord oder Velocity. Für öffentliche Setups empfiehlt das Projekt den Einsatz auf einem Proxy (BungeeCord/Velocity). Java 17 oder neuer ist erforderlich. Das Plugin kommt in den `plugins`-Ordner der Proxy-/Server-Installation. Nach dem ersten Start muss die Konfiguration passend zum tatsächlichen Listener gesetzt werden; insbesondere muss `inject_address` auf einen Listener des zugrunde liegenden BungeeCord-/Velocity-Servers zeigen.

Projekt und Installationshinweise: https://github.com/MaddisonMurray/Eaglercraft

Der Portal-Backend-Dienst `poisonpulse-games` (Node.js, Port 3000) ist **nicht** der Minecraft-/EaglerXServer. EaglerXServer benötigt einen eigenen Java-Server-/Proxy-Prozess und einen separaten WebSocket-Listener.

## 3. HTTPS / Reverse Proxy

Der EaglerXServer-WebSocket-Listener muss über WSS veröffentlicht werden. Der Nginx-Standort muss auf den tatsächlichen Listener-Port aus der EaglerXServer-Konfiguration zeigen und die Upgrade-Header weiterreichen. Port und Pfad hängen von der installierten Proxy-Konfiguration ab und werden deshalb nicht geraten.

Erforderliche Nginx-Proxy-Header (den tatsächlichen `location`-Pfad und `proxy_pass` nach Einrichtung des Listeners ergänzen):

```nginx
proxy_http_version 1.1;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection "upgrade";
proxy_set_header Host $host;
proxy_read_timeout 3600s;
```

Danach im Client den Server mit der WSS-Adresse deines eigenen EaglerXServer-Listeners hinzufügen. Nicht den Node-Multiplayer-Endpunkt `/multiplayer` des Portals verwenden.

## 4. Prüfen

- `https://games.poisonpulse.de/games/eaglercraft/` zeigt die Portal-Spielseite.
- `https://games.poisonpulse.de/games/eaglercraft/client/index.html` liefert nach Client-Installation den lokalen Client.
- EaglerXServer läuft separat und sein WSS-Listener ist erreichbar.
- Mit einem zweiten Browser testen, ob beide Spieler denselben Minecraft-Server betreten können.

Es werden keine Server-Ports, Zugangsdaten oder Client-Binaries in dieses Git-Repository geschrieben.