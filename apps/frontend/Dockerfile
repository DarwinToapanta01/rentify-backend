FROM node:22.21.1-alpine3.22 AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/frontend/package.json apps/frontend/package.json
RUN npm ci --workspace @rentify/frontend --install-strategy=hoisted

FROM node:22.21.1-alpine3.22 AS builder
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json ./
COPY apps/frontend ./apps/frontend
WORKDIR /app/apps/frontend
RUN npm run build

FROM node:22.21.1-alpine3.22 AS runtime
ENV NODE_ENV=production PORT=3005 HOSTNAME=0.0.0.0
WORKDIR /app
USER node
COPY --from=builder --chown=node:node /app/apps/frontend/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/frontend/.next/static ./apps/frontend/.next/static
COPY --from=builder --chown=node:node /app/apps/frontend/public ./apps/frontend/public
EXPOSE 3005
CMD ["node", "apps/frontend/server.js"]
