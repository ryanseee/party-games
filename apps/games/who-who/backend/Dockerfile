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

COPY apps/games/who-who/shared apps/games/who-who/shared
COPY apps/games/who-who/backend apps/games/who-who/backend
RUN npm run build -w apps/games/who-who/backend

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
RUN npm ci --omit=dev -w apps/games/who-who/backend --ignore-scripts

COPY --from=build /workspace/apps/games/who-who/backend/dist apps/games/who-who/backend/dist
ENV HOST=0.0.0.0
ENV PORT=5201
EXPOSE 5201
CMD ["node", "apps/games/who-who/backend/dist/backend/src/index.js"]
