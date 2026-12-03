FROM node:22.21.1-alpine3.22 AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/event-contracts/package.json packages/event-contracts/package.json
COPY apps/notificaciones/package.json apps/notificaciones/package.json
RUN npm ci --omit=dev --workspace @rentify/notificaciones --install-strategy=nested

FROM node:22.21.1-alpine3.22 AS runtime
ENV NODE_ENV=production
WORKDIR /app
USER node
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node packages/event-contracts ./packages/event-contracts
COPY --chown=node:node apps/notificaciones ./apps/notificaciones
COPY --from=dependencies --chown=node:node /app/apps/notificaciones/node_modules ./apps/notificaciones/node_modules
WORKDIR /app/apps/notificaciones
EXPOSE 3001
CMD ["node", "src/index.js"]
