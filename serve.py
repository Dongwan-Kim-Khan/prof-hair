"""교수님머리뽑기 로컬 정적 서버 (파이썬 표준 라이브러리만 사용).

실행:
  python serve.py            -> http://localhost:8780
  python serve.py 8785       -> http://localhost:8785
  python serve.py 8780 --lan -> 같은 와이파이의 아이패드에서도 접속 가능 (0.0.0.0)
"""
import mimetypes
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))

for ext, typ in {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".webmanifest": "application/manifest+json; charset=utf-8",
}.items():
    mimetypes.add_type(typ, ext)


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    args = sys.argv[1:]
    lan = "--lan" in args
    ports = [int(a) for a in args if a.isdigit()]
    port = ports[0] if ports else 8780
    host = "0.0.0.0" if lan else "127.0.0.1"
    srv = ThreadingHTTPServer((host, port), partial(Handler, directory=ROOT))
    print(f"교수님머리뽑기: http://localhost:{port} (host={host}, 끄기: Ctrl+C)")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
