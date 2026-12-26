#!/usr/bin/env python3
"""地理学习舱 · 本地服务器

- `/`            托管 app/dist（Vue 3 构建产物，SPA history 路由回退到 index.html）
- `/resource/*`  托管 resource/ 下的 PDF 等原始资料，支持 HTTP Range 分片（206）
  大体积电子课本约 470 MB、图册约 245 MB；没有 Range 支持时 pdf.js 会整包下载，
  这里按 Range 分片返回字节区间，阅读器只加载需要的部分。
"""
import os
import re
import urllib.parse
import http.server

HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8642"))
ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, "app", "dist")
RESOURCE = os.path.join(ROOT, "resource")


class RangeFile:
    """把文件读取限制在 [start, start + length) 范围内。"""

    def __init__(self, fileobj, length):
        self._f = fileobj
        self._remaining = length

    def read(self, size=-1):
        if self._remaining <= 0:
            return b""
        if size is None or size < 0 or size > self._remaining:
            size = self._remaining
        data = self._f.read(size)
        self._remaining -= len(data)
        return data

    def close(self):
        self._f.close()


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "GeoAtlas/1.0"

    def translate_path(self, path):
        raw = urllib.parse.urlsplit(path).path
        clean = urllib.parse.unquote(raw)
        if clean.startswith("/resource/"):
            rel = clean[len("/resource/"):]
            full = os.path.normpath(os.path.join(RESOURCE, rel))
            if not (full == RESOURCE or full.startswith(RESOURCE + os.sep)):
                return os.path.join(DIST, "__forbidden__")
            return full
        rel = clean.lstrip("/")
        full = os.path.normpath(os.path.join(DIST, rel))
        if rel and os.path.isfile(full):
            return full
        # 静态资源缺失 → 404；其余路径交给 SPA 路由
        if clean.startswith(("/assets/", "/media/", "/pdf/")) or os.path.splitext(clean)[1]:
            return full
        return os.path.join(DIST, "index.html")

    def end_headers(self):
        buf = getattr(self, "_headers_buffer", [])
        if not any(b.lower().startswith(b"accept-ranges") for b in buf):
            self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    def send_head(self):
        path = self.translate_path(self.path)
        if path.endswith("__forbidden__"):
            self.send_error(403, "Forbidden")
            return None
        if os.path.isdir(path):
            return super().send_head()
        if not os.path.isfile(path):
            self.send_error(404, "File not found")
            return None
        rng = self.headers.get("Range")
        if not rng:
            return super().send_head()
        m = re.match(r"bytes=(\d*)-(\d*)$", rng.strip())
        if not m or (not m.group(1) and not m.group(2)):
            return super().send_head()
        size = os.path.getsize(path)
        if m.group(1):
            start = int(m.group(1))
            end = int(m.group(2)) if m.group(2) else size - 1
        else:
            n = int(m.group(2))
            start = max(0, size - n)
            end = size - 1
        if start >= size or start > end:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        end = min(end, size - 1)
        length = end - start + 1
        try:
            f = open(path, "rb")
        except OSError:
            self.send_error(404, "File not found")
            return None
        f.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(length))
        self.send_header("Last-Modified", self.date_time_string(int(os.path.getmtime(path))))
        self.end_headers()
        return RangeFile(f, length)

    def log_message(self, fmt, *args):
        # 只打印错误，保持终端干净
        if args and str(args[1] if len(args) > 1 else "").startswith(("4", "5")):
            super().log_message(fmt, *args)


class LocalHTTPServer(http.server.ThreadingHTTPServer):
    """避免 HTTPServer.server_bind 里的 socket.getfqdn 在某些网络环境卡住。"""

    def server_bind(self):
        import socketserver
        socketserver.TCPServer.server_bind(self)
        host, port = self.server_address[:2]
        self.server_name = "localhost"
        self.server_port = port


def main():
    if not os.path.isdir(DIST):
        print("⚠️ 未找到 app/dist，请先执行： cd app && npm install && npm run build", flush=True)
    with LocalHTTPServer((HOST, PORT), Handler) as httpd:
        shown = "localhost" if HOST in ("127.0.0.1", "0.0.0.0") else HOST
        print(f"🌏 地理学习舱已启动： http://{shown}:{PORT}/（监听 {HOST}:{PORT}）", flush=True)
        print("（PDF 通过 Range 分片按需读取；按 Ctrl+C 停止）", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n已停止")


if __name__ == "__main__":
    main()
