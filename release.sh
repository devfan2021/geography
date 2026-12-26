#!/usr/bin/env bash
# 云端构建并发布：在云端 git 仓库根目录执行
# 用法：
#   ./release.sh                         # 发布到默认 Nginx 目录 /var/www/geo-atlas
#   ./release.sh /data/www/geo-atlas     # 或自定义目录
#   WEB_ROOT=/data/www/geo-atlas ./release.sh
# 可选环境变量：
#   SKIP_INSTALL=1   跳过 npm ci（复用已有 node_modules，更快）
set -euo pipefail
cd "$(dirname "$0")"
REPO_DIR="$(pwd)"
WEB_ROOT="${1:-${WEB_ROOT:-/var/www/geo-atlas}}"

echo "==> 仓库目录: $REPO_DIR"
echo "==> 发布目录: $WEB_ROOT"

command -v node >/dev/null 2>&1 || { echo "❌ 未安装 Node.js，需要 Node >= 20.19 或 >= 22.12"; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "❌ 未安装 npm"; exit 1; }
node -e 'const [a,b]=process.versions.node.split(".").map(Number); if (!(a>22 || (a===22&&b>=12) || (a===20&&b>=19))) { console.error("❌ Node 版本过低: " + process.versions.node + "，需要 >= 20.19 或 >= 22.12"); process.exit(1) }'

if [ -d resource ] && command -v python3 >/dev/null 2>&1 && [ -f scripts/validate_content.py ]; then
  echo "==> 校验内容包..."
  python3 scripts/validate_content.py
else
  echo "⚠️ 未检测到 resource/ 或 python3，跳过内容校验（首次部署请先在本地运行 sync-resources.sh 同步资料）"
fi

cd app
if [ "${SKIP_INSTALL:-0}" != "1" ]; then
  if [ -f package-lock.json ]; then
    echo "==> 安装依赖: npm ci"
    npm ci
  else
    echo "==> 安装依赖: npm install"
    npm install
  fi
fi
echo "==> 构建前端: npm run build"
npm run build
[ -f dist/index.html ] || { echo "❌ 构建产物缺少 app/dist/index.html"; exit 1; }

cd "$REPO_DIR"
echo "==> 发布构建产物到 $WEB_ROOT"
if ! mkdir -p "$WEB_ROOT" 2>/dev/null; then
  echo "❌ 无法创建发布目录 $WEB_ROOT（权限不足）。可执行 sudo chown -R \$USER $(dirname "$WEB_ROOT") 后重试"
  exit 1
fi
if [ ! -w "$WEB_ROOT" ]; then
  echo "❌ 发布目录不可写: $WEB_ROOT（请调整目录属主或使用 sudo 运行）"
  exit 1
fi
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete --exclude '.DS_Store' app/dist/ "$WEB_ROOT/"
else
  echo "（未安装 rsync，改用 cp 覆盖发布）"
  find "$WEB_ROOT" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  cp -a app/dist/. "$WEB_ROOT/"
fi

echo "✅ 发布完成: $WEB_ROOT"
echo "   若 Nginx 配置有变化请执行: sudo nginx -t && sudo systemctl reload nginx"
