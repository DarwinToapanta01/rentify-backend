FROM node:22.21.1-alpine3.22
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/service-auth/package.json packages/service-auth/package.json
COPY apps/api-gateway/package.json apps/api-gateway/package.json
RUN npm ci --omit=dev --workspace @rentify/api-gateway --install-strategy=nested
COPY --chown=node:node packages/service-auth packages/service-auth
COPY --chown=node:node apps/api-gateway apps/api-gateway
USER node
WORKDIR /app/apps/api-gateway
EXPOSE 3000
CMD ["node", "src/index.js"]
