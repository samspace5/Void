# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS web-build
WORKDIR /app
COPY package.json package-lock.json* ./
COPY web/package.json web/package.json
COPY server/package.json server/package.json
RUN npm install
COPY web web
RUN npm run build -w web

FROM node:22-bookworm-slim AS server-build
WORKDIR /app
COPY package.json package-lock.json* ./
COPY web/package.json web/package.json
COPY server/package.json server/package.json
RUN npm install
COPY server server
RUN npm run build -w server

FROM node:22-bookworm-slim AS runtime
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip ca-certificates curl \
  && pip3 install --break-system-packages --no-cache-dir yt-dlp \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=8787
ENV HOST=0.0.0.0
ENV STATIC_DIR=/app/web/dist
ENV PATH="/usr/local/bin:${PATH}"

COPY package.json package-lock.json* ./
COPY web/package.json web/package.json
COPY server/package.json server/package.json
RUN npm install --omit=dev -w server

COPY --from=server-build /app/server/dist /app/server/dist
COPY --from=web-build /app/web/dist /app/web/dist

EXPOSE 8787
CMD ["node", "server/dist/index.js"]
