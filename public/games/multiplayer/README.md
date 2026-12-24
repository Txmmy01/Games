# TxmmyLabs Party Arena

The Party Arena is served from `/games/multiplayer/` and adds ten real-time room modes:

- Arena Tag
- Coin Rush
- Snake Duel
- Bomber Grid
- Pong Clash
- Neon Race
- Meteor Dodge
- Territory Paint
- Trivia Blitz
- Mini Golf

## Multiplayer protocol

The browser connects to the existing authenticated `/multiplayer` WebSocket endpoint. A session cookie is required. Clients join a mode and room with a `join` message; the server broadcasts player snapshots and bounded game events. Rooms are capped at 16 connections and WebSocket messages at 16 KiB. Movement and score values are clamped server-side.

The games are browser-rendered canvas mini-games. No additional runtime, package, build tool, or Maven dependency is required.

## Local verification

Run:

```sh
npm run check
```

Then sign in to TxmmyLabs in two browser sessions, open `/games/multiplayer/` in both, select the same mode and room name, and join. This is a manual live test; CI syntax checks do not prove that the VPS WebSocket proxy or session configuration is working.
