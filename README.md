# TxmmyLabs

Browsergame portal with account login, community features, locally hosted games and a winter-season theme.

## Development

- Node.js 20+
- `npm install`
- `npm start`

## Project layout

- `server.js` – Express API, SQLite sessions, Ollama integration and WebSocket multiplayer
- `public/` – TxmmyLabs portal, shared UI and static assets
- `public/games/` – browser games
- `games/` – multiplayer game server modules
- `.github/workflows/` – CI and deployment automation

## Quality checks

Run `npm run check` to syntax-check the server and browser JavaScript.

GitHub Actions runs the checks for pushes and pull requests. Production deployment is intentionally a separate, manually triggered workflow and requires the repository secrets `DEPLOY_HOST`, `DEPLOY_USER`, and `DEPLOY_SSH_KEY`.

## Deployment

The existing Ubuntu service and database path are retained for a safe migration. On the VPS:

```bash
cd /var/www/games
git pull --ff-only
sudo systemctl restart poisonpulse-games
```

The systemd unit name remains unchanged until the new domain and server configuration are verified. The SQLite database in `data/games.sqlite` is not tracked by Git.
