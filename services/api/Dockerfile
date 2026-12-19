FROM node:22-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY services/api/package.json services/api/

FROM base AS build
RUN npm ci --no-audit --no-fund
COPY services/api/tsconfig*.json services/api/
COPY services/api/src services/api/src
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production API_HOST=0.0.0.0
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/services/api/dist services/api/dist
COPY web web
RUN chmod 755 web && chmod 644 web/*
USER node
EXPOSE 3000
CMD ["node", "services/api/dist/start.js"]
