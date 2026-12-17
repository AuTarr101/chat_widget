"""
TikTok Live Event Listener, 4-Tier Viewer Resolver, Gift Icon Extractor & Mock Stream.

Connects to a TikTok Live room via @username (TikTokLive), resolves each viewer into
one of four priority tiers (`mod` > `vip` > `follower` > `default`), extracts official
TikTok gift icon URLs (`fetch_gift_info=True`) and `diamondCount`, deduplicates
streakable gifts, and broadcasts normalized JSON over the local WebSocket hub.
"""

from __future__ import annotations

import asyncio
import itertools
import logging
import random
import re
import time
from typing import Any, Awaitable, Callable, Dict, List, Optional, Set
from urllib.parse import quote

logger = logging.getLogger("tiktok_listener")

try:
    from TikTokLive import TikTokLiveClient
    from TikTokLive.events import (
        CommentEvent,
        ConnectEvent,
        DisconnectEvent,
        FollowEvent,
        GiftEvent,
        JoinEvent,
        LikeEvent,
        LiveEndEvent,
        ShareEvent,
    )
    from TikTokLive.client import errors as tiktok_errors

    UserOfflineError = getattr(
        tiktok_errors,
        "UserOfflineError",
        getattr(tiktok_errors, "UserOfflineException", Exception),
    )
    UserNotFoundError = getattr(tiktok_errors, "UserNotFoundError", Exception)
    TikTokLiveError = getattr(tiktok_errors, "TikTokLiveError", Exception)
    TIKTOK_LIB_AVAILABLE = True
except ImportError:  # pragma: no cover
    TikTokLiveClient = None  # type: ignore[assignment]
    CommentEvent = GiftEvent = FollowEvent = ShareEvent = JoinEvent = LikeEvent = None  # type: ignore[assignment]
    ConnectEvent = DisconnectEvent = LiveEndEvent = None  # type: ignore[assignment]
    UserOfflineError = UserNotFoundError = TikTokLiveError = Exception  # type: ignore[assignment]
    TIKTOK_LIB_AVAILABLE = False

BroadcastFn = Callable[[Dict[str, Any]], Awaitable[None]]
StatusFn = Callable[[Dict[str, Any]], Awaitable[None]]
ConfigGetter = Callable[[], Dict[str, Any]]

_event_seq = itertools.count(1)


def _now_ms() -> int:
    return int(time.time() * 1000)


def _next_id(prefix: str, native_id: Optional[Any] = None) -> str:
    if native_id is not None:
        text = str(native_id).strip()
        if text and text != "0":
            return f"{prefix}_{text}"
    return f"{prefix}_{_now_ms()}_{next(_event_seq)}"


def _safe_getattr(obj: Any, attr: str, default: Any = None) -> Any:
    if obj is None:
        return default
    try:
        val = getattr(obj, attr, default)
        return default if val is None else val
    except Exception:
        return default


def clean_tiktok_username(raw: Optional[str]) -> str:
    """Normalize '@handle' or 'https://www.tiktok.com/@handle/live' -> 'handle'."""
    text = (raw or "").strip()
    if not text:
        return ""
    if "tiktok.com/" in text:
        idx = text.find("@")
        if idx != -1:
            text = text[idx + 1 :].split("/")[0].split("?")[0]
    return text.lstrip("@").strip()


def make_system_status(
    status: str,
    message: str,
    username: str = "",
    room_id: Optional[int] = None,
    retry_in_sec: Optional[int] = None,
    mock_mode: bool = False,
    mock_running: bool = False,
) -> Dict[str, Any]:
    """Create a standardized system_status envelope for the frontend HUD pill."""
    ts = _now_ms()
    return {
        "type": "system_status",
        "id": _next_id("status"),
        "timestamp": ts,
        "user": None,
        "data": {
            "status": status,
            "username": username,
            "roomId": room_id,
            "retryInSec": retry_in_sec,
            "message": message,
            "mockMode": mock_mode,
            "mockRunning": mock_running,
        },
    }


def _collect_badge_tokens(user: Any) -> List[str]:
    """Flatten string and protobuf badge entries from `badge_list` / `badges` into lowercase tokens."""
    tokens: List[str] = []
    for attr in ("badge_list", "badges"):
        raw_list = _safe_getattr(user, attr, None)
        if not raw_list:
            continue
        try:
            items = list(raw_list)
        except TypeError:
            continue
        for item in items:
            if isinstance(item, str):
                tokens.append(item.lower())
                continue
            # Inspect common TikTokLive proto badge fields safely
            for sub_attr in ("scene_type", "badge_scene", "name", "type", "key", "str"):
                v = _safe_getattr(item, sub_attr, None)
                if v is not None:
                    tokens.append(str(v).lower())
            text_badge = _safe_getattr(item, "text", None)
            if text_badge is not None:
                for t_attr in ("default_pattern", "key", "display_text"):
                    v = _safe_getattr(text_badge, t_attr, None)
                    if v:
                        tokens.append(str(v).lower())
            combine = _safe_getattr(item, "combine", None)
            if combine is not None:
                c_str = _safe_getattr(combine, "str", None)
                if c_str:
                    tokens.append(str(c_str).lower())
            log_extra = _safe_getattr(item, "log_extra", None)
            if log_extra is not None:
                card_id = _safe_getattr(log_extra, "data_card_id", None)
                if card_id:
                    tokens.append(str(card_id).lower())
    return tokens


def _badge_matches(tokens: List[str], keywords: tuple[str, ...]) -> bool:
    for tok in tokens:
        for kw in keywords:
            if kw in tok:
                return True
    return False


def resolve_viewer_tier(
    user: Any,
    *,
    event: Optional[Any] = None,
    known_followers: Optional[Set[str]] = None,
    top_session_gifters: Optional[Set[str]] = None,
) -> str:
    """
    Resolve a TikTok viewer into one of 4 tiers with strict priority:
      1. 'mod'      — Channel Moderators
      2. 'vip'      — LIVE Subscribers & Top 3 Session Gifters
      3. 'follower' — Followers, mutuals, and Fan Club / Team Members
      4. 'default'  — Non-followers
    """
    if user is None:
        return "default"

    user_identity = _safe_getattr(event, "user_identity", None) if event is not None else None
    user_attr = _safe_getattr(user, "user_attr", None)
    subscribe_info = _safe_getattr(user, "subscribe_info", None)
    follow_info = _safe_getattr(user, "follow_info", None)
    fans_club = _safe_getattr(user, "fans_club", None)
    fans_club_info = _safe_getattr(user, "fans_club_info", None)
    badge_tokens = _collect_badge_tokens(user)

    user_id = str(_safe_getattr(user, "id_str", "") or _safe_getattr(user, "id", "") or "0")

    # 1. MODERATOR (highest priority)
    is_mod = bool(
        _safe_getattr(user, "is_moderator", False)
        or _safe_getattr(user_identity, "is_moderator_of_anchor", False)
        or _safe_getattr(user_attr, "is_admin", False)
        or _badge_matches(badge_tokens, ("admin", "moderator", "mod"))
    )
    if is_mod:
        return "mod"

    # 2. VIP (LIVE Subscribers & Top 3 Session Gifters)
    top_vip_no = int(_safe_getattr(user, "top_vip_no", 0) or 0)
    is_sub = bool(
        _safe_getattr(user, "is_subscribe", False)
        or _safe_getattr(subscribe_info, "is_subscribing", False)
        or (_safe_getattr(event, "user_is_super_fan", False) if event is not None else False)
        or _safe_getattr(user_identity, "is_subscriber_of_anchor", False)
        or _badge_matches(badge_tokens, ("sub", "super_fan", "superfan"))
    )
    is_top_gifter = bool(
        _safe_getattr(user, "is_top_gifter", False)
        or (1 <= top_vip_no <= 3)
        or (top_session_gifters is not None and user_id != "0" and user_id in top_session_gifters)
        or _badge_matches(badge_tokens, ("rank_list", "top_gifter", "topgifter", "gifter_top"))
    )
    if is_sub or is_top_gifter:
        return "vip"

    # 3. FOLLOWER (Followers, Mutuals, Fan Club / Team Members)
    follow_status = int(
        _safe_getattr(follow_info, "follow_status", 0)
        or _safe_getattr(user, "follow_status", 0)
        or 0
    )
    member_level = _safe_getattr(user, "member_level", None)
    fans_data = _safe_getattr(fans_club, "data", None)
    fans_level = int(
        _safe_getattr(fans_data, "level", 0)
        or _safe_getattr(fans_club_info, "fans_level", 0)
        or 0
    )
    is_fan_member = bool(
        (member_level is not None and int(member_level) >= 0)
        or fans_level > 0
        or _badge_matches(badge_tokens, ("fans", "fan_club", "fanclub", "team", "member", "follower"))
    )
    is_follower = bool(
        follow_status in (1, 2)
        or _safe_getattr(user, "is_follower", False)
        or _safe_getattr(user_identity, "is_follower_of_anchor", False)
        or _safe_getattr(user_identity, "is_mutual_following_with_anchor", False)
        or _safe_getattr(user_identity, "is_anchor", False)
        or is_fan_member
        or (known_followers is not None and user_id != "0" and user_id in known_followers)
    )
    if is_follower:
        return "follower"

    # 4. DEFAULT (Non-followers)
    return "default"


def resolve_viewer_sticker(
    user: Any,
    tier: str,
    hearts_unlocked_users: Optional[Set[str]] = None,
) -> Optional[str]:
    """
    Resolve corner charm sticker for a viewer:
      1. 'vip'    -> tier in ('mod', 'vip')
      2. 'hearts' -> viewer unlocked the session likesMilestone via LikeEvent
      3. None     -> no corner sticker
    """
    if tier in ("mod", "vip"):
        return "vip"
    if hearts_unlocked_users:
        uid = str(
            _safe_getattr(user, "id_str", "")
            or _safe_getattr(user, "id", "")
            or ""
        ).strip()
        if uid and uid != "0" and uid in hearts_unlocked_users:
            return "hearts"
    return None


def extract_user_payload(
    event: Any,
    *,
    known_followers: Optional[Set[str]] = None,
    top_session_gifters: Optional[Set[str]] = None,
    hearts_unlocked_users: Optional[Set[str]] = None,
) -> Dict[str, Any]:
    """Extract normalized user payload including 4-tier priority resolution."""
    user = _safe_getattr(event, "user", None)
    user_identity = _safe_getattr(event, "user_identity", None)
    user_attr = _safe_getattr(user, "user_attr", None)
    subscribe_info = _safe_getattr(user, "subscribe_info", None)
    follow_info = _safe_getattr(user, "follow_info", None)
    badge_tokens = _collect_badge_tokens(user)

    user_id = str(
        _safe_getattr(user, "id_str", "")
        or _safe_getattr(user, "id", "")
        or "0"
    )
    unique_id = str(
        _safe_getattr(user, "unique_id", "")
        or _safe_getattr(user, "display_id", "")
        or _safe_getattr(user, "username", "")
        or ""
    ).strip()
    nickname = str(
        _safe_getattr(user, "nickname", "")
        or _safe_getattr(user, "nick_name", "")
        or unique_id
        or "Viewer"
    ).strip()

    tier = resolve_viewer_tier(
        user,
        event=event,
        known_followers=known_followers,
        top_session_gifters=top_session_gifters,
    )

    is_mod = bool(
        tier == "mod"
        or _safe_getattr(user, "is_moderator", False)
        or _safe_getattr(user_identity, "is_moderator_of_anchor", False)
        or _safe_getattr(user_attr, "is_admin", False)
    )
    is_sub = bool(
        _safe_getattr(user, "is_subscribe", False)
        or _safe_getattr(subscribe_info, "is_subscribing", False)
        or _safe_getattr(event, "user_is_super_fan", False)
        or _safe_getattr(user_identity, "is_subscriber_of_anchor", False)
        or _badge_matches(badge_tokens, ("sub", "super_fan", "superfan"))
    )
    top_vip_no = int(_safe_getattr(user, "top_vip_no", 0) or 0)
    is_top_gifter = bool(
        _safe_getattr(user, "is_top_gifter", False)
        or (1 <= top_vip_no <= 3)
        or (top_session_gifters is not None and user_id != "0" and user_id in top_session_gifters)
        or _badge_matches(badge_tokens, ("rank_list", "top_gifter", "topgifter"))
    )
    follow_status = int(
        _safe_getattr(follow_info, "follow_status", 0)
        or _safe_getattr(user, "follow_status", 0)
        or 0
    )
    is_follower = bool(
        tier in ("follower", "vip", "mod")
        or follow_status in (1, 2)
        or _safe_getattr(user, "is_follower", False)
    )

    badges: List[str] = []
    if is_mod:
        badges.append("mod")
    if is_top_gifter:
        badges.append("gifter")
    if is_sub:
        badges.append("sub")

    sticker = resolve_viewer_sticker(
        user,
        tier,
        hearts_unlocked_users=hearts_unlocked_users,
    )

    return {
        "id": user_id,
        "nickname": nickname,
        "uniqueId": unique_id,
        "tier": tier,
        "sticker": sticker,
        "isFollower": is_follower,
        "isMod": is_mod,
        "isSub": is_sub,
        "isTopGifter": is_top_gifter,
        "badges": badges,
    }


def _extract_url_from_image_model(img_obj: Any) -> Optional[str]:
    """Pull the first valid http(s) URL from a TikTokLive ImageModel or string."""
    if img_obj is None:
        return None
    if isinstance(img_obj, str):
        s = img_obj.strip()
        return s if s.startswith(("http://", "https://")) else None

    for list_attr in ("url_list", "m_urls", "urls"):
        urls = _safe_getattr(img_obj, list_attr, None)
        if urls:
            try:
                for u in urls:
                    if isinstance(u, str) and u.strip().startswith(("http://", "https://")):
                        return u.strip()
            except TypeError:
                pass

    for single_attr in ("url", "open_web_url"):
        val = _safe_getattr(img_obj, single_attr, None)
        if isinstance(val, str) and val.strip().startswith(("http://", "https://")):
            return val.strip()

    return None


def extract_gift_icon_url(gift: Any, gift_catalog: Optional[Dict[Any, Any]] = None, gift_id: Any = None) -> Optional[str]:
    """Extract the official TikTok gift icon URL from GiftEvent.gift or fetched gift catalog."""
    if gift is not None:
        for attr in ("image", "icon", "preview_image", "gift_image"):
            url = _extract_url_from_image_model(_safe_getattr(gift, attr, None))
            if url:
                return url

    # Fallback: check client.gift_info catalog populated by fetch_gift_info=True
    if gift_catalog and gift_id is not None:
        entry = None
        if isinstance(gift_catalog, dict):
            entry = gift_catalog.get(gift_id) or gift_catalog.get(str(gift_id))
        if entry is not None:
            if isinstance(entry, dict):
                for key in ("image", "icon", "preview_image"):
                    sub = entry.get(key)
                    if isinstance(sub, dict):
                        urls = sub.get("url_list") or sub.get("urls") or []
                        for u in urls:
                            if isinstance(u, str) and u.startswith(("http://", "https://")):
                                return u
                    elif isinstance(sub, str) and sub.startswith(("http://", "https://")):
                        return sub
            else:
                for attr in ("image", "icon", "preview_image"):
                    url = _extract_url_from_image_model(_safe_getattr(entry, attr, None))
                    if url:
                        return url

    return None


_ZERO_WIDTH_RE = re.compile(r"[\u200B-\u200D\uFEFF]+")
_WHITESPACE_RE = re.compile(r"\s+")
_LINK_RE = re.compile(
    r"(?:https?://|www\.)\S+|(?<![.\w])[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|net|org|io|gg|xyz|co|me|th)(?:/\S*)?(?![a-z0-9])",
    re.IGNORECASE,
)


def clean_message_text(raw: Any) -> str:
    """Strip zero-width bypass characters and collapse newlines/repeated spaces."""
    if raw is None:
        return ""
    text = _ZERO_WIDTH_RE.sub("", str(raw))
    text = _WHITESPACE_RE.sub(" ", text).strip()
    return text


def is_message_blocked(text: str, tier: str, config: Dict[str, Any]) -> bool:
    """
    Backend-first moderation check (link filter + Thai-safe substring blocklist).
    Exempts channel moderators when moderation.exemptModsFromFilter is True.
    """
    mod_cfg = config.get("moderation")
    if not isinstance(mod_cfg, dict):
        return False

    if bool(mod_cfg.get("exemptModsFromFilter", True)) and tier == "mod":
        return False

    cleaned = clean_message_text(text)
    if not cleaned:
        return True

    if bool(mod_cfg.get("blockLinks", True)):
        try:
            if _LINK_RE.search(cleaned):
                return True
        except Exception:
            pass

    patterns = mod_cfg.get("blockedPatterns")
    if isinstance(patterns, list) and patterns:
        lowered = cleaned.lower()
        for raw_pat in patterns:
            try:
                pat = clean_message_text(raw_pat).lower()
                if pat and pat in lowered:
                    return True
            except Exception:
                continue

    return False


def _toggle_enabled(config: Dict[str, Any], key: str, default: bool = True) -> bool:
    toggles = config.get("eventToggles")
    if not isinstance(toggles, dict):
        return default
    val = toggles.get(key)
    return default if val is None else bool(val)


def normalize_comment_event(
    event: Any,
    config: Dict[str, Any],
    *,
    known_followers: Optional[Set[str]] = None,
    top_session_gifters: Optional[Set[str]] = None,
    hearts_unlocked_users: Optional[Set[str]] = None,
) -> Optional[Dict[str, Any]]:
    text = clean_message_text(_safe_getattr(event, "comment", "") or _safe_getattr(event, "content", ""))
    if not text:
        return None

    user = extract_user_payload(
        event,
        known_followers=known_followers,
        top_session_gifters=top_session_gifters,
        hearts_unlocked_users=hearts_unlocked_users,
    )
    event_type = "chat_vip" if user["tier"] in ("vip", "mod") else "chat"

    if event_type == "chat_vip" and not _toggle_enabled(config, "showChatVip", True):
        return None
    if event_type == "chat" and not _toggle_enabled(config, "showChat", True):
        return None

    if is_message_blocked(text, user["tier"], config):
        logger.debug("Moderation blocked message from @%s", user.get("uniqueId") or user.get("id"))
        return None

    common = _safe_getattr(event, "common", None)
    msg_id = _safe_getattr(common, "msg_id", None)

    return {
        "type": event_type,
        "id": _next_id("msg", msg_id),
        "timestamp": _now_ms(),
        "user": user,
        "data": {
            "text": text,
            "giftName": None,
            "giftCount": 0,
        },
    }


def normalize_gift_event(
    event: Any,
    config: Dict[str, Any],
    *,
    known_followers: Optional[Set[str]] = None,
    top_session_gifters: Optional[Set[str]] = None,
    gift_catalog: Optional[Dict[Any, Any]] = None,
) -> Optional[Dict[str, Any]]:
    """
    Normalize GiftEvent with streak deduplication and official giftIconUrl + diamondCount:
    - Streakable gifts emit ONLY once when event.streaking becomes False.
    - Non-streakable gifts emit immediately.
    """
    if not _toggle_enabled(config, "showGifts", True):
        return None

    gift = _safe_getattr(event, "gift", None)
    is_streakable = bool(_safe_getattr(gift, "streakable", False))
    is_streaking = bool(_safe_getattr(event, "streaking", False))

    if is_streakable and is_streaking:
        return None

    gift_id = _safe_getattr(event, "gift_id", None) or _safe_getattr(gift, "id", None)
    gift_name = str(
        _safe_getattr(gift, "name", "")
        or _safe_getattr(gift, "gift_name", "")
        or "Gift"
    ).strip() or "Gift"

    gift_count = max(
        1,
        int(
            _safe_getattr(event, "repeat_count", 0)
            or _safe_getattr(event, "combo_count", 0)
            or 1
        ),
    )
    diamond_count = max(0, int(_safe_getattr(gift, "diamond_count", 0) or 0))
    gift_icon_url = extract_gift_icon_url(gift, gift_catalog=gift_catalog, gift_id=gift_id)

    common = _safe_getattr(event, "common", None)
    msg_id = _safe_getattr(common, "msg_id", None)

    return {
        "type": "gift",
        "id": _next_id("gift", msg_id),
        "timestamp": _now_ms(),
        "user": extract_user_payload(
            event,
            known_followers=known_followers,
            top_session_gifters=top_session_gifters,
        ),
        "data": {
            "text": None,
            "giftName": gift_name,
            "giftCount": gift_count,
            "diamondCount": diamond_count,
            "giftIconUrl": gift_icon_url,
        },
    }


def should_accept_join(
    event: Any,
    config: Dict[str, Any],
    *,
    known_followers: Optional[Set[str]] = None,
    top_session_gifters: Optional[Set[str]] = None,
) -> bool:
    """Filter JoinEvent according to joinAlertFilter ('all' | 'followers_only' | 'off')."""
    if not _toggle_enabled(config, "showJoins", True):
        return False

    join_filter = str(config.get("joinAlertFilter") or "all").lower().strip()
    if join_filter == "off":
        return False
    if join_filter != "followers_only":
        return True

    user = _safe_getattr(event, "user", None)
    user_identity = _safe_getattr(event, "user_identity", None)
    follow_info = _safe_getattr(user, "follow_info", None)
    follow_status = int(
        _safe_getattr(follow_info, "follow_status", 0)
        or _safe_getattr(user, "follow_status", 0)
        or 0
    )
    if follow_status in (1, 2):
        return True

    tier = resolve_viewer_tier(
        user,
        event=event,
        known_followers=known_followers,
        top_session_gifters=top_session_gifters,
    )
    if tier in ("follower", "vip", "mod"):
        return True

    is_sub = bool(
        _safe_getattr(user, "is_subscribe", False)
        or _safe_getattr(user_identity, "is_subscriber_of_anchor", False)
    )
    is_mod = bool(
        _safe_getattr(user, "is_moderator", False)
        or _safe_getattr(user_identity, "is_moderator_of_anchor", False)
    )
    return is_sub or is_mod


def build_coalesced_join_payload(users: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Collapse a batch of joined viewers into one clean 'join' WebSocket payload."""
    if not users:
        return None
    count = len(users)
    latest = users[-1]
    latest_name = str(latest.get("nickname") or "Viewer").strip() or "Viewer"
    if count == 1:
        text = f"{latest_name} joined"
    else:
        text = f"{latest_name} + {count - 1} others joined"

    return {
        "type": "join",
        "id": _next_id("join_batch"),
        "timestamp": _now_ms(),
        "user": latest,
        "data": {
            "text": text,
            "joinCount": count,
            "giftName": None,
            "giftCount": 0,
        },
    }


def normalize_micro_event(
    event: Any,
    event_type: str,
    toggle_key: str,
    config: Dict[str, Any],
    *,
    known_followers: Optional[Set[str]] = None,
    top_session_gifters: Optional[Set[str]] = None,
) -> Optional[Dict[str, Any]]:
    if not _toggle_enabled(config, toggle_key, True):
        return None

    common = _safe_getattr(event, "common", None)
    msg_id = _safe_getattr(common, "msg_id", None)

    return {
        "type": event_type,
        "id": _next_id(event_type, msg_id),
        "timestamp": _now_ms(),
        "user": extract_user_payload(
            event,
            known_followers=known_followers,
            top_session_gifters=top_session_gifters,
        ),
        "data": {
            "text": None,
            "giftName": None,
            "giftCount": 0,
        },
    }


class TikTokStreamWorker:
    """
    Resilient async TikTok Live bridge with 4-tier tracking, official gift icon
    fetching (fetch_gift_info=True), pre-stream standby & auto-reconnect.
    """

    def __init__(
        self,
        username: str,
        broadcast: BroadcastFn,
        set_status: StatusFn,
        get_config: ConfigGetter,
        retry_interval_sec: float = 10.0,
    ) -> None:
        self._username = clean_tiktok_username(username)
        self._broadcast = broadcast
        self._set_status = set_status
        self._get_config = get_config
        self._retry_interval_sec = retry_interval_sec
        self._stop_event = asyncio.Event()
        self._reload_event = asyncio.Event()
        self._active_client: Optional[Any] = None
        self._known_followers: Set[str] = set()
        self._session_gift_diamonds: Dict[str, int] = {}
        self.hearts_unlocked_users: Set[str] = set()
        self._user_like_counts: Dict[str, int] = {}
        self._join_batch: List[Dict[str, Any]] = []
        self._join_flush_task: Optional[asyncio.Task] = None

    @property
    def username(self) -> str:
        return self._username

    def _top_3_session_gifters(self) -> Set[str]:
        if not self._session_gift_diamonds:
            return set()
        ranked = sorted(
            self._session_gift_diamonds.items(),
            key=lambda kv: kv[1],
            reverse=True,
        )[:3]
        return {uid for uid, total in ranked if total > 0}

    def update_username(self, new_username: str) -> None:
        cleaned = clean_tiktok_username(new_username)
        if cleaned == self._username:
            return
        logger.info("Switching TikTok target from '@%s' to '@%s'", self._username or "(none)", cleaned or "(none)")
        self._username = cleaned
        self._known_followers.clear()
        self._session_gift_diamonds.clear()
        self.hearts_unlocked_users.clear()
        self._user_like_counts.clear()
        self._cancel_join_batch()
        self._reload_event.set()
        if self._active_client is not None:
            asyncio.create_task(self._disconnect_quietly(self._active_client))

    def _cancel_join_batch(self) -> None:
        self._join_batch.clear()
        task = self._join_flush_task
        self._join_flush_task = None
        if task is not None and not task.done():
            task.cancel()

    def _enqueue_join_user(self, user_payload: Dict[str, Any], window_ms: int) -> None:
        self._join_batch.append(user_payload)
        if self._join_flush_task is None or self._join_flush_task.done():
            delay_sec = max(0.25, min(15.0, window_ms / 1000.0))
            self._join_flush_task = asyncio.create_task(self._flush_join_batch_after(delay_sec))

    async def _flush_join_batch_after(self, delay_sec: float) -> None:
        try:
            await asyncio.sleep(delay_sec)
            if self._stop_event.is_set() or not self._join_batch:
                return
            batch = self._join_batch[:]
            self._join_batch.clear()
            payload = build_coalesced_join_payload(batch)
            if payload is not None:
                await self._broadcast(payload)
        except asyncio.CancelledError:
            pass
        finally:
            self._join_flush_task = None

    def stop(self) -> None:
        self._stop_event.set()
        self._reload_event.set()
        self._cancel_join_batch()
        if self._active_client is not None:
            asyncio.create_task(self._disconnect_quietly(self._active_client))

    async def _disconnect_quietly(self, client: Any) -> None:
        try:
            await client.disconnect()
        except Exception:
            pass

    async def _wait_interruptible(self, seconds: float) -> None:
        stop_wait = asyncio.create_task(self._stop_event.wait())
        reload_wait = asyncio.create_task(self._reload_event.wait())
        try:
            await asyncio.wait(
                {stop_wait, reload_wait},
                timeout=max(0.1, seconds),
                return_when=asyncio.FIRST_COMPLETED,
            )
        finally:
            stop_wait.cancel()
            reload_wait.cancel()

    async def run(self) -> None:
        if not TIKTOK_LIB_AVAILABLE:
            msg = "TikTokLive package is not installed. Run: pip install -r requirements.txt"
            logger.error(msg)
            await self._set_status(make_system_status("error", msg, username=self._username))
            await self._stop_event.wait()
            return

        while not self._stop_event.is_set():
            self._reload_event.clear()
            target = self._username

            if not target:
                logger.info("Standby: No TikTok @username configured yet. Set one in the preview HUD or pass --username.")
                await self._set_status(
                    make_system_status("idle", "Set a TikTok @username in settings or via --username")
                )
                await self._wait_interruptible(30.0)
                continue

            await self._set_status(
                make_system_status("connecting", f"Connecting to @{target}...", username=target)
            )

            client = TikTokLiveClient(unique_id=target)
            self._active_client = client
            self._attach_handlers(client, target)

            retry_delay = self._retry_interval_sec + random.uniform(-1.0, 1.5)

            try:
                logger.info("Connecting to TikTok Live @%s (fetch_gift_info=True)...", target)
                await client.connect(fetch_gift_info=True)
                if not self._stop_event.is_set() and not self._reload_event.is_set():
                    logger.info("Stream @%s disconnected. Returning to standby...", target)
            except UserOfflineError:
                retry_sec = max(5, round(retry_delay))
                logger.info("Waiting for @%s to go live... (retrying in %ds)", target, retry_sec)
                await self._set_status(
                    make_system_status(
                        "waiting",
                        f"Waiting for @{target} to go live...",
                        username=target,
                        retry_in_sec=retry_sec,
                    )
                )
            except UserNotFoundError:
                retry_delay = 25.0 + random.uniform(0.0, 5.0)
                retry_sec = round(retry_delay)
                logger.warning(
                    "TikTok user @%s has no LIVE room (account may have never gone live, is private/restricted, or handle differs from URL). Retrying in %ds.",
                    target,
                    retry_sec,
                )
                await self._set_status(
                    make_system_status(
                        "error",
                        f"@{target} not found / no LIVE room",
                        username=target,
                        retry_in_sec=retry_sec,
                    )
                )
            except asyncio.CancelledError:
                break
            except Exception as exc:
                exc_name = type(exc).__name__
                retry_sec = max(5, round(retry_delay))
                if "Offline" in exc_name or "offline" in str(exc).lower():
                    logger.info("Waiting for @%s to go live... (retrying in %ds)", target, retry_sec)
                    await self._set_status(
                        make_system_status(
                            "waiting",
                            f"Waiting for @{target} to go live...",
                            username=target,
                            retry_in_sec=retry_sec,
                        )
                    )
                else:
                    logger.warning(
                        "Connection to @%s interrupted (%s: %s). Retrying in %ds...",
                        target,
                        exc_name,
                        exc,
                        retry_sec,
                    )
                    await self._set_status(
                        make_system_status(
                            "waiting",
                            f"Reconnecting to @{target}...",
                            username=target,
                            retry_in_sec=retry_sec,
                        )
                    )
            finally:
                self._active_client = None
                await self._disconnect_quietly(client)

            if self._stop_event.is_set():
                break
            if self._reload_event.is_set():
                continue

            await self._wait_interruptible(retry_delay)

    def _attach_handlers(self, client: Any, target: str) -> None:
        @client.on(ConnectEvent)
        async def on_connect(event: Any) -> None:
            room_id = _safe_getattr(event, "room_id", None)
            logger.info("LIVE connected to @%s (room_id=%s)", target, room_id)
            await self._set_status(
                make_system_status(
                    "live",
                    f"Connected to @{target}",
                    username=target,
                    room_id=room_id,
                )
            )

        @client.on(DisconnectEvent)
        async def on_disconnect(_event: Any) -> None:
            logger.info("Disconnected from @%s", target)
            await self._set_status(
                make_system_status("waiting", f"Waiting for @{target} to go live...", username=target)
            )

        if LiveEndEvent is not None:
            @client.on(LiveEndEvent)
            async def on_live_end(_event: Any) -> None:
                logger.info("Stream @%s has ended.", target)
                await self._set_status(
                    make_system_status("waiting", f"Stream ended — waiting for @{target}...", username=target)
                )

        @client.on(CommentEvent)
        async def on_comment(event: Any) -> None:
            payload = normalize_comment_event(
                event,
                self._get_config(),
                known_followers=self._known_followers,
                top_session_gifters=self._top_3_session_gifters(),
                hearts_unlocked_users=self.hearts_unlocked_users,
            )
            if payload is not None:
                await self._broadcast(payload)

        if LikeEvent is not None:
            @client.on(LikeEvent)
            async def on_like(event: Any) -> None:
                user = _safe_getattr(event, "user", None)
                uid = str(_safe_getattr(user, "id_str", "") or _safe_getattr(user, "id", "") or "").strip()
                if not uid or uid == "0":
                    return
                try:
                    milestone = max(1, int(self._get_config().get("likesMilestone", 100) or 100))
                except (TypeError, ValueError):
                    milestone = 100

                total_like_count = _safe_getattr(event, "total_like_count", None)
                if total_like_count is not None:
                    try:
                        user_likes = max(self._user_like_counts.get(uid, 0), int(total_like_count))
                    except (TypeError, ValueError):
                        user_likes = self._user_like_counts.get(uid, 0) + max(1, int(_safe_getattr(event, "count", 1) or 1))
                else:
                    delta = max(1, int(_safe_getattr(event, "count", 1) or 1))
                    user_likes = self._user_like_counts.get(uid, 0) + delta

                if len(self._user_like_counts) > 10000:
                    self._user_like_counts.clear()
                self._user_like_counts[uid] = user_likes

                if user_likes >= milestone and uid not in self.hearts_unlocked_users:
                    if len(self.hearts_unlocked_users) > 5000:
                        self.hearts_unlocked_users.clear()
                    self.hearts_unlocked_users.add(uid)
                    logger.info("Hearts milestone (%d) unlocked for user %s", milestone, uid)

        @client.on(GiftEvent)
        async def on_gift(event: Any) -> None:
            gift_catalog = _safe_getattr(client, "gift_info", None)
            payload = normalize_gift_event(
                event,
                self._get_config(),
                known_followers=self._known_followers,
                top_session_gifters=self._top_3_session_gifters(),
                gift_catalog=gift_catalog,
            )
            if payload is not None:
                # Track cumulative diamonds per viewer to identify Top 3 Session Gifters
                uid = payload["user"]["id"]
                total_d = max(1, payload["data"]["diamondCount"]) * payload["data"]["giftCount"]
                if uid and uid != "0":
                    self._session_gift_diamonds[uid] = self._session_gift_diamonds.get(uid, 0) + total_d
                    if uid in self._top_3_session_gifters() and payload["user"]["tier"] not in ("mod", "vip"):
                        payload["user"]["tier"] = "vip"
                        payload["user"]["isTopGifter"] = True
                        if "gifter" not in payload["user"]["badges"]:
                            payload["user"]["badges"].append("gifter")
                await self._broadcast(payload)

        @client.on(FollowEvent)
        async def on_follow(event: Any) -> None:
            user = _safe_getattr(event, "user", None)
            uid = str(_safe_getattr(user, "id_str", "") or _safe_getattr(user, "id", "") or "")
            if uid and uid != "0":
                if len(self._known_followers) > 5000:
                    self._known_followers.clear()
                self._known_followers.add(uid)
            payload = normalize_micro_event(
                event,
                "follow",
                "showFollows",
                self._get_config(),
                known_followers=self._known_followers,
                top_session_gifters=self._top_3_session_gifters(),
            )
            if payload is not None:
                await self._broadcast(payload)

        @client.on(ShareEvent)
        async def on_share(event: Any) -> None:
            payload = normalize_micro_event(
                event,
                "share",
                "showShares",
                self._get_config(),
                known_followers=self._known_followers,
                top_session_gifters=self._top_3_session_gifters(),
            )
            if payload is not None:
                await self._broadcast(payload)

        @client.on(JoinEvent)
        async def on_join(event: Any) -> None:
            cfg = self._get_config()
            top_gifters = self._top_3_session_gifters()
            if not should_accept_join(
                event,
                cfg,
                known_followers=self._known_followers,
                top_session_gifters=top_gifters,
            ):
                return
            user_payload = extract_user_payload(
                event,
                known_followers=self._known_followers,
                top_session_gifters=top_gifters,
                hearts_unlocked_users=self.hearts_unlocked_users,
            )
            try:
                window_ms = int(cfg.get("joinBatchWindowMs", 2000) or 2000)
            except (TypeError, ValueError):
                window_ms = 2000
            self._enqueue_join_user(user_payload, window_ms)


def _svg_data_uri(svg_markup: str) -> str:
    return "data:image/svg+xml," + quote(svg_markup.strip())


# Offline-safe crisp gift icon previews for --mock mode (real streams use TikTok CDN URLs)
_MOCK_ICON_ROSE = _svg_data_uri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    '<circle cx="32" cy="32" r="30" fill="#fde3ee"/>'
    '<path d="M32 48V34" stroke="#4ca87b" stroke-width="4" stroke-linecap="round"/>'
    '<path d="M32 42c-7-1-10-5-10-5s5-3 10 1" fill="#63be91"/>'
    '<circle cx="32" cy="24" r="12" fill="#f06b9b"/>'
    '<circle cx="28" cy="22" r="6" fill="#ff94bb"/>'
    '<circle cx="36" cy="23" r="5" fill="#e6558a"/>'
    '<circle cx="32" cy="21" r="4" fill="#ffc2d9"/>'
    '</svg>'
)

_MOCK_ICON_HEART = _svg_data_uri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    '<circle cx="32" cy="32" r="30" fill="#e3f2fd"/>'
    '<path d="M32 48L18 35c-5-5-5-13 1-17 5-3 10-1 13 3 3-4 8-6 13-3 6 4 6 12 1 17L32 48z" fill="#f06b9b"/>'
    '<circle cx="24" cy="24" r="3" fill="#ffd6e5"/>'
    '</svg>'
)

_MOCK_ICON_GALAXY = _svg_data_uri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    '<circle cx="32" cy="32" r="30" fill="#eee6fb"/>'
    '<ellipse cx="32" cy="32" rx="22" ry="9" transform="rotate(-24 32 32)" fill="none" stroke="#9b78d6" stroke-width="4"/>'
    '<circle cx="32" cy="32" r="11" fill="#f5c259"/>'
    '<circle cx="48" cy="18" r="3" fill="#78b8f0"/>'
    '<circle cx="17" cy="45" r="2.5" fill="#f078aa"/>'
    '</svg>'
)


class MockStreamWorker:
    """
    Offline end-to-end simulator (`python run.py --mock`).
    Cycles through all 4 viewer tiers (default, follower, vip, mod), gifts with icons,
    and follow/share/join pills every 2 seconds without touching TikTok.
    """

    _DEFAULT_USERS = [
        {"id": "1001", "nickname": "もちうさぎ", "uniqueId": "mochi_usagi", "tier": "default", "isFollower": False, "isMod": False, "isSub": False, "isTopGifter": False, "badges": []},
        {"id": "1002", "nickname": "そらねこ", "uniqueId": "soraneko_jp", "tier": "default", "isFollower": False, "isMod": False, "isSub": False, "isTopGifter": False, "badges": []},
    ]

    _FOLLOWER_USERS = [
        {"id": "2001", "nickname": "こはる🌸", "uniqueId": "koharu_chan", "tier": "follower", "isFollower": True, "isMod": False, "isSub": False, "isTopGifter": False, "badges": []},
        {"id": "2002", "nickname": "みるくティー", "uniqueId": "milk_tea", "tier": "follower", "isFollower": True, "isMod": False, "isSub": False, "isTopGifter": False, "badges": []},
    ]

    _VIP_USERS = [
        {"id": "3001", "nickname": "ほしぞら", "uniqueId": "hoshizora", "tier": "vip", "isFollower": True, "isMod": False, "isSub": True, "isTopGifter": True, "badges": ["gifter", "sub"]},
        {"id": "3002", "nickname": "さくらVIP", "uniqueId": "sakura_vip", "tier": "vip", "isFollower": True, "isMod": False, "isSub": True, "isTopGifter": False, "badges": ["sub"]},
    ]

    _MOD_USERS = [
        {"id": "4001", "nickname": "のあ（モデ）", "uniqueId": "noa_mod", "tier": "mod", "isFollower": True, "isMod": True, "isSub": True, "isTopGifter": False, "badges": ["mod", "sub"]},
        {"id": "4002", "nickname": "こはく", "uniqueId": "kohaku_mod", "tier": "mod", "isFollower": True, "isMod": True, "isSub": True, "isTopGifter": True, "badges": ["mod", "gifter", "sub"]},
    ]

    _TEXTS = {
        "default": [
            "初見です！配信めちゃくちゃ可愛い！🌸",
            "通りすがりだけどコメント枠すごく見やすい✨",
            "Just found this stream, love the vibe! ☕",
        ],
        "follower": [
            "フォローしてるよ！今日も楽しみにしてました🌸✨",
            "パステルカラー最高に癒される〜💛",
            "フォロワー枠の水色かわいすぎ！🩵",
        ],
        "vip": [
            "サブスク更新しました！VIPのふきだし可愛い👑✨",
            "今日も全力で応援してるよ〜！💖",
        ],
        "mod": [
            "みなさんいらっしゃい！ゆっくりコメントして楽しんでいってね🛡️✨",
            "モデレーター専用枠も見やすくて最高です！",
        ],
    }

    _GIFTS = [
        {"giftName": "バラ", "giftCount": 5, "diamondCount": 1, "giftIconUrl": _MOCK_ICON_ROSE},
        {"giftName": "指ハート", "giftCount": 20, "diamondCount": 5, "giftIconUrl": _MOCK_ICON_HEART},
        {"giftName": "ギャラクシー", "giftCount": 50, "diamondCount": 1000, "giftIconUrl": _MOCK_ICON_GALAXY},
    ]

    def __init__(
        self,
        broadcast: BroadcastFn,
        set_status: StatusFn,
        get_config: ConfigGetter,
        interval_sec: float = 2.0,
    ) -> None:
        self._broadcast = broadcast
        self._set_status = set_status
        self._get_config = get_config
        self._interval_sec = interval_sec
        self._stop_event = asyncio.Event()
        self._running_event = asyncio.Event()
        self._running_event.set()
        self._tick = 0

    @property
    def is_running(self) -> bool:
        return self._running_event.is_set() and not self._stop_event.is_set()

    async def set_running(self, running: bool) -> bool:
        if running:
            self._running_event.set()
            logger.info("Mock stream resumed.")
            await self._set_status(
                make_system_status(
                    "mock",
                    "Mock stream running (offline test)",
                    username="mock_stream",
                    mock_mode=True,
                    mock_running=True,
                )
            )
        else:
            self._running_event.clear()
            logger.info("Mock stream stopped by user.")
            await self._set_status(
                make_system_status(
                    "mock_paused",
                    "Mock stream stopped",
                    username="mock_stream",
                    mock_mode=True,
                    mock_running=False,
                )
            )
        return self.is_running

    def update_username(self, _new_username: str) -> None:
        pass

    def stop(self) -> None:
        self._stop_event.set()
        self._running_event.set()

    def _build_next_event(self, config: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        self._tick += 1
        step = self._tick % 6

        if step == 1:
            if not _toggle_enabled(config, "showChat", True):
                return None
            return {
                "type": "chat",
                "id": _next_id("mock_default"),
                "timestamp": _now_ms(),
                "user": dict(random.choice(self._DEFAULT_USERS)),
                "data": {"text": random.choice(self._TEXTS["default"]), "giftName": None, "giftCount": 0},
            }

        if step == 2:
            if not _toggle_enabled(config, "showChat", True):
                return None
            u = dict(random.choice(self._FOLLOWER_USERS))
            u["sticker"] = "hearts"
            return {
                "type": "chat",
                "id": _next_id("mock_follower"),
                "timestamp": _now_ms(),
                "user": u,
                "data": {"text": random.choice(self._TEXTS["follower"]), "giftName": None, "giftCount": 0},
            }

        if step == 3:
            if not _toggle_enabled(config, "showChatVip", True):
                return None
            u = dict(random.choice(self._VIP_USERS))
            u["sticker"] = "vip"
            return {
                "type": "chat_vip",
                "id": _next_id("mock_vip"),
                "timestamp": _now_ms(),
                "user": u,
                "data": {"text": random.choice(self._TEXTS["vip"]), "giftName": None, "giftCount": 0},
            }

        if step == 4:
            if not _toggle_enabled(config, "showChatVip", True):
                return None
            u = dict(random.choice(self._MOD_USERS))
            u["sticker"] = "vip"
            return {
                "type": "chat_vip",
                "id": _next_id("mock_mod"),
                "timestamp": _now_ms(),
                "user": u,
                "data": {"text": random.choice(self._TEXTS["mod"]), "giftName": None, "giftCount": 0},
            }

        if step == 5:
            if not _toggle_enabled(config, "showGifts", True):
                return None
            gift = self._GIFTS[(self._tick // 5) % len(self._GIFTS)]
            return {
                "type": "gift",
                "id": _next_id("mock_gift"),
                "timestamp": _now_ms(),
                "user": dict(random.choice(self._VIP_USERS)),
                "data": {
                    "text": None,
                    "giftName": gift["giftName"],
                    "giftCount": gift["giftCount"],
                    "diamondCount": gift["diamondCount"],
                    "giftIconUrl": gift["giftIconUrl"],
                },
            }

        micro_choices = [
            ("follow", "showFollows"),
            ("share", "showShares"),
            ("join", "showJoins"),
        ]
        ev_type, toggle_key = micro_choices[(self._tick // 6) % len(micro_choices)]
        if not _toggle_enabled(config, toggle_key, True):
            return None

        return {
            "type": ev_type,
            "id": _next_id(f"mock_{ev_type}"),
            "timestamp": _now_ms(),
            "user": dict(random.choice(self._DEFAULT_USERS)),
            "data": {"text": None, "giftName": None, "giftCount": 0},
        }

    async def run(self) -> None:
        logger.info("Mock mode active: emitting 4-tier & gift events every %.1fs over WebSocket.", self._interval_sec)
        await self._set_status(
            make_system_status(
                "mock",
                "Mock stream running (offline test)",
                username="mock_stream",
                mock_mode=True,
                mock_running=True,
            )
        )

        while not self._stop_event.is_set():
            if not self._running_event.is_set():
                stop_wait = asyncio.create_task(self._stop_event.wait())
                resume_wait = asyncio.create_task(self._running_event.wait())
                try:
                    await asyncio.wait(
                        {stop_wait, resume_wait},
                        return_when=asyncio.FIRST_COMPLETED,
                    )
                finally:
                    stop_wait.cancel()
                    resume_wait.cancel()
                continue

            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=self._interval_sec)
                break
            except asyncio.TimeoutError:
                pass

            if not self._running_event.is_set():
                continue

            payload = self._build_next_event(self._get_config())
            if payload is not None:
                await self._broadcast(payload)
