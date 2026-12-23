# Unblocked Games

Browser game portal with account login, light/dark theme and realtime multiplayer.

## Structure

```
server.js                 Express API, sessions, SQLite, WebSocket rooms
public/                   Portal homepage and shared account/theme UI
games/
  agario/                 Agar.io-style realtime arena
    index.js              Game metadata
    index.html
    client.js
    style.css
  crossyroad/             Cross-the-road arcade multiplayer
    index.js              Game metadata
    index.html
    client.js
    style.css
deploy/                   Nginx and systemd configuration
scripts/                  Git deployment hook
```

## Multiplayer

Authenticated players connect to `/multiplayer` over WebSocket and join a game room. Room names are shared by all players (default: `lobby`). Nginx must forward WebSocket upgrade headers; see `deploy/nginx.conf`.

## Deploy

On Ubuntu 24.04, from `/var/www/games`:

```bash
git pull --ff-only
```

The configured post-merge hook installs production dependencies and restarts the existing `poisonpulse-games` systemd unit. The unit name is retained so existing installations continue to work.

The domain and systemd unit can be renamed independently later. The SQLite database remains in `data/games.sqlite` and is not part of Git.
