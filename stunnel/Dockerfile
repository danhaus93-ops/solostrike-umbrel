# v3.7.7: Alpine 3.25 pinned by digest (3.20 reached end of life in April 2026).
# Bump: .github/workflows/base-images.yml prints current digests.
FROM alpine:3.25.0@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc

RUN apk add --no-cache stunnel openssl ca-certificates

COPY entrypoint.sh /entrypoint.sh
COPY stunnel.conf.template /etc/stunnel/stunnel.conf.template
RUN chmod +x /entrypoint.sh

# Pre-create directories owned by nobody (the runtime user).
# Volume mounts at runtime need host /certs directory owned by UID 65534.
# (For users upgrading from v1.11.52: uninstall + reinstall is required.)
RUN mkdir -p /run/stunnel /certs && \
    chown -R nobody:nobody /run/stunnel /certs

EXPOSE 4333

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD pgrep stunnel > /dev/null || exit 1

# v1.11.53: pure non-root execution. UID 65534 (nobody, built into alpine).
USER nobody

ENTRYPOINT ["/entrypoint.sh"]
