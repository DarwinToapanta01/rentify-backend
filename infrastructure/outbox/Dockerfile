FROM node:22.21.1-alpine3.22 AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/event-contracts/package.json packages/event-contracts/package.json
COPY apps/notificaciones/package.json apps/notificaciones/package.json
COPY prisma/schema.prisma prisma/schema.prisma
RUN npm ci && npx prisma generate && npm prune --omit=dev

FROM node:22.21.1-alpine3.22 AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./package.json
COPY --chown=node:node prisma/schema.prisma ./prisma/schema.prisma
COPY --chown=node:node packages/event-contracts ./packages/event-contracts
COPY --chown=node:node src ./src
USER node
CMD ["node", "src/publicador-outbox.js"]
