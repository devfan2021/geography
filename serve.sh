#!/usr/bin/env bash
# 启动地理学习舱（先构建前端，再启动支持 Range 的本地服务器）
set -e
cd "$(dirname "$0")"
if [ ! -d app/dist ] || [ "${REBUILD:-0}" = "1" ]; then
  echo "📦 构建前端..."
  (cd app && npm install --silent && npm run build)
fi
exec python3 serve.py
