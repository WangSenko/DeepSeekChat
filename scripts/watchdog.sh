#!/usr/bin/env bash
# DeepSeekChat 容器健康看门狗
# 作用：检测 api / web 两个服务是否正常运行且健康，异常则重启对应服务。
#       作为 docker `restart: unless-stopped` 的补充——它能处理「进程还活着但
#       healthcheck 持续失败(unhealthy)」以及「容器被意外停止」这类 restart 策略兜不住的情况。
#
# 手动执行：  bash scripts/watchdog.sh
# 定时执行（推荐，每分钟一次）：
#   crontab -e  # 加入下面这行（按实际项目路径调整）：
#   * * * * * /root/DeepSeekChat/scripts/watchdog.sh >> /var/log/ds-watchdog.log 2>&1
#
# 前提：运行用户可执行 docker（root 或加入 docker 组）。
set -uo pipefail

# 项目目录 = 脚本所在目录的上一级
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR" || { echo "[fatal] 无法进入项目目录 $APP_DIR"; exit 1; }

SERVICES=(api web)
ts() { date '+%Y-%m-%d %H:%M:%S'; }

for svc in "${SERVICES[@]}"; do
  cid="$(docker compose ps -q "$svc" 2>/dev/null || true)"

  if [ -z "$cid" ]; then
    echo "[$(ts)] $svc 容器不存在，执行 up -d ..."
    docker compose up -d "$svc"
    continue
  fi

  state="$(docker inspect -f '{{.State.Status}}' "$cid" 2>/dev/null || echo unknown)"
  health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" 2>/dev/null || echo none)"

  need_restart=false
  reason=""
  if [ "$state" != "running" ]; then
    need_restart=true; reason="state=$state"
  elif [ "$health" = "unhealthy" ]; then
    need_restart=true; reason="health=unhealthy"
  fi

  if [ "$need_restart" = true ]; then
    echo "[$(ts)] $svc 异常($reason)，重启 ..."
    docker compose restart "$svc"
  else
    echo "[$(ts)] $svc 正常 state=$state health=$health"
  fi
done
