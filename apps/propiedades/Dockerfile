FROM node:22.21.1-alpine3.22 AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/service-auth/package.json packages/service-auth/package.json
COPY apps/propiedades/package.json apps/propiedades/package.json
COPY apps/propiedades/prisma apps/propiedades/prisma
RUN npm ci --omit=dev --workspace @rentify/propiedades --install-strategy=nested \
    && npx prisma generate --schema apps/propiedades/prisma/schema.prisma

FROM node:22.21.1-alpine3.22 AS runtime
ENV NODE_ENV=production
WORKDIR /app
USER node
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node packages/service-auth ./packages/service-auth
COPY --chown=node:node apps/propiedades ./apps/propiedades
COPY --from=dependencies --chown=node:node /app/apps/propiedades/node_modules ./apps/propiedades/node_modules
COPY --from=dependencies --chown=node:node /app/apps/propiedades/src/infraestructura/persistencia/cliente-generado ./apps/propiedades/src/infraestructura/persistencia/cliente-generado
WORKDIR /app/apps/propiedades
EXPOSE 3002
CMD ["sh", "-c", "npx prisma migrate deploy --schema prisma/schema.prisma && node src/index.js"]
