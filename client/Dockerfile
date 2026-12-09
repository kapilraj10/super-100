FROM node:24-alpine AS deps

WORKDIR /app

COPY package*.json ./
RUN npm ci

FROM node:24-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# NEXT_PUBLIC_* vars are inlined at build time — must be present during npm run build
ARG NEXT_PUBLIC_SERVER_URI=https://api.super100.online/api/v1
ARG NEXT_PUBLIC_SOCKET_SERVER_URI=https://api.super100.online
ENV NEXT_PUBLIC_SERVER_URI=$NEXT_PUBLIC_SERVER_URI \
    NEXT_PUBLIC_SOCKET_SERVER_URI=$NEXT_PUBLIC_SOCKET_SERVER_URI

RUN npm run build

FROM node:24-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# `output: "standalone"` emits a minimal server plus only the traced deps.
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
# Keep next.config.js for the runtime image optimizer allow-list.
COPY --from=builder /app/next.config.js ./next.config.js

EXPOSE 3000

CMD ["node", "server.js"]