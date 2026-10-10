# Voxora server in Docker. Data (rooms, channels, accounts, sounds) lives in the /data volume.
#   docker compose up -d        (see docker-compose.yml: Voxora + Caddy with automatic HTTPS)
FROM node:22-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 DATA_DIR=/data BUILTIN_STUN=1 STUN_PORT=3478 VOXORA_UPDATES_DIR=/app/updates
WORKDIR /app
COPY server.mjs VERSION ./
COPY public ./public
COPY updates ./updates
RUN addgroup -S voxora && adduser -S -G voxora voxora && mkdir -p /data && chown voxora:voxora /data
USER voxora
VOLUME /data
EXPOSE 8787/tcp 3478/udp
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8787/api/ready >/dev/null || exit 1
CMD ["node", "server.mjs"]
