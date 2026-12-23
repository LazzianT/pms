# API server. Build context is the repository root:  docker build -f server/Dockerfile .
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app

# Install production dependencies first so this layer is cached until package files change.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server ./server

# Evidence uploads. The folder must belong to the non-root user so a fresh named volume mounted here is writable.
RUN mkdir -p /app/uploads && chown node:node /app/uploads

USER node
EXPOSE 3000
CMD ["node", "server/index.js"]
