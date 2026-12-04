FROM caddy:2 AS caddy

FROM node:24-bookworm-slim AS base
RUN corepack enable && corepack prepare yarn@4.18.0 --activate
WORKDIR /app

FROM base AS backend-build
WORKDIR /app/backend
COPY backend/package.json backend/yarn.lock backend/.yarnrc.yml ./
RUN yarn install --immutable
COPY backend/ ./
RUN yarn build

FROM base AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/yarn.lock frontend/.yarnrc.yml ./
RUN yarn install --immutable
COPY frontend/ ./
# The browser must use the shared public origin, including OAuth redirects.
RUN VITE_API_URL="" yarn build

FROM base AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
# Prisma's installed CLI and source contract are needed for additive db init.
COPY --from=backend-build /app/backend/package.json /app/backend/yarn.lock /app/backend/.yarnrc.yml /app/backend/prisma.config.ts ./backend/
COPY --from=backend-build /app/backend/node_modules ./backend/node_modules
COPY --from=backend-build /app/backend/dist ./backend/dist
COPY --from=backend-build /app/backend/src/prisma ./backend/src/prisma
COPY --from=frontend-build /app/frontend/package.json ./frontend/package.json
COPY --from=frontend-build /app/frontend/node_modules ./frontend/node_modules
COPY --from=frontend-build /app/frontend/build ./frontend/build
COPY --from=frontend-build /app/frontend/public ./frontend/public
COPY deploy/start.mjs deploy/Caddyfile ./deploy/
ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000
STOPSIGNAL SIGTERM
CMD ["node", "deploy/start.mjs"]
