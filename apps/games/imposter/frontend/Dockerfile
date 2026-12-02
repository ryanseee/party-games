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
COPY shared/websocket shared/websocket
COPY apps/games/imposter/frontend apps/games/imposter/frontend
ARG VITE_WS_URL
ENV VITE_WS_URL=$VITE_WS_URL
RUN test -n "$VITE_WS_URL"
RUN npm run build -w apps/games/imposter/frontend

FROM nginx:1.27-alpine
COPY apps/games/imposter/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/games/imposter/frontend/dist /usr/share/nginx/html
EXPOSE 80
