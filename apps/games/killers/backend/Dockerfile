FROM node:20-alpine AS build

WORKDIR /workspace
COPY package.json package-lock.json ./
COPY apps/hub/frontend/package.json apps/hub/frontend/package.json
COPY apps/games/who-who/frontend/package.json apps/games/who-who/frontend/package.json
COPY apps/games/who-who/backend/package.json apps/games/who-who/backend/package.json
COPY apps/games/flappy-flap/frontend/package.json apps/games/flappy-flap/frontend/package.json
COPY apps/games/killers/frontend/package.json apps/games/killers/frontend/package.json
COPY apps/games/killers/backend/package.json apps/games/killers/backend/package.json
COPY apps/games/imposter/frontend/package.json apps/games/imposter/frontend/package.json
COPY apps/games/imposter/backend/package.json apps/games/imposter/backend/package.json
RUN npm ci

COPY apps/games/killers/shared apps/games/killers/shared
COPY apps/games/killers/backend apps/games/killers/backend
RUN npm run build -w apps/games/killers/backend

FROM node:20-alpine

WORKDIR /workspace
COPY package.json package-lock.json ./
COPY apps/hub/frontend/package.json apps/hub/frontend/package.json
COPY apps/games/who-who/frontend/package.json apps/games/who-who/frontend/package.json
COPY apps/games/who-who/backend/package.json apps/games/who-who/backend/package.json
COPY apps/games/flappy-flap/frontend/package.json apps/games/flappy-flap/frontend/package.json
COPY apps/games/killers/frontend/package.json apps/games/killers/frontend/package.json
COPY apps/games/killers/backend/package.json apps/games/killers/backend/package.json
COPY apps/games/imposter/frontend/package.json apps/games/imposter/frontend/package.json
COPY apps/games/imposter/backend/package.json apps/games/imposter/backend/package.json
RUN npm ci --omit=dev -w apps/games/killers/backend --ignore-scripts

COPY --from=build /workspace/apps/games/killers/backend/dist apps/games/killers/backend/dist
ENV HOST=0.0.0.0
ENV PORT=5202
EXPOSE 5202
CMD ["node", "apps/games/killers/backend/dist/backend/src/index.js"]
