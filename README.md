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

The signed-in workspace at `/code/` supports personal repositories, private/public visibility, nested files, commits, an isolated project terminal, Node.js starter projects, project icons and an Ollama AI coding assistant with multi-file proposals.

### Local AI coding

Configure the Ollama service on the VPS:

```bash
ollama pull qwen2.5-coder:7b
```

Optional environment variables in the systemd service:

- `OLLAMA_URL=http://127.0.0.1:11434`
- `AI_CODE_MODEL=qwen2.5-coder:7b`
- `ADMIN_USERS=txmmy01,another-admin` (comma-separated usernames)

The default platform administrator is `txmmy01`. The AI can propose a single-file edit or coordinated changes across up to 12 files. Multi-file changes are previewed and only saved after explicit confirmation. AI output is never executed automatically.

### Isolated project terminal

The workspace offers a command input and live output stream. Each command runs with the working directory fixed initially to `/workspace` inside a disposable `node:22-bookworm-slim` Docker container. The container has no network, no host filesystem mounts other than a temporary copy of the current repository, no Docker socket, no Linux capabilities, a non-root user, read-only root filesystem, memory/CPU/process limits and a 120-second timeout. Output is capped. Commands and their effects are temporary; save source changes in the editor.

Prepare the worker image on the VPS:

```bash
docker pull node:22-bookworm-slim
```

Use a **rootless Docker daemon** for the worker. Set `DOCKER_HOST` in the systemd service to its Unix socket (for example `unix:///run/user/<UID>/docker.sock`) and run `docker pull node:22-bookworm-slim` as that same service account. Do **not** add the web application account to the rootful `docker` group: access to a rootful Docker socket is effectively root access on the host. Commands such as `npm test`, `node index.js` and `npm run build` can be executed. Network access is disabled inside the worker, so dependencies must already be included in the project or otherwise available locally. This sandbox reduces host exposure but is not a guarantee against every container/runtime vulnerability; keep Docker and the host patched.

## Ultimate Community Update

The `/community/` dashboard adds editable player profiles, friend requests, casual XP/levels, leaderboards, tournament creation/joining and a safe community-game template editor. The AI project generator uses the configured local Ollama model and returns a bounded file proposal only; it never writes to a repository or executes generated code.

The multiplayer arena adds ten arcade modes and opt-in peer-to-peer voice chat. Voice uses browser WebRTC with a public STUN service; a TURN relay is not bundled, so connectivity can depend on NAT/firewall conditions. Microphone access requires HTTPS and explicit browser permission.

Community game definitions are JSON templates from an allow-list; arbitrary user JavaScript is never executed. Scores and tournament results are client-reported casual results, not tamper-proof competitive rankings. XP is rate-limited and capped at 100 per user per 24 hours, but must not be used for prizes or high-stakes competition.
