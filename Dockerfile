# syntax=docker/dockerfile:1
# Build configuration:
# - For public npm (default): just run `docker build -t <image> .`
# - For a private npm registry:
#   1. Copy .npmrc.template to .npmrc and fill in your registry URL and token
#   2. Pass it as a build secret:
#        docker build --secret id=npmrc,src=.npmrc -t <image> .
#      (`make docker-build` adds the --secret flag when .npmrc exists.)
#
# The secret is mounted at ~/.npmrc only for the RUN steps that fetch packages,
# so the token is never written to an image layer or the build cache.
# .dockerignore keeps .npmrc out of the build context entirely.

# Build on Debian 13 (glibc) to match the distroless runtime below: the native
# binaries pnpm installs (Next's SWC, sharp) are per-libc, and an Alpine (musl)
# build would ship ones the runtime can't load. Base images are pinned by
# digest; Dependabot keeps them current.
FROM node:26-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY tools/eslint-config/package.json ./tools/eslint-config/
# Node 25+ no longer bundles Corepack, so install it before enabling. Corepack
# then uses the pnpm version pinned by package.json's "packageManager" field.
# With a private registry, pre-install that pnpm version through npm instead,
# to avoid Corepack download issues with some private registries. npm and pnpm
# both read the registry and token straight from the mounted ~/.npmrc.
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    npm install -g corepack@latest && corepack enable && \
    if [ -f /root/.npmrc ]; then \
      echo "Using the registry from the npmrc build secret" && \
      npm install -g --force "pnpm@$(node -p 'require("./package.json").packageManager.split("@")[1]')"; \
    else \
      echo "Using default public registry"; \
    fi && \
    pnpm install --frozen-lockfile

FROM node:26-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Copy entire /usr/local from deps to get pnpm with all dependencies
COPY --from=deps /usr/local /usr/local
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# What the .deb and .rpm packages install (`make packages`): the standalone
# server and the Node it was built with, as files. The final image doesn't use
# this stage.
FROM scratch AS package
COPY --from=build /usr/local/bin/node /node
COPY --from=build /usr/local/LICENSE /node-LICENSE
COPY --from=build /app/.next/standalone /app
COPY --from=build /app/.next/static /app/.next/static
COPY --from=build /app/public /app/public

# Distroless: Node and its runtime libraries, with no shell, package manager or
# coreutils. Its ENTRYPOINT is /nodejs/bin/node.
FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:1999add58ac3e8267655ac284abb7a518edd4bc39c2d41fa77beb50844421661 AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# Next.js standalone output: a self-contained server plus static assets. The
# files stay root-owned, so the server can't modify its own code.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/scripts/healthcheck.mjs ./healthcheck.mjs
# distroless's "nonroot" user, by number, so Kubernetes can verify runAsNonRoot
# from the image. The chart's runAsUser and Compose's user use the same IDs.
USER 65532:65532
EXPOSE 3000
# No shell or wget here, so node probes /api/healthz itself.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["/nodejs/bin/node", "/app/healthcheck.mjs"]
CMD ["server.js"]
