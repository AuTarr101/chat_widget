"""
Silent Desktop App Launcher for TikTok Live Chat Studio.

- Launches with pythonw.exe (zero console window).
- Single-instance aware: if already running in the system tray, clicking the
  shortcut again simply pops the native Settings window to the front.
- Closing Settings minimizes to the system tray; right-click the tray icon ->
  Exit (Close Everything) to shut down both the overlay and local server.
"""

from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys
import urllib.request

BASE_DIR = Path(__file__).resolve().parent
API_BASE = "http://127.0.0.1:8000"
LOG_PATH = BASE_DIR / "app.log"


def is_server_running() -> bool:
    try:
        with urllib.request.urlopen(f"{API_BASE}/api/config", timeout=0.6) as resp:
            return resp.status == 200
    except Exception:
        return False


def focus_existing_settings() -> None:
    req = urllib.request.Request(
        f"{API_BASE}/api/app/show-settings",
        data=b"{}",
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=1.5):
            return
    except Exception:
        pass


def resolve_pythonw() -> str:
    candidates = [
        BASE_DIR / ".venv" / "Scripts" / "pythonw.exe",
        BASE_DIR.parent / ".venv" / "Scripts" / "pythonw.exe",
        Path(sys.executable).with_name("pythonw.exe"),
    ]
    for path in candidates:
        if path.is_file():
            return str(path)
    return sys.executable


def main() -> int:
    if is_server_running():
        focus_existing_settings()
        return 0

    pythonw = resolve_pythonw()
    cmd = [
        pythonw,
        str(BASE_DIR / "run.py"),
        "--overlay",
        "--settings-window",
        "--capture-window",
        *sys.argv[1:],
    ]

    creationflags = 0
    if sys.platform == "win32":
        creationflags = (
            getattr(subprocess, "CREATE_NO_WINDOW", 0)
            | getattr(subprocess, "DETACHED_PROCESS", 0)
        )

    env = os.environ.copy()
    env["PYTHONUTF8"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"

    log_file = open(LOG_PATH, "a", encoding="utf-8")
    try:
        subprocess.Popen(
            cmd,
            cwd=str(BASE_DIR),
            env=env,
            stdout=log_file,
            stderr=log_file,
            creationflags=creationflags,
            close_fds=True,
        )
    finally:
        log_file.close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
