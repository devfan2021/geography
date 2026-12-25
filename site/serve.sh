#!/bin/bash
# 启动地理期末复习网站（支持 Range 分片加载，PDF 按需读取）
set -e
cd "$(dirname "$0")"
PORT=${PORT:-8642}
export PORT
echo "🌏 地理期末冲刺站已启动： http://localhost:$PORT/site/"
echo "（请用浏览器访问上面的地址；直接双击 html 可看考点/闪卡/小测，但读 PDF 需要本服务器）"
echo "按 Ctrl+C 停止"
exec python3 serve.py
