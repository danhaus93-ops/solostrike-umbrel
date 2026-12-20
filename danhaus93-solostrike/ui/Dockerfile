# v3.7.7: bases pinned by digest (Node 24 LTS for the build), dependencies
# exactly as package-lock.json records them.
# Bump: .github/workflows/base-images.yml prints current digests.
FROM node:24.24.0-alpine3.24@sha256:0a86784c21bbebb1d901d01fcfb06659da580c0d7e81a712d93e4fa2fb3a89f0 AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# v1.11.57: nginx-unprivileged (UID 101, listens 8080). The unprivileged base
# moves pid to /tmp/nginx.pid, drops the `user` directive, and points temp
# paths at /tmp in the MAIN nginx.conf (which we do NOT override). We only
# replace conf.d/default.conf with our server block (listen 8080). Paired with
# APP_PORT: 8080 in docker-compose. Makes the UI the last container to go
# non-root. Config + non-root runtime verified in sandbox (REST proxy + WS).
FROM nginxinc/nginx-unprivileged:1.31.7-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e
COPY --from=builder /app/dist /usr/share/nginx/html
# v3.2.0: store-agnostic config. nginx-unprivileged inherits the official
# image's entrypoint, which runs /docker-entrypoint.d/20-envsubst-on-templates.sh:
# it renders /etc/nginx/templates/*.template -> /etc/nginx/conf.d/* at container
# start. Only env names matching NGINX_ENVSUBST_FILTER are substituted, so
# nginx's own runtime vars ($host, $uri, $remote_addr...) survive untouched.
# API_HOST is supplied per-store by docker-compose (the container name differs
# between the community app id and the official 'lonestrike' id).
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
# LS_COIN: btc (LoneStrike) unless the compose file says bch (LoneStrike Cash).
# It must always be set: an unset name stays in the template as $LS_COIN, which
# nginx would refuse as an unknown variable.
ENV LS_COIN=btc
# LS_APP_VERSION: LoneStrike Cash's own version, from its compose file; empty in
# LoneStrike (the dashboard then shows its built-in version). Set here for the
# same reason as LS_COIN.
ENV LS_APP_VERSION=""
ENV NGINX_ENVSUBST_FILTER="^(API_HOST|LS_COIN|LS_APP_VERSION)$"

# That render SKIPS SILENTLY (logs, returns 0) if the output dir isn't writable
# by the runtime user — see docker-nginx-unprivileged#88. If that happened we'd
# be left serving the base image's default.conf (the nginx welcome page) instead
# of the UI, with no error. Delete that default and guarantee writability, so a
# rendered template is the ONLY possible source of a server block: any failure
# is then loud instead of a silently-wrong app.
USER root
RUN rm -f /etc/nginx/conf.d/default.conf \
    && chown -R 101:0 /etc/nginx/conf.d \
    && chmod -R g+w /etc/nginx/conf.d
USER 101
EXPOSE 8080
# CMD inherited from nginx-unprivileged base image
