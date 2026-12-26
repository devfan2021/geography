#!/usr/bin/env bash
# 云端构建并发布：在云端 git 仓库根目录执行
# 用法：
#   ./release.sh                              # 按 /geography/ 子路径构建并发布到 /var/www/geography
#   ./release.sh /data/www/geography          # 或自定义发布目录
#   WEB_ROOT=/data/www/geography SITE_BASE=/geography/ ./release.sh
# 可选环境变量：
#   WEB_ROOT       发布目录（默认 /var/www/geography）
#   SITE_BASE      前端部署子路径（默认 /geography/；若部署在根路径用 /）
#   NODE_BIN       指定 node 可执行文件（默认自动挑选满足版本要求的 node）
#   SKIP_INSTALL=1 跳过 npm ci（复用已有 node_modules，更快）
set -euo pipefail
cd "$(dirname "$0")"
REPO_DIR="$(pwd)"
WEB_ROOT="${1:-${WEB_ROOT:-/var/www/geography}}"
SITE_BASE="${SITE_BASE:-/geography/}"

# 规范化 SITE_BASE 为 /xxx/ 形式
case "$SITE_BASE" in
  /*) ;;
  *) SITE_BASE="/$SITE_BASE" ;;
esac
case "$SITE_BASE" in
  */) ;;
  *) SITE_BASE="$SITE_BASE/" ;;
esac

node_ok() {
  local bin="$1"
  "$bin" -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit((a>22 || (a===22&&b>=12) || (a===20&&b>=19)) ? 0 : 1)' >/dev/null 2>&1
}

NODE_BIN="${NODE_BIN:-}"
if [ -n "$NODE_BIN" ]; then
  [ -x "$NODE_BIN" ] || { echo "❌ 指定的 NODE_BIN 不可执行: $NODE_BIN"; exit 1; }
  node_ok "$NODE_BIN" || { echo "❌ 指定的 Node 版本不满足要求: $("$NODE_BIN" -v)（需要 >= 20.19 或 >= 22.12）"; exit 1; }
else
  candidates=()
  command -v node >/dev/null 2>&1 && candidates+=("$(command -v node)")
  shopt -s nullglob
  candidates+=(/usr/local/node-*/bin/node /opt/node*/bin/node "$HOME"/.nvm/versions/node/*/bin/node)
  shopt -u nullglob
  best=""
  bestv=""
  for c in "${candidates[@]}"; do
    [ -x "$c" ] || continue
    node_ok "$c" || continue
    v="$("$c" -p 'process.versions.node' 2>/dev/null || true)"
    [ -n "$v" ] || continue
    if [ -z "$best" ] || [ "$(printf '%s\n%s\n' "$bestv" "$v" | sort -V | tail -1)" = "$v" ]; then
      best="$c"
      bestv="$v"
    fi
  done
  if [ -z "$best" ]; then
    echo "❌ 未找到满足要求的 Node.js（需要 >= 20.19 或 >= 22.12，当前 PATH 中 node: $(node -v 2>/dev/null || echo 无)）"
    echo "   请安装新版 Node，或通过 NODE_BIN=/usr/local/node-v24.24.0/bin/node ./release.sh 指定"
    exit 1
  fi
  NODE_BIN="$best"
fi
export PATH="$(dirname "$NODE_BIN"):$PATH"

echo "==> 仓库目录: $REPO_DIR"
echo "==> 发布目录: ${WEB_ROOT}（访问子路径: ${SITE_BASE}）"
echo "==> 使用 Node: $(node -v)（${NODE_BIN}）"
command -v npm >/dev/null 2>&1 || { echo "❌ 未安装 npm"; exit 1; }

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
echo "==> 构建前端: VITE_BASE=$SITE_BASE npm run build"
VITE_BASE="$SITE_BASE" npm run build
[ -f dist/index.html ] || { echo "❌ 构建产物缺少 app/dist/index.html"; exit 1; }
if ! grep -q "${SITE_BASE}assets/" dist/index.html; then
  echo "❌ 构建产物未应用子路径前缀 ${SITE_BASE}，请检查 VITE_BASE 构建参数"
  exit 1
fi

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
if [ "$(id -u)" = "0" ] && id nginx >/dev/null 2>&1; then
  chown -R nginx:nginx "$WEB_ROOT"
fi

echo "✅ 发布完成: ${WEB_ROOT}（访问地址子路径 ${SITE_BASE}）"
echo "   若 Nginx 配置有变化请执行: sudo nginx -t && sudo systemctl reload nginx"
