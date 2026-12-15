FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY client/package*.json client/
RUN npm --prefix client ci
COPY client client
COPY shared shared
RUN npm --prefix client run build

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server ./
COPY shared /app/shared
COPY --from=build /app/client/dist /app/client/dist
ENV NODE_ENV=production PORT=3001 DB_PATH=/data/marina.db
EXPOSE 3001
CMD ["node", "src/index.js"]
