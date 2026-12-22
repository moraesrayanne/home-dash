# Image of the server (which also serves the built web app).
# Build context is the repository root: docker build -f apps/server/Dockerfile .
# Tag and digest: the digest is what is pulled; Dependabot updates both.
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base

# ---- build: install everything, build web and server, then prune to production deps
FROM base AS build
WORKDIR /app
# Yarn 4 is versioned in the repository (.yarn/releases), no corepack needed.
ENV YARN="node /app/.yarn/releases/yarn-4.19.0.cjs"

# Manifests first, so the dependency layer is cached until a dependency changes.
COPY .yarnrc.yml package.json yarn.lock ./
COPY .yarn/releases .yarn/releases
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
COPY apps/agent/package.json apps/agent/
COPY packages/shared/package.json packages/shared/
RUN $YARN install --immutable

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
COPY apps/server apps/server
RUN $YARN workspace @hd/web build && $YARN workspace @hd/server build
# Drop devDependencies (the server bundle keeps only third-party packages external).
RUN $YARN workspaces focus --production @hd/server

# ---- runtime: only what is needed to run
FROM base AS runtime
ENV NODE_ENV=production \
    HD_HOST=0.0.0.0 \
    HD_PORT=3000 \
    HD_DATA_DIR=/data
WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/server/package.json apps/server/package.json
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/apps/server/drizzle apps/server/drizzle
COPY --from=build /app/apps/web/dist apps/web/dist

# Data directory (SQLite and photos) owned by the unprivileged user.
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.HD_PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

CMD ["node", "apps/server/dist/main.js"]
