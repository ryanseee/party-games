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

COPY . .
ARG VITE_WHO_WHO_URL
ENV VITE_WHO_WHO_URL=$VITE_WHO_WHO_URL
ARG VITE_FLAPPY_FLAP_URL
ENV VITE_FLAPPY_FLAP_URL=$VITE_FLAPPY_FLAP_URL
ARG VITE_KILLERS_URL
ENV VITE_KILLERS_URL=$VITE_KILLERS_URL
ARG VITE_IMPOSTER_URL
ENV VITE_IMPOSTER_URL=$VITE_IMPOSTER_URL
RUN npm run build -w apps/hub/frontend

FROM nginx:1.27-alpine
COPY --from=build /workspace/apps/hub/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/hub/frontend/dist /usr/share/nginx/html
EXPOSE 80
