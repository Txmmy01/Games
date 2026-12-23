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

## Developer Cloud

The signed-in workspace at `/code/` supports personal repositories, private/public visibility, nested files, commits, Maven builds, project icons and an Ollama-backed code assistant.

### Local AI coding

Configure the Ollama service on the VPS:

```bash
ollama pull qwen2.5-coder:7b
```

Optional environment variables in the systemd service:

- `OLLAMA_URL=http://127.0.0.1:11434`
- `AI_CODE_MODEL=qwen2.5-coder:7b`
- `ADMIN_USERS=txmmy01,another-admin` (comma-separated usernames)

The default platform administrator is `txmmy01`. AI-generated source is returned as a proposal; users must review and explicitly apply/save it. It is not automatically executed.

### Maven worker

Maven builds require Docker and the image `maven:3.9-eclipse-temurin-21` on the VPS. Builds run offline in a restricted container with no network, resource limits and no extra Linux capabilities. Dependencies/plugins must already exist in the image/cache or the build may fail. No general-purpose shell is exposed to repository users.
