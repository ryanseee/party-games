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

COPY apps/games/imposter/shared apps/games/imposter/shared
COPY apps/games/imposter/backend apps/games/imposter/backend
RUN npm run build -w apps/games/imposter/backend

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
RUN npm ci --omit=dev -w apps/games/imposter/backend --ignore-scripts

COPY --from=build /workspace/apps/games/imposter/backend/dist apps/games/imposter/backend/dist
ENV HOST=0.0.0.0
ENV PORT=5203
EXPOSE 5203
CMD ["node", "apps/games/imposter/backend/dist/backend/src/index.js"]
