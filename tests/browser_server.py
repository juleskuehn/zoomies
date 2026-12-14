"""Run the compiled server on a temporary port, optionally with controlled deals."""

import os
import subprocess
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def game_server(fixture="normal"):
    root = Path(__file__).resolve().parents[1]
    with subprocess.Popen(
        ["node", "tests/fixtures.js", fixture], cwd=root, env=dict(os.environ, PORT="0"),
        stdout=subprocess.PIPE, text=True,
    ) as server:
        try:
            url = server.stdout.readline().strip()
            assert url.startswith("http://127.0.0.1:"), "Run npm run build before browser tests"
            yield url
        finally:
            server.terminate()
