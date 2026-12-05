FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg chromium espeak-ng fonts-noto-core fonts-noto-color-emoji \
    ca-certificates openssl tini && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV REMOTION_BROWSER_EXECUTABLE=/usr/bin/chromium
COPY package.json package-lock.json ./
RUN npm ci
COPY --chown=node:node . .
RUN npx prisma generate && npm run dashboard:build && npm run video:bundle && mkdir -p output public/audio public/uploads node_modules/.cache && chown -R node:node output public/audio public/uploads src/generated node_modules/.cache dist
USER node
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["npm", "run", "api"]
