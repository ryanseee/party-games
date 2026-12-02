# IMPOSTER

Mobile-first real-time multiplayer Imposter Word Game built with React, Tailwind CSS, and native WebSockets (`ws`).

## Structure

- `shared/types.ts` — Shared WebSocket protocol, room/player types, and category definitions
- `backend/` — In-memory WebSocket server (`PORT=5203` by default), room store, curated word bank, and Datamuse free API word fetcher with automatic fallback
- `frontend/` — Mobile-first React + Vite + Tailwind UI (`PORT=5103` by default)

## Local Development

From the `party-games` root:

```bash
npm run dev:imposter
```

- Frontend: `http://localhost:5103`
- Backend WebSocket / Health: `ws://localhost:5203/ws` / `http://localhost:5203/health`

Imposter hints default to OFF. From the home page, tap/click the IMPOSTER title
six times within two seconds to clear all in-memory rooms and player sessions.

## Build & Test

```bash
npm run test:imposter
npm run build:imposter
```
