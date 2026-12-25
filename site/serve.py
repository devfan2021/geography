#!/usr/bin/env python3
"""地理期末冲刺站 · 本地静态服务器（支持 Range 分片请求）

python3 -m http.server 不支持 Accept-Ranges，pdf.js 会把几百 MB 的 PDF 整包下载再解析。
这里基于 SimpleHTTPRequestHandler 增加 Range / 206 支持，翻页时按需读取。
"""
import os
import re
import http.server

PORT = int(os.environ.get("PORT", "8642"))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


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
    server_version = "GeoReview/2.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        buf = getattr(self, "_headers_buffer", [])
        if not any(b.lower().startswith(b"accept-ranges") for b in buf):
            self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    def send_head(self):
        path = self.translate_path(self.path)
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
            # 后缀范围：最后 N 字节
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


def main():
    os.chdir(ROOT)
    with http.server.ThreadingHTTPServer(("0.0.0.0", PORT), Handler) as httpd:
        print(f"🌏 地理期末冲刺站已启动： http://localhost:{PORT}/site/")
        print("（支持 Range 分片加载，PDF 阅读器按需读取；按 Ctrl+C 停止）")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n已停止")


if __name__ == "__main__":
    main()
