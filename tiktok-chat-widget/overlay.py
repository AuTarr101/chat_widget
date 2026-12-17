"""
Transparent, Always-on-Top, Click-Through Desktop Overlay for TikTok Live Chat Widget.

Wraps http://127.0.0.1:8000/?mode=live inside a frameless Chromium (PySide6 QtWebEngine)
window with true per-pixel alpha transparency so custom pastel art floats cleanly over
Borderless Windowed games and desktop apps.

Controls:
  - Ctrl + Shift + L : Toggle Lock (click-through) vs Unlock (drag & resize)
  - Ctrl + Shift + H : Toggle Show / Hide overlay
  - System Tray Icon : Lock/Unlock, Hide from Capture, Reset Size, Open Settings, Quit

Usage:
  python overlay.py
  python overlay.py --url http://127.0.0.1:8000/?mode=live --unlocked
"""

from __future__ import annotations

import argparse
import ctypes
from ctypes import wintypes
import json
import os
from pathlib import Path
import sys
import threading
import time
import urllib.request
import webbrowser
from typing import Any, Dict, Optional

from websockets.sync.client import connect as ws_sync_connect

# Ensure Chromium inside QtWebEngine enables transparent compositing smoothly on Windows
os.environ.setdefault("QT_ENABLE_HIGHDPI_SCALING", "1")

from PySide6.QtCore import (
    QAbstractNativeEventFilter,
    QObject,
    QPoint,
    QRect,
    Qt,
    QTimer,
    QUrl,
    Signal,
)
from PySide6.QtGui import QAction, QColor, QIcon, QPainter, QPainterPath, QPen, QPixmap
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineSettings
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import (
    QApplication,
    QHBoxLayout,
    QLabel,
    QMenu,
    QPushButton,
    QSizeGrip,
    QSystemTrayIcon,
    QVBoxLayout,
    QWidget,
)

BASE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = BASE_DIR / "config.json"

IS_WINDOWS = sys.platform == "win32"

# Win32 constants for click-through, capture exclusion, and global hotkeys
GWL_EXSTYLE = -20
WS_EX_LAYERED = 0x00080000
WS_EX_TRANSPARENT = 0x00000020
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_NOACTIVATE = 0x08000000

SWP_NOSIZE = 0x0001
SWP_NOMOVE = 0x0002
SWP_NOZORDER = 0x0004
SWP_NOACTIVATE = 0x0010
SWP_FRAMECHANGED = 0x0020
HWND_TOPMOST = -1

WDA_NONE = 0x00000000
WDA_EXCLUDEFROMCAPTURE = 0x00000011

WM_HOTKEY = 0x0312
WM_NCLBUTTONDOWN = 0x00A1
HTCAPTION = 2
MOD_CONTROL = 0x0002
MOD_SHIFT = 0x0004
MOD_NOREPEAT = 0x4000
VK_L = 0x4C
VK_H = 0x48

HOTKEY_TOGGLE_LOCK = 1001
HOTKEY_TOGGLE_VISIBLE = 1002

STRINGS: Dict[str, Dict[str, str]] = {
    "ja": {
        "app_name": "TikTokチャット オーバーレイ",
        "drag_hint": "ドラッグで移動  •  Ctrl+Shift+L でロック",
        "btn_lock": "ロック",
        "tray_unlock": "位置を動かす (ロック解除)  Ctrl+Shift+L",
        "tray_lock": "クリック透過でロック  Ctrl+Shift+L",
        "tray_hide": "オーバーレイを隠す  Ctrl+Shift+H",
        "tray_show": "オーバーレイを表示  Ctrl+Shift+H",
        "tray_exclude": "配信画面に映さない (キャプチャ除外)",
        "tray_open_settings": "設定画面を開く",
        "tray_reload": "再読み込み",
        "tray_reset": "位置とサイズをリセット",
        "tray_quit": "終了（すべて閉じる）",
        "tray_bg_title": "バックグラウンドで実行中",
        "tray_bg_body": "タスクトレイのアイコンを右クリックして「終了」で完全に閉じられます。",
        "tooltip_locked": "TikTokチャット オーバーレイ (ロック中 / クリック透過)",
        "tooltip_unlocked": "TikTokチャット オーバーレイ (移動モード)",
    },
    "en": {
        "app_name": "TikTok Chat Overlay",
        "drag_hint": "Drag to move  •  Ctrl+Shift+L to lock",
        "btn_lock": "Lock",
        "tray_unlock": "Unlock to Move / Resize  Ctrl+Shift+L",
        "tray_lock": "Lock (Click-Through)  Ctrl+Shift+L",
        "tray_hide": "Hide Overlay  Ctrl+Shift+H",
        "tray_show": "Show Overlay  Ctrl+Shift+H",
        "tray_exclude": "Hide from Screen Capture",
        "tray_open_settings": "Open Settings",
        "tray_reload": "Reload Widget",
        "tray_reset": "Reset Position & Size",
        "tray_quit": "Exit (Close Everything)",
        "tray_bg_title": "Still Running in Tray",
        "tray_bg_body": "Your chat overlay stays active in the background. Right-click the tray icon and choose Exit to close fully.",
        "tooltip_locked": "TikTok Chat Overlay (Locked / Click-Through)",
        "tooltip_unlocked": "TikTok Chat Overlay (Move & Resize Mode)",
    },
}


# ---------------------------------------------------------------------------
# Win32 Native Helpers
# ---------------------------------------------------------------------------
if IS_WINDOWS:
    user32 = ctypes.windll.user32

    if ctypes.sizeof(ctypes.c_void_p) == 8:
        _get_window_long = user32.GetWindowLongPtrW
        _set_window_long = user32.SetWindowLongPtrW
        _get_window_long.restype = ctypes.c_ssize_t
        _get_window_long.argtypes = [wintypes.HWND, ctypes.c_int]
        _set_window_long.restype = ctypes.c_ssize_t
        _set_window_long.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_ssize_t]
    else:
        _get_window_long = user32.GetWindowLongW
        _set_window_long = user32.SetWindowLongW
        _get_window_long.restype = ctypes.c_long
        _get_window_long.argtypes = [wintypes.HWND, ctypes.c_int]
        _set_window_long.restype = ctypes.c_long
        _set_window_long.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_long]

    _set_window_pos = user32.SetWindowPos
    _set_window_pos.argtypes = [
        wintypes.HWND,
        wintypes.HWND,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.c_uint,
    ]
    _set_window_pos.restype = wintypes.BOOL

    _set_display_affinity = user32.SetWindowDisplayAffinity
    _set_display_affinity.argtypes = [wintypes.HWND, wintypes.DWORD]
    _set_display_affinity.restype = wintypes.BOOL

    _register_hotkey = user32.RegisterHotKey
    _register_hotkey.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_uint, ctypes.c_uint]
    _register_hotkey.restype = wintypes.BOOL

    _unregister_hotkey = user32.UnregisterHotKey
    _unregister_hotkey.argtypes = [wintypes.HWND, ctypes.c_int]
    _unregister_hotkey.restype = wintypes.BOOL

    _release_capture = user32.ReleaseCapture
    _release_capture.argtypes = []
    _release_capture.restype = wintypes.BOOL

    _send_message = user32.SendMessageW
    _send_message.argtypes = [wintypes.HWND, ctypes.c_uint, ctypes.c_size_t, ctypes.c_ssize_t]
    _send_message.restype = ctypes.c_ssize_t


def win32_start_system_drag(hwnd: int) -> bool:
    """Hand window dragging directly to Windows DWM for lag-free native movement."""
    if not IS_WINDOWS or not hwnd:
        return False
    _release_capture()
    _send_message(hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0)
    return True


def win32_apply_overlay_flags(hwnd: int, click_through: bool) -> None:
    """Toggle Win32 click-through (WS_EX_TRANSPARENT) & Always-on-Top on hwnd."""
    if not IS_WINDOWS or not hwnd:
        return
    ex_style = _get_window_long(hwnd, GWL_EXSTYLE)
    ex_style |= WS_EX_LAYERED | WS_EX_TOOLWINDOW
    if click_through:
        ex_style |= WS_EX_TRANSPARENT | WS_EX_NOACTIVATE
    else:
        ex_style &= ~WS_EX_TRANSPARENT
        ex_style &= ~WS_EX_NOACTIVATE
    _set_window_long(hwnd, GWL_EXSTYLE, ex_style)
    _set_window_pos(
        hwnd,
        HWND_TOPMOST,
        0,
        0,
        0,
        0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED,
    )


def win32_set_capture_excluded(hwnd: int, exclude: bool) -> bool:
    """Exclude or include the overlay window from Windows screen capture."""
    if not IS_WINDOWS or not hwnd:
        return False
    affinity = WDA_EXCLUDEFROMCAPTURE if exclude else WDA_NONE
    return bool(_set_display_affinity(hwnd, affinity))


# ---------------------------------------------------------------------------
# Config Persistence Helpers
# ---------------------------------------------------------------------------
def load_local_config() -> Dict[str, Any]:
    if not CONFIG_PATH.is_file():
        return {}
    try:
        return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}


def compute_default_stage_height(cfg: Dict[str, Any]) -> int:
    max_vis = int(cfg.get("maxVisibleMessages", 5) or 5)
    art_h = int(cfg.get("artHeightPx", 124) or 124)
    show_np = bool(cfg.get("showNameplate", True))
    per_slot = art_h + (10 if show_np else 0)
    return max(320, min(1080, 80 + max_vis * per_slot + max(0, max_vis - 1) * 12))


def compute_optimal_capture_geometry(cfg: Dict[str, Any]) -> tuple[int, int, float, int, int]:
    """Calculate the highest clean rasterization scale (2.0x -> 1.5x -> 1.0x)
    that fits 100% unclipped on the primary monitor, avoiding blurry arbitrary
    fractional zoom factors like 1.744x."""
    screen = QApplication.primaryScreen()
    avail = screen.availableGeometry() if screen else QRect(0, 0, 1920, 1080)

    base_w = 450.0
    base_h = float(compute_default_stage_height(cfg))

    # Reserve comfortable space for Windows titlebar + borders so zero pixels clip
    usable_w = max(360.0, float(avail.width() - 40))
    usable_h = max(320.0, float(avail.height() - 48))

    # Pick the highest crisp step (2.0x Retina -> 1.5x -> 1.0x) that fits unclipped
    scale = 1.0
    for candidate in (2.0, 1.5, 1.0):
        if (base_w * candidate) <= usable_w and (base_h * candidate) <= usable_h:
            scale = candidate
            break

    win_w = int(round(base_w * scale))
    win_h = int(round(base_h * scale))
    pos_x = avail.left() + 24
    pos_y = avail.top() + 12
    return win_w, win_h, scale, pos_x, pos_y


def save_overlay_state(api_base: str, overlay_state: Dict[str, Any]) -> None:
    """Persist overlay geometry/preferences via run.py API (with disk fallback)."""
    payload = json.dumps({"overlay": overlay_state}).encode("utf-8")
    req = urllib.request.Request(
        f"{api_base.rstrip('/')}/api/config",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=1.5):
            return
    except Exception:
        pass

    # Fallback: update config.json directly if run.py API isn't reachable
    try:
        cfg = load_local_config()
        cfg["overlay"] = overlay_state
        CONFIG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception:
        pass


def request_backend_shutdown(api_base: str) -> None:
    """Tell run.py to shut down cleanly so no background server stays running."""
    req = urllib.request.Request(
        f"{api_base.rstrip('/')}/api/shutdown",
        data=b"{}",
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=1.2):
            return
    except Exception:
        pass


def notify_overlay_visibility(api_base: str, visible: bool) -> None:
    """Sync overlay visibility back to run.py when toggled via hotkey or tray."""
    def _send() -> None:
        payload = json.dumps({"action": "sync_visibility", "visible": bool(visible)}).encode("utf-8")
        req = urllib.request.Request(
            f"{api_base.rstrip('/')}/api/overlay",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=1.0):
                return
        except Exception:
            pass

    threading.Thread(target=_send, name="overlay-vis-sync", daemon=True).start()


# ---------------------------------------------------------------------------
# Tray Icon Drawing (Flat Pastel Fish/Bubble Badge)
# ---------------------------------------------------------------------------
def build_pastel_tray_icon(locked: bool) -> QIcon:
    app_icon_path = BASE_DIR / "assets" / "app-icon.png"
    if app_icon_path.is_file():
        base_pm = QPixmap(str(app_icon_path))
        if not base_pm.isNull():
            size = 64
            pm = QPixmap(size, size)
            pm.fill(Qt.GlobalColor.transparent)
            p = QPainter(pm)
            p.setRenderHint(QPainter.RenderHint.Antialiasing, True)
            p.setRenderHint(QPainter.RenderHint.SmoothPixmapTransform, True)

            # Rounded-square app icon clip
            clip = QPainterPath()
            clip.addRoundedRect(2, 2, 60, 60, 14, 14)
            p.setClipPath(clip)
            scaled = base_pm.scaled(
                60,
                60,
                Qt.AspectRatioMode.KeepAspectRatioByExpanding,
                Qt.TransformationMode.SmoothTransformation,
            )
            p.drawPixmap(2, 2, scaled)
            p.setClipping(False)

            # Subtle lock/unlock indicator dot in bottom-right corner
            dot_color = QColor("#8BC2EE") if locked else QColor("#9ED4B6")
            p.setBrush(dot_color)
            p.setPen(QPen(QColor("#FFFFFF"), 2.5))
            p.drawEllipse(44, 44, 16, 16)
            p.end()
            return QIcon(pm)

    size = 64
    pm = QPixmap(size, size)
    pm.fill(Qt.GlobalColor.transparent)
    p = QPainter(pm)
    p.setRenderHint(QPainter.RenderHint.Antialiasing, True)

    # Outer flat pastel rounded badge
    fill = QColor("#E3F2FD") if locked else QColor("#FFF4D4")
    border = QColor("#8BC2EE") if locked else QColor("#E9B27D")
    p.setBrush(fill)
    p.setPen(QPen(border, 4))
    p.drawRoundedRect(6, 6, 52, 52, 16, 16)

    # Simple cute pastel fish silhouette inside
    fish = QPainterPath()
    fish.addEllipse(14, 21, 28, 22)
    fish.moveTo(40, 32)
    fish.lineTo(50, 22)
    fish.lineTo(50, 42)
    fish.closeSubpath()
    p.setBrush(QColor("#F7A8C8") if locked else QColor("#9ED4B6"))
    p.setPen(QPen(QColor("#3A3142"), 2.5))
    p.drawPath(fish)

    # Eye dot
    p.setBrush(QColor("#3A3142"))
    p.setPen(Qt.PenStyle.NoPen)
    p.drawEllipse(21, 28, 4, 4)

    p.end()
    return QIcon(pm)


def build_window_app_icon() -> QIcon:
    """Full crisp puppy app icon for Windows taskbar & window titlebars."""
    ico_path = BASE_DIR / "assets" / "app-icon.ico"
    png_path = BASE_DIR / "assets" / "app-icon.png"
    if ico_path.is_file():
        icon = QIcon(str(ico_path))
        if not icon.isNull():
            return icon
    if png_path.is_file():
        icon = QIcon(str(png_path))
        if not icon.isNull():
            return icon
    return build_pastel_tray_icon(False)


# ---------------------------------------------------------------------------
# Global Hotkey Event Filter (Win32 WM_HOTKEY)
# ---------------------------------------------------------------------------
class WinHotkeyFilter(QAbstractNativeEventFilter):
    def __init__(self, on_hotkey) -> None:
        super().__init__()
        self._on_hotkey = on_hotkey

    def nativeEventFilter(self, eventType, message):
        if IS_WINDOWS and eventType in (b"windows_generic_MSG", b"windows_dispatcher_MSG"):
            try:
                msg = wintypes.MSG.from_address(int(message))
                if msg.message == WM_HOTKEY:
                    self._on_hotkey(int(msg.wParam))
                    return True, 0
            except Exception:
                pass
        return False, 0


# ---------------------------------------------------------------------------
# Background WebSocket Listener for Live Web-HUD Control Sync
# ---------------------------------------------------------------------------
class OverlayControlBridge(QObject):
    command_received = Signal(dict)

    def __init__(self, ws_url: str) -> None:
        super().__init__()
        self._ws_url = ws_url
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run, name="overlay-ws-ctrl", daemon=True)

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _run(self) -> None:
        while not self._stop.is_set():
            try:
                with ws_sync_connect(self._ws_url, open_timeout=3, close_timeout=1) as ws:
                    while not self._stop.is_set():
                        try:
                            raw = ws.recv(timeout=0.6)
                        except TimeoutError:
                            continue
                        if not isinstance(raw, str):
                            continue
                        try:
                            msg = json.loads(raw)
                        except Exception:
                            continue
                        if isinstance(msg, dict) and msg.get("type") in (
                            "overlay_control",
                            "capture_window_control",
                            "config_updated",
                        ):
                            self.command_received.emit(msg)
            except Exception:
                pass
            for _ in range(15):
                if self._stop.is_set():
                    return
                time.sleep(0.1)


# ---------------------------------------------------------------------------
# Custom Quiet WebEngine Page
# ---------------------------------------------------------------------------
class SilentWebPage(QWebEnginePage):
    def javaScriptConsoleMessage(self, level, message, lineNumber, sourceID):
        # Suppress noisy console logs in overlay mode
        pass


# ---------------------------------------------------------------------------
# Draggable Pastel Handle Bar (Visible ONLY when Unlocked)
# ---------------------------------------------------------------------------
class DragHandleBar(QWidget):
    def __init__(self, parent: "OverlayWindow", texts: Dict[str, str]) -> None:
        super().__init__(parent)
        self._owner = parent
        self._drag_offset: Optional[QPoint] = None
        self.setFixedHeight(34)
        self.setCursor(Qt.CursorShape.OpenHandCursor)
        self.setStyleSheet(
            """
            DragHandleBar {
                background-color: #FFFDFB;
                border: 2px solid #D4C3EE;
                border-radius: 14px;
            }
            QLabel {
                color: #3A3142;
                font-family: "BIZ UDPGothic", "Meiryo UI", "Segoe UI", sans-serif;
                font-size: 12px;
                font-weight: 700;
                background: transparent;
            }
            QPushButton {
                background-color: #EEE6FB;
                color: #3A3142;
                border: 1.5px solid #D4C3EE;
                border-radius: 10px;
                padding: 3px 10px;
                font-family: "BIZ UDPGothic", "Meiryo UI", "Segoe UI", sans-serif;
                font-size: 11px;
                font-weight: 700;
            }
            QPushButton:hover {
                background-color: #E2D5F8;
            }
            """
        )

        layout = QHBoxLayout(self)
        layout.setContentsMargins(12, 0, 8, 0)
        layout.setSpacing(8)

        self.label = QLabel(texts["drag_hint"], self)
        self.lock_btn = QPushButton(texts["btn_lock"], self)
        self.lock_btn.setCursor(Qt.CursorShape.PointingHandCursor)
        self.lock_btn.clicked.connect(self._owner.lock_overlay)

        layout.addWidget(self.label, 1)
        layout.addWidget(self.lock_btn, 0)

    def mousePressEvent(self, event) -> None:
        if event.button() == Qt.MouseButton.LeftButton:
            # Prefer native OS compositor drag (Windows DWM / Qt6 startSystemMove)
            # so translucent Chromium overlays move at full monitor refresh rate.
            if IS_WINDOWS:
                hwnd = int(self._owner.winId())
                if win32_start_system_drag(hwnd):
                    self._owner.schedule_save_state()
                    event.accept()
                    return
            wh = self._owner.windowHandle()
            if wh is not None and wh.startSystemMove():
                self._owner.schedule_save_state()
                event.accept()
                return
            self._drag_offset = event.globalPosition().toPoint() - self._owner.frameGeometry().topLeft()
            self.setCursor(Qt.CursorShape.ClosedHandCursor)
            event.accept()

    def mouseMoveEvent(self, event) -> None:
        if self._drag_offset is not None and (event.buttons() & Qt.MouseButton.LeftButton):
            self._owner.move(event.globalPosition().toPoint() - self._drag_offset)
            event.accept()

    def mouseReleaseEvent(self, event) -> None:
        if self._drag_offset is not None:
            self._drag_offset = None
            self.setCursor(Qt.CursorShape.OpenHandCursor)
            self._owner.schedule_save_state()
            event.accept()


# ---------------------------------------------------------------------------
# Main Transparent Overlay Window
# ---------------------------------------------------------------------------
class OverlayWindow(QWidget):
    def __init__(
        self,
        url: str,
        api_base: str,
        lang: str,
        initial_state: Dict[str, Any],
        start_locked: bool,
        exclude_from_capture: bool,
    ) -> None:
        super().__init__(None)
        self.url = url
        self.api_base = api_base
        self.lang = "en" if lang == "en" else "ja"
        self.texts = STRINGS[self.lang]
        self.is_locked = start_locked
        self.exclude_from_capture = exclude_from_capture

        self.setWindowTitle(self.texts["app_name"])
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)
        self.setAttribute(Qt.WidgetAttribute.WA_NoSystemBackground, True)
        self.setWindowFlags(
            Qt.WindowType.FramelessWindowHint
            | Qt.WindowType.WindowStaysOnTopHint
            | Qt.WindowType.Tool
        )
        self.setMinimumSize(300, 240)

        # Layout
        root_layout = QVBoxLayout(self)
        root_layout.setContentsMargins(6, 6, 6, 6)
        root_layout.setSpacing(6)

        self.drag_bar = DragHandleBar(self, self.texts)
        root_layout.addWidget(self.drag_bar)

        # Transparent Chromium WebView
        self.web_view = QWebEngineView(self)
        self.web_page = SilentWebPage(self.web_view)
        self.web_page.setBackgroundColor(QColor(0, 0, 0, 0))
        self.web_view.setPage(self.web_page)
        self.web_view.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)
        self.web_view.setStyleSheet("background: transparent;")
        self.web_view.setContextMenuPolicy(Qt.ContextMenuPolicy.NoContextMenu)
        settings = self.web_view.settings()
        settings.setAttribute(QWebEngineSettings.WebAttribute.ShowScrollBars, False)
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, True)

        root_layout.addWidget(self.web_view, 1)

        # Corner resize grip (visible only when unlocked)
        self.size_grip = QSizeGrip(self)
        self.size_grip.setFixedSize(18, 18)
        self.size_grip.setStyleSheet(
            "QSizeGrip { background-color: #D4C3EE; border-radius: 6px; }"
        )

        # Initial geometry
        self._apply_initial_geometry(initial_state)

        # Debounced state saver
        self._save_timer = QTimer(self)
        self._save_timer.setSingleShot(True)
        self._save_timer.setInterval(450)
        self._save_timer.timeout.connect(self._flush_save_state)

        # Load the live widget URL
        self.web_view.load(QUrl(self.url))

        # System Tray
        self._settings_window: Optional["SettingsWindow"] = None
        self._setup_tray()

    def _apply_initial_geometry(self, state: Dict[str, Any]) -> None:
        screen = QApplication.primaryScreen()
        avail = screen.availableGeometry() if screen else QRect(0, 0, 1920, 1080)

        w = int(state.get("width", 462))
        h = int(state.get("height", 628))
        w = max(320, min(avail.width(), w))
        h = max(260, min(avail.height(), h))

        default_x = avail.right() - w - 24
        default_y = avail.bottom() - h - 24
        x = int(state.get("x", default_x))
        y = int(state.get("y", default_y))

        # Keep inside visible virtual desktop bounds
        if x < avail.left() - w + 80 or x > avail.right() - 80:
            x = default_x
        if y < avail.top() or y > avail.bottom() - 80:
            y = default_y

        self.setGeometry(x, y, w, h)

    def _setup_tray(self) -> None:
        self.tray = QSystemTrayIcon(build_pastel_tray_icon(self.is_locked), self)
        menu = QMenu()

        act_settings = QAction(self.texts["tray_open_settings"], self)
        font_bold = act_settings.font()
        font_bold.setBold(True)
        act_settings.setFont(font_bold)
        act_settings.triggered.connect(self.show_settings_window)
        menu.addAction(act_settings)

        menu.addSeparator()

        self.act_lock = QAction(self)
        self.act_lock.triggered.connect(self.toggle_lock)
        menu.addAction(self.act_lock)

        self.act_visible = QAction(self)
        self.act_visible.triggered.connect(self.toggle_visibility)
        menu.addAction(self.act_visible)

        self.act_exclude = QAction(self.texts["tray_exclude"], self)
        self.act_exclude.setCheckable(True)
        self.act_exclude.setChecked(self.exclude_from_capture)
        self.act_exclude.triggered.connect(self.set_capture_excluded)
        menu.addAction(self.act_exclude)

        menu.addSeparator()

        act_reload = QAction(self.texts["tray_reload"], self)
        act_reload.triggered.connect(self.web_view.reload)
        menu.addAction(act_reload)

        act_reset = QAction(self.texts["tray_reset"], self)
        act_reset.triggered.connect(self.reset_geometry)
        menu.addAction(act_reset)

        menu.addSeparator()

        act_quit = QAction(self.texts["tray_quit"], self)
        act_quit.triggered.connect(self.quit_everything)
        menu.addAction(act_quit)

        self.tray.setContextMenu(menu)
        self.tray.activated.connect(self._on_tray_activated)
        self._refresh_tray_labels()
        self.tray.show()

    def _on_tray_activated(self, reason) -> None:
        if reason in (
            QSystemTrayIcon.ActivationReason.Trigger,
            QSystemTrayIcon.ActivationReason.DoubleClick,
        ):
            self.show_settings_window()

    def show_settings_window(self) -> None:
        if self._settings_window is None:
            self._settings_window = SettingsWindow(
                url=f"{self.api_base.rstrip('/')}/index.html?mode=debug",
                tray=self.tray,
                texts=self.texts,
            )
        self._settings_window.show_and_focus()

    def quit_everything(self) -> None:
        self._flush_save_state()
        if self._settings_window is not None:
            self._settings_window.force_close()
        self.tray.hide()
        request_backend_shutdown(self.api_base)
        QApplication.quit()

    def _refresh_tray_labels(self) -> None:
        self.act_lock.setText(self.texts["tray_unlock"] if self.is_locked else self.texts["tray_lock"])
        self.act_visible.setText(
            self.texts["tray_hide"] if self.isVisible() else self.texts["tray_show"]
        )
        self.tray.setIcon(build_pastel_tray_icon(self.is_locked))
        self.tray.setToolTip(
            self.texts["tooltip_locked"] if self.is_locked else self.texts["tooltip_unlocked"]
        )

    def apply_native_window_state(self) -> None:
        hwnd = int(self.winId())
        self.drag_bar.setVisible(not self.is_locked)
        self.size_grip.setVisible(not self.is_locked)

        # Qt mouse transparency + Win32 WS_EX_TRANSPARENT for full click-through
        self.web_view.setAttribute(
            Qt.WidgetAttribute.WA_TransparentForMouseEvents, self.is_locked
        )
        win32_apply_overlay_flags(hwnd, click_through=self.is_locked)
        win32_set_capture_excluded(hwnd, exclude=self.exclude_from_capture)

        self._refresh_tray_labels()
        self.update()

    def lock_overlay(self) -> None:
        if not self.is_locked:
            self.is_locked = True
            self.apply_native_window_state()
            self.schedule_save_state()

    def toggle_lock(self) -> None:
        self.is_locked = not self.is_locked
        if not self.isVisible():
            self.show()
        self.apply_native_window_state()
        if not self.is_locked:
            self.raise_()
            self.activateWindow()
        self.schedule_save_state()

    def toggle_visibility(self, sync_backend: bool = True) -> None:
        if self.isVisible():
            self.hide()
        else:
            self.show()
            self.apply_native_window_state()
        self._refresh_tray_labels()
        if sync_backend:
            notify_overlay_visibility(self.api_base, self.isVisible())

    def set_capture_excluded(self, checked: bool, save: bool = True) -> None:
        self.exclude_from_capture = bool(checked)
        self.act_exclude.setChecked(self.exclude_from_capture)
        win32_set_capture_excluded(int(self.winId()), exclude=self.exclude_from_capture)
        if save:
            self.schedule_save_state()

    def apply_remote_command(self, msg: Dict[str, Any]) -> None:
        msg_type = msg.get("type")
        if msg_type == "overlay_control":
            action = str(msg.get("action") or "").lower()
            if action == "show_settings":
                self.show_settings_window()
                return
            if action == "reset":
                self.reset_geometry()
                return
            if action == "show":
                if not self.isVisible():
                    self.toggle_visibility(sync_backend=False)
                return
            if action == "hide":
                if self.isVisible():
                    self.toggle_visibility(sync_backend=False)
                return
            ov = msg.get("overlay")
            if isinstance(ov, dict):
                self._sync_from_dict(ov)
        elif msg_type == "config_updated":
            cfg = msg.get("config")
            if isinstance(cfg, dict):
                if isinstance(cfg.get("overlay"), dict):
                    self._sync_from_dict(cfg["overlay"])
                # Auto-resize overlay height whenever maxVisibleMessages or artHeightPx changes
                target_h = compute_default_stage_height(cfg) + 12
                screen = QApplication.primaryScreen()
                max_h = screen.availableGeometry().height() if screen else 1080
                clamped_h = max(260, min(max_h, target_h))
                if abs(self.height() - clamped_h) > 4:
                    self.resize(self.width(), clamped_h)

    def _sync_from_dict(self, ov: Dict[str, Any]) -> None:
        changed = False
        if "locked" in ov and bool(ov["locked"]) != self.is_locked:
            self.is_locked = bool(ov["locked"])
            changed = True
        if "excludeFromCapture" in ov and bool(ov["excludeFromCapture"]) != self.exclude_from_capture:
            self.exclude_from_capture = bool(ov["excludeFromCapture"])
            self.act_exclude.setChecked(self.exclude_from_capture)
            changed = True
        if changed:
            self.apply_native_window_state()
            if not self.is_locked:
                self.raise_()
                self.activateWindow()

    def reset_geometry(self) -> None:
        cfg = load_local_config()
        default_h = compute_default_stage_height(cfg) + 12
        self._apply_initial_geometry({"width": 462, "height": default_h})
        self.schedule_save_state()

    def schedule_save_state(self) -> None:
        self._save_timer.start()

    def _flush_save_state(self) -> None:
        geo = self.geometry()
        state = {
            "x": geo.x(),
            "y": geo.y(),
            "width": geo.width(),
            "height": geo.height(),
            "locked": self.is_locked,
            "excludeFromCapture": self.exclude_from_capture,
        }
        save_overlay_state(self.api_base, state)

    def resizeEvent(self, event) -> None:
        super().resizeEvent(event)
        self.size_grip.move(self.width() - self.size_grip.width() - 6, self.height() - self.size_grip.height() - 6)
        if not self.is_locked:
            self.schedule_save_state()

    def paintEvent(self, event) -> None:
        # Completely invisible background when locked; subtle pastel guide frame when unlocked
        if self.is_locked:
            return
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        painter.setBrush(QColor(255, 253, 251, 36))
        pen = QPen(QColor("#C6B2E6"), 2, Qt.PenStyle.DashLine)
        painter.setPen(pen)
        painter.drawRoundedRect(self.rect().adjusted(2, 2, -2, -2), 16, 16)
        painter.end()

    def showEvent(self, event) -> None:
        super().showEvent(event)
        # Defer Win32 flags by one tick so the native HWND is fully realized
        QTimer.singleShot(50, self.apply_native_window_state)

    def closeEvent(self, event) -> None:
        self._flush_save_state()
        self.tray.hide()
        super().closeEvent(event)


# ---------------------------------------------------------------------------
# Native Desktop Settings Window (Closes to System Tray)
# ---------------------------------------------------------------------------
class SettingsWindow(QWidget):
    """Native PC window for the Settings Studio — closing hides to system tray
    so the chat overlay and TikTok server stay running silently in the background."""

    def __init__(
        self,
        url: str,
        tray: Optional[QSystemTrayIcon],
        texts: Dict[str, str],
    ) -> None:
        super().__init__(None)
        self._tray = tray
        self._texts = texts
        self._force_quit = False
        self._notified_tray_once = False

        self.setWindowTitle("TikTok Live Chat Studio")
        self.setWindowIcon(build_window_app_icon())
        self.setStyleSheet("background-color: #F8F3EF;")

        screen = QApplication.primaryScreen()
        avail = screen.availableGeometry() if screen else QRect(0, 0, 1440, 900)
        w = min(1340, max(960, int(avail.width() * 0.88)))
        h = min(900, max(660, int(avail.height() * 0.88)))
        self.setMinimumSize(780, 560)
        self.resize(w, h)
        self.move(
            avail.left() + max(0, (avail.width() - w) // 2),
            avail.top() + max(0, (avail.height() - h) // 2),
        )

        layout = QVBoxLayout(self)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(0)

        self.web_view = QWebEngineView(self)
        self.web_page = SilentWebPage(self.web_view)
        self.web_page.setBackgroundColor(QColor("#F8F3EF"))
        self.web_view.setPage(self.web_page)
        settings = self.web_view.settings()
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, True)
        layout.addWidget(self.web_view, 1)

        self.web_view.load(QUrl(url))

    def show_and_focus(self) -> None:
        self.showNormal()
        self.raise_()
        self.activateWindow()

    def force_close(self) -> None:
        self._force_quit = True
        self.close()

    def closeEvent(self, event) -> None:
        if self._force_quit:
            super().closeEvent(event)
            return
        # Minimize silently to System Tray instead of quitting the app
        event.ignore()
        self.hide()
        if self._tray is not None and not self._notified_tray_once:
            self._notified_tray_once = True
            self._tray.showMessage(
                self._texts.get("tray_bg_title", "Running in Tray"),
                self._texts.get("tray_bg_body", "Right-click the tray icon and choose Exit to close."),
                QSystemTrayIcon.MessageIcon.Information,
                3500,
            )


# ---------------------------------------------------------------------------
# Dedicated Stream Capture Window (Normal Window for Game Capture + Chroma Key)
# ---------------------------------------------------------------------------
CHROMA_HEX = {
    "green": "#00FF00",
    "magenta": "#FF00FF",
    "blue": "#0000FF",
    "violet": "#7F00FF",
    "crimson": "#FF0022",
}
VALID_CHROMA_KEYS = tuple(CHROMA_HEX.keys()) + ("custom",)


def _normalize_chroma_hex(val: Any, fallback: str = "#00FF00") -> str:
    if isinstance(val, str):
        s = val.strip()
        if len(s) == 6 and all(c in "0123456789abcdefABCDEF" for c in s):
            s = "#" + s
        if len(s) == 7 and s.startswith("#") and all(c in "0123456789abcdefABCDEF" for c in s[1:]):
            return s.upper()
    return fallback


def resolve_chroma_hex(chroma: str, custom_color: str = "#00FF00") -> str:
    if chroma == "custom":
        return _normalize_chroma_hex(custom_color, "#00FF00")
    return CHROMA_HEX.get(chroma, "#00FF00")


class CaptureWindow(QWidget):
    """Normal, non-topmost, capturable window with solid Chroma Key backdrop
    auto-scaled to the highest crisp HiDPI resolution (2.0x / 1.5x / 1.0x) that fits
    the monitor for TikTok Live Studio / OBS Window Capture."""

    def __init__(self, url: str, chroma: str, cfg: Dict[str, Any], custom_color: str = "#00FF00") -> None:
        super().__init__(None)
        self._chroma = chroma if chroma in VALID_CHROMA_KEYS else "green"
        self._custom_color = _normalize_chroma_hex(custom_color, "#00FF00")
        self._zoom_factor = 1.0
        self.setWindowTitle("TikTok Chat — Stream Capture")
        self.setWindowIcon(build_window_app_icon())
        self.setMinimumSize(320, 260)

        layout = QVBoxLayout(self)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(0)

        self.web_view = QWebEngineView(self)
        self.web_page = SilentWebPage(self.web_view)
        self.web_view.setPage(self.web_page)
        self.web_view.setContextMenuPolicy(Qt.ContextMenuPolicy.NoContextMenu)
        settings = self.web_view.settings()
        settings.setAttribute(QWebEngineSettings.WebAttribute.ShowScrollBars, False)
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, True)
        self.web_view.loadFinished.connect(self._reapply_zoom)
        layout.addWidget(self.web_view, 1)

        self._apply_chroma_bg(self._chroma, self._custom_color)
        self._apply_optimal_size(cfg, reposition=True)
        self.web_view.load(QUrl(url))

    def _reapply_zoom(self, _ok: bool = True) -> None:
        self.web_view.setZoomFactor(self._zoom_factor)

    def _apply_optimal_size(self, cfg: Dict[str, Any], reposition: bool = False) -> None:
        win_w, win_h, scale, pos_x, pos_y = compute_optimal_capture_geometry(cfg)
        self._zoom_factor = scale
        self.web_view.setZoomFactor(scale)
        if abs(self.width() - win_w) > 4 or abs(self.height() - win_h) > 4:
            self.resize(win_w, win_h)
        if reposition:
            self.move(pos_x, pos_y)

    def _apply_chroma_bg(self, chroma: str, custom_color: Optional[str] = None) -> None:
        self._chroma = chroma if chroma in VALID_CHROMA_KEYS else "green"
        if custom_color is not None:
            self._custom_color = _normalize_chroma_hex(custom_color, self._custom_color)
        hex_color = resolve_chroma_hex(self._chroma, self._custom_color)
        self.setStyleSheet(f"background-color: {hex_color};")
        self.web_page.setBackgroundColor(QColor(hex_color))

    def apply_remote_command(self, msg: Dict[str, Any]) -> None:
        msg_type = msg.get("type")
        if msg_type == "capture_window_control":
            cw = msg.get("captureWindow")
            if isinstance(cw, dict) and cw.get("chroma") in VALID_CHROMA_KEYS:
                self._apply_chroma_bg(cw["chroma"], cw.get("customColor"))
        elif msg_type == "config_updated":
            cfg = msg.get("config")
            if isinstance(cfg, dict):
                cw = cfg.get("captureWindow")
                if isinstance(cw, dict) and cw.get("chroma") in VALID_CHROMA_KEYS:
                    self._apply_chroma_bg(cw["chroma"], cw.get("customColor"))
                self._apply_optimal_size(cfg, reposition=False)

    def closeEvent(self, event) -> None:
        QApplication.quit()
        super().closeEvent(event)


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------
def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Transparent Always-on-Top click-through desktop overlay for TikTok Live chat."
    )
    parser.add_argument(
        "--url",
        default="http://127.0.0.1:8000/?mode=live",
        help="Live widget URL to display (default: http://127.0.0.1:8000/?mode=live).",
    )
    parser.add_argument(
        "--api-base",
        default="http://127.0.0.1:8000",
        help="Base URL of run.py HTTP server for saving position (default: http://127.0.0.1:8000).",
    )
    parser.add_argument(
        "--ws-url",
        default="ws://127.0.0.1:8765",
        help="WebSocket hub URL for live control sync (default: ws://127.0.0.1:8765).",
    )
    parser.add_argument(
        "--unlocked",
        action="store_true",
        help="Start in Move & Resize mode instead of Click-Through locked mode.",
    )
    parser.add_argument(
        "--allow-capture",
        action="store_true",
        help="Allow OBS / TikTok Live Studio Game Capture to record this overlay window.",
    )
    parser.add_argument(
        "--capture-window",
        action="store_true",
        help="Launch as a normal capturable Chroma Key window for TikTok Live Studio Window Capture.",
    )
    parser.add_argument(
        "--chroma",
        choices=VALID_CHROMA_KEYS,
        default="green",
        help="Solid Chroma Key background color for --capture-window (default: green).",
    )
    parser.add_argument(
        "--chroma-color",
        default="#00FF00",
        help="Custom hex Chroma Key color (#RRGGBB) when --chroma=custom.",
    )
    parser.add_argument(
        "--with-settings",
        action="store_true",
        help="Open the native desktop Settings window immediately on startup.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    cfg = load_local_config()
    lang = str(cfg.get("language", "ja"))

    if IS_WINDOWS:
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(
                "AuTarr101.TikTokLiveChatOverlay.1"
            )
        except Exception:
            pass

    app = QApplication(sys.argv)
    app.setWindowIcon(build_window_app_icon())

    if args.capture_window:
        app.setQuitOnLastWindowClosed(True)
        cw_cfg = cfg.get("captureWindow") if isinstance(cfg.get("captureWindow"), dict) else {}
        chroma = args.chroma or str(cw_cfg.get("chroma") or "green")
        if chroma not in VALID_CHROMA_KEYS:
            chroma = "green"
        custom_color = _normalize_chroma_hex(args.chroma_color or cw_cfg.get("customColor"), "#00FF00")
        target_url = args.url
        if "chroma=" not in target_url:
            sep = "&" if "?" in target_url else "?"
            target_url = f"{target_url}{sep}chroma={chroma}"
            if chroma == "custom":
                target_url += f"&chromaColor={custom_color.lstrip('#')}"
        cap_win = CaptureWindow(url=target_url, chroma=chroma, cfg=cfg, custom_color=custom_color)
        cap_win.show()

        ws_bridge = OverlayControlBridge(args.ws_url)
        ws_bridge.command_received.connect(cap_win.apply_remote_command)
        ws_bridge.start()
        try:
            return app.exec()
        finally:
            ws_bridge.stop()

    saved_overlay = cfg.get("overlay") if isinstance(cfg.get("overlay"), dict) else {}

    if "height" not in saved_overlay:
        saved_overlay = dict(saved_overlay)
        saved_overlay["height"] = compute_default_stage_height(cfg) + 12

    start_locked = False if args.unlocked else bool(saved_overlay.get("locked", True))
    exclude_capture = (
        False if args.allow_capture else bool(saved_overlay.get("excludeFromCapture", True))
    )

    app.setQuitOnLastWindowClosed(False)

    window = OverlayWindow(
        url=args.url,
        api_base=args.api_base,
        lang=lang,
        initial_state=saved_overlay,
        start_locked=start_locked,
        exclude_from_capture=exclude_capture,
    )
    window.show()
    if args.with_settings:
        window.show_settings_window()

    ws_bridge = OverlayControlBridge(args.ws_url)
    ws_bridge.command_received.connect(window.apply_remote_command)
    ws_bridge.start()

    # Register global Windows hotkeys (Ctrl+Shift+L = Lock/Unlock, Ctrl+Shift+H = Show/Hide)
    hotkey_filter = None
    registered_ids = []
    if IS_WINDOWS:
        def on_hotkey(hk_id: int) -> None:
            if hk_id == HOTKEY_TOGGLE_LOCK:
                window.toggle_lock()
            elif hk_id == HOTKEY_TOGGLE_VISIBLE:
                window.toggle_visibility()

        hotkey_filter = WinHotkeyFilter(on_hotkey)
        app.installNativeEventFilter(hotkey_filter)
        if _register_hotkey(None, HOTKEY_TOGGLE_LOCK, MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT, VK_L):
            registered_ids.append(HOTKEY_TOGGLE_LOCK)
        if _register_hotkey(None, HOTKEY_TOGGLE_VISIBLE, MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT, VK_H):
            registered_ids.append(HOTKEY_TOGGLE_VISIBLE)

    try:
        return app.exec()
    finally:
        ws_bridge.stop()
        if IS_WINDOWS:
            for hk_id in registered_ids:
                _unregister_hotkey(None, hk_id)


if __name__ == "__main__":
    raise SystemExit(main())
