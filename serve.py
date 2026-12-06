#!/usr/bin/env python3
"""Local-only server (127.0.0.1) with single-page-app fallback.

Usage: python3 serve.py [port]
"""
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

ROOT = os.path.dirname(os.path.abspath(__file__))


class H(SimpleHTTPRequestHandler):
    def send_head(self):
        raw_path = urlsplit(self.path).path  # strip query/fragment before checking
        fs_path = self.translate_path(raw_path)

        # SPA fallback only for app routes, never for real files/dirs or missing assets.
        if not os.path.isfile(fs_path):
            last = os.path.basename(raw_path.rstrip("/"))
            if "." not in last:
                self.path = "/index.html"

        return super().send_head()

    def list_directory(self, path):  # no directory listing
        self.send_error(404, "Not found")
        return None

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def parse_port(argv):
    if len(argv) <= 1:
        return 8779
    try:
        port = int(argv[1])
    except ValueError:
        raise SystemExit(f"Invalid port: {argv[1]!r} (expected integer 1-65535)")
    if not (1 <= port <= 65535):
        raise SystemExit(f"Invalid port: {port} (expected integer 1-65535)")
    return port


if __name__ == "__main__":
    port = parse_port(sys.argv)
    ThreadingHTTPServer(("127.0.0.1", port), partial(H, directory=ROOT)).serve_forever()
