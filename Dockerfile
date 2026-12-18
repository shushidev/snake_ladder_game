FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev || true
ENV PORT=3001 NODE_ENV=production
EXPOSE 3001
CMD ["node", "server/src/index.js"]
