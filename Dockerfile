# syntax=docker/dockerfile:1
# Root build file for hosts that build from the repository root (Render's
# default ./Dockerfile). Same image as new-horizon-web/Dockerfile; keep them in step.
# NewHorizonWeb: builds the React app and runs the Express server, which
# serves the app and its /api routes (Neon Postgres + Neon Auth).
# Behind antivirus or a TLS-intercepting proxy: docker build --secret id=ca,src=/path/to/ca.crt .
FROM node:22-alpine AS deps
WORKDIR /app
COPY new-horizon-web/package.json new-horizon-web/package-lock.json new-horizon-web/.npmrc ./
RUN --mount=type=secret,id=ca,required=false \
    NODE_EXTRA_CA_CERTS=$([ -f /run/secrets/ca ] && echo /run/secrets/ca) npm ci --no-audit --no-fund

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY new-horizon-web/ ./
# VITE_* values are inlined at build time; pass them as build args.
ARG VITE_NEON_AUTH_URL
ARG VITE_ADMIN_EMAILS
ARG VITE_GOOGLE_OAUTH_CLIENT_ID
# Preview builds only: sample data when VITE_NEON_AUTH_URL is empty.
ARG VITE_DEMO_MODE
ENV VITE_NEON_AUTH_URL=$VITE_NEON_AUTH_URL \
    VITE_ADMIN_EMAILS=$VITE_ADMIN_EMAILS \
    VITE_GOOGLE_OAUTH_CLIENT_ID=$VITE_GOOGLE_OAUTH_CLIENT_ID \
    VITE_DEMO_MODE=$VITE_DEMO_MODE
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server ./server
COPY --from=builder /app/server.js /app/package.json ./
# Migrations run from this image too (docker compose --profile prod).
COPY --from=builder /app/scripts/migrate-neon.mjs ./scripts/migrate-neon.mjs
COPY --from=builder /app/neon ./neon
RUN addgroup -g 1001 -S nodejs && adduser -S appuser -u 1001 -G nodejs && chown -R appuser:nodejs /app
USER appuser
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://localhost:3000/api/health || exit 1
EXPOSE 3000
CMD ["node", "server.js"]
