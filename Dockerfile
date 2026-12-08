# ---- 阶段 1：构建前端静态产物 ----
FROM node:24-alpine AS build
WORKDIR /app

# 先装依赖，利用镜像层缓存
COPY package.json package-lock.json ./
RUN npm ci

# 再拷贝源码与配置，构建 dist/
COPY . .
RUN npm run build

# ---- 阶段 2：Caddy 托管静态 + 反代 /api + 自动 HTTPS ----
FROM caddy:2-alpine

COPY --from=build /app/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile

EXPOSE 80 443
