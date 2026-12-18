# One image for both services: compose.yaml runs it as `node bot.js` and as `node api.js`.

# Build stage: native modules (@discordjs/opus, bcrypt) may need a compiler.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Final image: no compiler, runs as the unprivileged "node" user.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json server.js bot.js api.js ./
COPY src ./src
USER node
CMD ["node", "server.js"]
