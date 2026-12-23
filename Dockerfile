# Multi-stage Dockerfile for Axi Forex & CFD Trading Application
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# MT browser-session URLs are Vite build-time variables: declare them as ARGs
# so Render's docker build receives the service env vars. Empty = fail-closed.
ARG VITE_MT4_WEB_TERMINAL_URL=
ARG VITE_MT5_WEB_TERMINAL_URL=
ARG VITE_MT4_SERVER_NAME=
ARG VITE_MT5_SERVER_NAME=
ENV VITE_MT4_WEB_TERMINAL_URL=$VITE_MT4_WEB_TERMINAL_URL
ENV VITE_MT5_WEB_TERMINAL_URL=$VITE_MT5_WEB_TERMINAL_URL
ENV VITE_MT4_SERVER_NAME=$VITE_MT4_SERVER_NAME
ENV VITE_MT5_SERVER_NAME=$VITE_MT5_SERVER_NAME
RUN NODE_ENV=production npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod 0555 /usr/local/bin/docker-entrypoint.sh && mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 8080
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/server.cjs"]
