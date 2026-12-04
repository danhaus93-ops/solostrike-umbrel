# v3.7.7: Node 24 LTS (Node 20 reached end of life in April 2026) on a base
# pinned by digest, and dependencies installed exactly as package-lock.json
# records them. zeromq 6 ships prebuilt binaries for Alpine on x64 and arm64,
# so the image no longer carries a compiler or the zeromq headers.
# Bump: .github/workflows/base-images.yml prints current digests.
FROM node:24.23.0-alpine3.24@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c

# GNU wget: the healthchecks use --timeout
RUN apk add --no-cache wget

WORKDIR /app

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# Copy source with node user ownership
COPY --chown=node:node src/ ./src/

# Pre-create directories the app writes to, owned by node user.
# Volume mounts at runtime will need host directories owned by UID 1000.
# (For users upgrading from v1.11.52: uninstall + reinstall is required.)
RUN mkdir -p /var/log/ckpool /etc/ckpool /app/config && \
    chown -R node:node /var/log/ckpool /etc/ckpool /app/config

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- --timeout=5 http://localhost:3001/api/health || exit 1

# v1.11.53: pure non-root execution. UID 1000 (node user, built into node:alpine).
USER node

CMD ["node", "src/server.js"]
