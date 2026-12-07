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

FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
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

FROM node:26-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Copy entire /usr/local from deps to get pnpm with all dependencies
COPY --from=deps /usr/local /usr/local
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM node:26-alpine AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
# Next.js standalone output: a self-contained server plus static assets.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:3000/api/healthz || exit 1
CMD ["node", "server.js"]
