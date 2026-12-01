# KILLERS · 杀手

Lightweight bilingual (EN / 中) social-deduction party game for 3–12 players.

## Structure

```text
apps/games/killers/
├── shared/          # Types + role presets + narrator copy
├── backend/         # Node + TypeScript + ws (in-memory rooms)
└── frontend/        # React + Vite + Tailwind
```

## Ports

| App      | Port |
|----------|------|
| Frontend | 5102 |
| Backend  | 5202 |

## Dev

From the monorepo root (after `npm install`):

```bash
npm run dev:killers
```

Or separately:

```bash
npm run dev:killers-backend
npm run dev:killers-frontend
```

## Tests

```bash
npm run test -w apps/games/killers/backend
```

## Audio

Drop narrator MP3s into `frontend/public/audio/{en|zh}/` (one file per cue id, e.g. `night_start.mp3`).

Death / vote-elim lines stitch **prefix MP3 + system-spoken seat number + suffix MP3**.  
Game over uses `game_over_good` / `game_over_evil` when a winner is known.  
Missing MP3s fall back to browser `speechSynthesis`.
