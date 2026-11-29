# BUNKER ARENA OS 2.0 — Production Railway Container (Node.js 24 LTS + Persistent /data Volume)
FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
# Persistent Railway Volume mount path (/data holds bunker_v2.db + /data/uploads/*.webp)
ENV DATA_DIR="/data"

RUN mkdir -p /data/uploads/matches /data/uploads/avatars && chown -R node:node /data

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.mjs ./next.config.mjs

EXPOSE 3000
CMD ["npm", "run", "start"]
