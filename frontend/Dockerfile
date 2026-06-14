# Build context is the repo root, so orval can read backend/openapi.yaml
# (its input is ../backend/openapi.yaml).
#
#   docker build -f frontend/Dockerfile -t todo-web .

# Stage 1 — build the SPA
FROM node:24-alpine AS build
WORKDIR /repo/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY backend/openapi.yaml /repo/backend/openapi.yaml
COPY frontend/ ./
RUN npm run build

# Stage 2 — serve static assets + reverse-proxy /api
FROM nginx:alpine
COPY deploy/nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/frontend/dist /usr/share/nginx/html
EXPOSE 80
