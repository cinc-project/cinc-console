# syntax=docker/dockerfile:1
# Build configuration: 
# - For public npm (default): just run `podman build -t <image> .`
# - For custom npm registry:
#   1. Copy .npmrc.template to .npmrc
#   2. Fill in your registry URL and credentials
#   3. Run `podman build -t <image> .`
# 
# The .npmrc will be used during build and is not included in the final image.

# Build on Debian 13 (glibc) to match the distroless runtime below: the native
# binaries pnpm installs (Next's SWC, sharp) are per-libc, and an Alpine (musl)
# build would ship ones the runtime can't load. Base images are pinned by
# digest; Dependabot keeps them current.
FROM node:26-trixie-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS deps
WORKDIR /app
# Node 25+ no longer bundles Corepack, so install it before enabling. Corepack
# then uses the pnpm version pinned by package.json's "packageManager" field.

# Conditionally copy .npmrc if it exists in build context
# npm looks for .npmrc in the user's home directory (~/.npmrc)
COPY .npmrc* /root/

RUN npm install -g corepack@latest && corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Configure npm from .npmrc, then pre-install the package.json-pinned pnpm
# version to avoid Corepack download issues with some private registries.
RUN sh -c 'if [ -f /root/.npmrc ]; then \
      registry=$(grep "^registry=" /root/.npmrc | cut -d"=" -f2) && \
      token=$(grep "^//" /root/.npmrc | grep "_authToken=" | cut -d"=" -f2) && \
      registry_host=$(echo "$registry" | sed "s|https://||;s|/$||") && \
      pnpm_version=$(node -p "require(\"./package.json\").packageManager.split(\"@\")[1]") && \
      npm config set registry "$registry" && \
      npm config set "//$registry_host:_authToken" "$token" && \
      echo "Using custom registry: $registry" && \
      npm install -g --force pnpm@$pnpm_version; \
    else \
      echo "Using default public registry"; \
    fi' && \
    pnpm install --frozen-lockfile

FROM node:26-trixie-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Copy entire /usr/local from deps to get pnpm with all dependencies
COPY --from=deps /usr/local /usr/local
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# Distroless: Node and its runtime libraries, with no shell, package manager or
# coreutils. Its ENTRYPOINT is /nodejs/bin/node.
FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:856db4bb580bcae43603aeba041fb63ed778add6d65a48a09dcdf6005a271b2c AS run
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
