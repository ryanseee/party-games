# Party Games

Pixel-art multiplayer party games in an npm workspace monorepo.

## Current apps

```text
apps/
├── hub/frontend/                 # Game launcher at http://localhost:5173
├── games/flappy-flap/frontend/   # Flappy Flap solo arcade game at http://localhost:5301
├── games/who-who/
│   ├── frontend/                 # Who Who client at http://localhost:5101
│   ├── backend/                  # Native WebSocket API at http://localhost:5201
│   └── shared/                   # Shared Who Who protocol types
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

Run the Hub and all game frontends and backends together from this directory:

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

All multiplayer backends accept `PORT`, `HOST`, and comma-separated `ALLOWED_ORIGINS`. Their WebSocket endpoint is `/ws`; `GET /health` remains HTTP for deployment health checks.

## Dokploy deployment

Deploy the active apps as separate Dokploy services:

```text
Hub frontend         -> Dockerfile: apps/hub/frontend/Dockerfile                -> container port 80
Who Who frontend     -> Dockerfile: apps/games/who-who/frontend/Dockerfile      -> container port 80
whowho-api           -> Dockerfile: apps/games/who-who/backend/Dockerfile       -> container port 5201
Flappy Flap          -> Dockerfile: apps/games/flappy-flap/frontend/Dockerfile  -> container port 80
Killers frontend     -> Dockerfile: apps/games/killers/frontend/Dockerfile      -> container port 80
killers-api          -> Dockerfile: apps/games/killers/backend/Dockerfile       -> container port 5202
Imposter frontend    -> Dockerfile: apps/games/imposter/frontend/Dockerfile     -> container port 80
imposter-api         -> Dockerfile: apps/games/imposter/backend/Dockerfile      -> container port 5203
```

Recommended domains:

```text
games.019950.xyz                  Hub
who-who.games.019950.xyz          Who Who frontend
whowho-api.games.019950.xyz       Who Who API
flappy-flap.games.019950.xyz      Flappy Flap
killers.games.019950.xyz          Killers frontend
killers-api.games.019950.xyz      Killers API
imposter.games.019950.xyz         Imposter frontend
imposter-api.games.019950.xyz     Imposter API
```

Use the same Dokploy build settings for every service:

```text
Build Path:          .
Dockerfile:          <path from the service list above>
Docker Context Path: .
```

The root build path and context let each Dockerfile install npm workspace
dependencies and access shared files. Set the Dockerfile field to its full
repository-relative path from the service list above.

Set these values in Dokploy:

Flappy Flap build argument:

```env
VITE_HUB_URL=https://games.019950.xyz
```

Hub build arguments:

```env
VITE_WHO_WHO_URL=https://who-who.games.019950.xyz
VITE_FLAPPY_FLAP_URL=https://flappy-flap.games.019950.xyz
VITE_KILLERS_URL=https://killers.games.019950.xyz
VITE_IMPOSTER_URL=https://imposter.games.019950.xyz
```

Who Who frontend build argument:

```env
VITE_WS_URL=wss://whowho-api.games.019950.xyz/ws
```

Who Who backend runtime environment:

```env
PORT=5201
HOST=0.0.0.0
ALLOWED_ORIGINS=https://who-who.games.019950.xyz
SESSION_EXPIRY_TIME=86400000
MAX_PARTICIPANTS=50
SESSION_CODE_LENGTH=6
```

Killers frontend build argument:

```env
VITE_WS_URL=wss://killers-api.games.019950.xyz/ws
```

Killers backend runtime environment:

```env
PORT=5202
HOST=0.0.0.0
ALLOWED_ORIGINS=https://killers.games.019950.xyz
```

Imposter frontend build argument:

```env
VITE_WS_URL=wss://imposter-api.games.019950.xyz/ws
```

Imposter backend runtime environment:

```env
PORT=5203
HOST=0.0.0.0
ALLOWED_ORIGINS=https://imposter.games.019950.xyz
```

### Redeploy checklist

1. Create DNS records and valid TLS certificates for the API domains above.
2. Name the API services `whowho-api`, `killers-api`, and `imposter-api`; use the repository root as each Docker build context and the Dockerfile/port shown above.
3. Configure each API's `ALLOWED_ORIGINS` to exactly match its frontend's HTTPS origin. Enable WebSocket proxying on `/ws` and set the health check to `GET /health`.
4. Build and deploy the API services, then rebuild and deploy all three game frontends with their `VITE_WS_URL` build arguments above. `VITE_WS_URL` is embedded at build time, so changing it requires a frontend image rebuild.
5. Confirm each `/health` endpoint responds successfully and check that each frontend connects to its `wss://.../ws` endpoint.

Keep each API at one replica because rooms/sessions live in memory; restarting an API clears its active rooms. The frontend Nginx configurations include SPA fallback support for client routes.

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
