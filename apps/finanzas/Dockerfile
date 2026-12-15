FROM node:22.21.1-alpine3.22 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/service-auth/package.json packages/service-auth/package.json
COPY apps/finanzas/package.json apps/finanzas/package.json
COPY apps/finanzas/prisma apps/finanzas/prisma
RUN npm ci --omit=dev --workspace @rentify/finanzas --install-strategy=nested && npx prisma generate --schema apps/finanzas/prisma/schema.prisma
FROM node:22.21.1-alpine3.22
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps --chown=node:node /app/node_modules node_modules
COPY --from=deps --chown=node:node /app/apps/finanzas/node_modules apps/finanzas/node_modules
COPY --chown=node:node packages/service-auth packages/service-auth
COPY --chown=node:node apps/finanzas apps/finanzas
COPY --from=deps --chown=node:node /app/apps/finanzas/src/infraestructura/cliente-generado apps/finanzas/src/infraestructura/cliente-generado
USER node
WORKDIR /app/apps/finanzas
EXPOSE 3004
CMD ["sh","-c","npx prisma migrate deploy --schema prisma/schema.prisma && node src/index.js"]
