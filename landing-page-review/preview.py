#!/usr/bin/env python3
"""Serve an exact copy of the reviewed static page, with seekable MP4."""
import argparse
import base64
import functools
import hashlib
import http.server
import json
import re
import shutil
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def populate(destination):
    destination.mkdir(parents=True, exist_ok=True)
    for name in ("index.html", "style.css", "site.js"):
        shutil.copyfile(ROOT / name, destination / name)
    for name in ("media", "samples"):
        shutil.copytree(ROOT / name, destination / name)
    encoded = ROOT / "encoded-assets"
    manifest = json.loads((encoded / "manifest.json").read_text(encoding="utf-8"))
    for name, entry in manifest.items():
        raw = base64.b64decode(
            "".join((encoded / part).read_text(encoding="ascii").strip() for part in entry["parts"]),
            validate=True,
        )
        if hashlib.sha256(raw).hexdigest() != entry["sha256"]:
            raise ValueError(f"Asset checksum mismatch: {name}")
        (destination / name).write_bytes(raw)


class Handler(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        self.range_count = None
        requested = self.headers.get("Range")
        path = Path(self.translate_path(self.path))
        if not (requested and path.suffix == ".mp4" and path.is_file()):
            return super().send_head()
        size = path.stat().st_size
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", requested)
        if match and (match[1] or match[2]):
            if match[1]:
                first = int(match[1])
                last = min(int(match[2]), size - 1) if match[2] else size - 1
            else:
                first, last = max(0, size - int(match[2])), size - 1
            if first <= last:
                stream = path.open("rb")
                stream.seek(first)
                self.range_count = last - first + 1
                self.send_response(206)
                self.send_header("Content-Type", "video/mp4")
                self.send_header("Content-Range", f"bytes {first}-{last}/{size}")
                self.send_header("Content-Length", str(self.range_count))
                self.send_header("Accept-Ranges", "bytes")
                self.end_headers()
                return stream
        self.send_response(416)
        self.send_header("Content-Range", f"bytes */{size}")
        self.send_header("Content-Length", "0")
        self.end_headers()
        return None

    def copyfile(self, source, output):
        remaining = self.range_count
        if remaining is None:
            return super().copyfile(source, output)
        while remaining:
            chunk = source.read(min(65536, remaining))
            if not chunk:
                break
            output.write(chunk)
            remaining -= len(chunk)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="127.0.0.1", help="bind address (default: loopback)")
    parser.add_argument("--port", type=int, default=8081)
    parser.add_argument("--export", type=Path, help="write a standalone static copy to a new folder and exit")
    args = parser.parse_args()
    if args.export:
        args.export.mkdir(parents=True, exist_ok=False)
        populate(args.export)
        print(f"Static review files: {args.export.resolve()}")
        return
    with tempfile.TemporaryDirectory(prefix="opensign3d-review-") as temp:
        populate(Path(temp))
        handler = functools.partial(Handler, directory=temp)
        with http.server.ThreadingHTTPServer((args.bind, args.port), handler) as server:
            print(f"Open the landing page at http://127.0.0.1:{server.server_port}/", flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    main()
