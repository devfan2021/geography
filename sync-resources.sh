#!/usr/bin/env bash
# 在本地电脑执行：把 resource/ 同步到云端资源目录
# 服务器地址、端口、目录与登录凭据全部读取本地配置文件（默认同目录 .deploy.env，已 gitignore，不提交）
#
# 用法:
#   ./sync-resources.sh
#   DEPLOY_CONF=/path/to/.deploy.env ./sync-resources.sh
# 可选环境变量:
#   DELETE=1     同步时删除云端多余文件（谨慎使用）
#   DRY_RUN=1    只演练，不实际传输
set -euo pipefail
cd "$(dirname "$0")"

CONF="${DEPLOY_CONF:-./.deploy.env}"
if [ ! -f "$CONF" ]; then
  echo "❌ 未找到本地配置文件: $CONF"
  echo "   请复制 .deploy.env.example 为 .deploy.env，并填写 REMOTE_HOST / REMOTE_USER / REMOTE_DIR 与登录方式（SSH_KEY 或 REMOTE_PASSWORD）"
  exit 1
fi

set -a
# shellcheck disable=SC1090
. "$CONF"
set +a

REMOTE_HOST="${REMOTE_HOST:-}"
REMOTE_USER="${REMOTE_USER:-root}"
REMOTE_PORT="${REMOTE_PORT:-22}"
REMOTE_DIR="${REMOTE_DIR:-}"
SSH_KEY="${SSH_KEY:-}"
REMOTE_PASSWORD="${REMOTE_PASSWORD:-}"

[ -n "$REMOTE_HOST" ] || { echo "❌ 配置缺少 REMOTE_HOST"; exit 1; }
[ -n "$REMOTE_DIR" ] || { echo "❌ 配置缺少 REMOTE_DIR"; exit 1; }
if [ -n "$SSH_KEY" ] && [ "${SSH_KEY:0:1}" = "~" ]; then
  SSH_KEY="$HOME${SSH_KEY:1}"
fi

LOCAL_DIR="$(pwd)/resource"
[ -d "$LOCAL_DIR" ] || { echo "❌ 本地未找到 resource 目录: $LOCAL_DIR"; exit 1; }
command -v rsync >/dev/null 2>&1 || { echo "❌ 本机未安装 rsync"; exit 1; }
command -v ssh >/dev/null 2>&1 || { echo "❌ 本机未安装 ssh"; exit 1; }

TARGET="${REMOTE_USER}@${REMOTE_HOST}"
TMPDIR_ASK=""
cleanup() { [ -n "$TMPDIR_ASK" ] && rm -rf "$TMPDIR_ASK"; }
trap cleanup EXIT

ssh_opts=(-p "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)
rsync_ssh="ssh -p $REMOTE_PORT -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15"

use_key_auth() {
  ssh_opts+=(-i "$SSH_KEY" -o IdentitiesOnly=yes -o BatchMode=yes -o PreferredAuthentications=publickey)
  rsync_ssh+=" -i '$SSH_KEY' -o IdentitiesOnly=yes -o BatchMode=yes -o PreferredAuthentications=publickey"
}

use_password_auth() {
  TMPDIR_ASK="$(mktemp -d -t geo-askpass)"
  local ask="$TMPDIR_ASK/askpass.sh"
  cat > "$ask" <<'ASKPASS'
#!/bin/sh
printf '%s\n' "$REMOTE_PASSWORD"
ASKPASS
  chmod 700 "$ask"
  export REMOTE_PASSWORD SSH_ASKPASS="$ask" SSH_ASKPASS_REQUIRE=force DISPLAY=:0
  ssh_opts+=(-o PreferredAuthentications=password -o PubkeyAuthentication=no)
  rsync_ssh+=" -o PreferredAuthentications=password -o PubkeyAuthentication=no"
}

# 认证方式：优先 SSH 密钥（推荐）；密钥不可用且配置了密码时回退到密码
AUTH="key"
if [ -n "$SSH_KEY" ] && [ -f "$SSH_KEY" ]; then
  chmod 600 "$SSH_KEY" 2>/dev/null || true
  use_key_auth
  if ! ssh "${ssh_opts[@]}" "$TARGET" "true" >/dev/null 2>&1; then
    if [ -n "$REMOTE_PASSWORD" ]; then
      echo "⚠️ SSH 密钥登录失败（公钥可能尚未加入服务器），改用配置中的密码登录"
      ssh_opts=(-p "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)
      rsync_ssh="ssh -p $REMOTE_PORT -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15"
      use_password_auth
      AUTH="password"
    else
      echo "❌ SSH 密钥登录失败，请检查 $SSH_KEY 是否已加入服务器 authorized_keys"
      exit 1
    fi
  fi
elif [ -n "$REMOTE_PASSWORD" ]; then
  command -v ssh >/dev/null 2>&1 || { echo "❌ 未安装 ssh"; exit 1; }
  use_password_auth
  AUTH="password"
else
  ssh_opts+=(-o BatchMode=yes)
  rsync_ssh+=" -o BatchMode=yes"
  AUTH="agent"
fi

echo "==> 同步方式: $AUTH | 目标: $TARGET:$REMOTE_DIR"
echo "==> 准备云端目录..."
ssh "${ssh_opts[@]}" "$TARGET" "mkdir -p '$REMOTE_DIR'"

opts=(-avP --exclude '.DS_Store' --exclude '__pycache__' --exclude '*.tmp')
[ "${DELETE:-0}" = "1" ] && opts+=(--delete)
[ "${DRY_RUN:-0}" = "1" ] && opts+=(--dry-run)

echo "==> 同步资料: $LOCAL_DIR/  →  $TARGET:$REMOTE_DIR/"
rsync "${opts[@]}" -e "$rsync_ssh" "$LOCAL_DIR/" "$TARGET:$REMOTE_DIR/"

if [ "${DRY_RUN:-0}" != "1" ]; then
  echo "==> 修正云端资料权限（确保 nginx 可读）..."
  ssh "${ssh_opts[@]}" "$TARGET" "chmod -R a+rX '$REMOTE_DIR'"
fi

echo "✅ 资源同步完成（已开启断点续传，重复执行只传输新增/变化的文件）"
