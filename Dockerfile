FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dependencies
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM dependencies AS build
COPY . .
RUN mkdir -p public && NEXT_STANDALONE=1 npm run build

FROM dependencies AS migrate
COPY drizzle.config.ts tsconfig.json ./
COPY drizzle ./drizzle
COPY src/server/db/schema.ts ./src/server/db/schema.ts
COPY scripts/create-admin.mjs scripts/preprod-load.mjs ./scripts/
CMD ["npm", "run", "db:migrate"]

FROM base AS app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
