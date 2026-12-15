FROM node:22.21.1-alpine3.22 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/service-auth/package.json packages/service-auth/package.json
COPY apps/arrendamientos/package.json apps/arrendamientos/package.json
COPY apps/arrendamientos/prisma apps/arrendamientos/prisma
RUN npm ci --omit=dev --workspace @rentify/arrendamientos --install-strategy=nested && npx prisma generate --schema apps/arrendamientos/prisma/schema.prisma
FROM node:22.21.1-alpine3.22
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps --chown=node:node /app/node_modules node_modules
COPY --from=deps --chown=node:node /app/apps/arrendamientos/node_modules apps/arrendamientos/node_modules
COPY --chown=node:node packages/service-auth packages/service-auth
COPY --chown=node:node apps/arrendamientos apps/arrendamientos
COPY --from=deps --chown=node:node /app/apps/arrendamientos/src/infraestructura/cliente-generado apps/arrendamientos/src/infraestructura/cliente-generado
USER node
WORKDIR /app/apps/arrendamientos
EXPOSE 3003
CMD ["sh","-c","npx prisma migrate deploy --schema prisma/schema.prisma && node src/index.js"]
