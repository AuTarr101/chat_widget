"""
Unified One-Click Launcher for the Self-Hosted TikTok Live Chat Overlay.

Starts three coordinated async services from a single terminal command:
  1. Static HTTP Server (http://localhost:8000) serving index.html, assets, etc.
  2. Persistent Config API (GET /api/config, POST /api/config -> config.json)
  3. Multi-Client WebSocket Broadcast Hub (ws://localhost:8765) fed by either
     TikTokLive (@username) or the offline --mock simulator.

Usage:
  python run.py --username yourhandle
  python run.py --mock
"""

from __future__ import annotations

import argparse
import asyncio
from collections import deque
import copy
import errno
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import uuid
import webbrowser
from pathlib import Path
from typing import Any, Deque, Dict, List, Optional, Set, Tuple

from aiohttp import web
import websockets

from tiktok_listener import (
    MockStreamWorker,
    TikTokStreamWorker,
    clean_tiktok_username,
    make_system_status,
)

BASE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = BASE_DIR / "config.json"
BACKUP_CONFIG_PATH = BASE_DIR / "config.backup.json"
PRESETS_PATH = BASE_DIR / "presets.json"
ASSETS_DIR = BASE_DIR / "assets"
FONTS_DIR = ASSETS_DIR / "fonts"

DEFAULT_CONFIG: Dict[str, Any] = {
    "tiktokUsername": "",
    "language": "ja",
    "useCustomArt": False,
    "autoTrimTransparent": True,
    "maxVisibleMessages": 7,
    "direction": "top-down",
    "likesMilestone": 100,
    "joinAlertFilter": "all",
    "joinBatchWindowMs": 2000,
    "messageLifetimeMs": 18000,
    "microEventLifetimeMs": 3000,
    "speedControl": {
        "mode": "adaptive",
        "targetDwellTimeMs": 8000,
        "fixedIntervalMs": 1000,
        "maxQueueBacklog": 15,
        "vipBypassQueue": True,
    },
    "fonts": {
        "english": "Nunito",
        "thai": "Mitr",
        "preset": "clean_cute",
        "lineHeight": 1.55,
        "useLocalFontsOnly": False,
        "customEnglishFile": "custom-en.ttf",
        "customThaiFile": "custom-th.ttf",
    },
    "moderation": {
        "maxMessageLength": 160,
        "duplicateWindowMs": 10000,
        "blockLinks": True,
        "blockedPatterns": [],
        "exemptModsFromFilter": True,
    },
    "reliability": {
        "replayMaxMessages": 10,
        "replayOnReconnect": True,
    },
    "sliceInsets": {"top": 92, "right": 92, "bottom": 92, "left": 92},
    "padding": {"top": 24, "right": 94, "bottom": 20, "left": 74},
    "artHeightPx": 124,
    "fontSize": 14,
    "usernameFontSize": 15,
    "usernameAlign": "left",
    "fontWeight": 700,
    "textOutlinePx": 0.0,
    "textOutlineColor": "#FFFFFF",
    "bubbleOpacity": 0.94,
    "showNameplate": True,
    "charmMode": "highlight",
    "charmPosition": "top-right",
    "frameLayouts": {
        "default": {
            "mode": "fixed",
            "nameplateOffsetX": 58,
            "nameplateOffsetY": -6,
            "maxLines": 4,
        },
        "follower": {
            "mode": "fixed",
            "nameplateOffsetX": 58,
            "nameplateOffsetY": -6,
            "maxLines": 4,
        },
        "vip": {
            "mode": "fixed",
            "nameplateOffsetX": 58,
            "nameplateOffsetY": -6,
            "maxLines": 4,
        },
        "mod": {
            "mode": "fixed",
            "nameplateOffsetX": 58,
            "nameplateOffsetY": -6,
            "maxLines": 4,
        },
        "gift": {
            "mode": "fixed",
            "nameplateOffsetX": 58,
            "nameplateOffsetY": -6,
            "maxLines": 4,
        },
    },
    "stickers": {
        "vip": "assets/charm-vip.png",
        "hearts": "assets/charm-hearts.png",
    },
    "assets": {
        "bubbleDefault": "./assets/bubble-default.png",
        "bubbleFollower": "./assets/bubble-follower.png",
        "bubbleVip": "./assets/bubble-vip.png",
        "bubbleMod": "./assets/bubble-mod.png",
        "bubbleGift": "./assets/bubble-gift.png",
        "nameplate": "./assets/nameplate.png",
        "charmVip": "./assets/charm-vip.png",
        "charmHearts": "./assets/charm-hearts.png",
        "badgeMod": "./assets/badge-mod.png",
        "badgeSub": "./assets/badge-sub.png",
        "badgeGifter": "./assets/badge-gifter.png",
    },
    "enabledAssets": {
        "bubbleDefault": True,
        "bubbleFollower": True,
        "bubbleVip": True,
        "bubbleMod": True,
        "bubbleGift": False,
        "nameplate": False,
        "charmVip": True,
        "charmHearts": True,
        "badgeMod": True,
        "badgeSub": True,
        "badgeGifter": True,
    },
    "colors": {
        "text": "#3A3142",
        "username": "#5C477A",
        "followerUsername": "#2B6EA6",
        "vipUsername": "#B53B74",
        "modUsername": "#1F7A5C",
        "gifterUsername": "#A86214",
        "usePerUserColors": True,
        "applyPaletteToVip": False,
        "usernamePalette": [
            "#FFB3BA",
            "#FFDFBA",
            "#FFFFBA",
            "#BAFFC9",
            "#BAE1FF",
            "#E2C2FF",
            "#FFD1DC",
            "#B8F2E6",
        ],
    },
    "animations": {
        "enabled": True,
        "preset": "cute_bouncy",
        "entry": {
            "preset": "pop",
            "durationMs": 320,
            "easing": "bouncy",
        },
        "move": {
            "enabled": True,
            "durationMs": 280,
            "easing": "smooth",
        },
        "exit": {
            "preset": "shrink",
            "durationMs": 220,
            "easing": "gentle",
        },
        "giftEntryPreset": "inherit",
        "applyToMicroTicker": True,
    },
    "eventToggles": {
        "showChat": True,
        "showChatVip": True,
        "showGifts": True,
        "showFollows": True,
        "showShares": True,
        "showJoins": True,
    },
    "overlay": {
        "width": 462,
        "height": 628,
        "locked": True,
        "excludeFromCapture": True,
    },
    "captureWindow": {
        "chroma": "green",
        "customColor": "#00FF00",
    },
}

logger = logging.getLogger("run")


def _clamp_int(val: Any, lo: int, hi: int, fallback: int) -> int:
    try:
        n = int(round(float(val)))
        return max(lo, min(hi, n))
    except (TypeError, ValueError):
        return fallback


def _clamp_float(val: Any, lo: float, hi: float, fallback: float) -> float:
    try:
        n = float(val)
        return max(lo, min(hi, round(n, 2)))
    except (TypeError, ValueError):
        return fallback


def _clean_color(val: Any, fallback: str) -> str:
    if isinstance(val, str):
        s = val.strip()
        if s.startswith("#") and len(s) in (4, 7, 9):
            return s
    return fallback


def sanitize_config(raw: Any, base: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Deep-merge and validate incoming config against DEFAULT_CONFIG."""
    merged = copy.deepcopy(base if base is not None else DEFAULT_CONFIG)
    if not isinstance(raw, dict):
        return merged

    if "tiktokUsername" in raw:
        merged["tiktokUsername"] = clean_tiktok_username(str(raw["tiktokUsername"] or ""))

    if raw.get("language") in ("ja", "en"):
        merged["language"] = raw["language"]

    for bool_key in ("useCustomArt", "autoTrimTransparent", "showNameplate"):
        if bool_key in raw:
            merged[bool_key] = bool(raw[bool_key])

    if "maxVisibleMessages" in raw:
        merged["maxVisibleMessages"] = _clamp_int(raw["maxVisibleMessages"], 1, 20, merged["maxVisibleMessages"])
    if raw.get("direction") in ("top-down", "bottom-up"):
        merged["direction"] = raw["direction"]
    if "likesMilestone" in raw:
        merged["likesMilestone"] = _clamp_int(raw["likesMilestone"], 1, 100000, merged["likesMilestone"])
    if raw.get("joinAlertFilter") in ("all", "followers_only", "off"):
        merged["joinAlertFilter"] = raw["joinAlertFilter"]
    if "joinBatchWindowMs" in raw:
        merged["joinBatchWindowMs"] = _clamp_int(raw["joinBatchWindowMs"], 250, 15000, merged["joinBatchWindowMs"])
    if "messageLifetimeMs" in raw:
        merged["messageLifetimeMs"] = _clamp_int(raw["messageLifetimeMs"], 2000, 300000, merged["messageLifetimeMs"])
    if "microEventLifetimeMs" in raw:
        merged["microEventLifetimeMs"] = _clamp_int(raw["microEventLifetimeMs"], 1000, 30000, merged["microEventLifetimeMs"])
    if isinstance(raw.get("speedControl"), dict):
        sc_raw = raw["speedControl"]
        sc_dst = merged.setdefault(
            "speedControl",
            {
                "mode": "adaptive",
                "targetDwellTimeMs": 8000,
                "fixedIntervalMs": 1000,
                "maxQueueBacklog": 15,
                "vipBypassQueue": True,
            },
        )
        if sc_raw.get("mode") in ("adaptive", "realtime", "fixed"):
            sc_dst["mode"] = sc_raw["mode"]
        if "targetDwellTimeMs" in sc_raw:
            sc_dst["targetDwellTimeMs"] = _clamp_int(
                sc_raw["targetDwellTimeMs"], 3000, 20000, sc_dst["targetDwellTimeMs"]
            )
        if "fixedIntervalMs" in sc_raw:
            sc_dst["fixedIntervalMs"] = _clamp_int(
                sc_raw["fixedIntervalMs"], 200, 3000, sc_dst["fixedIntervalMs"]
            )
        if "maxQueueBacklog" in sc_raw:
            sc_dst["maxQueueBacklog"] = _clamp_int(
                sc_raw["maxQueueBacklog"], 5, 50, sc_dst["maxQueueBacklog"]
            )
        if "vipBypassQueue" in sc_raw:
            sc_dst["vipBypassQueue"] = bool(sc_raw["vipBypassQueue"])
    if "fontSize" in raw:
        merged["fontSize"] = _clamp_int(raw["fontSize"], 10, 32, merged["fontSize"])

    if "usernameFontSize" in raw:
        merged["usernameFontSize"] = _clamp_int(raw["usernameFontSize"], 11, 28, merged.get("usernameFontSize", 15))

    if raw.get("usernameAlign") in ("left", "center", "right"):
        merged["usernameAlign"] = raw["usernameAlign"]

    if "fontWeight" in raw:
        fw = _clamp_int(raw["fontWeight"], 600, 800, merged.get("fontWeight", 700))
        merged["fontWeight"] = 800 if fw >= 750 else (700 if fw >= 650 else 600)

    if "textOutlinePx" in raw:
        merged["textOutlinePx"] = _clamp_float(raw["textOutlinePx"], 0.0, 4.0, merged.get("textOutlinePx", 0.0))

    if "textOutlineColor" in raw:
        merged["textOutlineColor"] = _clean_color(raw["textOutlineColor"], merged.get("textOutlineColor", "#FFFFFF"))
    if "artHeightPx" in raw:
        merged["artHeightPx"] = _clamp_int(raw["artHeightPx"], 48, 240, merged["artHeightPx"])
    if "bubbleOpacity" in raw:
        merged["bubbleOpacity"] = _clamp_float(raw["bubbleOpacity"], 0.0, 1.0, merged["bubbleOpacity"])

    if raw.get("charmMode") in ("highlight", "all", "none"):
        merged["charmMode"] = raw["charmMode"]
    if raw.get("charmPosition") in ("top-right", "bottom-right"):
        merged["charmPosition"] = raw["charmPosition"]

    if isinstance(raw.get("sliceInsets"), dict):
        for side in ("top", "right", "bottom", "left"):
            if side in raw["sliceInsets"]:
                merged["sliceInsets"][side] = _clamp_int(
                    raw["sliceInsets"][side], 0, 240, merged["sliceInsets"][side]
                )

    if isinstance(raw.get("padding"), dict):
        for side in ("top", "right", "bottom", "left"):
            if side in raw["padding"]:
                merged["padding"][side] = _clamp_int(
                    raw["padding"][side], 0, 180, merged["padding"][side]
                )

    if isinstance(raw.get("frameLayouts"), dict):
        for tier in ("default", "follower", "vip", "mod", "gift"):
            src = raw["frameLayouts"].get(tier)
            if not isinstance(src, dict):
                continue
            dst = copy.deepcopy(merged["frameLayouts"].get(tier, {"mode": "nine-slice"}))
            if src.get("mode") in ("fixed", "nine-slice"):
                dst["mode"] = src["mode"]
            if "heightPx" in src:
                dst["heightPx"] = _clamp_int(src["heightPx"], 48, 260, dst.get("heightPx", 124))
            if "nameplateOffsetX" in src:
                dst["nameplateOffsetX"] = _clamp_int(src["nameplateOffsetX"], -40, 180, dst.get("nameplateOffsetX", 14))
            if "nameplateOffsetY" in src:
                dst["nameplateOffsetY"] = _clamp_int(src["nameplateOffsetY"], -40, 40, dst.get("nameplateOffsetY", -14))
            if "maxLines" in src:
                dst["maxLines"] = _clamp_int(src["maxLines"], 1, 10, dst.get("maxLines", 4))
            if isinstance(src.get("padding"), dict):
                pad = dict(dst.get("padding", {}))
                for side in ("top", "right", "bottom", "left"):
                    if side in src["padding"]:
                        pad[side] = _clamp_int(src["padding"][side], 0, 160, pad.get(side, 18))
                dst["padding"] = pad
            merged["frameLayouts"][tier] = dst

    if isinstance(raw.get("stickers"), dict):
        for key in ("vip", "hearts"):
            val = raw["stickers"].get(key)
            if isinstance(val, str) and val.strip():
                merged["stickers"][key] = val.strip()

    if isinstance(raw.get("assets"), dict):
        for key in (
            "bubbleDefault",
            "bubbleFollower",
            "bubbleVip",
            "bubbleMod",
            "bubbleGift",
            "nameplate",
            "charmVip",
            "charmHearts",
            "badgeMod",
            "badgeSub",
            "badgeGifter",
        ):
            val = raw["assets"].get(key)
            if isinstance(val, str) and val.strip():
                merged["assets"][key] = val.strip()

    if isinstance(raw.get("enabledAssets"), dict):
        for key in merged["enabledAssets"]:
            if key in raw["enabledAssets"]:
                merged["enabledAssets"][key] = bool(raw["enabledAssets"][key])

    if isinstance(raw.get("colors"), dict):
        for key in ("text", "username", "followerUsername", "vipUsername", "modUsername", "gifterUsername"):
            if key in raw["colors"]:
                merged["colors"][key] = _clean_color(raw["colors"][key], merged["colors"][key])
        if "usePerUserColors" in raw["colors"]:
            merged["colors"]["usePerUserColors"] = bool(raw["colors"]["usePerUserColors"])
        if "applyPaletteToVip" in raw["colors"]:
            merged["colors"]["applyPaletteToVip"] = bool(raw["colors"]["applyPaletteToVip"])
        if isinstance(raw["colors"].get("usernamePalette"), list) and raw["colors"]["usernamePalette"]:
            pal = [
                _clean_color(c, "#FFB3BA")
                for c in raw["colors"]["usernamePalette"][:12]
                if isinstance(c, str) and c.strip()
            ]
            if pal:
                merged["colors"]["usernamePalette"] = pal

    if isinstance(raw.get("fonts"), dict):
        f_raw = raw["fonts"]
        f_dst = merged.setdefault("fonts", copy.deepcopy(DEFAULT_CONFIG["fonts"]))
        for str_key in ("english", "thai", "preset", "customEnglishFile", "customThaiFile"):
            val = f_raw.get(str_key)
            if isinstance(val, str) and val.strip():
                f_dst[str_key] = val.strip()[:64]
        if "lineHeight" in f_raw:
            f_dst["lineHeight"] = round(_clamp_float(f_raw["lineHeight"], 1.0, 2.5, f_dst["lineHeight"]), 2)
        if "useLocalFontsOnly" in f_raw:
            f_dst["useLocalFontsOnly"] = bool(f_raw["useLocalFontsOnly"])

    if isinstance(raw.get("moderation"), dict):
        m_raw = raw["moderation"]
        m_dst = merged.setdefault("moderation", copy.deepcopy(DEFAULT_CONFIG["moderation"]))
        if "maxMessageLength" in m_raw:
            m_dst["maxMessageLength"] = _clamp_int(m_raw["maxMessageLength"], 10, 500, m_dst["maxMessageLength"])
        if "duplicateWindowMs" in m_raw:
            m_dst["duplicateWindowMs"] = _clamp_int(m_raw["duplicateWindowMs"], 0, 120000, m_dst["duplicateWindowMs"])
        if "blockLinks" in m_raw:
            m_dst["blockLinks"] = bool(m_raw["blockLinks"])
        if "exemptModsFromFilter" in m_raw:
            m_dst["exemptModsFromFilter"] = bool(m_raw["exemptModsFromFilter"])
        if isinstance(m_raw.get("blockedPatterns"), list):
            m_dst["blockedPatterns"] = [
                str(s).strip()[:80]
                for s in m_raw["blockedPatterns"][:200]
                if isinstance(s, str) and s.strip()
            ]

    if isinstance(raw.get("reliability"), dict):
        r_raw = raw["reliability"]
        r_dst = merged.setdefault("reliability", copy.deepcopy(DEFAULT_CONFIG["reliability"]))
        if "replayMaxMessages" in r_raw:
            r_dst["replayMaxMessages"] = _clamp_int(r_raw["replayMaxMessages"], 0, 50, r_dst["replayMaxMessages"])
        if "replayOnReconnect" in r_raw:
            r_dst["replayOnReconnect"] = bool(r_raw["replayOnReconnect"])

    if isinstance(raw.get("animations"), dict):
        a_raw = raw["animations"]
        a_dst = merged.setdefault("animations", copy.deepcopy(DEFAULT_CONFIG["animations"]))
        if "enabled" in a_raw:
            a_dst["enabled"] = bool(a_raw["enabled"])
        if a_raw.get("preset") in ANIM_MOTION_PRESETS:
            a_dst["preset"] = a_raw["preset"]
        if a_raw.get("giftEntryPreset") in ANIM_GIFT_ENTRY_PRESETS:
            a_dst["giftEntryPreset"] = a_raw["giftEntryPreset"]
        if "applyToMicroTicker" in a_raw:
            a_dst["applyToMicroTicker"] = bool(a_raw["applyToMicroTicker"])

        if isinstance(a_raw.get("entry"), dict):
            e_raw = a_raw["entry"]
            e_dst = a_dst.setdefault("entry", copy.deepcopy(DEFAULT_CONFIG["animations"]["entry"]))
            if e_raw.get("preset") in ANIM_ENTRY_PRESETS:
                e_dst["preset"] = e_raw["preset"]
            if "durationMs" in e_raw:
                e_dst["durationMs"] = _clamp_int(e_raw["durationMs"], 0, 1500, e_dst["durationMs"])
            if e_raw.get("easing") in ANIM_EASINGS:
                e_dst["easing"] = e_raw["easing"]

        if isinstance(a_raw.get("move"), dict):
            mv_raw = a_raw["move"]
            mv_dst = a_dst.setdefault("move", copy.deepcopy(DEFAULT_CONFIG["animations"]["move"]))
            if "enabled" in mv_raw:
                mv_dst["enabled"] = bool(mv_raw["enabled"])
            if "durationMs" in mv_raw:
                mv_dst["durationMs"] = _clamp_int(mv_raw["durationMs"], 0, 1500, mv_dst["durationMs"])
            if mv_raw.get("easing") in ANIM_EASINGS:
                mv_dst["easing"] = mv_raw["easing"]

        if isinstance(a_raw.get("exit"), dict):
            x_raw = a_raw["exit"]
            x_dst = a_dst.setdefault("exit", copy.deepcopy(DEFAULT_CONFIG["animations"]["exit"]))
            if x_raw.get("preset") in ANIM_EXIT_PRESETS:
                x_dst["preset"] = x_raw["preset"]
            if "durationMs" in x_raw:
                x_dst["durationMs"] = _clamp_int(x_raw["durationMs"], 0, 1500, x_dst["durationMs"])
            if x_raw.get("easing") in ANIM_EASINGS:
                x_dst["easing"] = x_raw["easing"]

    if isinstance(raw.get("eventToggles"), dict):
        for key in ("showChat", "showChatVip", "showGifts", "showFollows", "showShares", "showJoins"):
            if key in raw["eventToggles"]:
                merged["eventToggles"][key] = bool(raw["eventToggles"][key])

    if isinstance(raw.get("overlay"), dict):
        ov = merged.setdefault("overlay", {})
        if "x" in raw["overlay"]:
            ov["x"] = _clamp_int(raw["overlay"]["x"], -7680, 7680, ov.get("x", 0))
        if "y" in raw["overlay"]:
            ov["y"] = _clamp_int(raw["overlay"]["y"], -4320, 4320, ov.get("y", 0))
        if "width" in raw["overlay"]:
            ov["width"] = _clamp_int(raw["overlay"]["width"], 300, 1920, ov.get("width", 462))
        if "height" in raw["overlay"]:
            ov["height"] = _clamp_int(raw["overlay"]["height"], 240, 1440, ov.get("height", 628))
        if "locked" in raw["overlay"]:
            ov["locked"] = bool(raw["overlay"]["locked"])
        if "excludeFromCapture" in raw["overlay"]:
            ov["excludeFromCapture"] = bool(raw["overlay"]["excludeFromCapture"])

    if isinstance(raw.get("captureWindow"), dict):
        cw = merged.setdefault("captureWindow", copy.deepcopy(DEFAULT_CONFIG["captureWindow"]))
        if raw["captureWindow"].get("chroma") in ("green", "magenta", "blue", "violet", "crimson", "custom"):
            cw["chroma"] = raw["captureWindow"]["chroma"]
        custom_hex = raw["captureWindow"].get("customColor")
        if isinstance(custom_hex, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", custom_hex.strip()):
            cw["customColor"] = custom_hex.strip().upper()

    return merged


ANIM_MOTION_PRESETS = ("cute_bouncy", "smooth_waterfall", "snappy_side", "minimal_fade", "custom")
ANIM_ENTRY_PRESETS = ("pop", "slide-down", "slide-left", "slide-right", "fade", "flip-in", "none")
ANIM_EXIT_PRESETS = ("fade", "slide-down", "slide-up", "slide-left", "slide-right", "shrink", "none")
ANIM_GIFT_ENTRY_PRESETS = ("inherit",) + ANIM_ENTRY_PRESETS
ANIM_EASINGS = ("smooth", "bouncy", "snappy", "gentle", "linear")


def _is_valid_duration_ms(val: Any) -> bool:
    return isinstance(val, int) and not isinstance(val, bool) and 0 <= val <= 1500


def validate_config_payload(raw: Any) -> Tuple[bool, str]:
    """Validate incoming POST /api/config payloads before persisting."""
    if not isinstance(raw, dict):
        return False, "Config payload must be a JSON object."

    if "maxVisibleMessages" in raw:
        try:
            mv = int(raw["maxVisibleMessages"])
            if not (1 <= mv <= 50):
                return False, "maxVisibleMessages must be between 1 and 50."
        except (TypeError, ValueError):
            return False, "maxVisibleMessages must be a number."

    if "likesMilestone" in raw:
        try:
            lm = int(raw["likesMilestone"])
            if lm < 1:
                return False, "likesMilestone must be >= 1."
        except (TypeError, ValueError):
            return False, "likesMilestone must be a number."

    if isinstance(raw.get("moderation"), dict):
        mod = raw["moderation"]
        if "maxMessageLength" in mod:
            try:
                ml = int(mod["maxMessageLength"])
                if not (10 <= ml <= 500):
                    return False, "moderation.maxMessageLength must be between 10 and 500."
            except (TypeError, ValueError):
                return False, "moderation.maxMessageLength must be a number."
        if "duplicateWindowMs" in mod:
            try:
                dw = int(mod["duplicateWindowMs"])
                if dw < 0:
                    return False, "moderation.duplicateWindowMs must be >= 0."
            except (TypeError, ValueError):
                return False, "moderation.duplicateWindowMs must be a number."

    if isinstance(raw.get("fonts"), dict):
        fnt = raw["fonts"]
        if "lineHeight" in fnt:
            try:
                lh = float(fnt["lineHeight"])
                if not (1.0 <= lh <= 2.5):
                    return False, "fonts.lineHeight must be between 1.0 and 2.5."
            except (TypeError, ValueError):
                return False, "fonts.lineHeight must be a number."

    if "animations" in raw:
        anim = raw["animations"]
        if not isinstance(anim, dict):
            return False, "animations must be an object."
        if "preset" in anim and anim["preset"] not in ANIM_MOTION_PRESETS:
            return False, f"Invalid animations.preset: {anim['preset']}"
        if "giftEntryPreset" in anim and anim["giftEntryPreset"] not in ANIM_GIFT_ENTRY_PRESETS:
            return False, f"Invalid animations.giftEntryPreset: {anim['giftEntryPreset']}"
        if "entry" in anim:
            en = anim["entry"]
            if not isinstance(en, dict):
                return False, "animations.entry must be an object."
            if "preset" in en and en["preset"] not in ANIM_ENTRY_PRESETS:
                return False, f"Invalid animations.entry.preset: {en['preset']}"
            if "durationMs" in en and not _is_valid_duration_ms(en["durationMs"]):
                return False, "animations.entry.durationMs must be an integer between 0 and 1500."
            if "easing" in en and en["easing"] not in ANIM_EASINGS:
                return False, f"Invalid animations.entry.easing: {en['easing']}"
        if "move" in anim:
            mv = anim["move"]
            if not isinstance(mv, dict):
                return False, "animations.move must be an object."
            if "durationMs" in mv and not _is_valid_duration_ms(mv["durationMs"]):
                return False, "animations.move.durationMs must be an integer between 0 and 1500."
            if "easing" in mv and mv["easing"] not in ANIM_EASINGS:
                return False, f"Invalid animations.move.easing: {mv['easing']}"
        if "exit" in anim:
            ex = anim["exit"]
            if not isinstance(ex, dict):
                return False, "animations.exit must be an object."
            if "preset" in ex and ex["preset"] not in ANIM_EXIT_PRESETS:
                return False, f"Invalid animations.exit.preset: {ex['preset']}"
            if "durationMs" in ex and not _is_valid_duration_ms(ex["durationMs"]):
                return False, "animations.exit.durationMs must be an integer between 0 and 1500."
            if "easing" in ex and ex["easing"] not in ANIM_EASINGS:
                return False, f"Invalid animations.exit.easing: {ex['easing']}"

    return True, ""


class ConfigStore:
    """Loads, auto-backs up, and atomically persists config.json on disk."""

    def __init__(self, path: Path, backup_path: Optional[Path] = None) -> None:
        self._path = path
        self._backup_path = backup_path if backup_path is not None else path.with_name("config.backup.json")
        self._lock = asyncio.Lock()
        self._data: Dict[str, Any] = self._load_from_disk()

    def _load_from_disk(self) -> Dict[str, Any]:
        if self._path.exists():
            try:
                raw = json.loads(self._path.read_text(encoding="utf-8"))
                if not isinstance(raw, dict):
                    raise ValueError("Root JSON is not an object")
                return sanitize_config(raw, DEFAULT_CONFIG)
            except Exception as exc:
                logger.warning("Failed to parse %s (%s). Trying backup...", self._path.name, exc)

        if self._backup_path.exists():
            try:
                raw_bak = json.loads(self._backup_path.read_text(encoding="utf-8"))
                if isinstance(raw_bak, dict):
                    restored = sanitize_config(raw_bak, DEFAULT_CONFIG)
                    logger.warning("Restored configuration automatically from %s.", self._backup_path.name)
                    self._write_atomic(restored, create_backup=False)
                    return restored
            except Exception as exc:
                logger.warning("Failed to parse %s (%s). Falling back to clean defaults.", self._backup_path.name, exc)

        data = copy.deepcopy(DEFAULT_CONFIG)
        self._write_atomic(data, create_backup=False)
        return data

    def _write_atomic(self, data: Dict[str, Any], create_backup: bool = True) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        if create_backup and self._path.exists():
            try:
                shutil.copy2(self._path, self._backup_path)
            except Exception as exc:
                logger.warning("Could not write backup %s (%s).", self._backup_path.name, exc)

        serialized = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
        tmp_path = self._path.with_name(self._path.name + ".tmp")
        try:
            with open(tmp_path, "w", encoding="utf-8") as tmp_file:
                tmp_file.write(serialized)
                tmp_file.flush()
                os.fsync(tmp_file.fileno())
            os.replace(tmp_path, self._path)
        except Exception:
            try:
                if tmp_path.exists():
                    tmp_path.unlink()
            except OSError:
                pass
            raise

    @property
    def has_backup(self) -> bool:
        return self._backup_path.is_file()

    def get(self) -> Dict[str, Any]:
        return copy.deepcopy(self._data)

    async def update(self, patch: Dict[str, Any]) -> Dict[str, Any]:
        async with self._lock:
            updated = sanitize_config(patch, self._data)
            self._write_atomic(updated, create_backup=True)
            self._data = updated
            logger.info("Saved updated settings to %s (backup updated)", self._path.name)
            return copy.deepcopy(self._data)

    async def restore_backup(self) -> Optional[Dict[str, Any]]:
        async with self._lock:
            if not self._backup_path.is_file():
                return None
            try:
                raw_bak = json.loads(self._backup_path.read_text(encoding="utf-8"))
                if not isinstance(raw_bak, dict):
                    return None
                restored = sanitize_config(raw_bak, DEFAULT_CONFIG)
                self._write_atomic(restored, create_backup=False)
                self._data = restored
                logger.info("Restored configuration from %s", self._backup_path.name)
                return copy.deepcopy(self._data)
            except Exception as exc:
                logger.warning("Failed to restore backup (%s).", exc)
                return None


class PresetStore:
    """Loads and atomically persists named user configuration presets in presets.json."""

    def __init__(self, path: Path, initial_config: Dict[str, Any]) -> None:
        self._path = path
        self._lock = asyncio.Lock()
        self._data: Dict[str, Any] = self._load_from_disk(initial_config)

    def _make_default(self, cfg: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "activePresetId": "default",
            "presets": [
                {
                    "id": "default",
                    "name": "Default",
                    "config": sanitize_config(cfg, DEFAULT_CONFIG),
                }
            ],
        }

    def _load_from_disk(self, initial_config: Dict[str, Any]) -> Dict[str, Any]:
        if not self._path.exists():
            data = self._make_default(initial_config)
            self._write_atomic(data)
            return data
        try:
            raw = json.loads(self._path.read_text(encoding="utf-8"))
            if not isinstance(raw, dict) or not isinstance(raw.get("presets"), list) or not raw["presets"]:
                raise ValueError("Empty or invalid presets list")
            cleaned_presets = []
            for p in raw["presets"]:
                if not isinstance(p, dict):
                    continue
                pid = str(p.get("id") or "").strip() or f"preset_{uuid.uuid4().hex[:8]}"
                name = str(p.get("name") or "").strip()[:48] or "Preset"
                cfg = sanitize_config(p.get("config") or {}, DEFAULT_CONFIG)
                cleaned_presets.append({"id": pid, "name": name, "config": cfg})
            if not cleaned_presets:
                raise ValueError("No valid presets")
            active_id = str(raw.get("activePresetId") or cleaned_presets[0]["id"])
            if not any(p["id"] == active_id for p in cleaned_presets):
                active_id = cleaned_presets[0]["id"]
            return {"activePresetId": active_id, "presets": cleaned_presets}
        except Exception as exc:
            logger.warning("Failed to parse %s (%s). Re-seeding default preset.", self._path.name, exc)
            data = self._make_default(initial_config)
            self._write_atomic(data)
            return data

    def _write_atomic(self, data: Dict[str, Any]) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        serialized = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
        fd, tmp_name = tempfile.mkstemp(prefix=".presets_", suffix=".tmp", dir=str(self._path.parent))
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
                tmp_file.write(serialized)
            os.replace(tmp_name, self._path)
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise

    def get(self) -> Dict[str, Any]:
        return copy.deepcopy(self._data)

    async def create(self, name: str, cfg: Dict[str, Any]) -> Dict[str, Any]:
        clean_name = (name or "").strip()[:48] or "New Preset"
        async with self._lock:
            pid = f"preset_{uuid.uuid4().hex[:8]}"
            sanitized = sanitize_config(cfg, DEFAULT_CONFIG)
            self._data["presets"].append({"id": pid, "name": clean_name, "config": sanitized})
            self._data["activePresetId"] = pid
            self._write_atomic(self._data)
            return copy.deepcopy(self._data)

    async def save_preset(self, preset_id: Optional[str], cfg: Dict[str, Any]) -> Dict[str, Any]:
        async with self._lock:
            target_id = preset_id or self._data["activePresetId"]
            sanitized = sanitize_config(cfg, DEFAULT_CONFIG)
            found = False
            for p in self._data["presets"]:
                if p["id"] == target_id:
                    p["config"] = sanitized
                    self._data["activePresetId"] = target_id
                    found = True
                    break
            if not found and self._data["presets"]:
                self._data["presets"][0]["config"] = sanitized
                self._data["activePresetId"] = self._data["presets"][0]["id"]
            self._write_atomic(self._data)
            return copy.deepcopy(self._data)

    async def select(self, preset_id: str) -> Optional[Dict[str, Any]]:
        async with self._lock:
            for p in self._data["presets"]:
                if p["id"] == preset_id:
                    self._data["activePresetId"] = preset_id
                    self._write_atomic(self._data)
                    return copy.deepcopy(p["config"])
            return None

    async def rename(self, preset_id: str, new_name: str) -> bool:
        clean_name = (new_name or "").strip()[:48]
        if not clean_name:
            return False
        async with self._lock:
            for p in self._data["presets"]:
                if p["id"] == preset_id:
                    p["name"] = clean_name
                    self._write_atomic(self._data)
                    return True
            return False

    async def delete(self, preset_id: str) -> Optional[Dict[str, Any]]:
        async with self._lock:
            if len(self._data["presets"]) <= 1:
                return None
            remaining = [p for p in self._data["presets"] if p["id"] != preset_id]
            if len(remaining) == len(self._data["presets"]):
                return None
            self._data["presets"] = remaining
            if self._data["activePresetId"] == preset_id:
                self._data["activePresetId"] = remaining[0]["id"]
            self._write_atomic(self._data)
            active = next((p for p in remaining if p["id"] == self._data["activePresetId"]), remaining[0])
            return copy.deepcopy(active["config"])


class _AiohttpWsAdapter:
    """Thin adapter so aiohttp WebSocketResponse matches websockets .send(str)."""

    def __init__(self, ws: web.WebSocketResponse) -> None:
        self._ws = ws

    async def send(self, message: str) -> None:
        if self._ws.closed:
            raise ConnectionResetError("aiohttp WebSocket closed")
        await self._ws.send_str(message)


class WebSocketHub:
    """Multi-client async WebSocket broadcast hub with ring-buffer replay on ws://localhost:8765 and /ws."""

    REPLAYABLE_TYPES = ("chat", "chat_vip", "gift")

    def __init__(self, store: ConfigStore) -> None:
        self._store = store
        self._clients: Set[Any] = set()
        self._last_status: Dict[str, Any] = make_system_status("connecting", "Starting backend...")
        self._replay_buffer: Deque[Dict[str, Any]] = deque(maxlen=50)

    @property
    def client_count(self) -> int:
        return len(self._clients)

    def clear_replay_buffer(self) -> None:
        self._replay_buffer.clear()

    def _record_for_replay(self, payload: Dict[str, Any]) -> None:
        if payload.get("type") not in self.REPLAYABLE_TYPES:
            return
        cfg = self._store.get()
        rel = cfg.get("reliability") if isinstance(cfg.get("reliability"), dict) else {}
        max_replay = _clamp_int(rel.get("replayMaxMessages", 10), 0, 50, 10)
        if max_replay <= 0:
            self._replay_buffer.clear()
            return
        self._replay_buffer.append(copy.deepcopy(payload))
        while len(self._replay_buffer) > max_replay:
            self._replay_buffer.popleft()

    def _build_replay_slice(self) -> List[Dict[str, Any]]:
        cfg = self._store.get()
        rel = cfg.get("reliability") if isinstance(cfg.get("reliability"), dict) else {}
        if not bool(rel.get("replayOnReconnect", True)):
            return []
        max_replay = _clamp_int(rel.get("replayMaxMessages", 10), 0, 50, 10)
        max_visible = _clamp_int(cfg.get("maxVisibleMessages", 7), 1, 50, 7)
        lifetime_ms = _clamp_int(cfg.get("messageLifetimeMs", 18000), 2000, 300000, 18000)
        if max_replay <= 0:
            return []

        now_ms = int(time.time() * 1000)
        fresh: List[Dict[str, Any]] = []
        for ev in list(self._replay_buffer):
            ts = int(ev.get("timestamp") or 0)
            if ts > 0 and (now_ms - ts) < lifetime_ms:
                fresh.append(ev)

        # Keep most recent min(maxVisibleMessages, replayMaxMessages) in chronological order (oldest -> newest)
        limit = min(max_visible, max_replay)
        selected = fresh[-limit:]
        out: List[Dict[str, Any]] = []
        for ev in selected:
            cloned = copy.deepcopy(ev)
            cloned["isReplay"] = True
            out.append(cloned)
        return out

    async def handler(self, websocket: Any) -> None:
        self._clients.add(websocket)
        logger.info("Overlay client connected (%d active)", len(self._clients))
        try:
            # 1. Immediately push latest backend health/status snapshot
            await websocket.send(json.dumps(self._last_status, ensure_ascii=False))
            # 2. Replay recent unexpired chat/gift events chronologically (oldest -> newest)
            for replay_ev in self._build_replay_slice():
                await websocket.send(json.dumps(replay_ev, ensure_ascii=False))
            async for _message in websocket:
                # Frontend is receive-only; ignore heartbeats or stray frames
                pass
        except websockets.ConnectionClosed:
            pass
        except Exception as exc:
            logger.debug("WebSocket client error: %s", exc)
        finally:
            self._clients.discard(websocket)
            logger.info("Overlay client disconnected (%d active)", len(self._clients))

    async def handle_aiohttp_ws(self, request: web.Request) -> web.WebSocketResponse:
        ws = web.WebSocketResponse(heartbeat=25.0)
        await ws.prepare(request)
        adapter = _AiohttpWsAdapter(ws)
        self._clients.add(adapter)
        logger.info("Overlay /ws client connected (%d active)", len(self._clients))
        try:
            await adapter.send(json.dumps(self._last_status, ensure_ascii=False))
            for replay_ev in self._build_replay_slice():
                await adapter.send(json.dumps(replay_ev, ensure_ascii=False))
            async for _msg in ws:
                pass
        except Exception as exc:
            logger.debug("aiohttp /ws client error: %s", exc)
        finally:
            self._clients.discard(adapter)
            logger.info("Overlay /ws client disconnected (%d active)", len(self._clients))
        return ws

    async def set_status(self, status_payload: Dict[str, Any]) -> None:
        self._last_status = status_payload
        await self.broadcast(status_payload)

    async def broadcast(self, payload: Dict[str, Any]) -> None:
        self._record_for_replay(payload)
        if not self._clients:
            return
        message = json.dumps(payload, ensure_ascii=False)
        snapshot = list(self._clients)
        results = await asyncio.gather(
            *(client.send(message) for client in snapshot),
            return_exceptions=True,
        )
        for client, result in zip(snapshot, results):
            if isinstance(result, Exception):
                self._clients.discard(client)


class OverlayManager:
    """Manages the optional transparent desktop overlay subprocess (overlay.py)."""

    def __init__(
        self,
        store: ConfigStore,
        hub: WebSocketHub,
        http_base: str,
        ws_url: str,
    ) -> None:
        self._store = store
        self._hub = hub
        self._http_base = http_base.rstrip("/")
        self._ws_url = ws_url
        self._proc: Optional[subprocess.Popen] = None
        self._watch_task: Optional[asyncio.Task] = None
        self._visible: bool = False

    @property
    def is_running(self) -> bool:
        return self._proc is not None and self._proc.poll() is None

    @property
    def is_visible(self) -> bool:
        return self.is_running and self._visible

    async def start(
        self,
        unlocked: Optional[bool] = None,
        allow_capture: Optional[bool] = None,
        with_settings: bool = False,
    ) -> bool:
        if self.is_running:
            self._visible = True
            await self._hub.broadcast({"type": "overlay_control", "action": "show"})
            if with_settings:
                await self._hub.broadcast({"type": "overlay_control", "action": "show_settings"})
            await self._broadcast_status()
            return True
        overlay_script = BASE_DIR / "overlay.py"
        if not overlay_script.is_file():
            logger.warning("overlay.py not found in %s.", BASE_DIR)
            return False

        cmd = [
            sys.executable,
            str(overlay_script),
            "--url",
            f"{self._http_base}/?mode=live",
            "--api-base",
            self._http_base,
            "--ws-url",
            self._ws_url,
        ]
        if unlocked is True:
            cmd.append("--unlocked")
        if allow_capture is True:
            cmd.append("--allow-capture")
        if with_settings:
            cmd.append("--with-settings")

        popen_kwargs: Dict[str, Any] = {"cwd": str(BASE_DIR)}
        if sys.platform == "win32" and hasattr(subprocess, "CREATE_NO_WINDOW"):
            popen_kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW

        try:
            self._proc = subprocess.Popen(cmd, **popen_kwargs)
        except Exception as exc:
            logger.error("Failed to launch desktop overlay (%s).", exc)
            self._proc = None
            return False

        self._visible = True
        await self._broadcast_status()
        if self._watch_task is None or self._watch_task.done():
            self._watch_task = asyncio.create_task(self._watch_exit())
        return True

    async def set_visible(self, visible: bool) -> bool:
        if visible:
            if not self.is_running:
                return await self.start()
            self._visible = True
            await self._hub.broadcast({"type": "overlay_control", "action": "show"})
            await self._broadcast_status()
            return True
        if self.is_running:
            self._visible = False
            await self._hub.broadcast({"type": "overlay_control", "action": "hide"})
            await self._broadcast_status()
        return True

    async def sync_visible(self, visible: bool) -> None:
        self._visible = bool(visible) and self.is_running
        await self._broadcast_status()

    async def stop(self) -> None:
        proc = self._proc
        self._proc = None
        self._visible = False
        if proc is not None and proc.poll() is None:
            proc.terminate()
            try:
                await asyncio.to_thread(proc.wait, 3)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
        await self._broadcast_status()

    async def _watch_exit(self) -> None:
        while self._proc is not None:
            if self._proc.poll() is not None:
                self._proc = None
                self._visible = False
                await self._broadcast_status()
                return
            await asyncio.sleep(1.0)

    async def _broadcast_status(self) -> None:
        await self._hub.broadcast(
            {
                "type": "overlay_status",
                "running": self.is_visible,
                "processRunning": self.is_running,
                "overlay": self._store.get().get("overlay", {}),
            }
        )


class CaptureWindowManager:
    """Manages the dedicated Stream Capture Window (overlay.py --capture-window)."""

    def __init__(
        self,
        store: ConfigStore,
        hub: WebSocketHub,
        http_base: str,
        ws_url: str,
    ) -> None:
        self._store = store
        self._hub = hub
        self._http_base = http_base.rstrip("/")
        self._ws_url = ws_url
        self._proc: Optional[subprocess.Popen] = None
        self._watch_task: Optional[asyncio.Task] = None

    @property
    def is_running(self) -> bool:
        return self._proc is not None and self._proc.poll() is None

    async def start(self) -> bool:
        if self.is_running:
            return True
        overlay_script = BASE_DIR / "overlay.py"
        if not overlay_script.is_file():
            logger.warning("overlay.py not found in %s.", BASE_DIR)
            return False

        cw_cfg = self._store.get().get("captureWindow", {})
        chroma = cw_cfg.get("chroma") if isinstance(cw_cfg, dict) else "green"
        if chroma not in ("green", "magenta", "blue", "violet", "crimson", "custom"):
            chroma = "green"
        custom_color = cw_cfg.get("customColor") if isinstance(cw_cfg, dict) else "#00FF00"
        if not (isinstance(custom_color, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", custom_color.strip())):
            custom_color = "#00FF00"
        else:
            custom_color = custom_color.strip().upper()

        live_url = f"{self._http_base}/?mode=live&chroma={chroma}"
        if chroma == "custom":
            live_url += f"&chromaColor={custom_color.lstrip('#')}"

        cmd = [
            sys.executable,
            str(overlay_script),
            "--capture-window",
            "--chroma",
            chroma,
            "--chroma-color",
            custom_color,
            "--url",
            live_url,
            "--api-base",
            self._http_base,
            "--ws-url",
            self._ws_url,
        ]
        popen_kwargs: Dict[str, Any] = {"cwd": str(BASE_DIR)}
        if sys.platform == "win32" and hasattr(subprocess, "CREATE_NO_WINDOW"):
            popen_kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
        try:
            self._proc = subprocess.Popen(cmd, **popen_kwargs)
        except Exception as exc:
            logger.error("Failed to launch Stream Capture Window (%s).", exc)
            self._proc = None
            return False

        await self._broadcast_status()
        if self._watch_task is None or self._watch_task.done():
            self._watch_task = asyncio.create_task(self._watch_exit())
        return True

    async def stop(self) -> None:
        proc = self._proc
        self._proc = None
        if proc is not None and proc.poll() is None:
            proc.terminate()
            try:
                await asyncio.to_thread(proc.wait, 3)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
        await self._broadcast_status()

    async def _watch_exit(self) -> None:
        while self._proc is not None:
            if self._proc.poll() is not None:
                self._proc = None
                await self._broadcast_status()
                return
            await asyncio.sleep(1.0)

    async def _broadcast_status(self) -> None:
        await self._hub.broadcast(
            {
                "type": "capture_window_status",
                "running": self.is_running,
                "captureWindow": self._store.get().get("captureWindow", {"chroma": "green"}),
            }
        )


class StreamController:
    """Manages switching cleanly between Live TikTok, Mock Mode, and Stopped states."""

    def __init__(
        self,
        store: ConfigStore,
        hub: WebSocketHub,
        mock_interval: float = 2.0,
    ) -> None:
        self._store = store
        self._hub = hub
        self._mock_interval = mock_interval
        self._worker: Optional[Any] = None
        self._task: Optional[asyncio.Task] = None
        self._lock = asyncio.Lock()

    async def _stop_current_locked(self) -> None:
        worker = self._worker
        task = self._task
        self._worker = None
        self._task = None
        if worker is not None:
            try:
                worker.stop()
            except Exception:
                pass
        if task is not None and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
            except Exception:
                pass

    async def start_mock(self) -> None:
        async with self._lock:
            await self._stop_current_locked()
            self._worker = MockStreamWorker(
                broadcast=self._hub.broadcast,
                set_status=self._hub.set_status,
                get_config=self._store.get,
                interval_sec=self._mock_interval,
            )
            self._task = asyncio.create_task(self._worker.run())

    async def toggle_mock(self, action: str = "toggle") -> bool:
        async with self._lock:
            if isinstance(self._worker, MockStreamWorker) and self._task and not self._task.done():
                if action == "stop":
                    return await self._worker.set_running(False)
                if action == "start":
                    return await self._worker.set_running(True)
                return await self._worker.set_running(not self._worker.is_running)

            if action == "stop":
                await self._stop_current_locked()
                await self._hub.set_status(
                    make_system_status("mock_paused", "Mock stream stopped", username="mock_stream", mock_mode=True, mock_running=False)
                )
                return False

            await self._stop_current_locked()
            self._worker = MockStreamWorker(
                broadcast=self._hub.broadcast,
                set_status=self._hub.set_status,
                get_config=self._store.get,
                interval_sec=self._mock_interval,
            )
            self._task = asyncio.create_task(self._worker.run())
            return True

    async def connect_live(self, username: str) -> bool:
        cleaned = clean_tiktok_username(username)
        if not cleaned:
            return False
        async with self._lock:
            if isinstance(self._worker, TikTokStreamWorker) and self._task and not self._task.done():
                if self._worker.username == cleaned:
                    # Force clean reconnect even for the same handle
                    await self._stop_current_locked()
                else:
                    self._worker.update_username(cleaned)
                    return True
            else:
                await self._stop_current_locked()

            self._worker = TikTokStreamWorker(
                username=cleaned,
                broadcast=self._hub.broadcast,
                set_status=self._hub.set_status,
                get_config=self._store.get,
                retry_interval_sec=10.0,
            )
            self._task = asyncio.create_task(self._worker.run())
            return True

    async def stop_stream(self) -> None:
        async with self._lock:
            await self._stop_current_locked()
            await self._hub.set_status(
                make_system_status("idle", "Stream stopped")
            )

    def update_username_if_live(self, username: str) -> None:
        if isinstance(self._worker, TikTokStreamWorker):
            self._worker.update_username(username)


class CloudflareTunnelManager:
    """Manages an optional local cloudflared Quick Tunnel for TikTok Live Studio Link sources."""

    URL_RE = re.compile(r"https://[a-zA-Z0-9-]+\.trycloudflare\.com")

    def __init__(self, hub: WebSocketHub, http_base: str) -> None:
        self._hub = hub
        self._http_base = http_base.rstrip("/")
        self._proc: Optional[asyncio.subprocess.Process] = None
        self._reader_task: Optional[asyncio.Task] = None
        self._state: str = "stopped"  # stopped | starting | running | error
        self._url: str = ""
        self._error: str = ""
        self._ready_event: asyncio.Event = asyncio.Event()

    def _find_binary(self) -> Optional[str]:
        exe_name = "cloudflared.exe" if sys.platform == "win32" else "cloudflared"
        local_bin = BASE_DIR / "bin" / exe_name
        if local_bin.is_file():
            return str(local_bin)
        return shutil.which("cloudflared")

    @property
    def is_installed(self) -> bool:
        return self._find_binary() is not None

    @property
    def is_running(self) -> bool:
        return self._proc is not None and self._proc.returncode is None

    def snapshot(self) -> Dict[str, Any]:
        return {
            "ok": True,
            "installed": self.is_installed,
            "running": self.is_running,
            "state": self._state if self.is_running else ("error" if self._error else "stopped"),
            "url": self._url if self.is_running else "",
            "error": self._error,
        }

    async def _broadcast_status(self) -> None:
        snap = self.snapshot()
        await self._hub.broadcast(
            {
                "type": "tunnel_status",
                "installed": snap["installed"],
                "running": snap["running"],
                "state": snap["state"],
                "url": snap["url"],
                "error": snap["error"],
            }
        )

    async def _read_output(self, proc: asyncio.subprocess.Process) -> None:
        pending_url = ""
        registered = False
        try:
            assert proc.stdout is not None
            while True:
                raw_line = await proc.stdout.readline()
                if not raw_line:
                    break
                line = raw_line.decode("utf-8", errors="ignore").strip()
                if not line:
                    continue
                if not pending_url:
                    match = self.URL_RE.search(line)
                    if match:
                        pending_url = f"{match.group(0)}/?mode=live"
                        logger.info("Cloudflare tunnel URL assigned: %s (waiting for edge registration...)", pending_url)
                if "Registered tunnel connection" in line:
                    registered = True
                if pending_url and registered and not self._url:
                    # Wait briefly for Cloudflare's DNS record to propagate before surfacing the URL
                    # (prevents early lookups from caching a 60s NXDOMAIN in local DNS resolvers)
                    await asyncio.sleep(3.5)
                    if self._proc is not proc:
                        break
                    self._url = pending_url
                    self._state = "running"
                    self._error = ""
                    self._ready_event.set()
                    logger.info("Transparent Link ready: %s", self._url)
                    await self._broadcast_status()
            code = await proc.wait()
            if self._proc is proc:
                self._proc = None
                if not self._url and self._state == "starting":
                    self._error = f"Tunnel exited early (code {code})"
                    self._state = "error"
                else:
                    self._state = "stopped"
                self._url = ""
                self._ready_event.set()
                await self._broadcast_status()
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            logger.warning("Tunnel reader error: %s", exc)
            self._error = str(exc)
            self._state = "error"
            self._ready_event.set()
            await self._broadcast_status()

    async def start(self, wait_timeout: float = 12.0) -> Dict[str, Any]:
        if self.is_running and self._url:
            return self.snapshot()
        binary = self._find_binary()
        if not binary:
            self._state = "error"
            self._error = "cloudflared binary not found in bin/ or PATH."
            await self._broadcast_status()
            return self.snapshot()

        await self.stop()
        self._state = "starting"
        self._url = ""
        self._error = ""
        self._ready_event = asyncio.Event()
        await self._broadcast_status()

        creationflags = 0
        if sys.platform == "win32" and hasattr(subprocess, "CREATE_NO_WINDOW"):
            creationflags = subprocess.CREATE_NO_WINDOW

        try:
            proc = await asyncio.create_subprocess_exec(
                binary,
                "tunnel",
                "--url",
                self._http_base,
                "--protocol",
                "http2",
                "--no-autoupdate",
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.STDOUT,
                cwd=str(BASE_DIR),
                creationflags=creationflags,
            )
        except Exception as exc:
            self._state = "error"
            self._error = f"Failed to start cloudflared: {exc}"
            await self._broadcast_status()
            return self.snapshot()

        self._proc = proc
        self._reader_task = asyncio.create_task(self._read_output(proc))
        try:
            await asyncio.wait_for(self._ready_event.wait(), timeout=wait_timeout)
        except asyncio.TimeoutError:
            # Still starting in background; reader will broadcast when ready
            pass
        return self.snapshot()

    async def stop(self) -> Dict[str, Any]:
        proc = self._proc
        self._proc = None
        if self._reader_task is not None and not self._reader_task.done():
            self._reader_task.cancel()
            try:
                await self._reader_task
            except Exception:
                pass
        self._reader_task = None
        if proc is not None and proc.returncode is None:
            try:
                proc.terminate()
                await asyncio.wait_for(proc.wait(), timeout=3.0)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
        self._state = "stopped"
        self._url = ""
        self._error = ""
        await self._broadcast_status()
        return self.snapshot()


def create_http_app(
    store: ConfigStore,
    preset_store: PresetStore,
    hub: WebSocketHub,
    stream_ctrl: StreamController,
    overlay_mgr: OverlayManager,
    capture_mgr: CaptureWindowManager,
    tunnel_mgr: CloudflareTunnelManager,
    stop_event: Optional[asyncio.Event] = None,
) -> web.Application:
    """Build aiohttp web application serving static widget assets + Config API."""

    @web.middleware
    async def no_cache_and_cors(request: web.Request, handler: Any) -> web.StreamResponse:
        if request.method == "OPTIONS":
            resp: web.StreamResponse = web.Response(status=204)
        else:
            resp = await handler(request)

        resp.headers["Access-Control-Allow-Origin"] = "*"
        resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type, X-Client-Id"

        if (
            request.path.startswith("/api/")
            or request.path.startswith("/assets/")
            or request.path == "/config.json"
        ):
            resp.headers["Cache-Control"] = "no-store, must-revalidate"
        else:
            resp.headers["Cache-Control"] = "no-cache"
        return resp

    app = web.Application(middlewares=[no_cache_and_cors])

    def _source_client_id(request: web.Request, body: Optional[Dict[str, Any]] = None) -> str:
        if isinstance(body, dict) and isinstance(body.get("sourceClientId"), str):
            return body["sourceClientId"].strip()[:64]
        return (request.headers.get("X-Client-Id") or "").strip()[:64]

    async def _broadcast_config_updated(updated: Dict[str, Any], source_client_id: str = "") -> None:
        await hub.broadcast(
            {
                "type": "config_updated",
                "timestamp": int(time.time() * 1000),
                "sourceClientId": source_client_id,
                "config": updated,
            }
        )

    async def handle_get_config(_request: web.Request) -> web.Response:
        return web.json_response(store.get())

    async def handle_post_config(request: web.Request) -> web.Response:
        try:
            body = await request.json()
        except Exception:
            return web.json_response({"ok": False, "error": "Invalid JSON body"}, status=400)

        ok, err_msg = validate_config_payload(body)
        if not ok:
            return web.json_response({"ok": False, "error": err_msg}, status=400)

        source_id = _source_client_id(request, body)
        prev_username = store.get().get("tiktokUsername", "")
        updated = await store.update(body)

        # Broadcast live config update so all open browser tabs & overlay sync immediately
        await _broadcast_config_updated(updated, source_id)

        new_username = updated.get("tiktokUsername", "")
        if new_username != prev_username:
            stream_ctrl.update_username_if_live(new_username)

        return web.json_response({"ok": True, "hasBackup": store.has_backup, "config": updated})

    async def handle_post_config_restore(request: web.Request) -> web.Response:
        source_id = _source_client_id(request)
        prev_username = store.get().get("tiktokUsername", "")
        restored = await store.restore_backup()
        if restored is None:
            return web.json_response(
                {"ok": False, "error": "No config.backup.json found yet."},
                status=404,
            )
        await _broadcast_config_updated(restored, source_id)
        new_username = restored.get("tiktokUsername", "")
        if new_username != prev_username:
            stream_ctrl.update_username_if_live(new_username)
        return web.json_response({"ok": True, "config": restored})

    async def handle_get_fonts(_request: web.Request) -> web.Response:
        found: List[str] = []
        if FONTS_DIR.is_dir():
            for entry in sorted(FONTS_DIR.iterdir(), key=lambda p: p.name.lower()):
                if entry.is_file() and entry.suffix.lower() in (".ttf", ".otf", ".woff2"):
                    found.append(entry.name)
        return web.json_response({"ok": True, "fonts": found})

    ASSET_SLOT_STEMS = {
        "bubbleDefault": "bubble-default",
        "bubbleFollower": "bubble-follower",
        "bubbleVip": "bubble-vip",
        "bubbleMod": "bubble-mod",
        "bubbleGift": "bubble-gift",
        "nameplate": "nameplate",
        "charmVip": "charm-vip",
        "charmHearts": "charm-hearts",
        "badgeMod": "badge-mod",
        "badgeSub": "badge-sub",
        "badgeGifter": "badge-gifter",
    }
    IMAGE_EXTS = {".png", ".webp", ".svg"}

    def _scan_slot_variants(key: str, current_rel: Any) -> List[Dict[str, str]]:
        stem = ASSET_SLOT_STEMS.get(key)
        variants: List[Dict[str, str]] = []
        seen_paths: Set[str] = set()
        assets_dir = BASE_DIR / "assets"

        def _add_candidate(file_path: Path, display_label: str) -> None:
            if not file_path.is_file() or file_path.suffix.lower() not in IMAGE_EXTS:
                return
            try:
                rel = file_path.resolve().relative_to(BASE_DIR.resolve()).as_posix()
            except ValueError:
                return
            rel_url = "./" + rel
            if rel_url in seen_paths:
                return
            seen_paths.add(rel_url)
            variants.append(
                {
                    "path": rel_url,
                    "name": file_path.name,
                    "label": display_label,
                }
            )

        if stem and assets_dir.is_dir():
            # 1. Primary root asset: assets/<stem>.png
            for ext in (".png", ".webp", ".svg"):
                _add_candidate(assets_dir / f"{stem}{ext}", "Default")

            # 2. Subfolder variants: assets/<stem>/*.png
            slot_dir = assets_dir / stem
            if slot_dir.is_dir():
                for child in sorted(slot_dir.iterdir(), key=lambda p: p.name.lower()):
                    if child.is_file() and child.suffix.lower() in IMAGE_EXTS:
                        nice = child.stem.replace("-", " ").replace("_", " ").strip().title()
                        _add_candidate(child, nice or child.name)

            # 3. Root suffixed variants: assets/<stem>-*.png
            for child in sorted(assets_dir.iterdir(), key=lambda p: p.name.lower()):
                if (
                    child.is_file()
                    and child.suffix.lower() in IMAGE_EXTS
                    and child.stem.lower().startswith(f"{stem}-")
                ):
                    suffix = child.stem[len(stem) + 1 :].replace("-", " ").replace("_", " ").strip().title()
                    _add_candidate(child, suffix or child.name)

        # 4. Also preserve whatever custom path is currently saved in config.json
        if isinstance(current_rel, str) and current_rel.strip():
            cleaned = current_rel.split("?")[0].lstrip("./").lstrip("/")
            target = (BASE_DIR / cleaned).resolve()
            try:
                target.relative_to(BASE_DIR.resolve())
                _add_candidate(target, target.stem.replace("-", " ").replace("_", " ").title())
            except ValueError:
                pass

        return variants

    async def handle_get_assets(_request: web.Request) -> web.Response:
        found: Dict[str, bool] = {}
        variants_map: Dict[str, List[Dict[str, str]]] = {}
        cfg_assets = store.get().get("assets", {})
        if not isinstance(cfg_assets, dict):
            cfg_assets = {}
        for key in ASSET_SLOT_STEMS:
            rel_path = cfg_assets.get(key)
            variants = _scan_slot_variants(key, rel_path)
            variants_map[key] = variants
            found[key] = len(variants) > 0
        return web.json_response({"ok": True, "assets": found, "variants": variants_map})

    async def handle_post_asset_upload(request: web.Request) -> web.Response:
        slot = ""
        filename = ""
        file_bytes = b""
        max_bytes = 10 * 1024 * 1024

        try:
            reader = await request.multipart()
            while True:
                part = await reader.next()
                if part is None:
                    break
                if part.name == "slot":
                    slot = (await part.text()).strip()
                elif part.name == "file":
                    filename = part.filename or ""
                    chunks: List[bytes] = []
                    total = 0
                    while True:
                        chunk = await part.read_chunk(65536)
                        if not chunk:
                            break
                        total += len(chunk)
                        if total > max_bytes:
                            return web.json_response(
                                {"ok": False, "error": "File too large (max 10 MB)."},
                                status=400,
                            )
                        chunks.append(chunk)
                    file_bytes = b"".join(chunks)
        except Exception as exc:
            return web.json_response({"ok": False, "error": f"Upload failed: {exc}"}, status=400)

        if slot not in ASSET_SLOT_STEMS:
            return web.json_response({"ok": False, "error": "Invalid asset slot."}, status=400)
        if not file_bytes or not filename:
            return web.json_response({"ok": False, "error": "No image file provided."}, status=400)

        raw_path = Path(filename)
        ext = raw_path.suffix.lower()
        if ext not in IMAGE_EXTS:
            return web.json_response(
                {"ok": False, "error": "Only .png, .webp, or .svg files are supported."},
                status=400,
            )

        safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", raw_path.stem).strip("-_").lower() or "custom"
        stem = ASSET_SLOT_STEMS[slot]
        slot_dir = (BASE_DIR / "assets" / stem).resolve()
        slot_dir.mkdir(parents=True, exist_ok=True)

        dest = (slot_dir / f"{safe_stem}{ext}").resolve()
        try:
            dest.relative_to(slot_dir)
        except ValueError:
            return web.json_response({"ok": False, "error": "Invalid filename."}, status=400)

        # Avoid overwriting an existing variant with the same name by appending -2, -3...
        if dest.exists():
            idx = 2
            while (slot_dir / f"{safe_stem}-{idx}{ext}").exists():
                idx += 1
            dest = (slot_dir / f"{safe_stem}-{idx}{ext}").resolve()

        dest.write_bytes(file_bytes)
        rel_url = "./" + dest.relative_to(BASE_DIR.resolve()).as_posix()

        updated = await store.update({"assets": {slot: rel_url}, "enabledAssets": {slot: True}})
        ver = int(time.time() * 1000)
        await hub.broadcast({"type": "reload_art", "version": ver})
        await _broadcast_config_updated(updated, _source_client_id(request))

        cfg_assets = updated.get("assets", {}) if isinstance(updated.get("assets"), dict) else {}
        variants = _scan_slot_variants(slot, cfg_assets.get(slot))
        return web.json_response({"ok": True, "slot": slot, "path": rel_url, "variants": variants})

    async def handle_post_reload_art(_request: web.Request) -> web.Response:
        ver = int(time.time() * 1000)
        await hub.broadcast({"type": "reload_art", "version": ver})
        return web.json_response({"ok": True, "version": ver})

    async def handle_post_clear_chat(_request: web.Request) -> web.Response:
        now_ms = int(time.time() * 1000)
        hub.clear_replay_buffer()
        await hub.broadcast({"type": "clear_chat", "timestamp": now_ms})
        return web.json_response({"ok": True, "timestamp": now_ms})

    async def handle_post_mock(request: web.Request) -> web.Response:
        action = "toggle"
        try:
            body = await request.json()
            if isinstance(body, dict) and isinstance(body.get("action"), str):
                action = body["action"].lower().strip()
        except Exception:
            pass

        running = await stream_ctrl.toggle_mock(action)
        return web.json_response({"ok": True, "mockMode": True, "running": running})

    async def handle_post_stream(request: web.Request) -> web.Response:
        body: Dict[str, Any] = {}
        try:
            parsed = await request.json()
            if isinstance(parsed, dict):
                body = parsed
        except Exception:
            pass

        action = str(body.get("action") or "").lower().strip()
        if action == "stop":
            await stream_ctrl.stop_stream()
            return web.json_response({"ok": True, "status": "idle"})

        if action == "connect":
            raw_handle = body.get("username")
            target = clean_tiktok_username(
                raw_handle if isinstance(raw_handle, str) else store.get().get("tiktokUsername", "")
            )
            if not target:
                return web.json_response(
                    {"ok": False, "error": "Enter a TikTok @username first"},
                    status=400,
                )
            updated = await store.update({"tiktokUsername": target})
            await hub.broadcast({"type": "config_updated", "config": updated})
            await stream_ctrl.connect_live(target)
            return web.json_response({"ok": True, "status": "connecting", "username": target})

        return web.json_response({"ok": False, "error": "Unsupported action"}, status=400)

    async def handle_get_presets(_request: web.Request) -> web.Response:
        return web.json_response({"ok": True, **preset_store.get()})

    async def handle_post_presets(request: web.Request) -> web.Response:
        try:
            body = await request.json()
        except Exception:
            return web.json_response({"ok": False, "error": "Invalid JSON body"}, status=400)
        if not isinstance(body, dict):
            return web.json_response({"ok": False, "error": "Expected JSON object"}, status=400)

        action = str(body.get("action") or "").lower().strip()
        preset_id = str(body.get("id") or "").strip() or None
        name = str(body.get("name") or "").strip()
        cfg_in = body.get("config") if isinstance(body.get("config"), dict) else store.get()
        source_id = _source_client_id(request, body)

        if action == "create":
            valid, err = validate_config_payload(cfg_in)
            if not valid:
                return web.json_response({"ok": False, "error": err}, status=400)
            prev_username = store.get().get("tiktokUsername", "")
            state = await preset_store.create(name, cfg_in)
            updated = await store.update(cfg_in)
            await _broadcast_config_updated(updated, source_id)
            if updated.get("tiktokUsername", "") != prev_username:
                stream_ctrl.update_username_if_live(updated.get("tiktokUsername", ""))
            return web.json_response({"ok": True, **state, "config": updated})

        if action == "save":
            valid, err = validate_config_payload(cfg_in)
            if not valid:
                return web.json_response({"ok": False, "error": err}, status=400)
            prev_username = store.get().get("tiktokUsername", "")
            state = await preset_store.save_preset(preset_id, cfg_in)
            updated = await store.update(cfg_in)
            await _broadcast_config_updated(updated, source_id)
            if updated.get("tiktokUsername", "") != prev_username:
                stream_ctrl.update_username_if_live(updated.get("tiktokUsername", ""))
            return web.json_response({"ok": True, **state, "config": updated})

        if action == "select":
            if not preset_id:
                return web.json_response({"ok": False, "error": "Missing preset id"}, status=400)
            chosen_cfg = await preset_store.select(preset_id)
            if chosen_cfg is None:
                return web.json_response({"ok": False, "error": "Preset not found"}, status=404)
            updated = await store.update(chosen_cfg)
            await _broadcast_config_updated(updated, source_id)
            return web.json_response({"ok": True, **preset_store.get(), "config": updated})

        if action == "rename":
            if not preset_id or not name:
                return web.json_response({"ok": False, "error": "Missing preset id or name"}, status=400)
            ok = await preset_store.rename(preset_id, name)
            if not ok:
                return web.json_response({"ok": False, "error": "Preset not found"}, status=404)
            return web.json_response({"ok": True, **preset_store.get()})

        if action == "delete":
            if not preset_id:
                return web.json_response({"ok": False, "error": "Missing preset id"}, status=400)
            fallback_cfg = await preset_store.delete(preset_id)
            if fallback_cfg is None:
                return web.json_response({"ok": False, "error": "Cannot delete the last preset"}, status=400)
            updated = await store.update(fallback_cfg)
            await _broadcast_config_updated(updated, source_id)
            return web.json_response({"ok": True, **preset_store.get(), "config": updated})

        return web.json_response({"ok": False, "error": "Unsupported preset action"}, status=400)

    async def handle_get_overlay(_request: web.Request) -> web.Response:
        return web.json_response(
            {
                "ok": True,
                "running": overlay_mgr.is_visible,
                "processRunning": overlay_mgr.is_running,
                "overlay": store.get().get("overlay", {}),
            }
        )

    async def handle_post_overlay(request: web.Request) -> web.Response:
        body: Dict[str, Any] = {}
        try:
            parsed = await request.json()
            if isinstance(parsed, dict):
                body = parsed
        except Exception:
            pass

        action = str(body.get("action") or "update").lower().strip()

        if action in ("start", "show"):
            ok = await overlay_mgr.set_visible(True)
            return web.json_response(
                {
                    "ok": ok,
                    "running": overlay_mgr.is_visible,
                    "processRunning": overlay_mgr.is_running,
                    "overlay": store.get().get("overlay", {}),
                },
                status=200 if ok else 500,
            )

        if action in ("stop", "hide"):
            # Hide the floating overlay only — never kill overlay.py (which hosts Settings & Tray)
            await overlay_mgr.set_visible(False)
            return web.json_response(
                {
                    "ok": True,
                    "running": overlay_mgr.is_visible,
                    "processRunning": overlay_mgr.is_running,
                    "overlay": store.get().get("overlay", {}),
                }
            )

        if action == "toggle":
            await overlay_mgr.set_visible(not overlay_mgr.is_visible)
            return web.json_response(
                {
                    "ok": True,
                    "running": overlay_mgr.is_visible,
                    "processRunning": overlay_mgr.is_running,
                    "overlay": store.get().get("overlay", {}),
                }
            )

        if action == "sync_visibility":
            await overlay_mgr.sync_visible(bool(body.get("visible", True)))
            return web.json_response(
                {
                    "ok": True,
                    "running": overlay_mgr.is_visible,
                    "processRunning": overlay_mgr.is_running,
                    "overlay": store.get().get("overlay", {}),
                }
            )

        if action == "reset":
            await hub.broadcast({"type": "overlay_control", "action": "reset"})
            return web.json_response(
                {
                    "ok": True,
                    "running": overlay_mgr.is_visible,
                    "processRunning": overlay_mgr.is_running,
                    "overlay": store.get().get("overlay", {}),
                }
            )

        # Update overlay settings (locked, excludeFromCapture, etc.) and push live
        ov_patch: Dict[str, Any] = {}
        for key in ("locked", "excludeFromCapture", "width", "height", "x", "y"):
            if key in body:
                ov_patch[key] = body[key]
        if ov_patch:
            updated = await store.update({"overlay": ov_patch})
            ov_state = updated.get("overlay", {})
            await hub.broadcast({"type": "overlay_control", "overlay": ov_state})
            await hub.broadcast({"type": "config_updated", "config": updated})
        return web.json_response(
            {
                "ok": True,
                "running": overlay_mgr.is_visible,
                "processRunning": overlay_mgr.is_running,
                "overlay": store.get().get("overlay", {}),
            }
        )

    async def handle_get_capture_window(_request: web.Request) -> web.Response:
        return web.json_response(
            {
                "ok": True,
                "running": capture_mgr.is_running,
                "captureWindow": store.get().get("captureWindow", {"chroma": "green"}),
            }
        )

    async def handle_post_capture_window(request: web.Request) -> web.Response:
        body: Dict[str, Any] = {}
        try:
            parsed = await request.json()
            if isinstance(parsed, dict):
                body = parsed
        except Exception:
            pass

        action = str(body.get("action") or "update").lower().strip()

        if action == "start":
            ok = await capture_mgr.start()
            return web.json_response(
                {
                    "ok": ok,
                    "running": capture_mgr.is_running,
                    "captureWindow": store.get().get("captureWindow", {"chroma": "green"}),
                },
                status=200 if ok else 500,
            )

        if action == "stop":
            await capture_mgr.stop()
            return web.json_response(
                {
                    "ok": True,
                    "running": capture_mgr.is_running,
                    "captureWindow": store.get().get("captureWindow", {"chroma": "green"}),
                }
            )

        if action == "toggle":
            if capture_mgr.is_running:
                await capture_mgr.stop()
            else:
                await capture_mgr.start()
            return web.json_response(
                {
                    "ok": True,
                    "running": capture_mgr.is_running,
                    "captureWindow": store.get().get("captureWindow", {"chroma": "green"}),
                }
            )

        chroma = body.get("chroma")
        custom_color = body.get("customColor")
        cw_patch: Dict[str, Any] = {}
        if chroma in ("green", "magenta", "blue", "violet", "crimson", "custom"):
            cw_patch["chroma"] = chroma
        if isinstance(custom_color, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", custom_color.strip()):
            cw_patch["customColor"] = custom_color.strip().upper()
        if cw_patch:
            source_id = _source_client_id(request, body)
            updated = await store.update({"captureWindow": cw_patch})
            cw_state = updated.get("captureWindow", {"chroma": "green", "customColor": "#00FF00"})
            await hub.broadcast({"type": "capture_window_control", "captureWindow": cw_state})
            await _broadcast_config_updated(updated, source_id)

        return web.json_response(
            {
                "ok": True,
                "running": capture_mgr.is_running,
                "captureWindow": store.get().get("captureWindow", {"chroma": "green"}),
            }
        )

    async def handle_get_tunnel(_request: web.Request) -> web.Response:
        return web.json_response(tunnel_mgr.snapshot())

    async def handle_post_tunnel(request: web.Request) -> web.Response:
        body: Dict[str, Any] = {}
        try:
            parsed = await request.json()
            if isinstance(parsed, dict):
                body = parsed
        except Exception:
            pass
        action = str(body.get("action") or "toggle").lower().strip()
        if action == "start":
            snap = await tunnel_mgr.start()
            return web.json_response(snap)
        if action == "stop":
            snap = await tunnel_mgr.stop()
            return web.json_response(snap)
        if tunnel_mgr.is_running:
            snap = await tunnel_mgr.stop()
        else:
            snap = await tunnel_mgr.start()
        return web.json_response(snap)

    async def handle_post_show_settings(_request: web.Request) -> web.Response:
        if overlay_mgr.is_running:
            await hub.broadcast({"type": "overlay_control", "action": "show_settings"})
            return web.json_response({"ok": True, "action": "focused"})
        ok = await overlay_mgr.start(with_settings=True)
        return web.json_response({"ok": ok, "action": "started"}, status=200 if ok else 500)

    async def handle_post_shutdown(_request: web.Request) -> web.Response:
        logger.info("Shutdown requested via /api/shutdown.")
        if stop_event is not None:
            loop = asyncio.get_running_loop()
            loop.call_later(0.15, stop_event.set)
        return web.json_response({"ok": True, "shuttingDown": True})

    async def handle_index(_request: web.Request) -> web.FileResponse:
        return web.FileResponse(BASE_DIR / "index.html")

    async def handle_static_file(request: web.Request) -> web.StreamResponse:
        rel_path = request.match_info.get("filename", "")
        target = (BASE_DIR / rel_path).resolve()
        try:
            target.relative_to(BASE_DIR)
        except ValueError:
            raise web.HTTPForbidden()

        # Never expose backend Python scripts or binaries over HTTP
        if target.suffix.lower() in (".py", ".pyc", ".tmp", ".exe"):
            raise web.HTTPForbidden()
        if not target.is_file():
            raise web.HTTPNotFound()
        return web.FileResponse(target)

    app.router.add_get("/", handle_index)
    app.router.add_get("/ws", hub.handle_aiohttp_ws)
    app.router.add_get("/api/config", handle_get_config)
    app.router.add_post("/api/config", handle_post_config)
    app.router.add_post("/api/config/restore", handle_post_config_restore)
    app.router.add_get("/api/fonts", handle_get_fonts)
    app.router.add_get("/api/assets", handle_get_assets)
    app.router.add_post("/api/assets/upload", handle_post_asset_upload)
    app.router.add_post("/api/reload-art", handle_post_reload_art)
    app.router.add_post("/api/clear-chat", handle_post_clear_chat)
    app.router.add_get("/api/presets", handle_get_presets)
    app.router.add_post("/api/presets", handle_post_presets)
    app.router.add_post("/api/mock", handle_post_mock)
    app.router.add_post("/api/stream", handle_post_stream)
    app.router.add_get("/api/overlay", handle_get_overlay)
    app.router.add_post("/api/overlay", handle_post_overlay)
    app.router.add_get("/api/capture-window", handle_get_capture_window)
    app.router.add_post("/api/capture-window", handle_post_capture_window)
    app.router.add_get("/api/tunnel", handle_get_tunnel)
    app.router.add_post("/api/tunnel", handle_post_tunnel)
    app.router.add_post("/api/app/show-settings", handle_post_show_settings)
    app.router.add_post("/api/shutdown", handle_post_shutdown)
    app.router.add_get("/{filename:.+}", handle_static_file)
    return app


def _is_port_in_use_error(exc: OSError) -> bool:
    return exc.errno in (errno.EADDRINUSE, 10048, 48, 98)


async def serve_all(args: argparse.Namespace) -> None:
    store = ConfigStore(CONFIG_PATH)
    preset_store = PresetStore(PRESETS_PATH, store.get())
    hub = WebSocketHub(store)

    saved_username = store.get().get("tiktokUsername", "")
    cli_username = clean_tiktok_username(args.username)
    effective_username = cli_username or saved_username

    if cli_username and cli_username != saved_username and not args.mock:
        await store.update({"tiktokUsername": cli_username})

    stream_ctrl = StreamController(
        store=store,
        hub=hub,
        mock_interval=args.mock_interval,
    )

    display_host = "localhost" if args.host in ("127.0.0.1", "0.0.0.0") else args.host
    overlay_mgr = OverlayManager(
        store=store,
        hub=hub,
        http_base=f"http://{display_host}:{args.http_port}",
        ws_url=f"ws://{display_host}:{args.ws_port}",
    )
    capture_mgr = CaptureWindowManager(
        store=store,
        hub=hub,
        http_base=f"http://{display_host}:{args.http_port}",
        ws_url=f"ws://{display_host}:{args.ws_port}",
    )
    tunnel_mgr = CloudflareTunnelManager(
        hub=hub,
        http_base=f"http://127.0.0.1:{args.http_port}",
    )

    stop_forever = asyncio.Event()
    http_app = create_http_app(
        store, preset_store, hub, stream_ctrl, overlay_mgr, capture_mgr, tunnel_mgr, stop_event=stop_forever
    )
    runner = web.AppRunner(http_app, access_log=None)
    await runner.setup()
    site = web.TCPSite(runner, args.host, args.http_port)
    try:
        await site.start()
    except OSError as exc:
        await runner.cleanup()
        if _is_port_in_use_error(exc):
            print(
                f"\n[ERROR] Port {args.http_port} is already in use — is the widget already running?\n"
                f"Close the existing instance or pass --http-port <port>.\n",
                file=sys.stderr,
            )
            raise SystemExit(1) from None
        raise

    try:
        ws_server = await websockets.serve(hub.handler, args.host, args.ws_port)
    except OSError as exc:
        await runner.cleanup()
        if _is_port_in_use_error(exc):
            print(
                f"\n[ERROR] Port {args.ws_port} is already in use — is the widget already running?\n"
                f"Close the existing instance or pass --ws-port <port>.\n",
                file=sys.stderr,
            )
            raise SystemExit(1) from None
        raise

    mode_label = "OFFLINE MOCK STREAM" if args.mock else (f"LIVE (@{effective_username})" if effective_username else "STANDBY (no @username set)")
    print("\n" + "=" * 64)
    print("  TikTok Live Chat Overlay — Unified Server Running")
    print("=" * 64)
    print(f"  Stream Mode   : {mode_label}")
    print(f"  Preview HUD   : http://{display_host}:{args.http_port}/index.html?mode=debug")
    print(f"  Live Source   : http://{display_host}:{args.http_port}/?mode=live")
    print(f"  Art Checklist : http://{display_host}:{args.http_port}/docs/artist-spec.html")
    print(f"  Config API    : http://{display_host}:{args.http_port}/api/config")
    print(f"  WebSocket Hub : ws://{display_host}:{args.ws_port}")
    if args.overlay:
        print("  Desktop HUD   : ON (Ctrl+Shift+L lock/move | Ctrl+Shift+H show/hide)")
    print("  Press Ctrl+C to stop.")
    print("=" * 64 + "\n")

    if args.open_browser:
        try:
            webbrowser.open(f"http://{display_host}:{args.http_port}/index.html?mode=debug")
        except Exception as exc:
            logger.warning("Could not auto-open browser (%s).", exc)

    if args.capture_window:
        await capture_mgr.start()

    if args.overlay or args.settings_window:
        await overlay_mgr.start(
            unlocked=True if args.overlay_unlocked else None,
            allow_capture=True if args.overlay_allow_capture else None,
            with_settings=bool(args.settings_window),
        )

    if args.mock:
        await stream_ctrl.start_mock()
    elif effective_username:
        await stream_ctrl.connect_live(effective_username)
    else:
        await hub.set_status(make_system_status("idle", "Set a TikTok @username and click Connect"))

    try:
        await stop_forever.wait()
    except asyncio.CancelledError:
        pass
    finally:
        logger.info("Shutting down servers...")
        await tunnel_mgr.stop()
        await capture_mgr.stop()
        await overlay_mgr.stop()
        await stream_ctrl.stop_stream()
        ws_server.close()
        await ws_server.wait_closed()
        await runner.cleanup()
        logger.info("Clean shutdown complete.")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Unified launcher for the self-hosted TikTok Live chat overlay widget."
    )
    parser.add_argument(
        "-u",
        "--username",
        default="",
        help="TikTok @username to connect to (overrides config.json).",
    )
    parser.add_argument(
        "--mock",
        action="store_true",
        help="Run in offline test mode (emits simulated events every 2 seconds).",
    )
    parser.add_argument(
        "--mock-interval",
        type=float,
        default=2.0,
        help="Seconds between simulated events in --mock mode (default: 2.0).",
    )
    parser.add_argument(
        "--host",
        default="127.0.0.1",
        help="Bind host (default: 127.0.0.1).",
    )
    parser.add_argument(
        "--http-port",
        type=int,
        default=8000,
        help="HTTP & Config API port (default: 8000).",
    )
    parser.add_argument(
        "--ws-port",
        type=int,
        default=8765,
        help="WebSocket broadcast hub port (default: 8765).",
    )
    parser.add_argument(
        "--open-browser",
        action="store_true",
        help="Open the debug HUD in the default browser once servers are bound.",
    )
    parser.add_argument(
        "--overlay",
        action="store_true",
        help="Also launch the transparent, click-through Always-on-Top desktop overlay window.",
    )
    parser.add_argument(
        "--overlay-unlocked",
        action="store_true",
        help="Start the desktop overlay unlocked (Move & Resize mode).",
    )
    parser.add_argument(
        "--overlay-allow-capture",
        action="store_true",
        help="Allow OBS / Game Capture to record the desktop overlay window.",
    )
    parser.add_argument(
        "--settings-window",
        action="store_true",
        help="Open the native desktop Settings window inside overlay.py (closes to system tray).",
    )
    parser.add_argument(
        "--capture-window",
        action="store_true",
        help="Auto-launch the high-resolution Stream Capture Window (Chroma Key) on startup.",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable verbose debug logging.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        datefmt="%H:%M:%S",
    )
    try:
        asyncio.run(serve_all(args))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
