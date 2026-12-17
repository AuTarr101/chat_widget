/**
 * ============================================================================
 * TIKTOK LIVE CHAT WIDGET — CONFIGURATION & PERSISTENCE LOADER (Step 3)
 * ============================================================================
 * Load priority (highest wins):
 *   1. URL Query Overrides (e.g. ?mode=live&max=5&font=18&joins=false)
 *   2. Persistent config.json (fetched via GET /api/config from run.py)
 *   3. localStorage fallback (when opened without run.py)
 *   4. Built-in WIDGET_CONFIG defaults below
 */
window.WIDGET_CONFIG = {
  language: 'ja',
  tiktokUsername: '',

  websocket: {
    url: 'ws://localhost:8765',
    reconnectInitialMs: 1000,   // 1s -> 2s -> 4s -> 8s -> max 15s
    reconnectMaxMs: 15000,
    reconnectMultiplier: 2,
  },

  viewport: {
    width: 450,
    height: 600,
    direction: 'top-down',      // 'top-down' (fresh at top, stacks down) | 'bottom-up'
    bubbleGapPx: 12,
  },

  limits: {
    maxVisibleMessages: 7,
    likesMilestone: 100,
    joinAlertFilter: 'all',
    joinBatchWindowMs: 2000,
    messageLifetimeMs: 18000,
    microEventLifetimeMs: 3000,
    maxQueueSize: 28,
    maxTextLength: 400,
    maxUsernameLength: 48,
  },

  speedControl: {
    mode: 'adaptive',           // 'adaptive' | 'realtime' | 'fixed'
    targetDwellTimeMs: 8000,    // Target readable screen time per message (3000-20000ms)
    fixedIntervalMs: 1000,      // Manual delay between messages when mode === 'fixed'
    maxQueueBacklog: 15,        // Max buffered non-VIP messages before dropping oldest unshown
    vipBypassQueue: true,       // Mod / VIP / Gift jump to front of queue
  },

  events: {
    showChat: true,
    showChatVip: true,
    showGift: true,
    showFollow: true,
    showShare: true,
    showJoin: true,
  },

  art: {
    useCustomArt: false,        // Set true (or toggle in HUD + Save Config) once PNGs are in ./assets/
    autoTrimTransparent: true,  // Auto-crops excess transparent margins on hand-drawn PNGs
    artScale: 2,                // 2x Retina source PNGs rendered onto 1x CSS canvas
    showNineSliceGuidesInDebug: true,
    sliceInset: {
      top: 92,
      right: 92,
      bottom: 92,
      left: 92,
    },
    padding: {
      top: 24,
      right: 94,
      bottom: 20,
      left: 74,
    },
    artHeightPx: 124,
    bubbleOpacity: 0.94,
    nameplate: {
      enabled: true,
      offsetX: 14,
      offsetY: -14,
    },
    charm: {
      showOn: 'highlight',      // 'highlight' | 'all' | 'none'
      position: 'top-right',    // 'top-right' | 'bottom-right'
      sizePx: 44,
      offsetX: -10,
      offsetY: -12,
    },
    // Per-tier frame behavior:
    //   'nine-slice' -> geometric bubbles that stretch vertically for any message length
    //   'fixed'      -> character/mascot art locked to exact aspect ratio (never warped!)
    frameLayouts: {
      default: {
        mode: 'fixed',
        nameplateOffsetX: 58,
        nameplateOffsetY: -6,
        maxLines: 4,
      },
      follower: {
        mode: 'fixed',
        nameplateOffsetX: 58,
        nameplateOffsetY: -6,
        maxLines: 4,
      },
      vip: {
        mode: 'fixed',
        nameplateOffsetX: 58,
        nameplateOffsetY: -6,
        maxLines: 4,
      },
      mod: {
        mode: 'fixed',
        nameplateOffsetX: 58,
        nameplateOffsetY: -6,
        maxLines: 4,
      },
      gift: {
        mode: 'fixed',
        nameplateOffsetX: 58,
        nameplateOffsetY: -6,
        maxLines: 4,
      },
    },
    stickers: {
      vip: 'assets/charm-vip.png',                      // 200x200px (2x) VIP / Mod corner charm
      hearts: 'assets/charm-hearts.png',                // 200x200px (2x) Hearts Milestone corner charm
    },
    assets: {
      bubbleDefault: './assets/bubble-default.png',     // 800x240px (2x) Non-followers
      bubbleFollower: './assets/bubble-follower.png',   // 800x240px (2x) Followers / Fan Club
      bubbleVip: './assets/bubble-vip.png',             // 800x240px (2x) Subscribers / Top 3 Gifters
      bubbleMod: './assets/bubble-mod.png',             // 800x240px (2x) Channel Moderators
      bubbleGift: './assets/bubble-gift.png',           // 800x240px (2x) Gift alert frame
      nameplate: './assets/nameplate.png',              // 360x90px  (2x)
      charmVip: './assets/charm-vip.png',               // 200x200px (2x)
      charmHearts: './assets/charm-hearts.png',         // 200x200px (2x)
      badgeMod: './assets/badge-mod.png',               // 128x128px (2x) -> 18x18px
      badgeSub: './assets/badge-sub.png',               // 128x128px (2x) -> 18x18px
      badgeGifter: './assets/badge-gifter.png',         // 128x128px (2x) -> 18x18px
    },
    enabledAssets: {
      bubbleDefault: true,
      bubbleFollower: true,
      bubbleVip: true,
      bubbleMod: true,
      bubbleGift: false,
      nameplate: false,
      charmVip: true,
      charmHearts: true,
      badgeMod: true,
      badgeSub: true,
      badgeGifter: true,
    },
  },

  typography: {
    fontSizePx: 14,
    usernameFontSizePx: 15,
    usernameAlign: 'left', // 'left' | 'center' | 'right'
    fontWeight: 700, // 600 | 700 | 800
    textOutlinePx: 0, // 0..4 (crisp paint-order stroke fill)
    textOutlineColor: '#FFFFFF',
    lineHeight: 1.55,
  },

  fonts: {
    english: 'Nunito',
    thai: 'Mitr',
    preset: 'clean_cute',
    lineHeight: 1.55,
    useLocalFontsOnly: false,
    customEnglishFile: 'custom-en.ttf',
    customThaiFile: 'custom-th.ttf',
  },

  moderation: {
    maxMessageLength: 160,
    duplicateWindowMs: 10000,
    blockLinks: true,
    blockedPatterns: [],
    exemptModsFromFilter: true,
  },

  reliability: {
    replayMaxMessages: 10,
    replayOnReconnect: true,
  },

  colors: {
    messageText: '#3A3142',
    usernameDefault: '#5C477A',
    usernameFollower: '#2B6EA6',
    usernameMod: '#1F7A5C',
    usernameSub: '#B53B74',
    usernameGifter: '#A86214',
    usePerUserColorPalette: true,
    usePerUserColors: true,
    applyPaletteToVip: false,
    usernamePalette: [
      '#FFB3BA',
      '#FFDFBA',
      '#FFFFBA',
      '#BAFFC9',
      '#BAE1FF',
      '#E2C2FF',
      '#FFD1DC',
      '#B8F2E6',
    ],
    bubbleBg: '#FFF9F4',
    bubbleBorder: '#DCCFE8',
    followerBg: '#E6F4FF',
    followerBorder: '#9ECDF6',
    vipBgStart: '#FFF4D4',
    vipBgEnd: '#FFF4D4',
    vipBorder: '#F2AE98',
    modBg: '#E3F7EE',
    modBorder: '#97D9BC',
    giftBg: '#FDE3EE',
    giftBorder: '#F0A8C7',
    vipGlow: 'rgba(58, 49, 66, 0.10)',
  },

  gifts: {
    superComboThreshold: 10,
    megaComboThreshold: 50,
    superDiamondThreshold: 100,
    megaDiamondThreshold: 1000,
  },

  animation: {
    enterDurationMs: 320,
    exitDurationMs: 220,
  },

  animations: {
    enabled: true,
    preset: 'cute_bouncy',
    entry: {
      preset: 'pop',
      durationMs: 320,
      easing: 'bouncy',
    },
    move: {
      enabled: true,
      durationMs: 280,
      easing: 'smooth',
    },
    exit: {
      preset: 'shrink',
      durationMs: 220,
      easing: 'gentle',
    },
    giftEntryPreset: 'inherit',
    applyToMicroTicker: true,
  },

  debug: {
    defaultBackdrop: 'checkerboard',
    seedWelcomePreview: true,
    floodMinIntervalMs: 200,
    floodMaxIntervalMs: 333,
  },

  overlay: {
    locked: true,
    excludeFromCapture: true,
  },

  captureWindow: {
    chroma: 'green',
    customColor: '#00FF00',
  },
};

/* ----------------------------------------------------------------------------
 * Step 3 Persistent Config Loader (config.json API + localStorage + URL Params)
 * -------------------------------------------------------------------------- */
window.WIDGET_CONFIG_LOADER = (function () {
  'use strict';

  var STORAGE_KEY = 'tiktok_widget_config_v1';

  function parseBoolParam(raw) {
    if (raw === null || raw === undefined) return null;
    var s = String(raw).trim().toLowerCase();
    if (s === '1' || s === 'true' || s === 'yes' || s === 'on') return true;
    if (s === '0' || s === 'false' || s === 'no' || s === 'off') return false;
    return null;
  }

  function parseNumParam(raw, min, max) {
    if (raw === null || raw === undefined || raw === '') return null;
    var n = Number(raw);
    if (!Number.isFinite(n)) return null;
    return Math.min(max, Math.max(min, n));
  }

  function applyPersistentJson(cfg, json) {
    if (!json || typeof json !== 'object') return cfg;

    if (typeof json.tiktokUsername === 'string') {
      cfg.tiktokUsername = json.tiktokUsername.replace(/^@+/, '').trim();
    }
    if (json.language === 'ja' || json.language === 'en') {
      cfg.language = json.language;
    }
    if (typeof json.useCustomArt === 'boolean') {
      cfg.art.useCustomArt = json.useCustomArt;
    }
    if (typeof json.autoTrimTransparent === 'boolean') {
      cfg.art.autoTrimTransparent = json.autoTrimTransparent;
    }
    if (typeof json.maxVisibleMessages === 'number') {
      cfg.limits.maxVisibleMessages = Math.min(20, Math.max(1, Math.round(json.maxVisibleMessages)));
    }
    if (json.direction === 'top-down' || json.direction === 'bottom-up') {
      cfg.viewport.direction = json.direction;
    }
    if (typeof json.likesMilestone === 'number') {
      cfg.limits.likesMilestone = Math.min(100000, Math.max(1, Math.round(json.likesMilestone)));
    }
    if (json.joinAlertFilter === 'all' || json.joinAlertFilter === 'followers_only' || json.joinAlertFilter === 'off') {
      cfg.limits.joinAlertFilter = json.joinAlertFilter;
    }
    if (typeof json.joinBatchWindowMs === 'number') {
      cfg.limits.joinBatchWindowMs = Math.min(15000, Math.max(250, Math.round(json.joinBatchWindowMs)));
    }
    if (typeof json.messageLifetimeMs === 'number') {
      cfg.limits.messageLifetimeMs = Math.min(300000, Math.max(2000, Math.round(json.messageLifetimeMs)));
    }
    if (typeof json.microEventLifetimeMs === 'number') {
      cfg.limits.microEventLifetimeMs = Math.min(30000, Math.max(1000, Math.round(json.microEventLifetimeMs)));
    }
    if (json.speedControl && typeof json.speedControl === 'object') {
      if (!cfg.speedControl) {
        cfg.speedControl = {
          mode: 'adaptive',
          targetDwellTimeMs: 8000,
          fixedIntervalMs: 1000,
          maxQueueBacklog: 15,
          vipBypassQueue: true,
        };
      }
      var sc = json.speedControl;
      if (sc.mode === 'adaptive' || sc.mode === 'realtime' || sc.mode === 'fixed') {
        cfg.speedControl.mode = sc.mode;
      }
      if (typeof sc.targetDwellTimeMs === 'number') {
        cfg.speedControl.targetDwellTimeMs = Math.min(20000, Math.max(3000, Math.round(sc.targetDwellTimeMs)));
      }
      if (typeof sc.fixedIntervalMs === 'number') {
        cfg.speedControl.fixedIntervalMs = Math.min(3000, Math.max(200, Math.round(sc.fixedIntervalMs)));
      }
      if (typeof sc.maxQueueBacklog === 'number') {
        cfg.speedControl.maxQueueBacklog = Math.min(50, Math.max(5, Math.round(sc.maxQueueBacklog)));
      }
      if (typeof sc.vipBypassQueue === 'boolean') {
        cfg.speedControl.vipBypassQueue = sc.vipBypassQueue;
      }
    }
    if (json.sliceInsets && typeof json.sliceInsets === 'object') {
      ['top', 'right', 'bottom', 'left'].forEach(function (side) {
        if (typeof json.sliceInsets[side] === 'number') {
          cfg.art.sliceInset[side] = Math.min(240, Math.max(0, Math.round(json.sliceInsets[side])));
        }
      });
    }
    if (json.padding && typeof json.padding === 'object') {
      ['top', 'right', 'bottom', 'left'].forEach(function (side) {
        if (typeof json.padding[side] === 'number') {
          cfg.art.padding[side] = Math.min(180, Math.max(0, Math.round(json.padding[side])));
        }
      });
    }
    if (typeof json.artHeightPx === 'number') {
      cfg.art.artHeightPx = Math.min(240, Math.max(48, Math.round(json.artHeightPx)));
    }
    if (typeof json.fontSize === 'number') {
      cfg.typography.fontSizePx = Math.min(32, Math.max(10, Math.round(json.fontSize)));
    }
    if (typeof json.usernameFontSize === 'number') {
      cfg.typography.usernameFontSizePx = Math.min(28, Math.max(11, Math.round(json.usernameFontSize)));
    }
    if (json.usernameAlign === 'left' || json.usernameAlign === 'center' || json.usernameAlign === 'right') {
      cfg.typography.usernameAlign = json.usernameAlign;
    }
    if (typeof json.fontWeight === 'number' && [600, 700, 800].indexOf(Math.round(json.fontWeight)) !== -1) {
      cfg.typography.fontWeight = Math.round(json.fontWeight);
    }
    if (typeof json.textOutlinePx === 'number') {
      cfg.typography.textOutlinePx = Math.min(4, Math.max(0, Number(json.textOutlinePx)));
    }
    if (typeof json.textOutlineColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(json.textOutlineColor.trim())) {
      cfg.typography.textOutlineColor = json.textOutlineColor.trim().toUpperCase();
    }
    if (typeof json.bubbleOpacity === 'number') {
      cfg.art.bubbleOpacity = Math.min(1, Math.max(0, json.bubbleOpacity));
    }
    if (typeof json.showNameplate === 'boolean') {
      cfg.art.nameplate.enabled = json.showNameplate;
    }
    if (json.charmMode === 'highlight' || json.charmMode === 'all' || json.charmMode === 'none') {
      cfg.art.charm.showOn = json.charmMode;
    }
    if (json.charmPosition === 'top-right' || json.charmPosition === 'bottom-right') {
      cfg.art.charm.position = json.charmPosition;
    }
    if (json.colors && typeof json.colors === 'object') {
      if (typeof json.colors.text === 'string') cfg.colors.messageText = json.colors.text;
      if (typeof json.colors.username === 'string') cfg.colors.usernameDefault = json.colors.username;
      if (typeof json.colors.followerUsername === 'string') cfg.colors.usernameFollower = json.colors.followerUsername;
      if (typeof json.colors.vipUsername === 'string') cfg.colors.usernameSub = json.colors.vipUsername;
      if (typeof json.colors.modUsername === 'string') cfg.colors.usernameMod = json.colors.modUsername;
      if (typeof json.colors.gifterUsername === 'string') cfg.colors.usernameGifter = json.colors.gifterUsername;
      if (typeof json.colors.usePerUserColors === 'boolean') {
        cfg.colors.usePerUserColors = json.colors.usePerUserColors;
        cfg.colors.usePerUserColorPalette = json.colors.usePerUserColors;
      }
      if (typeof json.colors.applyPaletteToVip === 'boolean') {
        cfg.colors.applyPaletteToVip = json.colors.applyPaletteToVip;
      }
      if (Array.isArray(json.colors.usernamePalette) && json.colors.usernamePalette.length > 0) {
        var cleanedPal = json.colors.usernamePalette
          .filter(function (c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.trim()); })
          .map(function (c) { return c.trim().toUpperCase(); });
        if (cleanedPal.length > 0) cfg.colors.usernamePalette = cleanedPal;
      }
    }
    if (json.fonts && typeof json.fonts === 'object') {
      if (!cfg.fonts) {
        cfg.fonts = {
          english: 'Nunito',
          thai: 'Mitr',
          preset: 'clean_cute',
          lineHeight: 1.55,
          useLocalFontsOnly: false,
          customEnglishFile: 'custom-en.ttf',
          customThaiFile: 'custom-th.ttf',
        };
      }
      if (typeof json.fonts.english === 'string' && json.fonts.english.trim()) {
        cfg.fonts.english = json.fonts.english.trim();
      }
      if (typeof json.fonts.thai === 'string' && json.fonts.thai.trim()) {
        cfg.fonts.thai = json.fonts.thai.trim();
      }
      if (typeof json.fonts.preset === 'string' && json.fonts.preset.trim()) {
        cfg.fonts.preset = json.fonts.preset.trim();
      }
      if (typeof json.fonts.lineHeight === 'number') {
        var lh = Math.min(2.5, Math.max(1.0, Number(json.fonts.lineHeight)));
        cfg.fonts.lineHeight = lh;
        cfg.typography.lineHeight = lh;
      }
      if (typeof json.fonts.useLocalFontsOnly === 'boolean') {
        cfg.fonts.useLocalFontsOnly = json.fonts.useLocalFontsOnly;
      }
      if (typeof json.fonts.customEnglishFile === 'string' && json.fonts.customEnglishFile.trim()) {
        cfg.fonts.customEnglishFile = json.fonts.customEnglishFile.trim();
      }
      if (typeof json.fonts.customThaiFile === 'string' && json.fonts.customThaiFile.trim()) {
        cfg.fonts.customThaiFile = json.fonts.customThaiFile.trim();
      }
    }
    if (json.moderation && typeof json.moderation === 'object') {
      if (!cfg.moderation) {
        cfg.moderation = {
          maxMessageLength: 160,
          duplicateWindowMs: 10000,
          blockLinks: true,
          blockedPatterns: [],
          exemptModsFromFilter: true,
        };
      }
      if (typeof json.moderation.maxMessageLength === 'number') {
        cfg.moderation.maxMessageLength = Math.min(500, Math.max(10, Math.round(json.moderation.maxMessageLength)));
        cfg.limits.maxTextLength = cfg.moderation.maxMessageLength;
      }
      if (typeof json.moderation.duplicateWindowMs === 'number') {
        cfg.moderation.duplicateWindowMs = Math.min(120000, Math.max(0, Math.round(json.moderation.duplicateWindowMs)));
      }
      if (typeof json.moderation.blockLinks === 'boolean') {
        cfg.moderation.blockLinks = json.moderation.blockLinks;
      }
      if (Array.isArray(json.moderation.blockedPatterns)) {
        cfg.moderation.blockedPatterns = json.moderation.blockedPatterns
          .map(function (s) { return String(s || '').trim(); })
          .filter(function (s) { return s.length > 0; });
      }
      if (typeof json.moderation.exemptModsFromFilter === 'boolean') {
        cfg.moderation.exemptModsFromFilter = json.moderation.exemptModsFromFilter;
      }
    }
    if (json.reliability && typeof json.reliability === 'object') {
      if (!cfg.reliability) {
        cfg.reliability = { replayMaxMessages: 10, replayOnReconnect: true };
      }
      if (typeof json.reliability.replayMaxMessages === 'number') {
        cfg.reliability.replayMaxMessages = Math.min(50, Math.max(0, Math.round(json.reliability.replayMaxMessages)));
      }
      if (typeof json.reliability.replayOnReconnect === 'boolean') {
        cfg.reliability.replayOnReconnect = json.reliability.replayOnReconnect;
      }
    }
    if (json.frameLayouts && typeof json.frameLayouts === 'object') {
      if (!cfg.art.frameLayouts) cfg.art.frameLayouts = {};
      ['default', 'follower', 'vip', 'mod', 'gift'].forEach(function (tier) {
        var src = json.frameLayouts[tier];
        if (!src || typeof src !== 'object') return;
        var prev = cfg.art.frameLayouts[tier] || { mode: 'nine-slice' };
        var next = Object.assign({}, prev);
        if (src.mode === 'fixed' || src.mode === 'nine-slice') next.mode = src.mode;
        if (typeof src.heightPx === 'number') next.heightPx = Math.min(260, Math.max(48, Math.round(src.heightPx)));
        if (typeof src.nameplateOffsetX === 'number') next.nameplateOffsetX = Math.round(src.nameplateOffsetX);
        if (typeof src.nameplateOffsetY === 'number') next.nameplateOffsetY = Math.round(src.nameplateOffsetY);
        if (typeof src.maxLines === 'number') next.maxLines = Math.min(10, Math.max(1, Math.round(src.maxLines)));
        if (src.padding && typeof src.padding === 'object') {
          next.padding = Object.assign({}, prev.padding || {});
          ['top', 'right', 'bottom', 'left'].forEach(function (side) {
            if (typeof src.padding[side] === 'number') {
              next.padding[side] = Math.min(160, Math.max(0, Math.round(src.padding[side])));
            }
          });
        }
        cfg.art.frameLayouts[tier] = next;
      });
    }
    if (json.stickers && typeof json.stickers === 'object') {
      if (!cfg.art.stickers) {
        cfg.art.stickers = { vip: 'assets/charm-vip.png', hearts: 'assets/charm-hearts.png' };
      }
      if (typeof json.stickers.vip === 'string' && json.stickers.vip.trim()) {
        cfg.art.stickers.vip = json.stickers.vip.trim();
        cfg.art.assets.charmVip = json.stickers.vip.trim();
      }
      if (typeof json.stickers.hearts === 'string' && json.stickers.hearts.trim()) {
        cfg.art.stickers.hearts = json.stickers.hearts.trim();
        cfg.art.assets.charmHearts = json.stickers.hearts.trim();
      }
    }
    if (json.assets && typeof json.assets === 'object') {
      [
        'bubbleDefault',
        'bubbleFollower',
        'bubbleVip',
        'bubbleMod',
        'bubbleGift',
        'nameplate',
        'charmVip',
        'charmHearts',
        'badgeMod',
        'badgeSub',
        'badgeGifter',
      ].forEach(function (k) {
        if (typeof json.assets[k] === 'string' && json.assets[k].trim()) {
          cfg.art.assets[k] = json.assets[k].trim();
        }
      });
    }
    if (json.enabledAssets && typeof json.enabledAssets === 'object') {
      if (!cfg.art.enabledAssets) cfg.art.enabledAssets = {};
      Object.keys(json.enabledAssets).forEach(function (k) {
        if (typeof json.enabledAssets[k] === 'boolean') {
          cfg.art.enabledAssets[k] = json.enabledAssets[k];
        }
      });
    }
    if (json.animations && typeof json.animations === 'object') {
      if (!cfg.animations) {
        cfg.animations = {
          enabled: true,
          preset: 'cute_bouncy',
          entry: { preset: 'pop', durationMs: 320, easing: 'bouncy' },
          move: { enabled: true, durationMs: 280, easing: 'smooth' },
          exit: { preset: 'shrink', durationMs: 220, easing: 'gentle' },
          giftEntryPreset: 'inherit',
          applyToMicroTicker: true,
        };
      }
      var a = json.animations;
      var validMotion = ['cute_bouncy', 'smooth_waterfall', 'snappy_side', 'minimal_fade', 'custom'];
      var validEntry = ['pop', 'slide-down', 'slide-left', 'slide-right', 'fade', 'flip-in', 'none'];
      var validExit = ['fade', 'slide-down', 'slide-up', 'slide-left', 'slide-right', 'shrink', 'none'];
      var validEasing = ['smooth', 'bouncy', 'snappy', 'gentle', 'linear'];

      if (typeof a.enabled === 'boolean') cfg.animations.enabled = a.enabled;
      if (typeof a.preset === 'string' && validMotion.indexOf(a.preset) !== -1) {
        cfg.animations.preset = a.preset;
      }
      if (
        typeof a.giftEntryPreset === 'string' &&
        (a.giftEntryPreset === 'inherit' || validEntry.indexOf(a.giftEntryPreset) !== -1)
      ) {
        cfg.animations.giftEntryPreset = a.giftEntryPreset;
      }
      if (typeof a.applyToMicroTicker === 'boolean') {
        cfg.animations.applyToMicroTicker = a.applyToMicroTicker;
      }
      if (a.entry && typeof a.entry === 'object') {
        if (!cfg.animations.entry) cfg.animations.entry = { preset: 'pop', durationMs: 320, easing: 'bouncy' };
        if (typeof a.entry.preset === 'string' && validEntry.indexOf(a.entry.preset) !== -1) {
          cfg.animations.entry.preset = a.entry.preset;
        }
        if (typeof a.entry.durationMs === 'number' && Number.isFinite(a.entry.durationMs)) {
          cfg.animations.entry.durationMs = Math.min(1500, Math.max(0, Math.round(a.entry.durationMs)));
        }
        if (typeof a.entry.easing === 'string' && validEasing.indexOf(a.entry.easing) !== -1) {
          cfg.animations.entry.easing = a.entry.easing;
        }
      }
      if (a.move && typeof a.move === 'object') {
        if (!cfg.animations.move) cfg.animations.move = { enabled: true, durationMs: 280, easing: 'smooth' };
        if (typeof a.move.enabled === 'boolean') cfg.animations.move.enabled = a.move.enabled;
        if (typeof a.move.durationMs === 'number' && Number.isFinite(a.move.durationMs)) {
          cfg.animations.move.durationMs = Math.min(1500, Math.max(0, Math.round(a.move.durationMs)));
        }
        if (typeof a.move.easing === 'string' && validEasing.indexOf(a.move.easing) !== -1) {
          cfg.animations.move.easing = a.move.easing;
        }
      }
      if (a.exit && typeof a.exit === 'object') {
        if (!cfg.animations.exit) cfg.animations.exit = { preset: 'shrink', durationMs: 220, easing: 'gentle' };
        if (typeof a.exit.preset === 'string' && validExit.indexOf(a.exit.preset) !== -1) {
          cfg.animations.exit.preset = a.exit.preset;
        }
        if (typeof a.exit.durationMs === 'number' && Number.isFinite(a.exit.durationMs)) {
          cfg.animations.exit.durationMs = Math.min(1500, Math.max(0, Math.round(a.exit.durationMs)));
        }
        if (typeof a.exit.easing === 'string' && validEasing.indexOf(a.exit.easing) !== -1) {
          cfg.animations.exit.easing = a.exit.easing;
        }
      }
    }
    if (json.eventToggles && typeof json.eventToggles === 'object') {
      var et = json.eventToggles;
      if (typeof et.showChat === 'boolean') cfg.events.showChat = et.showChat;
      if (typeof et.showChatVip === 'boolean') cfg.events.showChatVip = et.showChatVip;
      if (typeof et.showGifts === 'boolean') cfg.events.showGift = et.showGifts;
      if (typeof et.showFollows === 'boolean') cfg.events.showFollow = et.showFollows;
      if (typeof et.showShares === 'boolean') cfg.events.showShare = et.showShares;
      if (typeof et.showJoins === 'boolean') cfg.events.showJoin = et.showJoins;
    }
    if (json.overlay && typeof json.overlay === 'object') {
      if (!cfg.overlay) cfg.overlay = { locked: true, excludeFromCapture: true };
      if (typeof json.overlay.locked === 'boolean') cfg.overlay.locked = json.overlay.locked;
      if (typeof json.overlay.excludeFromCapture === 'boolean') {
        cfg.overlay.excludeFromCapture = json.overlay.excludeFromCapture;
      }
      ['x', 'y', 'width', 'height'].forEach(function (k) {
        if (typeof json.overlay[k] === 'number') cfg.overlay[k] = Math.round(json.overlay[k]);
      });
    }
    if (json.captureWindow && typeof json.captureWindow === 'object') {
      if (!cfg.captureWindow) cfg.captureWindow = { chroma: 'green', customColor: '#00FF00' };
      var validChromas = ['green', 'magenta', 'blue', 'violet', 'crimson', 'custom'];
      if (validChromas.indexOf(json.captureWindow.chroma) !== -1) {
        cfg.captureWindow.chroma = json.captureWindow.chroma;
      }
      if (
        typeof json.captureWindow.customColor === 'string' &&
        /^#[0-9a-fA-F]{6}$/.test(json.captureWindow.customColor.trim())
      ) {
        cfg.captureWindow.customColor = json.captureWindow.customColor.trim().toUpperCase();
      }
    }
    return cfg;
  }

  function toPersistentJson(cfg, activeLanguage) {
    return {
      tiktokUsername: String(cfg.tiktokUsername || '').replace(/^@+/, '').trim(),
      language: activeLanguage === 'en' ? 'en' : 'ja',
      useCustomArt: Boolean(cfg.art.useCustomArt),
      autoTrimTransparent: Boolean(cfg.art.autoTrimTransparent),
      maxVisibleMessages: Math.round(cfg.limits.maxVisibleMessages),
      direction: cfg.viewport.direction === 'bottom-up' ? 'bottom-up' : 'top-down',
      likesMilestone: Math.round(cfg.limits.likesMilestone || 100),
      joinAlertFilter: cfg.limits.joinAlertFilter || 'all',
      joinBatchWindowMs: Math.round(cfg.limits.joinBatchWindowMs || 2000),
      messageLifetimeMs: Math.round(cfg.limits.messageLifetimeMs),
      microEventLifetimeMs: Math.round(cfg.limits.microEventLifetimeMs || 3000),
      speedControl: {
        mode: (cfg.speedControl && cfg.speedControl.mode) || 'adaptive',
        targetDwellTimeMs: Math.round((cfg.speedControl && cfg.speedControl.targetDwellTimeMs) || 8000),
        fixedIntervalMs: Math.round((cfg.speedControl && cfg.speedControl.fixedIntervalMs) || 1000),
        maxQueueBacklog: Math.round((cfg.speedControl && cfg.speedControl.maxQueueBacklog) || 15),
        vipBypassQueue: cfg.speedControl ? Boolean(cfg.speedControl.vipBypassQueue) : true,
      },
      sliceInsets: {
        top: Math.round(cfg.art.sliceInset.top),
        right: Math.round(cfg.art.sliceInset.right),
        bottom: Math.round(cfg.art.sliceInset.bottom),
        left: Math.round(cfg.art.sliceInset.left),
      },
      padding: {
        top: Math.round(cfg.art.padding.top),
        right: Math.round(cfg.art.padding.right),
        bottom: Math.round(cfg.art.padding.bottom),
        left: Math.round(cfg.art.padding.left),
      },
      artHeightPx: Math.round(cfg.art.artHeightPx || 124),
      fontSize: Math.round(cfg.typography.fontSizePx),
      usernameFontSize: Math.round(cfg.typography.usernameFontSizePx || 15),
      usernameAlign: cfg.typography.usernameAlign || 'left',
      fontWeight: Math.round(cfg.typography.fontWeight || 700),
      textOutlinePx: Number(Number(cfg.typography.textOutlinePx || 0).toFixed(1)),
      textOutlineColor: cfg.typography.textOutlineColor || '#FFFFFF',
      bubbleOpacity: Number(Number(cfg.art.bubbleOpacity).toFixed(2)),
      showNameplate: Boolean(cfg.art.nameplate.enabled),
      charmMode: cfg.art.charm.showOn,
      charmPosition: cfg.art.charm.position,
      frameLayouts: JSON.parse(JSON.stringify(cfg.art.frameLayouts || {})),
      stickers: {
        vip: (cfg.art.stickers && cfg.art.stickers.vip) || cfg.art.assets.charmVip || 'assets/charm-vip.png',
        hearts: (cfg.art.stickers && cfg.art.stickers.hearts) || cfg.art.assets.charmHearts || 'assets/charm-hearts.png',
      },
      assets: {
        bubbleDefault: cfg.art.assets.bubbleDefault,
        bubbleFollower: cfg.art.assets.bubbleFollower,
        bubbleVip: cfg.art.assets.bubbleVip,
        bubbleMod: cfg.art.assets.bubbleMod,
        bubbleGift: cfg.art.assets.bubbleGift,
        nameplate: cfg.art.assets.nameplate,
        charmVip: cfg.art.assets.charmVip,
        charmHearts: cfg.art.assets.charmHearts,
        badgeMod: cfg.art.assets.badgeMod,
        badgeSub: cfg.art.assets.badgeSub,
        badgeGifter: cfg.art.assets.badgeGifter,
      },
      enabledAssets: Object.assign({}, cfg.art.enabledAssets || {}),
      colors: {
        text: cfg.colors.messageText,
        username: cfg.colors.usernameDefault,
        followerUsername: cfg.colors.usernameFollower,
        vipUsername: cfg.colors.usernameSub,
        modUsername: cfg.colors.usernameMod,
        gifterUsername: cfg.colors.usernameGifter,
        usePerUserColors: cfg.colors.usePerUserColors !== false,
        applyPaletteToVip: Boolean(cfg.colors.applyPaletteToVip),
        usernamePalette: Array.isArray(cfg.colors.usernamePalette)
          ? cfg.colors.usernamePalette.slice(0, 12)
          : ['#FFB3BA', '#FFDFBA', '#FFFFBA', '#BAFFC9', '#BAE1FF', '#E2C2FF', '#FFD1DC', '#B8F2E6'],
      },
      fonts: {
        english: (cfg.fonts && cfg.fonts.english) || 'Nunito',
        thai: (cfg.fonts && cfg.fonts.thai) || 'Mitr',
        preset: (cfg.fonts && cfg.fonts.preset) || 'clean_cute',
        lineHeight: Number(((cfg.fonts && cfg.fonts.lineHeight) || cfg.typography.lineHeight || 1.55).toFixed(2)),
        useLocalFontsOnly: Boolean(cfg.fonts && cfg.fonts.useLocalFontsOnly),
        customEnglishFile: (cfg.fonts && cfg.fonts.customEnglishFile) || 'custom-en.ttf',
        customThaiFile: (cfg.fonts && cfg.fonts.customThaiFile) || 'custom-th.ttf',
      },
      moderation: {
        maxMessageLength: Math.round((cfg.moderation && cfg.moderation.maxMessageLength) || 160),
        duplicateWindowMs: Math.round((cfg.moderation && cfg.moderation.duplicateWindowMs) != null ? cfg.moderation.duplicateWindowMs : 10000),
        blockLinks: cfg.moderation ? Boolean(cfg.moderation.blockLinks) : true,
        blockedPatterns: (cfg.moderation && Array.isArray(cfg.moderation.blockedPatterns))
          ? cfg.moderation.blockedPatterns.slice()
          : [],
        exemptModsFromFilter: cfg.moderation ? Boolean(cfg.moderation.exemptModsFromFilter) : true,
      },
      reliability: {
        replayMaxMessages: Math.round((cfg.reliability && cfg.reliability.replayMaxMessages) != null ? cfg.reliability.replayMaxMessages : 10),
        replayOnReconnect: cfg.reliability ? Boolean(cfg.reliability.replayOnReconnect) : true,
      },
      animations: {
        enabled: cfg.animations ? Boolean(cfg.animations.enabled) : true,
        preset: (cfg.animations && cfg.animations.preset) || 'cute_bouncy',
        entry: {
          preset: (cfg.animations && cfg.animations.entry && cfg.animations.entry.preset) || 'pop',
          durationMs: Math.round(
            (cfg.animations && cfg.animations.entry && cfg.animations.entry.durationMs != null)
              ? cfg.animations.entry.durationMs
              : 320
          ),
          easing: (cfg.animations && cfg.animations.entry && cfg.animations.entry.easing) || 'bouncy',
        },
        move: {
          enabled: cfg.animations && cfg.animations.move ? Boolean(cfg.animations.move.enabled) : true,
          durationMs: Math.round(
            (cfg.animations && cfg.animations.move && cfg.animations.move.durationMs != null)
              ? cfg.animations.move.durationMs
              : 280
          ),
          easing: (cfg.animations && cfg.animations.move && cfg.animations.move.easing) || 'smooth',
        },
        exit: {
          preset: (cfg.animations && cfg.animations.exit && cfg.animations.exit.preset) || 'shrink',
          durationMs: Math.round(
            (cfg.animations && cfg.animations.exit && cfg.animations.exit.durationMs != null)
              ? cfg.animations.exit.durationMs
              : 220
          ),
          easing: (cfg.animations && cfg.animations.exit && cfg.animations.exit.easing) || 'gentle',
        },
        giftEntryPreset: (cfg.animations && cfg.animations.giftEntryPreset) || 'inherit',
        applyToMicroTicker: cfg.animations ? Boolean(cfg.animations.applyToMicroTicker) : true,
      },
      eventToggles: {
        showChat: Boolean(cfg.events.showChat),
        showChatVip: Boolean(cfg.events.showChatVip),
        showGifts: Boolean(cfg.events.showGift),
        showFollows: Boolean(cfg.events.showFollow),
        showShares: Boolean(cfg.events.showShare),
        showJoins: Boolean(cfg.events.showJoin),
      },
      overlay: Object.assign(
        {
          locked: cfg.overlay ? Boolean(cfg.overlay.locked) : true,
          excludeFromCapture: cfg.overlay ? Boolean(cfg.overlay.excludeFromCapture) : true,
        },
        cfg.overlay && typeof cfg.overlay.x === 'number' ? { x: Math.round(cfg.overlay.x) } : {},
        cfg.overlay && typeof cfg.overlay.y === 'number' ? { y: Math.round(cfg.overlay.y) } : {},
        cfg.overlay && typeof cfg.overlay.width === 'number' ? { width: Math.round(cfg.overlay.width) } : {},
        cfg.overlay && typeof cfg.overlay.height === 'number' ? { height: Math.round(cfg.overlay.height) } : {}
      ),
      captureWindow: {
        chroma:
          cfg.captureWindow &&
          ['green', 'magenta', 'blue', 'violet', 'crimson', 'custom'].indexOf(cfg.captureWindow.chroma) !== -1
            ? cfg.captureWindow.chroma
            : 'green',
        customColor:
          cfg.captureWindow &&
          typeof cfg.captureWindow.customColor === 'string' &&
          /^#[0-9a-fA-F]{6}$/.test(cfg.captureWindow.customColor.trim())
            ? cfg.captureWindow.customColor.trim().toUpperCase()
            : '#00FF00',
      },
    };
  }

  /**
   * Apply per-scene URL query overrides cleanly:
   *   ?mode=live&max=5&font=18&joins=false&gifts=true&follows=false&shares=false
   *   &opacity=0.85&slice=60&art=true&lifetime=12000&lang=ja
   */
  function applyUrlOverrides(cfg, searchString) {
    var params = new URLSearchParams(searchString || window.location.search);

    var max = parseNumParam(params.get('max'), 1, 20);
    if (max !== null) cfg.limits.maxVisibleMessages = Math.round(max);

    var font = parseNumParam(params.get('font'), 10, 32);
    if (font !== null) cfg.typography.fontSizePx = Math.round(font);

    var lifetime = parseNumParam(params.get('lifetime'), 2000, 300000);
    if (lifetime !== null) cfg.limits.messageLifetimeMs = Math.round(lifetime);

    // Speed Control URL overrides (?speedMode=adaptive&dwell=8000&fixedInterval=1000&maxBacklog=15&vipBypass=true)
    if (!cfg.speedControl) {
      cfg.speedControl = {
        mode: 'adaptive',
        targetDwellTimeMs: 8000,
        fixedIntervalMs: 1000,
        maxQueueBacklog: 15,
        vipBypassQueue: true,
      };
    }
    var speedMode = (params.get('speedMode') || '').toLowerCase().trim();
    if (speedMode === 'adaptive' || speedMode === 'realtime' || speedMode === 'fixed') {
      cfg.speedControl.mode = speedMode;
    }
    var dwell = parseNumParam(params.get('dwell'), 3000, 20000);
    if (dwell !== null) cfg.speedControl.targetDwellTimeMs = Math.round(dwell);

    var fixedInt = parseNumParam(params.get('fixedInterval'), 200, 3000);
    if (fixedInt !== null) cfg.speedControl.fixedIntervalMs = Math.round(fixedInt);

    var maxBacklog = parseNumParam(params.get('maxBacklog'), 5, 50);
    if (maxBacklog !== null) cfg.speedControl.maxQueueBacklog = Math.round(maxBacklog);

    var vipBypass = parseBoolParam(params.get('vipBypass'));
    if (vipBypass !== null) cfg.speedControl.vipBypassQueue = vipBypass;

    var opacity = parseNumParam(params.get('opacity'), 0, 1);
    if (opacity !== null) cfg.art.bubbleOpacity = opacity;

    var slice = parseNumParam(params.get('slice'), 0, 240);
    if (slice !== null) {
      var s = Math.round(slice);
      cfg.art.sliceInset = { top: s, right: s, bottom: s, left: s };
    }

    var artFlag = parseBoolParam(params.get('art'));
    if (artFlag !== null) cfg.art.useCustomArt = artFlag;

    var nameplateFlag = parseBoolParam(params.get('nameplate'));
    if (nameplateFlag !== null) cfg.art.nameplate.enabled = nameplateFlag;

    var charm = (params.get('charm') || '').toLowerCase();
    if (charm === 'highlight' || charm === 'all' || charm === 'none') {
      cfg.art.charm.showOn = charm;
    }

    var gifts = parseBoolParam(params.get('gifts'));
    if (gifts !== null) cfg.events.showGift = gifts;

    var follows = parseBoolParam(params.get('follows'));
    if (follows !== null) cfg.events.showFollow = follows;

    var shares = parseBoolParam(params.get('shares'));
    if (shares !== null) cfg.events.showShare = shares;

    var joins = parseBoolParam(params.get('joins'));
    if (joins !== null) cfg.events.showJoin = joins;

    var lang = (params.get('lang') || '').toLowerCase();
    if (lang === 'ja' || lang === 'en') cfg.language = lang;

    var ws = params.get('ws');
    if (ws && /^wss?:\/\//i.test(ws)) cfg.websocket.url = ws;

    return cfg;
  }

  function loadFromLocalStorage() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveToLocalStorage(jsonObj) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(jsonObj));
    } catch (_) {
      // Ignore storage quota or sandbox errors
    }
  }

  function fetchJsonNoCache(url) {
    return fetch(url, { cache: 'no-store' }).then(function (resp) {
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return resp.json();
    });
  }

  function loadEffectiveConfig(baseConfig) {
    var cfg = JSON.parse(JSON.stringify(baseConfig));

    // Try persistent API first (run.py), then static ./config.json, then localStorage
    return fetchJsonNoCache('/api/config')
      .then(function (json) {
        applyPersistentJson(cfg, json);
        applyUrlOverrides(cfg);
        return { config: cfg, source: 'api', rawJson: json };
      })
      .catch(function () {
        return fetchJsonNoCache('./config.json')
          .then(function (json) {
            applyPersistentJson(cfg, json);
            var local = loadFromLocalStorage();
            if (local) applyPersistentJson(cfg, local);
            applyUrlOverrides(cfg);
            return { config: cfg, source: 'file', rawJson: json };
          })
          .catch(function () {
            var local = loadFromLocalStorage();
            if (local) applyPersistentJson(cfg, local);
            applyUrlOverrides(cfg);
            return { config: cfg, source: 'local', rawJson: local };
          });
      });
  }

  function savePersistentConfig(cfg, activeLanguage, sourceClientId) {
    var payload = toPersistentJson(cfg, activeLanguage);
    saveToLocalStorage(payload);

    var headers = { 'Content-Type': 'application/json' };
    if (sourceClientId) {
      headers['X-Client-Id'] = String(sourceClientId);
      payload.sourceClientId = String(sourceClientId);
    }

    return fetch('/api/config', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload),
    })
      .then(function (resp) {
        return resp.json().then(function (result) {
          if (!resp.ok) {
            return {
              ok: false,
              persistedToDisk: false,
              config: payload,
              error: (result && result.error) || 'HTTP ' + resp.status,
            };
          }
          return { ok: true, persistedToDisk: true, config: result.config || payload };
        });
      })
      .catch(function (err) {
        return { ok: true, persistedToDisk: false, config: payload, error: String(err) };
      });
  }

  return {
    applyPersistentJson: applyPersistentJson,
    toPersistentJson: toPersistentJson,
    applyUrlOverrides: applyUrlOverrides,
    loadEffectiveConfig: loadEffectiveConfig,
    savePersistentConfig: savePersistentConfig,
  };
})();
