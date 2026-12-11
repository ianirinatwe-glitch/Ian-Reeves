# Build stage: compile the React app and bundle the server.
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Runtime stage: production dependencies only (the server bundle keeps packages external).
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY firebase-applet-config.json ./
EXPOSE 8080
ENV PORT=8080
CMD ["node", "dist/server.cjs"]
