# --- Stage 1: Build frontend ---
FROM node:20-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
COPY shared/ /app/shared/
RUN npm run build

# --- Stage 2: Build backend ---
FROM node:20-alpine AS backend-build
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/ ./
COPY shared/ /app/shared/
RUN npm run build

# --- Stage 3: Production ---
FROM node:20-alpine
WORKDIR /app

# Copy backend build + production deps
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

COPY --from=backend-build /app/backend/dist ./dist
COPY --from=frontend-build /app/frontend/dist ./public
COPY shared/ /shared/

# Create directories for uploads and file-based project storage
RUN mkdir -p /app/uploads /app/data/projects

ENV NODE_ENV=production
ENV PORT=3000
ENV UPLOADS_DIR=/app/uploads
ENV PROJECTS_DIR=/app/data/projects

EXPOSE 3000

CMD ["node", "dist/index.js"]
