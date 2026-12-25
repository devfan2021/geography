#!/bin/bash
# 启动地理期末复习网站
cd "$(dirname "$0")"
PORT=${PORT:-8642}
echo "🌏 地理期末冲刺站已启动： http://localhost:$PORT/site/"
echo "（请用浏览器访问上面的地址；读课本需要本地服务器，直接双击 html 可能打不开 PDF）"
echo "按 Ctrl+C 停止"
python3 -m http.server "$PORT" --bind 0.0.0.0 --directory ..
