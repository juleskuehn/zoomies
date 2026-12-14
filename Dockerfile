FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json server.ts ./
COPY shared ./shared
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY static ./static
# Local files can be owner-only; keep the app root-owned and readable by the runtime user.
RUN chmod -R a+rX,go-w package.json dist static
USER node
EXPOSE 8080
CMD ["node", "dist/server.js"]
