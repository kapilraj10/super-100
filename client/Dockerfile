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

ENV NODE_ENV=production

COPY --from=builder /app/package*.json ./
# `next start` reads next.config.js at runtime — without it the image
# optimizer has no allowed domains and every remote thumbnail 400s
COPY --from=builder /app/next.config.js ./next.config.js
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/node_modules ./node_modules

EXPOSE 3000

CMD ["npm", "start"]