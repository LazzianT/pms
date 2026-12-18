# API server. Build context is the repository root:  docker build -f server/Dockerfile .
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app

# Install production dependencies first so this layer is cached until package files change.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server ./server

USER node
EXPOSE 3000
CMD ["node", "server/index.js"]
