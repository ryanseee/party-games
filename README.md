# Party Games

Pixel-art multiplayer party games in an npm workspace monorepo.

## Current apps

```text
apps/
├── hub/frontend/                 # Game launcher at http://localhost:5173
├── games/flappy-flap/frontend/   # Flappy Flap solo arcade game at http://localhost:5301
├── games/who-who/
│   ├── frontend/                 # Who Who client at http://localhost:5101
│   └── backend/                  # Express + Socket.IO server at http://localhost:5201
├── games/killers/
│   ├── frontend/                 # Killers client at http://localhost:5102
│   ├── backend/                  # Native ws server at http://localhost:5202
│   └── shared/                   # Shared types + role presets
└── games/imposter/
    ├── frontend/                 # Imposter client at http://localhost:5103
    ├── backend/                  # Native ws server at http://localhost:5203
    └── shared/                   # Shared protocol and categories
```

Who Who, Killers, and Imposter store sessions/rooms in memory. Restarting a backend clears active rooms.

## Requirements

- Node.js 18 or newer
- npm 9 or newer

## Install

```bash
npm install
```

## Development

Run the Hub, Who Who frontend, and Who Who backend together from this directory:

```bash
npm run dev
```

Open the Hub at <http://localhost:5173>.

The local development port convention is:

```text
5173  Hub
5101  Who Who frontend
5201  Who Who backend
5102  Killers frontend
5202  Killers backend
5103  Imposter frontend
5203  Imposter backend
5301  Flappy Flap
```

Killers only:

```bash
npm run dev:killers
```

Imposter only:

```bash
npm run dev:imposter
```

Who Who accepts `PORT` and comma-separated `CORS_ORIGIN`; the Killers and Imposter backends accept `PORT` and `HOST`.

## Dokploy deployment

Deploy the active apps as separate Dokploy services:

```text
Hub frontend       -> Dockerfile: apps/hub/frontend/Dockerfile                -> container port 80
Who Who frontend   -> Dockerfile: apps/games/who-who/frontend/Dockerfile      -> container port 80
Who Who backend    -> Dockerfile: apps/games/who-who/backend/Dockerfile       -> container port 5201
Flappy Flap        -> Dockerfile: apps/games/flappy-flap/frontend/Dockerfile  -> container port 80
Killers frontend   -> Dockerfile: apps/games/killers/frontend/Dockerfile      -> container port 80
Killers backend    -> Dockerfile: apps/games/killers/backend/Dockerfile       -> container port 5202
Imposter frontend  -> Dockerfile: apps/games/imposter/frontend/Dockerfile     -> container port 80
Imposter backend   -> Dockerfile: apps/games/imposter/backend/Dockerfile      -> container port 5203
```

Recommended domains:

```text
games.example.com        Hub
who-who.example.com      Who Who frontend
api.example.com          Who Who backend
flappy-flap.example.com  Flappy Flap
killers.example.com      Killers frontend
killers-api.example.com  Killers backend
imposter.example.com     Imposter frontend
imposter-api.example.com Imposter backend
```

For the Flappy Flap, Hub, Killers, and Imposter services, set the
build context to the repository root so their Dockerfiles can install the npm
workspace dependencies and access shared monorepo files (`apps/games/killers/shared`
for Killers, `apps/games/imposter/shared` for Imposter; the Flappy Flap preview sprite for Hub).

Set these values in Dokploy:

Flappy Flap build argument:

```env
VITE_HUB_URL=https://games.example.com
```

Hub build arguments:

```env
VITE_WHO_WHO_URL=https://who-who.example.com
VITE_FLAPPY_FLAP_URL=https://flappy-flap.example.com
VITE_KILLERS_URL=https://killers.example.com
VITE_IMPOSTER_URL=https://imposter.example.com
```

Who Who frontend build argument:

```env
VITE_API_URL=https://api.example.com
```

Who Who backend runtime environment:

```env
PORT=5201
HOST=0.0.0.0
CORS_ORIGIN=https://games.example.com,https://who-who.example.com
SESSION_EXPIRY_TIME=86400000
MAX_PARTICIPANTS=50
SESSION_CODE_LENGTH=6
```

Killers frontend build argument:

```env
VITE_WS_URL=wss://killers-api.example.com
```

Killers backend runtime environment:

```env
PORT=5202
HOST=0.0.0.0
```

Imposter frontend build argument:

```env
VITE_WS_URL=wss://imposter-api.example.com
```

Imposter backend runtime environment:

```env
PORT=5203
HOST=0.0.0.0
```

Enable WebSocket support for the backend domains (`api.example.com` for Who Who Socket.IO, `killers-api.example.com` for Killers `ws`, and `imposter-api.example.com` for Imposter `ws`). Configure backend health checks to `GET /health`, and keep each backend at 1 replica because rooms/sessions live in memory. The frontend Nginx configurations include SPA fallback support for client routes.

To run one workspace separately:

```bash
npm run dev:hub
npm run dev:who-who-frontend
npm run dev:who-who-backend
npm run dev:flappy-flap
npm run dev:imposter-frontend
npm run dev:imposter-backend
```

Flappy Flap is a lightweight, single-player Canvas game. Tap/click or press Space
or Up Arrow to flap through the gates. The Hub launches it at
`http://localhost:5301` by default; set `VITE_FLAPPY_FLAP_URL` when deploying
the Hub to point at the deployed game URL.

## Build

Build all active apps:

```bash
npm run build
```

Build a specific workspace:

```bash
npm run build:hub
npm run build:flappy-flap
npm run build:imposter
npm run test:imposter
npm run build -w apps/games/who-who/frontend
npm run build -w apps/games/who-who/backend
```

## Who Who flow

1. Create a session from the Admin page.
2. Share the generated six-character code.
3. Participants join from the Hub or `/join` page.
4. The host uploads photos and assigns them automatically or manually.
5. Participants see their assigned photo in real time.
