# TxmmyLabs Multiplayer Arena

The new browser arena is served at `/multiplayer/` and uses the existing authenticated WebSocket endpoint `/multiplayer`.

## Included mini-games

- Reaction Duel
- Click Race
- Math Clash
- Memory Rush
- Neon Pong
- Snake Sprint
- Bomber Arena
- Trivia Battle
- Word Scramble
- Draw & Guess (live shared canvas)

## Rooms

Players must sign in first. The client opens an authenticated WebSocket and joins the `party` game with a room code. Scores and small game events are broadcast to the room. Room membership is in-memory and rooms disappear after their final player disconnects.

## Deploy

No new npm dependencies or database migrations are required.

```bash
cd /var/www/games
git pull --ff-only origin main
sudo systemctl restart poisonpulse-games
sudo systemctl status poisonpulse-games --no-pager
```

## Current scope and follow-up work

This is the first multiplayer release slice, not the complete TxmmyLabs 2.0 roadmap. The room server currently relays bounded game events and score updates; scores are client-reported and are not suitable for ranked competitive play or prizes. Several arcade modes are lightweight score challenges rather than physics-based full games. Before adding public ranked matchmaking, implement server-authoritative game rules, per-room chat moderation, persistence, reconnect handling, and automated WebSocket integration tests.

The Developer Cloud runtime isolation/broker redesign, full Git workflow, live project preview, team collaboration, and admin metrics are separate follow-up milestones. Do not expose the rootless Docker socket to the web process.
