FROM node:24-alpine AS build
WORKDIR /repo
RUN npm install --global pnpm@12.26.0
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/domain/package.json packages/domain/
COPY packages/application/package.json packages/application/
COPY packages/contracts/package.json packages/contracts/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.base.json ./
COPY packages packages
COPY apps apps
RUN pnpm --filter @tablo/api build && pnpm --filter @tablo/web build
RUN pnpm --filter @tablo/api deploy --prod /deploy

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
ENV WEB_DIST_DIRECTORY=/app/web
WORKDIR /app
COPY --from=build /deploy/package.json ./package.json
COPY --from=build /deploy/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/web/dist/browser ./web
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "dist/main.js"]
