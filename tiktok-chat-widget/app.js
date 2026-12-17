/**
 * ============================================================================
 * TIKTOK LIVE CHAT WIDGET — CORE ENGINE, WEBSOCKET CLIENT & SIMULATOR
 * ============================================================================
 * Responsibilities:
 *   1. Mode detection (?mode=live vs ?mode=debug)
 *   2. CSS custom property & 2x Retina 9-slice calibration sync
 *   3. Per-asset PNG preloading with graceful CSS/SVG fallbacks
 *   4. Standardized Step-4 WebSocket JSON validation & normalization
 *   5. High-velocity requestAnimationFrame batching & strict DOM pruning
 *   6. Resilient WebSocket client with exponential backoff (1s -> max 15s)
 *   7. Interactive Simulator & Live Art Calibration HUD (?mode=debug only)
 */
(function () {
  'use strict';

  /* --------------------------------------------------------------------------
   * 1. FALLBACK DEFAULTS & CONFIG MERGE
   * ------------------------------------------------------------------------ */
  const DEFAULT_CONFIG = {
    language: 'ja',
    tiktokUsername: '',
    websocket: {
      url: 'ws://localhost:8765',
      reconnectInitialMs: 1000,
      reconnectMaxMs: 15000,
      reconnectMultiplier: 2,
    },
    viewport: {
      width: 450,
      height: 600,
      direction: 'top-down',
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
      mode: 'adaptive',
      targetDwellTimeMs: 8000,
      fixedIntervalMs: 1000,
      maxQueueBacklog: 15,
      vipBypassQueue: true,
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
      useCustomArt: false,
      autoTrimTransparent: true,
      artScale: 2,
      showNineSliceGuidesInDebug: true,
      sliceInset: { top: 92, right: 92, bottom: 92, left: 92 },
      padding: { top: 24, right: 94, bottom: 20, left: 74 },
      artHeightPx: 124,
      bubbleOpacity: 0.94,
      nameplate: { enabled: true, offsetX: 14, offsetY: -14 },
      charm: {
        showOn: 'highlight',
        position: 'top-right',
        sizePx: 52,
        offsetX: -12,
        offsetY: -14,
      },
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
        mod: { mode: 'nine-slice' },
        gift: { mode: 'nine-slice' },
      },
      assets: {
        bubbleDefault: './assets/bubble-default.png',
        bubbleFollower: './assets/bubble-follower.png',
        bubbleVip: './assets/bubble-vip.png',
        bubbleMod: './assets/bubble-mod.png',
        bubbleGift: './assets/bubble-gift.png',
        nameplate: './assets/nameplate.png',
        charm1: './assets/charm-1.png',
        badgeMod: './assets/badge-mod.png',
        badgeSub: './assets/badge-sub.png',
        badgeGifter: './assets/badge-gifter.png',
      },
    },
    typography: {
      fontSizePx: 14,
      usernameFontSizePx: 15,
      usernameAlign: 'left',
      fontWeight: 700,
      textOutlinePx: 0,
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
      usePerUserColors: true,
      applyPaletteToVip: false,
      usePerUserColorPalette: true,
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
    captureWindow: {
      chroma: 'green',
      customColor: '#00FF00',
    },
  };

  function isPlainObject(val) {
    return val !== null && typeof val === 'object' && !Array.isArray(val);
  }

  function deepMerge(base, override) {
    const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
    if (!isPlainObject(override)) return out;
    Object.keys(override).forEach(function (key) {
      const val = override[key];
      if (isPlainObject(val) && isPlainObject(out[key])) {
        out[key] = deepMerge(out[key], val);
      } else if (Array.isArray(val)) {
        out[key] = val.slice();
      } else if (val !== undefined) {
        out[key] = val;
      }
    });
    return out;
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  const initialConfig = deepMerge(DEFAULT_CONFIG, window.WIDGET_CONFIG || {});
  let config = deepClone(initialConfig);

  /* --------------------------------------------------------------------------
   * 2. MODE & DOM REFERENCES
   * ------------------------------------------------------------------------ */
  const urlParams = new URLSearchParams(window.location.search);
  const isLiveMode = (urlParams.get('mode') || 'debug').toLowerCase() === 'live';
  const isDebugMode = !isLiveMode;
  const CHROMA_PRESET_HEX = {
    green: '#00FF00',
    magenta: '#FF00FF',
    blue: '#0000FF',
    violet: '#7F00FF',
    crimson: '#FF0022',
  };
  const VALID_CHROMA_KEYS = ['green', 'magenta', 'blue', 'violet', 'crimson', 'custom'];

  function isValidChromaKey(val) {
    return VALID_CHROMA_KEYS.indexOf(val) !== -1;
  }

  function normalizeChromaHex(val, fallback) {
    const fb = fallback || '#00FF00';
    if (typeof val !== 'string') return fb;
    let s = val.trim();
    if (/^[0-9a-fA-F]{6}$/.test(s)) s = '#' + s;
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fb;
  }

  function resolveChromaHex(chroma, customColor) {
    if (chroma === 'custom') return normalizeChromaHex(customColor, '#00FF00');
    return CHROMA_PRESET_HEX[chroma] || '#00FF00';
  }

  const initialChromaParam = (urlParams.get('chroma') || '').toLowerCase();
  const initialChromaColorParam = normalizeChromaHex(urlParams.get('chromaColor'), '#00FF00');
  const isChromaWindow = isLiveMode && isValidChromaKey(initialChromaParam);
  if (isChromaWindow) {
    document.documentElement.dataset.chroma = initialChromaParam;
    document.documentElement.style.setProperty(
      '--chroma-bg',
      resolveChromaHex(initialChromaParam, initialChromaColorParam)
    );
  }

  const I18N = {
    ja: {
      pageTitle: 'TikTok Live チャットオーバーレイ',
      hudTitle: '設定',
      leftHudTitle: 'テスト・配信',
      rightHudTitle: 'デザイン設定',
      artGuide: 'イラスト',
      liveView: '配信画面',
      hideControls: '設定を隠す',
      showControls: '設定を表示',
      secTest: 'テスト送信',
      btnDefault: '非フォロワー',
      btnFollower: 'フォロワー',
      btnVip: 'VIP / サブスク',
      btnMod: 'モデレーター',
      btnGift: 'アイコン付ギフト',
      btnLong: '長いコメント',
      btnStickerVip: 'VIPステッカー付',
      btnStickerHearts: 'ハート達成ステッカー',
      btnMicro: 'フォロー / 入室',
      btnFlood: '連続テスト',
      btnClear: 'クリア',
      btnReconnect: '再接続',
      btnStopMock: 'プレビュー停止',
      btnStartMock: 'プレビュー開始',
      btnSend: '送信',
      btnResetArt: '画像をリセット',
      btnResetStickers: 'ステッカーをリセット',
      btnResetSizing: 'サイズ・余白をリセット',
      btnResetColors: '色をリセット',
      btnResetLive: '連携をリセット',
      btnResetFlow: '速度・通知をリセット',
      btnResetModeration: '荒らし対策をリセット',
      secAnimations: '動き・アニメーション',
      tipAnimations: 'コメントの登場・ずれる動き・消え方を自由にカスタマイズできます。',
      lblAnimEnabled: 'アニメーションを有効にする',
      tipAnimEnabled: 'オフにすると動きをすべて止めて、一瞬で表示・消去します。',
      lblAnimTicker: '入室・フォロー通知にも適用',
      tipAnimTicker: '上の入室・フォロー通知バーにも同じスピード感を合わせます。',
      lblAnimPreset: '動きのプリセット',
      tipAnimPreset: 'ワンクリックで相性のよい登場・移動・退場の組み合わせに切り替えます。',
      optMotionCuteBouncy: 'ぷるんとかわいく (Cute Bouncy)',
      optMotionWaterfall: 'なめらか滝流し (Smooth Waterfall)',
      optMotionSnappy: 'きびきび横スライド (Snappy Side)',
      optMotionFade: 'ふんわりフェード (Minimal Fade)',
      subAnimEntry: '出るとき（登場）',
      tipAnimEntry: '新しいコメントが画面に現れるときの動きと速さです。',
      subAnimMove: '位置が変わるとき',
      tipAnimMove: '新しいコメントに押されて古いコメントがずれるときの滑らかさです。',
      subAnimExit: '消えるとき（退場）',
      tipAnimExit: '時間が来たり押し出されたコメントが消えるときの動きです。',
      lblAnimStyle: '動き',
      lblAnimEasing: 'なめらかさ',
      lblAnimDuration: '速さ (ms)',
      lblAnimGiftPreset: 'ギフト専用の登場',
      tipAnimGiftPreset: 'ギフト通知だけ別の登場アニメーションに変えられます。',
      lblAnimMoveEnabled: 'スムーズにずらす',
      optAnimInherit: 'チャットと同じ',
      optAnimPop: 'ポップ',
      optAnimSlideDown: '上からスライド',
      optAnimSlideLeft: '右からスライド',
      optAnimSlideRight: '左からスライド',
      optAnimFade: 'フェード',
      optAnimFlipIn: 'くるっと登場',
      optAnimShrink: 'きゅっと縮小',
      optAnimSlideDownExit: '下にスライド',
      optAnimSlideUpExit: '上にスライド',
      optAnimSlideLeftExit: '左にスライド',
      optAnimSlideRightExit: '右にスライド',
      optAnimNone: 'なし',
      optEaseBouncy: '弾む',
      optEaseSmooth: 'なめらか',
      optEaseSnappy: 'きびきび',
      optEaseGentle: 'やさしい',
      optEaseLinear: '一定',
      btnPreviewTransition: '動きをプレビュー (2.2秒)',
      btnResetAnimations: '動きをリセット',
      btnPanicClear: '画面クリア',
      tipPanicClear: '配信画面のコメントと履歴を全部消します（確認ダイアログが出ます）。リロードしても復活しません。',
      panicModalTitle: '画面のコメントをすべて消しますか？',
      panicModalBody: '表示中のチャット・通知・リプレイ履歴をすべて消去します。この操作は取り消せません。',
      btnConfirmPanicClear: '画面をクリア',
      btnReloadArt: 'アート再読込',
      btnOpenArtWardrobe: 'カスタムアートを開く',
      wardrobeTitle: 'カスタムアート選択',
      btnDone: '完了',
      wardrobeNoneTitle: 'デフォルト（オフ）',
      wardrobeNoneSub: 'アートを使わない',
      wardrobeActiveCount: '{active} / {total} 使用中',
      btnImportArt: '+ 画像を追加',
      wardrobeImportSub: 'PNG / WebP / SVG を選択',
      toastArtImported: '画像を追加しました',
      errInvalidArtFile: 'PNG・WebP・SVG ファイルを選択してください',
      lblFontPreset: 'フォントセット',
      optFontCleanCute: 'すっきりキュート (Nunito + Mitr)',
      optFontCozy: 'ゆるかわ手書き (Baloo 2 + Mali)',
      optFontBubbly: 'ぷっくり丸文字 (Fredoka + Itim)',
      optFontMinimal: 'パステルシンプル (Quicksand + Krub)',
      optFontCustom: 'カスタム組み合わせ',
      optFontLocal: 'ローカル専用フォント',
      lblFontEn: '英数字フォント',
      lblFontTh: 'タイ語フォント',
      lblLineHeight: '行の高さ',
      tipLineHeight: '行の間隔を広めにすると、タイ語の声調記号や絵文字が切れずにきれいに見えます。',
      lblLocalFontsOnly: 'ローカルフォントのみ使用',
      tipLocalFontsOnly: 'オフライン環境でも動くよう、Google Fonts を読み込まず assets/fonts/ のみ使います。',
      btnSimEnSample: '英語サンプル',
      btnSimThaiSample: 'タイ語サンプル',
      lblPerUserColors: '視聴者ごとに自動で色を分ける',
      tipPerUserColors: '同じ視聴者には毎回同じパステルカラーが割り当てられます（VIP・モデレーターは専用色を優先）。',
      lblPaletteVip: 'VIP・モデレーターにも適用',
      secModeration: '荒らし・スパム対策',
      tipModeration: '長文カット・URLブロック・NGワード・同じコメントの連投まとめを設定できます。',
      lblMaxMsgLen: '最大文字数',
      lblDupWindow: '連投まとめ時間 (ms)',
      lblBlockLinks: 'URL・リンクを非表示にする',
      lblExemptMods: 'モデレーターは対象外にする',
      lblBlockedWords: 'NGワード（改行またはカンマ区切り）',
      btnRestoreBackup: 'バックアップ復元',
      restoreModalTitle: '前の設定に戻しますか？',
      restoreModalBody: '直前に保存したバックアップ（config.backup.json）から設定を復元します。',
      btnConfirmRestore: 'バックアップを復元',
      toastSynced: '別のタブから設定を同期しました ✓',
      toastRestored: 'バックアップから設定を復元しました ✓',
      toastRestoreFailed: '復元できるバックアップがまだありません。',
      toastArtReloaded: 'アートとフォントを再読込しました ✓',
      toastPanicCleared: '画面と履歴をクリアしました',
      unsavedHint: '未保存の変更があります —「保存して実行」を押してください',
      teleReady: '待機中',
      teleSlowing: '調整中: ',
      teleWaiting: '待機: ',
      teleSkipped: '省略: ',
      tipGuides: '文字の位置あわせ用の点線ガイドをプレビューに表示します（配信には映りません）。',
      tipSticker: 'VIPやハート達成した人のふきだしの角に、かわいいステッカーを貼ります。',
      tipCornerSize: 'ふきだし画像の角が伸びて潰れないようにする範囲です。',
      tipTextSpace: 'ふきだしの内側に余白を作って、文字がイラストに重ならないようにします。',
      tipLikesMilestone: '視聴者がこの回数以上ハート（いいね）を押すと、コメントにハートステッカーが付きます。',
      tipOverlayLock: 'オンにするとゲーム中のクリックがチャットをすり抜けます。動かしたい時はオフにします。',
      tipOverlayExclude: 'オンにすると自分の画面にだけ見え、OBSや配信ソフトの画面キャプチャには映りません。',
      tipStreamFlow: '入室通知のまとめ方や、コメントが速すぎるときの表示ペースを調整します。',
      tipJoinFilter: '配信に入室した人のうち、誰の入室通知を画面の上に出すか選べます。',
      tipJoinBatchMs: '同時に入った人をひとまとめにする待ち時間です（例: 2000ms = 2秒ごと）。',
      tipMicroLifeMs: '画面の上に出る入室・フォロー・シェア通知が消えるまでの時間です。',
      tipSpeedPacing: 'コメントが一気に来たとき、読みやすい速さに自動で調整します。',
      tipSpeedMode: '「自動」は表示数にあわせて滑らかに、「そのまま即時」は遅れなし、「一定のペース」は決まった間隔で表示します。',
      tipTargetDwell: '1つのコメントが画面に残って読める目標時間です。長いほどゆっくり流れます。',
      tipFixedInterval: 'コメントがたくさん来たときに、次のコメントを出すまでの待ち時間です。',
      tipMaxBacklog: '混み合ったときに順番待ちできる最大数です。あふれた古いコメントは省略して遅れを防ぎます。',
      tipVipBypass: 'オンにすると、VIP・モデレーター・ギフトは順番待ちを追い越してすぐ表示されます。',
      btnPresetNew: '新規',
      btnPresetRename: '名称',
      btnPresetDelete: '削除',
      btnPresetOk: '決定',
      btnCancel: 'キャンセル',
      resetModalTitle: 'すべての設定をリセットしますか？',
      resetModalBody: 'サイズ・余白・色・カスタム画像・配信設定がすべて初期値に戻ります。この操作は元に戻せません。',
      btnConfirmResetAll: 'すべてリセット',
      assetGrpBubbles: 'ふきだし',
      assetGrpDeco: '装飾パーツ',
      assetGrpBadges: 'ロールバッジ',
      assetLoaded: '読込済',
      assetMissing: '未追加',
      presetNamePlaceholder: 'プリセット名を入力…',
      btnConnect: '接続開始',
      btnStop: '停止',
      toastWsFailed: 'サーバーに接続できませんでした。run.py を確認してください。',
      toastEnterHandle: 'TikTok ID を入力してください。',
      secBg: '背景',
      bgGrid: '透過',
      bgDark: 'ダーク',
      bgLight: 'ライト',
      bgGreen: 'グリーン',
      tabCustomize: 'カスタマイズ',
      tabOnLive: '配信設定',
      secLive: 'TikTok連携',
      secOverlay: 'デスクトップ表示',
      ovStatusOn: '起動中',
      ovStatusOff: '停止中',
      btnOverlayOpen: 'オーバーレイを表示',
      btnOverlayClose: 'オーバーレイを隠す',
      btnOverlayReset: '位置リセット',
      lblOverlayLock: 'クリック透過でロック',
      lblOverlayExclude: '配信画面に映さない',
      secTransparentLink: '透過リンク (Live Studio用)',
      tipTransparentLink: 'TikTok Live Studio の「リンク」ソースにそのまま貼れる安全な HTTPS 透過リンクを作成します。クロマキー不要でくっきり表示されます。',
      btnTunnelStart: '透過リンクを作成',
      btnTunnelStarting: 'リンクを作成中…',
      btnTunnelStop: '透過リンクを停止',
      btnCopyLink: 'コピー',
      btnCopiedLink: 'コピー完了！',
      tunnelStatusStarting: '作成中…',
      tunnelHintBody: 'TikTok Live Studio の「ソースを追加 → リンク」に貼り付けるだけで自動フィットします。クロマキー不要の完全透過チャットが表示されます。',
      secCaptureWindow: '配信キャプチャ用ウィンドウ',
      tipCaptureWindow: 'ゲームキャプチャを使うときに TikTok Live Studio の「ウィンドウキャプチャ + クロマキー」で読み込む専用ウィンドウです。',
      btnCaptureOpen: 'キャプチャ用ウィンドウを開く',
      btnCaptureClose: 'キャプチャ用ウィンドウを閉じる',
      lblCaptureChroma: 'クロマキー背景色',
      tipCaptureChroma: 'グリーンまたはマゼンタの単色背景で表示します。ゲーム画面の緑には影響しません。',
      optChromaGreen: 'ネオングリーン (#00FF00) ★',
      optChromaMagenta: 'ホットマゼンタ (#FF00FF)',
      optChromaBlue: 'クロマブルー (#0000FF)',
      optChromaViolet: 'エレクトリックバイオレット (#7F00FF)',
      optChromaCrimson: 'クリムゾンレッド (#FF0022)',
      optChromaCustom: 'カスタムカラー…',
      lblUsernameSize: '名前サイズ',
      lblUsernameAlign: '名前の位置',
      tipUsernameAlign: '名前タグを左寄せ・中央・右寄せに配置します（魚などイラスト枠では本体の中央に揃います）。',
      optAlignLeft: '左寄せ',
      optAlignCenter: '中央',
      optAlignRight: '右寄せ',
      lblFontWeight: '文字の太さ',
      tipFontWeight: '太めにすると TikTok Live の動画圧縮でも文字がくっきり読めます。',
      optWeightRegular: 'ふつう',
      optWeightBold: '太め',
      optWeightExtraBold: '極太',
      lblTextOutline: '文字のふちどり',
      tipTextOutline: '文字の後ろにふちどりを入れて、スマホ画面や圧縮配信でも読みやすくします（0pxでオフ）。',
      clrTextOutline: 'ふちどりの色',
      captureHintBody: 'TikTok Live Studio でゲームキャプチャの上に「ウィンドウキャプチャ」を追加し、「TikTok Chat — Stream Capture」を選んでクロマキーをオンにします（最小化せずゲームの裏に置いてください）。',
      hkLock: 'Ctrl+Shift+L ロック',
      hkHide: 'Ctrl+Shift+H 表示切替',
      secStickers: 'ステッカー・名前タグ',
      secSizing: 'サイズ・余白',
      secStyle: 'デザイン・サイズ',
      lblCustomArt: 'カスタム画像',
      lblGuides: '枠ガイド',
      lblNameTag: '名前タグ',
      lblAssets: '/assets/ の画像',
      btnRefresh: '再読込',
      lblSticker: 'ステッカー',
      optVipOnly: 'フォロワーのみ',
      optAll: 'すべて',
      optOff: 'オフ',
      lblCorner: '配置',
      optTopRight: '右上',
      optBottomRight: '右下',
      lblCornerSize: '角のサイズ',
      lblUnlockSides: '上下左右を個別に調整',
      dirTop: '上',
      dirRight: '右',
      dirBottom: '下',
      dirLeft: '左',
      lblTextSpace: '文字の余白',
      lblArtHeight: 'ふきだしの高さ',
      lblTextSize: '文字サイズ',
      lblOpacity: 'ふきだしの濃さ',
      lblUsername: 'TikTok ID',
      lblLikesMilestone: 'ハートの目標数',
      lblMaxMessages: '最大表示数',
      lblColors: '文字・名前の色',
      clrText: 'チャット本文',
      clrName: '非フォロワー名',
      clrFollower: 'フォロワー名',
      clrVip: 'VIP・サブスク名',
      clrMod: 'モデレーター名',
      lblEventToggles: '表示する通知',
      secStreamFlow: 'チャットの流れ・通知',
      lblJoinFilter: '入室を表示する人',
      optJoinAll: 'みんな',
      optJoinFollowers: 'フォロワー・VIPのみ',
      lblJoinBatchMs: '入室をまとめる時間',
      lblMicroLifeMs: '通知の表示時間',
      btnSimJoinRush: '10人入室テスト',
      secSpeedPacing: 'チャットの速さ',
      lblSpeedMode: 'スピード設定',
      optSpeedAdaptive: '自動（スムーズ）',
      optSpeedRealtime: 'そのまま即時',
      optSpeedFixed: '一定のペース',
      lblTargetDwell: '画面に残る時間',
      lblFixedInterval: 'チャットの間隔',
      lblMaxBacklog: '待機できる最大数',
      lblVipBypass: 'VIP・ギフトを優先する',
      btnSimChatBurst: '20件ラッシュテスト',
      togGifts: 'ギフト',
      togFollows: 'フォロー',
      togShares: 'シェア',
      togJoins: '入室',
      btnSave: '保存して実行',
      btnSavedDisk: '保存しました ✓',
      btnSavedLocal: 'ローカル保存 ✓',
      btnCopy: 'コピー',
      btnCopied: '完了 ✓',
      btnReset: 'リセット',
      wsConnecting: '接続中…',
      wsConnected: '接続済み',
      wsOffline: '未接続',
      wsRetryPrefix: '未接続・あと',
      wsRetrySuffix: '秒',
      statusMock: 'プレビュー中',
      statusMockPaused: 'プレビュー停止中',
      statusIdle: 'ID未設定',
      statusWaitingSuffix: ' 待機中…',
      statusConnectingSuffix: ' 接続中…',
      roleMod: 'モデレーター',
      roleSub: 'サブスク',
      roleGifter: 'トップギフター',
      giftSuffix: ' を贈りました',
      giftPrefix: '',
      actionFollow: 'がフォローしました',
      actionShare: 'がシェアしました',
      actionJoin: 'が入室しました',
      langBtnLabel: 'EN',
    },
    en: {
      pageTitle: 'TikTok Live Chat Overlay',
      hudTitle: 'Settings',
      leftHudTitle: 'Preview & Live',
      rightHudTitle: 'Design & Style',
      artGuide: 'Art Guide',
      liveView: 'Live View',
      hideControls: 'Hide Controls',
      showControls: 'Show Controls',
      secTest: 'Test Messages',
      btnDefault: 'Default (Non-F)',
      btnFollower: 'Follower',
      btnVip: 'VIP / Sub',
      btnMod: 'Moderator',
      btnGift: 'Gift with Icon',
      btnLong: 'Long Chat',
      btnStickerVip: 'Msg + VIP Sticker',
      btnStickerHearts: 'Msg + Hearts Sticker',
      btnMicro: 'Follow / Join',
      btnFlood: 'Auto Flood',
      btnClear: 'Clear',
      btnReconnect: 'Reconnect',
      btnStopMock: 'Stop Preview',
      btnStartMock: 'Start Preview',
      btnSend: 'Send',
      btnResetArt: 'Reset Art',
      btnResetStickers: 'Reset Stickers',
      btnResetSizing: 'Reset Sizing',
      btnResetColors: 'Reset Colors',
      btnResetLive: 'Reset Account',
      btnResetFlow: 'Reset Speed & Alerts',
      btnResetModeration: 'Reset Anti-Spam',
      secAnimations: 'Transitions & Animations',
      tipAnimations: 'Customize how messages appear, glide into place, and disappear.',
      lblAnimEnabled: 'Enable Animations',
      tipAnimEnabled: 'Master switch for all bubble transitions. Turn off for instant zero-motion updates.',
      lblAnimTicker: 'Apply to Join/Follow Ticker',
      tipAnimTicker: 'Matches the top join/follow notice bar to your chosen transition speed and feel.',
      lblAnimPreset: 'Motion Style Preset',
      tipAnimPreset: 'One-click curated motion styles for appear, reposition, and disappear.',
      optMotionCuteBouncy: 'Cute Bouncy',
      optMotionWaterfall: 'Smooth Waterfall',
      optMotionSnappy: 'Snappy Side',
      optMotionFade: 'Minimal Fade',
      subAnimEntry: 'Appear (Entry)',
      tipAnimEntry: 'How a brand-new message enters the screen.',
      subAnimMove: 'Reposition (Move)',
      tipAnimMove: 'Smoothly glides existing bubbles when new ones push them down or old ones exit.',
      subAnimExit: 'Disappear (Exit)',
      tipAnimExit: 'How a message leaves when its timer ends or it gets pushed out.',
      lblAnimStyle: 'Style',
      lblAnimEasing: 'Feel',
      lblAnimDuration: 'Speed (ms)',
      lblAnimGiftPreset: 'Gift Entry Override',
      tipAnimGiftPreset: 'Give gift alerts their own special entrance or keep the same style as chat.',
      lblAnimMoveEnabled: 'Smooth Reposition',
      optAnimInherit: 'Same as Chat',
      optAnimPop: 'Pop',
      optAnimSlideDown: 'Slide Down',
      optAnimSlideLeft: 'Slide Left',
      optAnimSlideRight: 'Slide Right',
      optAnimFade: 'Fade',
      optAnimFlipIn: 'Flip In',
      optAnimShrink: 'Shrink',
      optAnimSlideDownExit: 'Slide Down',
      optAnimSlideUpExit: 'Slide Up',
      optAnimSlideLeftExit: 'Slide Left',
      optAnimSlideRightExit: 'Slide Right',
      optAnimNone: 'None',
      optEaseBouncy: 'Bouncy',
      optEaseSmooth: 'Smooth',
      optEaseSnappy: 'Snappy',
      optEaseGentle: 'Gentle',
      optEaseLinear: 'Linear',
      btnPreviewTransition: 'Preview Transition (2.2s)',
      btnResetAnimations: 'Reset Transitions',
      btnPanicClear: 'Clear Screen',
      tipPanicClear: 'Wipes all messages on screen and clears replay history after a 1-step confirmation.',
      panicModalTitle: 'Clear all messages from screen?',
      panicModalBody: 'This will remove all visible chats, notices, and replay history. This cannot be undone.',
      btnConfirmPanicClear: 'Clear Screen',
      btnReloadArt: 'Reload Art',
      btnOpenArtWardrobe: 'Open Custom Art',
      wardrobeTitle: 'Custom Art Wardrobe',
      btnDone: 'Done',
      wardrobeNoneTitle: 'Default (Off)',
      wardrobeNoneSub: 'Use built-in pastel',
      wardrobeActiveCount: '{active} / {total} active',
      btnImportArt: '+ Import Image',
      wardrobeImportSub: 'Choose PNG / WebP / SVG',
      toastArtImported: 'Image imported & equipped',
      errInvalidArtFile: 'Please select a PNG, WebP, or SVG image',
      lblFontPreset: 'Font Preset',
      optFontCleanCute: 'Clean Cute (Nunito + Mitr)',
      optFontCozy: 'Cozy Handwriting (Baloo 2 + Mali)',
      optFontBubbly: 'Soft Bubbly (Fredoka + Itim)',
      optFontMinimal: 'Pastel Minimal (Quicksand + Krub)',
      optFontCustom: 'Custom Pair',
      optFontLocal: 'Custom Local',
      lblFontEn: 'English Font',
      lblFontTh: 'Thai Font',
      lblLineHeight: 'Line Height',
      tipLineHeight: 'Gives extra vertical room so stacked Thai tone marks and emojis never clip.',
      lblLocalFontsOnly: 'Local Fonts Only',
      tipLocalFontsOnly: 'Skips Google Fonts CDN and loads fonts strictly from your local assets/fonts/ folder.',
      btnSimEnSample: 'Test English',
      btnSimThaiSample: 'Test Thai',
      lblPerUserColors: 'Per-Viewer Colors',
      tipPerUserColors: 'Gives each viewer a consistent pastel name color (VIP & Mod keep their tier colors by default).',
      lblPaletteVip: 'Apply Palette to VIP / Mod',
      secModeration: 'Moderation & Anti-Spam',
      tipModeration: 'Protects your overlay from long walls of text, links, blocked words, and repeat spam.',
      lblMaxMsgLen: 'Max Message Length',
      lblDupWindow: 'Duplicate Window (ms)',
      lblBlockLinks: 'Block Links & URLs',
      lblExemptMods: 'Exempt Moderators',
      lblBlockedWords: 'Blocked Words (comma or newline separated)',
      btnRestoreBackup: 'Restore Backup',
      restoreModalTitle: 'Restore previous backup?',
      restoreModalBody: 'This replaces your current settings with the last saved backup (config.backup.json).',
      btnConfirmRestore: 'Restore Backup',
      toastSynced: 'Settings synced ✓',
      toastRestored: 'Backup restored ✓',
      toastRestoreFailed: 'No backup file is available to restore yet.',
      toastArtReloaded: 'Art & fonts reloaded ✓',
      toastPanicCleared: 'Screen & replay buffer cleared',
      unsavedHint: 'Unsaved changes — click "Save & Run" to apply',
      teleReady: 'Ready',
      teleSlowing: 'Slowing: ',
      teleWaiting: 'Waiting: ',
      teleSkipped: 'Skipped: ',
      tipGuides: 'Shows dashed helper lines in preview so you can line up your text easily. Hidden when live.',
      tipSticker: 'Adds a cute corner sticker for VIPs or viewers who hit the hearts goal.',
      tipCornerSize: 'Keeps rounded frame corners crisp so they never stretch or warp.',
      tipTextSpace: 'Pushes text inward so words stay neatly inside your artwork.',
      tipLikesMilestone: 'How many hearts a viewer taps to unlock the heart sticker on their chat.',
      tipOverlayLock: 'Locks the overlay in place so your game clicks pass straight through it.',
      tipOverlayExclude: 'Lets you see chat on your monitor without OBS or Live Studio recording it.',
      tipStreamFlow: 'Controls join notices at the top and keeps fast chats easy to read.',
      tipJoinFilter: 'Pick who pops up in the small notice bar when they enter your stream.',
      tipJoinBatchMs: 'Bundles lots of people joining at once into one neat line instead of flooding.',
      tipMicroLifeMs: 'How long join, follow, and share notices stay at the top before fading out.',
      tipSpeedPacing: 'Slows down super busy chat bursts so you can actually read every message.',
      tipSpeedMode: 'Auto adjusts smoothly to your chat size, Instant shows right away, Steady Pace uses a set wait.',
      tipTargetDwell: 'How long you want each comment to stay readable before newer ones push it away.',
      tipFixedInterval: 'Exact pause between each message when lots of people chat at once.',
      tipMaxBacklog: 'How many extra chats wait in line during a flood. Older waiting ones get skipped so chat stays fresh.',
      tipVipBypass: 'Lets VIPs, Mods, and Gifts skip the line so you never miss them.',
      btnPresetNew: 'New',
      btnPresetRename: 'Rename',
      btnPresetDelete: 'Delete',
      btnPresetOk: 'OK',
      btnCancel: 'Cancel',
      resetModalTitle: 'Reset all settings?',
      resetModalBody: 'This will reset every setting—sizing, colors, custom art, and on-live options—back to defaults.',
      btnConfirmResetAll: 'Reset Everything',
      assetGrpBubbles: 'Chat Bubbles',
      assetGrpDeco: 'Decorations',
      assetGrpBadges: 'Role Badges',
      assetLoaded: 'Loaded',
      assetMissing: 'Missing',
      presetNamePlaceholder: 'Preset name…',
      btnConnect: 'Connect',
      btnStop: 'Stop',
      toastWsFailed: 'Connection failed. Make sure run.py is running.',
      toastEnterHandle: 'Please enter a TikTok @username first.',
      secBg: 'Background',
      bgGrid: 'Grid',
      bgDark: 'Dark',
      bgLight: 'Light',
      bgGreen: 'Green',
      tabCustomize: 'Customize',
      tabOnLive: 'On-Live',
      secLive: 'TikTok Live',
      secOverlay: 'Desktop Overlay',
      ovStatusOn: 'Running',
      ovStatusOff: 'Off',
      btnOverlayOpen: 'Show Overlay',
      btnOverlayClose: 'Hide Overlay',
      btnOverlayReset: 'Reset Position',
      lblOverlayLock: 'Lock (Click-Through)',
      lblOverlayExclude: 'Hide from Capture',
      secTransparentLink: 'Transparent Link (Live Studio)',
      tipTransparentLink: 'Creates a temporary HTTPS link for TikTok Live Studio\'s Link source — 100% transparent background with zero Chroma Key needed.',
      btnTunnelStart: 'Start Transparent Link',
      btnTunnelStarting: 'Creating Link…',
      btnTunnelStop: 'Stop Transparent Link',
      btnCopyLink: 'Copy',
      btnCopiedLink: 'Copied!',
      tunnelStatusStarting: 'Starting…',
      tunnelHintBody: 'Just paste into TikTok Live Studio → Add Source → Link — it auto-fits any box size with 100% transparency (no Chroma Key or manual sizing needed).',
      secCaptureWindow: 'Stream Capture Window',
      tipCaptureWindow: 'Opens a normal Chroma Key window so TikTok Live Studio can capture chat above Game Capture via Window Capture.',
      btnCaptureOpen: 'Open Capture Window',
      btnCaptureClose: 'Close Capture Window',
      lblCaptureChroma: 'Chroma Key Color',
      tipCaptureChroma: 'Solid key color behind chat bubbles. Only affects this Window Capture source — never your game.',
      optChromaGreen: 'Neon Green (#00FF00) ★',
      optChromaMagenta: 'Hot Magenta (#FF00FF)',
      optChromaBlue: 'Chroma Blue (#0000FF)',
      optChromaViolet: 'Electric Violet (#7F00FF)',
      optChromaCrimson: 'Crimson Red (#FF0022)',
      optChromaCustom: 'Custom Color…',
      lblUsernameSize: 'Username Size',
      lblUsernameAlign: 'Username Position',
      tipUsernameAlign: 'Align viewer names Left, Center, or Right (Center aligns neatly over the main body of mascot bubbles).',
      optAlignLeft: 'Left',
      optAlignCenter: 'Center',
      optAlignRight: 'Right',
      lblFontWeight: 'Font Weight',
      tipFontWeight: 'Thicker letter strokes stay crisp and readable after TikTok Live video compression.',
      optWeightRegular: 'Regular',
      optWeightBold: 'Bold',
      optWeightExtraBold: 'Extra Bold',
      lblTextOutline: 'Text Outline',
      tipTextOutline: 'Adds a crisp outer stroke behind letters for phone readability (0px = off).',
      clrTextOutline: 'Outline Color',
      captureHintBody: 'In TikTok Live Studio, add Window Capture above Game Capture, select "TikTok Chat — Stream Capture", and turn on Chroma Key (keep window open behind your game — do not minimize).',
      hkLock: 'Ctrl+Shift+L Lock',
      hkHide: 'Ctrl+Shift+H Hide/Show',
      secStickers: 'Stickers & Name Tag',
      secSizing: 'Sizing & Spacing',
      secStyle: 'Style & Sizing',
      lblCustomArt: 'Custom Art',
      lblGuides: 'Corner Guides',
      lblNameTag: 'Name Tag',
      lblAssets: 'Files in /assets/',
      btnRefresh: 'Refresh',
      lblSticker: 'Sticker',
      optVipOnly: 'Followers Only',
      optAll: 'All Messages',
      optOff: 'Off',
      lblCorner: 'Corner',
      optTopRight: 'Top Right',
      optBottomRight: 'Bottom Right',
      lblCornerSize: 'Corner Size',
      lblUnlockSides: 'Adjust each side separately',
      dirTop: 'Top',
      dirRight: 'Right',
      dirBottom: 'Bottom',
      dirLeft: 'Left',
      lblTextSpace: 'Text Space',
      lblArtHeight: 'Bubble Height',
      lblTextSize: 'Text Size',
      lblOpacity: 'Bubble Opacity',
      lblUsername: 'TikTok @username',
      lblLikesMilestone: 'Hearts Goal',
      lblMaxMessages: 'Max Messages',
      lblColors: 'Colors',
      clrText: 'Chat Text',
      clrName: 'Non-Follower Name',
      clrFollower: 'Follower Name',
      clrVip: 'VIP / Sub Name',
      clrMod: 'Moderator Name',
      lblEventToggles: 'Show Events',
      secStreamFlow: 'Chat Flow & Alerts',
      lblJoinFilter: 'Who Shows on Join',
      optJoinAll: 'All Viewers',
      optJoinFollowers: 'Followers & VIPs Only',
      lblJoinBatchMs: 'Group Joins Every (ms)',
      lblMicroLifeMs: 'Notice Stay Time (ms)',
      btnSimJoinRush: 'Test 10 Joins',
      secSpeedPacing: 'Chat Speed',
      lblSpeedMode: 'Speed Style',
      optSpeedAdaptive: 'Auto (Smooth)',
      optSpeedRealtime: 'Instant',
      optSpeedFixed: 'Steady Pace',
      lblTargetDwell: 'Time on Screen',
      lblFixedInterval: 'Wait Between Chats',
      lblMaxBacklog: 'Max Waiting Chats',
      lblVipBypass: 'Show VIP & Gifts First',
      btnSimChatBurst: 'Test Fast Chat (20)',
      togGifts: 'Gifts',
      togFollows: 'Follows',
      togShares: 'Shares',
      togJoins: 'Joins',
      btnSave: 'Save & Run',
      btnSavedDisk: 'Saved ✓',
      btnSavedLocal: 'Saved Locally ✓',
      btnCopy: 'Copy',
      btnCopied: 'Copied ✓',
      btnReset: 'Reset',
      wsConnecting: 'Connecting…',
      wsConnected: 'Connected',
      wsOffline: 'Offline',
      wsRetryPrefix: 'Offline · retry ',
      wsRetrySuffix: 's',
      statusMock: 'Preview Active',
      statusMockPaused: 'Preview Stopped',
      statusIdle: 'No @username',
      statusWaitingSuffix: ' waiting…',
      statusConnectingSuffix: ' connecting…',
      roleMod: 'Moderator',
      roleSub: 'Subscriber',
      roleGifter: 'Top Gifter',
      giftSuffix: '',
      giftPrefix: 'sent ',
      actionFollow: 'followed the LIVE',
      actionShare: 'shared the stream',
      actionJoin: 'joined',
      langBtnLabel: '日本語',
    },
  };

  function resolveInitialLanguage() {
    const paramLang = (urlParams.get('lang') || '').toLowerCase();
    if (paramLang === 'ja' || paramLang === 'en') return paramLang;
    try {
      const saved = (window.localStorage.getItem('widget_lang') || '').toLowerCase();
      if (saved === 'ja' || saved === 'en') return saved;
    } catch (_) {
      // Ignore storage access restrictions
    }
    return config.language === 'en' ? 'en' : 'ja';
  }

  let currentLang = resolveInitialLanguage();

  function t(key) {
    const dict = I18N[currentLang] || I18N.ja;
    return dict[key] !== undefined ? dict[key] : (I18N.en[key] || key);
  }

  function applyLanguage() {
    document.documentElement.lang = currentLang;
    document.title = t('pageTitle');

    if (!isDebugMode) return;

    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });

    const langBtn = document.getElementById('btn-lang-toggle');
    if (langBtn) langBtn.textContent = t('langBtnLabel');

    if (dom.btnToggleHud && dom.appShell) {
      const collapsed = dom.appShell.classList.contains('hud-collapsed');
      dom.btnToggleHud.textContent = collapsed ? t('showControls') : t('hideControls');
    }

    refreshWsStatusLabel();
  }

  document.documentElement.dataset.mode = isLiveMode ? 'live' : 'debug';

  const dom = {
    root: document.documentElement,
    appShell: document.getElementById('app-shell'),
    stage: document.getElementById('widget-stage'),
    stageSizePill: document.getElementById('stage-size-pill'),
    feed: document.getElementById('chat-feed'),
    microTicker: document.getElementById('micro-ticker'),
    wsStatusPill: document.getElementById('ws-status-pill'),
    wsStatusText: document.getElementById('ws-status-text'),
    domCountValue: document.getElementById('dom-count-value'),
    btnToggleHud: document.getElementById('btn-toggle-hud'),
    debugHud: document.getElementById('debug-hud'),
  };

  /* --------------------------------------------------------------------------
   * 3. SAFE UTILITIES (Grapheme truncation, Anti-Spam, FNV-1a Hash, Cache Bust)
   * ------------------------------------------------------------------------ */
  const thisClientId = 'cli_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
  let assetVersion = Date.now();

  function getAssetUrl(rawPath) {
    if (!rawPath || typeof rawPath !== 'string') return rawPath;
    const trimmed = rawPath.trim();
    if (/^(https?:|data:|blob:)/i.test(trimmed)) {
      return trimmed;
    }
    const base = trimmed.split('?')[0];
    return base + '?v=' + assetVersion;
  }

  function clampNumber(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
  }

  function cleanMessageText(raw) {
    return String(raw == null ? '' : raw)
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const graphemeSegmenter =
    typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
      : null;

  function truncateGraphemeSafe(str, maxLen) {
    const text = String(str == null ? '' : str);
    const limit = Math.max(1, Math.floor(Number(maxLen) || 160));
    if (graphemeSegmenter) {
      let count = 0;
      let out = '';
      for (const part of graphemeSegmenter.segment(text)) {
        if (count >= limit) {
          return out + '…';
        }
        out += part.segment;
        count += 1;
      }
      return out;
    }
    const points = Array.from(text);
    if (points.length <= limit) return text;
    return points.slice(0, limit).join('') + '…';
  }

  const LINK_BLOCK_RE =
    /(?:https?:\/\/\S+|www\.\S+|(?:^|[\s(["'/@])[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|net|org|io|gg|xyz|co|me|th)(?:\/[^\s]*|(?=$|[\s.,!?;:)\]"'])))/i;

  function isMessageBlocked(cleanedText, tier) {
    const mod = isPlainObject(config.moderation) ? config.moderation : {};
    if (mod.exemptModsFromFilter !== false && tier === 'mod') {
      return false;
    }
    if (!cleanedText) return false;
    if (mod.blockLinks !== false) {
      try {
        if (LINK_BLOCK_RE.test(cleanedText)) return true;
      } catch (_) {}
    }
    const patterns = Array.isArray(mod.blockedPatterns) ? mod.blockedPatterns : [];
    if (patterns.length > 0) {
      const lower = cleanedText.toLowerCase();
      for (let i = 0; i < patterns.length; i++) {
        try {
          const pat = String(patterns[i] || '').trim().toLowerCase();
          if (pat && lower.indexOf(pat) !== -1) {
            return true;
          }
        } catch (_) {}
      }
    }
    return false;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function pickUsernameColor(user) {
    const c = config.colors || {};
    const tier = user.tier || 'default';
    const isVipOrMod =
      tier === 'mod' || tier === 'vip' || user.isMod || user.isSub || user.isTopGifter;
    const usePerUser = Boolean(
      c.usePerUserColors !== undefined ? c.usePerUserColors : c.usePerUserColorPalette
    );
    const palette = Array.isArray(c.usernamePalette) && c.usernamePalette.length > 0 ? c.usernamePalette : null;

    if (isVipOrMod) {
      if (usePerUser && c.applyPaletteToVip && palette) {
        const key = String(user.id || user.uniqueId || user.nickname || 'viewer');
        return palette[hashString(key) % palette.length];
      }
      if (tier === 'mod' || user.isMod) return c.usernameMod;
      if (user.isTopGifter) return c.usernameGifter;
      return c.usernameSub;
    }

    if (usePerUser && palette) {
      const key = String(user.id || user.uniqueId || user.nickname || 'viewer');
      return palette[hashString(key) % palette.length];
    }

    if (tier === 'follower' || user.isFollower) {
      return c.usernameFollower || c.usernameDefault;
    }
    return c.usernameDefault;
  }

  const FONT_PRESETS = {
    clean_cute: { english: 'Nunito', thai: 'Mitr' },
    cozy_handwriting: { english: 'Baloo 2', thai: 'Mali' },
    soft_bubbly: { english: 'Fredoka', thai: 'Itim' },
    pastel_minimal: { english: 'Quicksand', thai: 'Krub' },
  };
  const THAI_FONT_FAMILIES = new Set(['Mali', 'Itim', 'Mitr', 'Kodchasan', 'Krub']);

  const ANIM_EASING_CURVES = {
    smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
    bouncy: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    snappy: 'cubic-bezier(0.16, 1, 0.3, 1)',
    gentle: 'cubic-bezier(0.4, 0, 0.2, 1)',
    linear: 'linear',
  };

  const ANIM_MOTION_PRESETS = {
    cute_bouncy: {
      entry: { preset: 'pop', durationMs: 320, easing: 'bouncy' },
      move: { enabled: true, durationMs: 280, easing: 'bouncy' },
      exit: { preset: 'shrink', durationMs: 220, easing: 'gentle' },
    },
    smooth_waterfall: {
      entry: { preset: 'slide-down', durationMs: 300, easing: 'smooth' },
      move: { enabled: true, durationMs: 280, easing: 'smooth' },
      exit: { preset: 'slide-down', durationMs: 240, easing: 'gentle' },
    },
    snappy_side: {
      entry: { preset: 'slide-left', durationMs: 220, easing: 'snappy' },
      move: { enabled: true, durationMs: 200, easing: 'snappy' },
      exit: { preset: 'slide-left', durationMs: 180, easing: 'snappy' },
    },
    minimal_fade: {
      entry: { preset: 'fade', durationMs: 200, easing: 'gentle' },
      move: { enabled: true, durationMs: 220, easing: 'gentle' },
      exit: { preset: 'fade', durationMs: 200, easing: 'gentle' },
    },
  };

  function getAnimationsConfig() {
    const def = DEFAULT_CONFIG.animations;
    const raw = isPlainObject(config.animations) ? config.animations : def;
    const entry = isPlainObject(raw.entry) ? raw.entry : def.entry;
    const move = isPlainObject(raw.move) ? raw.move : def.move;
    const exit = isPlainObject(raw.exit) ? raw.exit : def.exit;
    return {
      enabled: raw.enabled !== false,
      preset: raw.preset || def.preset,
      entry: {
        preset: entry.preset || def.entry.preset,
        durationMs: clampNumber(entry.durationMs, 0, 1500, def.entry.durationMs),
        easing: ANIM_EASING_CURVES[entry.easing] ? entry.easing : def.entry.easing,
      },
      move: {
        enabled: move.enabled !== false,
        durationMs: clampNumber(move.durationMs, 0, 1500, def.move.durationMs),
        easing: ANIM_EASING_CURVES[move.easing] ? move.easing : def.move.easing,
      },
      exit: {
        preset: exit.preset || def.exit.preset,
        durationMs: clampNumber(exit.durationMs, 0, 1500, def.exit.durationMs),
        easing: ANIM_EASING_CURVES[exit.easing] ? exit.easing : def.exit.easing,
      },
      giftEntryPreset: raw.giftEntryPreset || 'inherit',
      applyToMicroTicker: raw.applyToMicroTicker !== false,
    };
  }

  function resolveEntryPreset(event, anim) {
    if (!anim.enabled || (event && event.isReplay)) return 'none';
    if (event && event.type === 'gift' && anim.giftEntryPreset && anim.giftEntryPreset !== 'inherit') {
      return anim.giftEntryPreset;
    }
    return anim.entry.preset || 'pop';
  }

  function resolveExitEasingCurve(anim) {
    // Bounce Inversion Guard: never apply overshoot curve to shrink exit
    if (anim.exit.preset === 'shrink' && anim.exit.easing === 'bouncy') {
      return ANIM_EASING_CURVES.gentle;
    }
    return ANIM_EASING_CURVES[anim.exit.easing] || ANIM_EASING_CURVES.gentle;
  }

  function detectFontFormat(filename) {
    const lower = String(filename || '').toLowerCase();
    if (lower.endsWith('.woff2')) return 'woff2';
    if (lower.endsWith('.otf')) return 'opentype';
    return 'truetype';
  }

  function syncGoogleFontsLink() {
    const link = document.getElementById('google-fonts-link');
    if (!link) return;
    const localOnly = Boolean(config.fonts && config.fonts.useLocalFontsOnly);
    link.disabled = localOnly;
  }

  function scanAndRegisterLocalFonts() {
    syncGoogleFontsLink();
    fetch('/api/fonts', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        const files = data && Array.isArray(data.fonts) ? data.fonts : [];
        let styleEl = document.getElementById('dynamic-local-fonts');
        if (!styleEl) {
          styleEl = document.createElement('style');
          styleEl.id = 'dynamic-local-fonts';
          document.head.appendChild(styleEl);
        }

        const fCfg = isPlainObject(config.fonts) ? config.fonts : {};
        const customEnTarget = String(fCfg.customEnglishFile || 'custom-en.ttf').toLowerCase();
        const customThTarget = String(fCfg.customThaiFile || 'custom-th.ttf').toLowerCase();

        const rules = [];
        let foundCustomEn = null;
        let foundCustomTh = null;

        files.forEach(function (fname) {
          const lower = String(fname || '').toLowerCase();
          const url = getAssetUrl('./assets/fonts/' + fname);
          const fmt = detectFontFormat(fname);

          if (lower === customEnTarget || (!foundCustomEn && (lower.startsWith('custom-en.') || lower.startsWith('custom.')))) {
            foundCustomEn = { url: url, fmt: fmt };
          }
          if (lower === customThTarget || (!foundCustomTh && lower.startsWith('custom-th.'))) {
            foundCustomTh = { url: url, fmt: fmt };
          }

          // Local override for any bundled named font (e.g. Nunito.ttf, Mitr.otf)
          const stem = fname.replace(/\.(ttf|otf|woff2)$/i, '').replace(/[-_]+/g, ' ').trim();
          const matchedFamily = [
            'Nunito', 'Quicksand', 'Fredoka', 'Varela Round', 'Baloo 2',
            'Mali', 'Itim', 'Mitr', 'Kodchasan', 'Krub',
          ].find(function (fam) {
            return fam.toLowerCase() === stem.toLowerCase() || stem.toLowerCase().indexOf(fam.toLowerCase()) === 0;
          });
          if (matchedFamily) {
            const unicodeRange = THAI_FONT_FAMILIES.has(matchedFamily) ? ' unicode-range: U+0E00-0E7F;' : '';
            rules.push(
              '@font-face { font-family: "' + matchedFamily + '"; src: url("' + url.replace(/"/g, '\\"') + '") format("' + fmt + '"); font-display: swap;' + unicodeRange + ' }'
            );
          }
        });

        if (foundCustomEn) {
          rules.push(
            '@font-face { font-family: "CustomLocalEN"; src: url("' + foundCustomEn.url.replace(/"/g, '\\"') + '") format("' + foundCustomEn.fmt + '"); font-display: swap; }'
          );
        }
        if (foundCustomTh) {
          rules.push(
            '@font-face { font-family: "CustomLocalTH"; src: url("' + foundCustomTh.url.replace(/"/g, '\\"') + '") format("' + foundCustomTh.fmt + '"); font-display: swap; unicode-range: U+0E00-0E7F; }'
          );
        }

        styleEl.textContent = rules.join('\n');
      })
      .catch(function () {
        // Static-only mode without /api/fonts
      });
  }

  /**
   * Builds crisp inline SVG fallback icons via createElementNS (zero innerHTML).
   */
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICON_PATHS = {
    mod: 'M12 2L4 5v6c0 5.25 3.4 10.16 8 11.5 4.6-1.34 8-6.25 8-11.5V5l-8-3zm-1 13.5l-3.5-3.5 1.4-1.4L11 12.7l4.6-4.6 1.4 1.4-6 6z',
    sub: 'M12 2.5l2.9 5.88 6.5.95-4.7 4.58 1.11 6.47L12 17.32l-5.81 3.06 1.11-6.47-4.7-4.58 6.5-.95L12 2.5z',
    gifter: 'M5 17h14v2H5v-2zm13.8-2H5.2L3 7l4.8 3.2L12 4l4.2 6.2L21 7l-2.2 8z',
    charm: 'M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z',
    gift: 'M20 7h-2.18A3 3 0 0 0 12 4.1 3 3 0 0 0 6.18 7H4a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8h1a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1zm-5-2a1 1 0 1 1 0 2h-2V6a1 1 0 0 1 2-1zM9 5a1 1 0 0 1 2 1v1H9a1 1 0 1 1 0-2zm2 14H7v-7h4v7zm6 0h-4v-7h4v7zm2-9H5V9h14v1z',
    follow: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
    share: 'M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11A2.99 2.99 0 0 0 21 5a3 3 0 1 0-5.91.7L8.04 9.81A3 3 0 1 0 6 15a2.99 2.99 0 0 0 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65a2.92 2.92 0 1 0 2.92-2.92z',
    join: 'M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8L12 2zm6 13l.9 2.6L21.5 18.5 18.9 19.4 18 22l-.9-2.6-2.6-.9 2.6-.9L18 15z',
  };

  function createSvgIcon(name) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', ICON_PATHS[name] || ICON_PATHS.charm);
    svg.appendChild(path);
    return svg;
  }

  /* --------------------------------------------------------------------------
   * 4. PER-ASSET 2x PNG LOADER WITH GRACEFUL FALLBACKS
   * ------------------------------------------------------------------------ */
  const ASSET_MANIFEST = [
    { key: 'bubbleDefault', group: 'bubbles', ja: '非フォロワー枠', en: 'Non-Follower Bubble', label: 'bubble-default.png', sizeHint: '800 × 240 px (2x PNG)', htmlClass: 'art-ready-bubble-default', cssVar: '--art-bubble-default' },
    { key: 'bubbleFollower', group: 'bubbles', ja: 'フォロワー枠', en: 'Follower Bubble', label: 'bubble-follower.png', sizeHint: '800 × 240 px (2x PNG)', htmlClass: 'art-ready-bubble-follower', cssVar: '--art-bubble-follower' },
    { key: 'bubbleVip', group: 'bubbles', ja: 'VIP・サブスク枠', en: 'VIP / Sub Bubble', label: 'bubble-vip.png', sizeHint: '800 × 240 px (2x PNG)', htmlClass: 'art-ready-bubble-vip', cssVar: '--art-bubble-vip' },
    { key: 'bubbleMod', group: 'bubbles', ja: 'モデレーター枠', en: 'Moderator Bubble', label: 'bubble-mod.png', sizeHint: '800 × 240 px (2x PNG)', htmlClass: 'art-ready-bubble-mod', cssVar: '--art-bubble-mod' },
    { key: 'charmVip', group: 'deco', ja: 'VIPステッカー', en: 'VIP Corner Charm', label: 'charm-vip.png', sizeHint: '200 × 200 px (2x PNG)', htmlClass: 'art-ready-charm-vip', cssVar: '--art-charm-vip' },
    { key: 'charmHearts', group: 'deco', ja: 'ハート達成ステッカー', en: 'Hearts Milestone Charm', label: 'charm-hearts.png', sizeHint: '200 × 200 px (2x PNG)', htmlClass: 'art-ready-charm-hearts', cssVar: '--art-charm-hearts' },
    { key: 'badgeMod', group: 'badges', ja: 'モデレーターバッジ', en: 'Moderator Badge', label: 'badge-mod.png', sizeHint: '128 × 128 px (2x PNG)', htmlClass: null, cssVar: null },
    { key: 'badgeSub', group: 'badges', ja: 'サブスクバッジ', en: 'Subscriber Badge', label: 'badge-sub.png', sizeHint: '128 × 128 px (2x PNG)', htmlClass: null, cssVar: null },
    { key: 'badgeGifter', group: 'badges', ja: 'トップギフターバッジ', en: 'Top Gifter Badge', label: 'badge-gifter.png', sizeHint: '128 × 128 px (2x PNG)', htmlClass: null, cssVar: null },
  ];

  const ASSET_SLOT_STEMS = {
    bubbleDefault: 'bubble-default',
    bubbleFollower: 'bubble-follower',
    bubbleVip: 'bubble-vip',
    bubbleMod: 'bubble-mod',
    charmVip: 'charm-vip',
    charmHearts: 'charm-hearts',
    badgeMod: 'badge-mod',
    badgeSub: 'badge-sub',
    badgeGifter: 'badge-gifter',
  };

  const assetStatus = {};
  const assetVariantsMap = {};
  const resolvedAssetUrls = {};
  const resolvedAssetDims = {};
  let assetProbeGeneration = 0;
  let activeWardrobeSlotKey = 'bubbleDefault';

  function revokeTrimmedUrl(key) {
    const prev = resolvedAssetUrls[key];
    if (prev && prev.indexOf('blob:') === 0) {
      try {
        URL.revokeObjectURL(prev);
      } catch (_) {}
    }
    delete resolvedAssetUrls[key];
  }

  /**
   * Trims excess transparent margin from hand-drawn PNGs (e.g., an artist
   * exporting a bubble centered on a 1280x1280 canvas) so 9-slice & overlay
   * layers never slice empty alpha space.
   */
  function trimTransparentPadding(img, callback) {
    if (!config.art.autoTrimTransparent) {
      callback(null);
      return;
    }

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) {
      callback(null);
      return;
    }

    let canvas;
    let ctx;
    let data;
    try {
      canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        callback(null);
        return;
      }
      ctx.drawImage(img, 0, 0);
      data = ctx.getImageData(0, 0, w, h).data;
    } catch (_) {
      // Canvas tainted (e.g. file:// origin) — safely fall back to raw URL
      callback(null);
      return;
    }

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < h; y++) {
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[rowOffset + x * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    // Image is completely blank or already tightly cropped
    if (maxX < minX || maxY < minY) {
      callback(null);
      return;
    }

    const pad = 2;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(w - cropX, maxX - minX + 1 + pad * 2);
    const cropH = Math.min(h - cropY, maxY - minY + 1 + pad * 2);

    const trimmedEnough = cropX > 4 || cropY > 4 || (w - (cropX + cropW)) > 4 || (h - (cropY + cropH)) > 4;
    if (!trimmedEnough) {
      callback(null);
      return;
    }

    const out = document.createElement('canvas');
    out.width = cropW;
    out.height = cropH;
    const outCtx = out.getContext('2d');
    if (!outCtx) {
      callback(null);
      return;
    }
    outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

    if (typeof out.toBlob === 'function') {
      out.toBlob(function (blob) {
        if (blob) {
          callback({ url: URL.createObjectURL(blob), width: cropW, height: cropH });
        } else {
          callback({ url: out.toDataURL('image/png'), width: cropW, height: cropH });
        }
      }, 'image/png');
    } else {
      callback({ url: out.toDataURL('image/png'), width: cropW, height: cropH });
    }
  }

  function isAssetEnabled(key) {
    const map = config.art && config.art.enabledAssets;
    if (!map || typeof map[key] !== 'boolean') return true;
    return map[key];
  }

  function isAssetActive(key) {
    return Boolean(config.art.useCustomArt && assetStatus[key] === 'loaded' && isAssetEnabled(key));
  }

  function syncAssetClasses() {
    ASSET_MANIFEST.forEach(function (item) {
      if (item.htmlClass) {
        dom.root.classList.toggle(item.htmlClass, isAssetActive(item.key));
      }
    });
  }

  function clearCustomArtClasses() {
    ASSET_MANIFEST.forEach(function (item) {
      assetStatus[item.key] = 'fallback';
      revokeTrimmedUrl(item.key);
      delete resolvedAssetDims[item.key];
      if (item.htmlClass) {
        dom.root.classList.remove(item.htmlClass);
      }
    });
  }

  function probeCustomAssets(bustCache) {
    assetProbeGeneration += 1;
    const gen = assetProbeGeneration;

    if (bustCache === true) {
      assetVersion = Date.now();
    } else if (typeof bustCache === 'number' && Number.isFinite(bustCache)) {
      assetVersion = bustCache;
    }

    if (!config.art.useCustomArt) {
      clearCustomArtClasses();
      applyVisualConfig();
      refreshActiveBadges();
      renderAssetStatusPanel();
      return;
    }

    ASSET_MANIFEST.forEach(function (item) {
      const rawUrl = config.art.assets[item.key];
      if (!rawUrl) {
        assetStatus[item.key] = 'missing';
        revokeTrimmedUrl(item.key);
        delete resolvedAssetDims[item.key];
        if (item.htmlClass) dom.root.classList.remove(item.htmlClass);
        return;
      }

      const probeUrl = getAssetUrl(rawUrl);
      assetStatus[item.key] = 'checking';

      const img = new Image();
      img.onload = function () {
        if (gen !== assetProbeGeneration) return;

        const rawW = img.naturalWidth || img.width || 0;
        const rawH = img.naturalHeight || img.height || 0;

        const finishLoad = function (trimmedResult) {
          const finalUrl = trimmedResult ? trimmedResult.url : null;
          if (gen !== assetProbeGeneration) {
            if (finalUrl && finalUrl.indexOf('blob:') === 0) {
              try { URL.revokeObjectURL(finalUrl); } catch (_) {}
            }
            return;
          }
          revokeTrimmedUrl(item.key);
          const effectiveUrl = finalUrl || probeUrl;
          resolvedAssetUrls[item.key] = effectiveUrl;
          resolvedAssetDims[item.key] = {
            width: trimmedResult ? trimmedResult.width : rawW,
            height: trimmedResult ? trimmedResult.height : rawH,
          };
          assetStatus[item.key] = 'loaded';
          if (item.cssVar) {
            dom.root.style.setProperty(item.cssVar, 'url("' + effectiveUrl.replace(/"/g, '\\"') + '")');
          }
          if (item.htmlClass) {
            dom.root.classList.toggle(item.htmlClass, isAssetActive(item.key));
          }
          if (
            item.key === 'bubbleDefault' ||
            item.key === 'bubbleFollower' ||
            item.key === 'bubbleVip' ||
            item.key === 'bubbleMod' ||
            item.key === 'bubbleGift'
          ) {
            applyVisualConfig();
            syncActiveBubbleDecorations();
          }
          if (item.key.startsWith('badge')) {
            refreshActiveBadges();
          }
          renderAssetStatusPanel();
        };

        trimTransparentPadding(img, finishLoad);
      };
      img.onerror = function () {
        if (gen !== assetProbeGeneration) return;
        revokeTrimmedUrl(item.key);
        delete resolvedAssetDims[item.key];
        assetStatus[item.key] = 'missing';
        if (item.htmlClass) {
          dom.root.classList.remove(item.htmlClass);
        }
        if (item.key.startsWith('badge')) {
          refreshActiveBadges();
        }
        renderAssetStatusPanel();
      };
      img.src = probeUrl;
    });

    probeCustomAssets._refreshSummary = renderAssetStatusPanel;
    fetchAssetVariants();
    renderAssetStatusPanel();
  }

  function fetchAssetVariants() {
    if (!isDebugMode) return;
    fetch('/api/assets', { cache: 'no-store' })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (!data || !isPlainObject(data.variants)) return;
        Object.keys(data.variants).forEach(function (k) {
          if (Array.isArray(data.variants[k])) {
            assetVariantsMap[k] = data.variants[k];
          }
        });
        renderArtWardrobe();
      })
      .catch(function () {});
  }

  function getActiveAssetCounts() {
    let active = 0;
    const total = ASSET_MANIFEST.length;
    ASSET_MANIFEST.forEach(function (item) {
      if (assetStatus[item.key] === 'loaded' && isAssetEnabled(item.key)) {
        active += 1;
      }
    });
    return { active: active, total: total };
  }

  function renderAssetStatusPanel() {
    if (!isDebugMode) return;
    const panel = document.getElementById('asset-status-panel');
    const summaryEl = document.getElementById('art-wardrobe-summary');
    if (!panel) return;

    if (!config.art.useCustomArt) {
      panel.hidden = true;
      return;
    }

    panel.hidden = false;
    const counts = getActiveAssetCounts();
    const summaryText = t('wardrobeActiveCount')
      .replace('{active}', String(counts.active))
      .replace('{total}', String(counts.total));
    if (summaryEl) summaryEl.textContent = summaryText;
    renderArtWardrobe();
  }

  function renderArtWardrobe() {
    if (!isDebugMode) return;
    const modal = document.getElementById('art-wardrobe-modal-backdrop');
    const sidebar = document.getElementById('wardrobe-sidebar');
    const grid = document.getElementById('wardrobe-grid');
    const titleEl = document.getElementById('wardrobe-slot-title');
    const pathEl = document.getElementById('wardrobe-slot-path');
    const sizeEl = document.getElementById('wardrobe-slot-size');
    const countPill = document.getElementById('wardrobe-active-count');
    if (!sidebar || !grid) return;

    const counts = getActiveAssetCounts();
    if (countPill) {
      countPill.textContent = t('wardrobeActiveCount')
        .replace('{active}', String(counts.active))
        .replace('{total}', String(counts.total));
    }

    if (modal && modal.hidden) return;

    const activeItem =
      ASSET_MANIFEST.find(function (it) {
        return it.key === activeWardrobeSlotKey;
      }) || ASSET_MANIFEST[0];
    activeWardrobeSlotKey = activeItem.key;

    sidebar.textContent = '';
    const groups = [
      { id: 'bubbles', title: t('assetGrpBubbles') },
      { id: 'deco', title: t('assetGrpDeco') },
      { id: 'badges', title: t('assetGrpBadges') },
    ];

    groups.forEach(function (grp) {
      const items = ASSET_MANIFEST.filter(function (it) {
        return it.group === grp.id;
      });
      if (!items.length) return;

      const grpWrap = document.createElement('div');
      const grpLabel = document.createElement('div');
      grpLabel.className = 'wardrobe-group-label';
      grpLabel.textContent = grp.title;
      grpWrap.appendChild(grpLabel);

      const tabList = document.createElement('div');
      tabList.className = 'wardrobe-tab-list';

      items.forEach(function (item) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wardrobe-tab-btn' + (item.key === activeWardrobeSlotKey ? ' is-active' : '');
        btn.dataset.slotKey = item.key;

        const nameSpan = document.createElement('span');
        nameSpan.textContent = currentLang === 'en' ? item.en : item.ja;
        btn.appendChild(nameSpan);

        const dot = document.createElement('span');
        const isOn = assetStatus[item.key] === 'loaded' && isAssetEnabled(item.key);
        dot.className = 'wardrobe-tab-dot' + (isOn ? ' is-on' : '');
        btn.appendChild(dot);

        btn.addEventListener('click', function () {
          activeWardrobeSlotKey = item.key;
          renderArtWardrobe();
        });
        tabList.appendChild(btn);
      });

      grpWrap.appendChild(tabList);
      sidebar.appendChild(grpWrap);
    });

    if (titleEl) {
      titleEl.textContent = currentLang === 'en' ? activeItem.en : activeItem.ja;
    }
    const stem = ASSET_SLOT_STEMS[activeItem.key] || activeItem.key;
    if (pathEl) {
      pathEl.textContent = 'assets/' + stem + '/*.png';
    }
    if (sizeEl && activeItem.sizeHint) {
      sizeEl.textContent = (currentLang === 'ja' ? '推奨: ' : 'Recommended: ') + activeItem.sizeHint;
    }

    grid.textContent = '';
    const slotEnabled = isAssetEnabled(activeItem.key);
    const currentPath = String((config.art.assets && config.art.assets[activeItem.key]) || '');
    const variants = Array.isArray(assetVariantsMap[activeItem.key]) && assetVariantsMap[activeItem.key].length
      ? assetVariantsMap[activeItem.key]
      : assetStatus[activeItem.key] === 'loaded' && currentPath
        ? [{ path: currentPath, name: activeItem.label, label: 'Default' }]
        : [];

    function selectSlotVariant(variantPath) {
      if (!config.art.enabledAssets) config.art.enabledAssets = {};
      if (!config.art.assets) config.art.assets = {};
      if (!variantPath) {
        config.art.enabledAssets[activeItem.key] = false;
      } else {
        config.art.assets[activeItem.key] = variantPath;
        config.art.enabledAssets[activeItem.key] = true;
      }
      setUnsavedState(true);
      probeCustomAssets(false);
      syncAssetClasses();
      applyVisualConfig();
      syncActiveBubbleDecorations();
      refreshActiveBadges();
      renderAssetStatusPanel();
      renderArtWardrobe();
    }

    // Card 0: None / Built-in Default
    const noneCard = document.createElement('button');
    noneCard.type = 'button';
    noneCard.className = 'wardrobe-card' + (!slotEnabled ? ' is-selected' : '');
    const noneThumb = document.createElement('div');
    noneThumb.className = 'wardrobe-thumb wardrobe-thumb-none';
    noneThumb.textContent = t('wardrobeNoneTitle');
    noneCard.appendChild(noneThumb);

    const noneLbl = document.createElement('div');
    noneLbl.className = 'wardrobe-card-label';
    noneLbl.textContent = t('wardrobeNoneTitle');
    noneCard.appendChild(noneLbl);

    const noneSub = document.createElement('div');
    noneSub.className = 'wardrobe-card-file';
    noneSub.textContent = t('wardrobeNoneSub');
    noneCard.appendChild(noneSub);

    if (!slotEnabled) {
      const chk = document.createElement('span');
      chk.className = 'wardrobe-check';
      chk.textContent = '✓';
      noneCard.appendChild(chk);
    }
    noneCard.addEventListener('click', function () {
      selectSlotVariant(null);
    });
    grid.appendChild(noneCard);

    // Variant PNG Cards
    variants.forEach(function (v) {
      const isSelected = slotEnabled && currentPath === v.path;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'wardrobe-card' + (isSelected ? ' is-selected' : '');

      const thumb = document.createElement('div');
      thumb.className = 'wardrobe-thumb';
      const img = document.createElement('img');
      img.src = getAssetUrl(v.path);
      img.alt = v.label || v.name;
      img.loading = 'lazy';
      thumb.appendChild(img);
      card.appendChild(thumb);

      const lbl = document.createElement('div');
      lbl.className = 'wardrobe-card-label';
      lbl.textContent = v.label || v.name;
      card.appendChild(lbl);

      const sub = document.createElement('div');
      sub.className = 'wardrobe-card-file';
      sub.textContent = v.name;
      card.appendChild(sub);

      if (isSelected) {
        const chk = document.createElement('span');
        chk.className = 'wardrobe-check';
        chk.textContent = '✓';
        card.appendChild(chk);
      }

      card.addEventListener('click', function () {
        if (isSelected) {
          selectSlotVariant(null);
        } else {
          selectSlotVariant(v.path);
        }
      });
      grid.appendChild(card);
    });

    // Final Card: + Import Image
    const importCard = document.createElement('button');
    importCard.type = 'button';
    importCard.className = 'wardrobe-card wardrobe-card-import';

    const importThumb = document.createElement('div');
    importThumb.className = 'wardrobe-thumb wardrobe-thumb-import';
    importThumb.textContent = '+';
    importCard.appendChild(importThumb);

    const importLbl = document.createElement('div');
    importLbl.className = 'wardrobe-card-label';
    importLbl.textContent = t('btnImportArt');
    importCard.appendChild(importLbl);

    const importSub = document.createElement('div');
    importSub.className = 'wardrobe-card-file';
    importSub.textContent = t('wardrobeImportSub');
    importCard.appendChild(importSub);

    importCard.addEventListener('click', function () {
      const fileInput = document.getElementById('wardrobe-file-input');
      if (fileInput) {
        fileInput.value = '';
        fileInput.click();
      }
    });
    grid.appendChild(importCard);
  }

  /* --------------------------------------------------------------------------
   * 5. CSS VARIABLE SYNCHRONIZATION (CONFIG -> LIVE STAGE)
   * ------------------------------------------------------------------------ */
  function applyVisualConfig() {
    const s = dom.root.style;
    const scale = clampNumber(config.art.artScale, 1, 4, 2);

    let st = clampNumber(config.art.sliceInset.top, 0, 240, 92);
    let sr = clampNumber(config.art.sliceInset.right, 0, 240, 92);
    let sb = clampNumber(config.art.sliceInset.bottom, 0, 240, 92);
    let sl = clampNumber(config.art.sliceInset.left, 0, 240, 92);

    // Clamp applied 9-slice insets ONLY against nine-slice bubble PNG dimensions
    // so fixed-aspect illustrated PNGs (like the fish bubble) don't skew 9-slice math.
    const layouts = config.art.frameLayouts || {};
    const nineSliceBubbleKey = [
      ['default', 'bubbleDefault'],
      ['follower', 'bubbleFollower'],
      ['vip', 'bubbleVip'],
      ['mod', 'bubbleMod'],
      ['gift', 'bubbleGift'],
    ].find(function (pair) {
      const tierLayout = layouts[pair[0]];
      const isFixed = tierLayout && tierLayout.mode === 'fixed';
      return !isFixed && resolvedAssetDims[pair[1]];
    });
    const bubbleDims = nineSliceBubbleKey
      ? resolvedAssetDims[nineSliceBubbleKey[1]]
      : resolvedAssetDims.bubbleDefault || resolvedAssetDims.bubbleFollower;
    if (config.art.useCustomArt && bubbleDims && bubbleDims.width > 16 && bubbleDims.height > 16) {
      const minCenterV = bubbleDims.height >= 80 ? 16 : 4;
      const minCenterH = bubbleDims.width >= 80 ? 16 : 4;
      const maxTotalV = Math.max(2, bubbleDims.height - minCenterV);
      const maxTotalH = Math.max(2, bubbleDims.width - minCenterH);
      const maxV = Math.max(1, Math.floor(maxTotalV / 2));
      const maxH = Math.max(1, Math.floor(maxTotalH / 2));

      if (st + sb > maxTotalV) {
        const ratioV = maxTotalV / (st + sb);
        st = Math.max(1, Math.floor(st * ratioV));
        sb = Math.max(1, Math.floor(sb * ratioV));
      } else {
        st = Math.min(st, maxV);
        sb = Math.min(sb, maxV);
      }
      if (sl + sr > maxTotalH) {
        const ratioH = maxTotalH / (sl + sr);
        sl = Math.max(1, Math.floor(sl * ratioH));
        sr = Math.max(1, Math.floor(sr * ratioH));
      } else {
        sl = Math.min(sl, maxH);
        sr = Math.min(sr, maxH);
      }
    }

    // Compute dynamic stage height in Preview mode so the container grows/shrinks
    // automatically to match maxVisibleMessages and the active bubble art height.
    const stageWidth = clampNumber(config.viewport.width, 200, 1920, 450);
    const gapPx = clampNumber(config.viewport.bubbleGapPx, 0, 40, 12);
    const maxVis = clampNumber(config.limits.maxVisibleMessages, 1, 20, 4);
    const artHeightPx = clampNumber(config.art.artHeightPx, 48, 240, 124);
    const hasFixedLoaded = ['default', 'follower', 'vip', 'mod', 'gift'].some(function (tier) {
      const fl = layouts[tier];
      return fl && fl.mode === 'fixed' && isTierCustomArtLoaded(tier);
    });
    const perSlotHeight = (hasFixedLoaded ? artHeightPx : 78) + (config.art.nameplate.enabled ? 10 : 0);
    const dynamicStageHeight = Math.max(
      220,
      Math.round(80 + maxVis * perSlotHeight + Math.max(0, maxVis - 1) * gapPx)
    );

    // Viewport & layout
    s.setProperty('--stage-width', stageWidth + 'px');
    s.setProperty('--stage-height', dynamicStageHeight + 'px');
    s.setProperty('--art-height', artHeightPx + 'px');
    s.setProperty('--bubble-gap', gapPx + 'px');

    if (isDebugMode && dom.stageSizePill) {
      dom.stageSizePill.textContent = stageWidth + ' × ' + dynamicStageHeight;
    }

    if (dom.feed) {
      dom.feed.classList.toggle('dir-top-down', config.viewport.direction === 'top-down');
    }

    // 9-slice source insets (unitless!) & 1x CSS border-image-width (px)
    s.setProperty('--art-scale', String(scale));
    s.setProperty('--slice-top', String(st));
    s.setProperty('--slice-right', String(sr));
    s.setProperty('--slice-bottom', String(sb));
    s.setProperty('--slice-left', String(sl));

    s.setProperty('--slice-width-top', (st / scale).toFixed(1).replace(/\.0$/, '') + 'px');
    s.setProperty('--slice-width-right', (sr / scale).toFixed(1).replace(/\.0$/, '') + 'px');
    s.setProperty('--slice-width-bottom', (sb / scale).toFixed(1).replace(/\.0$/, '') + 'px');
    s.setProperty('--slice-width-left', (sl / scale).toFixed(1).replace(/\.0$/, '') + 'px');

    // Internal padding (1x CSS px) — applies to BOTH 9-slice and fixed uploaded art!
    s.setProperty('--pad-top', clampNumber(config.art.padding.top, 0, 180, 24) + 'px');
    s.setProperty('--pad-right', clampNumber(config.art.padding.right, 0, 180, 94) + 'px');
    s.setProperty('--pad-bottom', clampNumber(config.art.padding.bottom, 0, 180, 20) + 'px');
    s.setProperty('--pad-left', clampNumber(config.art.padding.left, 0, 180, 74) + 'px');

    // Opacity & decorative offsets
    s.setProperty('--bubble-opacity', clampNumber(config.art.bubbleOpacity, 0, 1, 0.88).toFixed(2));
    s.setProperty('--nameplate-offset-x', clampNumber(config.art.nameplate.offsetX, -40, 80, 14) + 'px');
    s.setProperty('--nameplate-offset-y', clampNumber(config.art.nameplate.offsetY, -40, 40, -14) + 'px');
    s.setProperty('--charm-size', clampNumber(config.art.charm.sizePx, 20, 120, 52) + 'px');
    s.setProperty('--charm-offset-x', clampNumber(config.art.charm.offsetX, -40, 40, -12) + 'px');
    s.setProperty('--charm-offset-y', clampNumber(config.art.charm.offsetY, -40, 40, -14) + 'px');

    // Typography & Multi-Script Font Stack
    const fCfg = isPlainObject(config.fonts) ? config.fonts : {};
    const enChoice = fCfg.english || 'Nunito';
    const thChoice = fCfg.thai || 'Mitr';
    const fontEnVal = enChoice === 'Custom Local' ? '"CustomLocalEN", "Nunito"' : '"' + enChoice.replace(/"/g, '') + '"';
    const fontThVal = thChoice === 'Custom Local' ? '"CustomLocalTH", "Mitr"' : '"' + thChoice.replace(/"/g, '') + '"';
    const lineH = clampNumber(
      fCfg.lineHeight !== undefined ? fCfg.lineHeight : config.typography.lineHeight,
      1.0,
      2.5,
      1.55
    );
    s.setProperty('--font-en', fontEnVal);
    s.setProperty('--font-th', fontThVal);
    s.setProperty('--line-height', String(lineH));
    s.setProperty('--line-height-body', String(lineH));
    s.setProperty('--font-size-body', clampNumber(config.typography.fontSizePx, 10, 32, 14) + 'px');
    s.setProperty('--font-size-username', clampNumber(config.typography.usernameFontSizePx, 11, 28, 15) + 'px');
    const fw = clampNumber(config.typography.fontWeight, 600, 800, 700);
    s.setProperty('--font-weight-body', String(fw >= 750 ? 800 : fw >= 650 ? 700 : 600));
    const outlinePx = clampNumber(config.typography.textOutlinePx, 0, 4, 0);
    s.setProperty('--text-outline-width', outlinePx + 'px');
    s.setProperty('--text-outline-color', config.typography.textOutlineColor || '#FFFFFF');
    const uAlign =
      config.typography.usernameAlign === 'center' || config.typography.usernameAlign === 'right'
        ? config.typography.usernameAlign
        : 'left';
    dom.root.dataset.usernameAlign = uAlign;
    syncGoogleFontsLink();

    // Colors
    s.setProperty('--color-text', config.colors.messageText);
    s.setProperty('--color-username-default', config.colors.usernameDefault);
    s.setProperty('--color-username-follower', config.colors.usernameFollower || '#2B6EA6');
    s.setProperty('--color-username-mod', config.colors.usernameMod);
    s.setProperty('--color-username-sub', config.colors.usernameSub);
    s.setProperty('--color-username-gifter', config.colors.usernameGifter);
    s.setProperty('--color-bubble-bg', config.colors.bubbleBg);
    s.setProperty('--color-bubble-border', config.colors.bubbleBorder);
    s.setProperty('--color-follower-bg', config.colors.followerBg || '#E6F4FF');
    s.setProperty('--color-follower-border', config.colors.followerBorder || '#9ECDF6');
    s.setProperty('--color-vip-bg-start', config.colors.vipBgStart);
    s.setProperty('--color-vip-bg-end', config.colors.vipBgEnd);
    s.setProperty('--color-vip-border', config.colors.vipBorder);
    s.setProperty('--color-mod-bg', config.colors.modBg || '#E3F7EE');
    s.setProperty('--color-mod-border', config.colors.modBorder || '#97D9BC');
    s.setProperty('--color-gift-bg', config.colors.giftBg || '#FDE3EE');
    s.setProperty('--color-gift-border', config.colors.giftBorder || '#F0A8C7');
    s.setProperty('--color-vip-glow', config.colors.vipGlow);

    // Animations (CSS custom properties synced live for entry, FLIP move, exit & ticker)
    const anim = getAnimationsConfig();
    const entryDur = anim.enabled ? anim.entry.durationMs : 0;
    const moveDur = anim.enabled && anim.move.enabled ? anim.move.durationMs : 0;
    const exitDur = anim.enabled ? anim.exit.durationMs : 0;
    const entryCurve = ANIM_EASING_CURVES[anim.entry.easing] || ANIM_EASING_CURVES.smooth;
    const moveCurve = ANIM_EASING_CURVES[anim.move.easing] || ANIM_EASING_CURVES.smooth;
    const exitCurve = resolveExitEasingCurve(anim);

    s.setProperty('--enter-duration', entryDur + 'ms');
    s.setProperty('--exit-duration', exitDur + 'ms');
    s.setProperty('--anim-entry-duration', entryDur + 'ms');
    s.setProperty('--anim-entry-easing', entryCurve);
    s.setProperty('--anim-move-duration', moveDur + 'ms');
    s.setProperty('--anim-move-easing', moveCurve);
    s.setProperty('--anim-exit-duration', exitDur + 'ms');
    s.setProperty('--anim-exit-easing', exitCurve);

    const tickerAnimated = anim.enabled && anim.applyToMicroTicker;
    s.setProperty('--ticker-entry-duration', (tickerAnimated ? Math.min(entryDur, 420) : 0) + 'ms');
    s.setProperty('--ticker-entry-easing', entryCurve);
    s.setProperty('--ticker-exit-duration', (tickerAnimated ? Math.min(exitDur, 360) : 0) + 'ms');
    s.setProperty('--ticker-exit-easing', exitCurve);
    if (dom.microTicker) {
      dom.microTicker.classList.toggle('no-motion', !tickerAnimated);
    }

    // 9-Slice guide lines (strictly debug-only)
    dom.root.dataset.showGuides = isDebugMode && config.art.showNineSliceGuidesInDebug ? 'true' : 'false';
  }

  /* --------------------------------------------------------------------------
   * 6. STANDARDIZED STEP-4 JSON VALIDATOR & EVENT NORMALIZER
   * ------------------------------------------------------------------------ */
  const VALID_TYPES = new Set(['chat', 'chat_vip', 'gift', 'follow', 'share', 'join']);
  const SEEN_ID_LIMIT = 250;
  const seenIds = new Set();
  const seenIdQueue = [];
  let syntheticCounter = 0;

  function recordAndCheckDuplicateId(id) {
    if (seenIds.has(id)) return true;
    seenIds.add(id);
    seenIdQueue.push(id);
    if (seenIdQueue.length > SEEN_ID_LIMIT) {
      const oldest = seenIdQueue.shift();
      seenIds.delete(oldest);
    }
    return false;
  }

  function normalizeBadges(userObj) {
    const flags = {
      isMod: Boolean(userObj.isMod),
      isSub: Boolean(userObj.isSub),
      isTopGifter: Boolean(userObj.isTopGifter),
    };

    if (Array.isArray(userObj.badges)) {
      userObj.badges.forEach(function (rawBadge) {
        const b = String(rawBadge || '').toLowerCase().trim();
        if (b === 'mod' || b === 'moderator') flags.isMod = true;
        if (b === 'sub' || b === 'subscriber') flags.isSub = true;
        if (b === 'gifter' || b === 'top_gifter' || b === 'topgifter') flags.isTopGifter = true;
      });
    }

    const orderedBadges = [];
    if (flags.isMod) orderedBadges.push('mod');
    if (flags.isTopGifter) orderedBadges.push('gifter');
    if (flags.isSub) orderedBadges.push('sub');

    return { flags: flags, badges: orderedBadges };
  }

  function resolveGiftTier(giftCount, dataObj) {
    const explicitTier = typeof dataObj.tier === 'string' ? dataObj.tier.toLowerCase() : '';
    if (explicitTier === 'mega' || explicitTier === 'super' || explicitTier === 'standard') {
      return explicitTier;
    }

    const unitDiamonds = Math.max(0, Number(dataObj.diamondCount || dataObj.diamonds || dataObj.coins || 0));
    const totalDiamonds = unitDiamonds * Math.max(1, giftCount);
    if (totalDiamonds >= config.gifts.megaDiamondThreshold || giftCount >= config.gifts.megaComboThreshold) {
      return 'mega';
    }
    if (totalDiamonds >= config.gifts.superDiamondThreshold || giftCount >= config.gifts.superComboThreshold) {
      return 'super';
    }
    return 'standard';
  }

  function sanitizeIconUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (/^https?:\/\//i.test(trimmed) || /^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/i.test(trimmed)) {
      return trimmed;
    }
    return null;
  }

  function resolveUserTier(rawUser, roleFlags, rawType) {
    const explicit = typeof rawUser.tier === 'string' ? rawUser.tier.toLowerCase().trim() : '';
    if (explicit === 'mod' || explicit === 'vip' || explicit === 'follower' || explicit === 'default') {
      return explicit;
    }
    // Strict priority: mod > vip > follower > default
    if (roleFlags.isMod) return 'mod';
    if (roleFlags.isSub || roleFlags.isTopGifter) return 'vip';
    if (rawUser.isFollower === true) return 'follower';
    if (rawType === 'chat_vip') return 'vip';
    return 'default';
  }

  function isEventEnabled(effectiveType) {
    const e = config.events;
    switch (effectiveType) {
      case 'chat':
        return Boolean(e.showChat);
      case 'chat_vip':
        return Boolean(e.showChatVip);
      case 'gift':
        return Boolean(e.showGift);
      case 'follow':
        return Boolean(e.showFollow);
      case 'share':
        return Boolean(e.showShare);
      case 'join':
        return Boolean(e.showJoin);
      default:
        return false;
    }
  }

  function normalizeEvent(raw) {
    if (!isPlainObject(raw)) return null;

    const rawType = typeof raw.type === 'string' ? raw.type.toLowerCase().trim() : '';
    if (!VALID_TYPES.has(rawType)) {
      // Silently ignore heartbeat/ping/status envelopes from future backend
      return null;
    }

    const id =
      typeof raw.id === 'string' && raw.id.trim().length > 0
        ? raw.id.trim()
        : 'evt_' + Date.now() + '_' + (++syntheticCounter);

    if (recordAndCheckDuplicateId(id)) {
      return null;
    }

    const rawUser = isPlainObject(raw.user) ? raw.user : {};
    const rawData = isPlainObject(raw.data) ? raw.data : {};

    const roleInfo = normalizeBadges(rawUser);
    const nicknameRaw = String(rawUser.nickname || rawUser.uniqueId || 'Viewer').trim() || 'Viewer';
    const uniqueIdRaw = String(rawUser.uniqueId || '').trim();

    const tier = resolveUserTier(rawUser, roleInfo.flags, rawType);
    const isFollower =
      typeof rawUser.isFollower === 'boolean'
        ? rawUser.isFollower
        : tier !== 'default';

    const rawSticker = typeof rawUser.sticker === 'string' ? rawUser.sticker.toLowerCase().trim() : null;
    const sticker =
      rawSticker === 'vip' || rawSticker === 'hearts'
        ? rawSticker
        : rawUser.sticker === null
        ? null
        : tier === 'vip' || tier === 'mod'
        ? 'vip'
        : null;

    const user = {
      id: String(rawUser.id || uniqueIdRaw || nicknameRaw),
      nickname: truncateGraphemeSafe(nicknameRaw, config.limits.maxUsernameLength),
      uniqueId: truncateGraphemeSafe(uniqueIdRaw, config.limits.maxUsernameLength),
      tier: tier,
      sticker: sticker,
      isFollower: isFollower,
      isMod: roleInfo.flags.isMod || tier === 'mod',
      isSub: roleInfo.flags.isSub,
      isTopGifter: roleInfo.flags.isTopGifter,
      badges: roleInfo.badges,
    };

    const effectiveType =
      rawType === 'chat' || rawType === 'chat_vip'
        ? (tier === 'vip' || tier === 'mod' ? 'chat_vip' : 'chat')
        : rawType;

    if (!isEventEnabled(effectiveType)) {
      return null;
    }

    const rawText = rawData.text != null ? String(rawData.text) : '';
    const cleanedText = cleanMessageText(rawText);

    // Drop completely empty chat messages
    if ((effectiveType === 'chat' || effectiveType === 'chat_vip') && cleanedText.length === 0) {
      return null;
    }

    // Backend-primary + Simulator-parity moderation check (links & Thai-safe substring blocklist)
    if ((effectiveType === 'chat' || effectiveType === 'chat_vip') && isMessageBlocked(cleanedText, tier)) {
      return null;
    }

    const maxMsgLen = clampNumber(
      config.moderation && config.moderation.maxMessageLength,
      10,
      500,
      160
    );
    const text = truncateGraphemeSafe(cleanedText, maxMsgLen);

    const giftCount =
      effectiveType === 'gift'
        ? Math.max(1, Math.floor(Number(rawData.giftCount) || 1))
        : 0;
    const giftName =
      effectiveType === 'gift'
        ? truncateGraphemeSafe(String(rawData.giftName || 'Gift').trim() || 'Gift', 64)
        : null;
    const diamondCount =
      effectiveType === 'gift'
        ? Math.max(0, Math.floor(Number(rawData.diamondCount || rawData.diamonds || 0)))
        : 0;
    const giftIconUrl =
      effectiveType === 'gift' ? sanitizeIconUrl(rawData.giftIconUrl) : null;

    return {
      type: effectiveType,
      id: id,
      timestamp: Number(raw.timestamp) || Date.now(),
      isReplay: Boolean(raw.isReplay),
      repeatCount: Math.max(1, Math.floor(Number(raw.repeatCount) || 1)),
      lifetimeOverrideMs:
        typeof raw.lifetimeOverrideMs === 'number' && raw.lifetimeOverrideMs > 0
          ? Math.round(raw.lifetimeOverrideMs)
          : null,
      bypassQueue: Boolean(raw.bypassQueue),
      user: user,
      data: {
        text: text,
        giftName: giftName,
        giftCount: giftCount,
        diamondCount: diamondCount,
        giftIconUrl: giftIconUrl,
        giftTier: effectiveType === 'gift' ? resolveGiftTier(giftCount, rawData) : null,
      },
    };
  }

  /* --------------------------------------------------------------------------
   * 7. XSS-SAFE DOM BUILDERS (100% textContent, zero untrusted innerHTML)
   * ------------------------------------------------------------------------ */
  function createBadgeElement(badgeType) {
    const assetKeyMap = {
      mod: 'badgeMod',
      sub: 'badgeSub',
      gifter: 'badgeGifter',
    };
    const titleMap = {
      mod: t('roleMod'),
      sub: t('roleSub'),
      gifter: t('roleGifter'),
    };

    const span = document.createElement('span');
    span.className = 'role-badge badge-' + badgeType;
    span.dataset.badgeType = badgeType;
    span.title = titleMap[badgeType] || badgeType;

    const assetKey = assetKeyMap[badgeType];
    if (assetKey && isAssetActive(assetKey)) {
      const img = document.createElement('img');
      img.src = resolvedAssetUrls[assetKey] || getAssetUrl(config.art.assets[assetKey]);
      img.alt = titleMap[badgeType] || '';
      img.width = 18;
      img.height = 18;
      img.decoding = 'async';
      span.appendChild(img);
    } else {
      span.classList.add('badge-fallback');
      span.appendChild(createSvgIcon(badgeType));
    }

    return span;
  }

  function createBadgeList(badges) {
    if (!badges || badges.length === 0) return null;
    const wrap = document.createElement('span');
    wrap.className = 'badge-list';
    badges.forEach(function (badgeType) {
      wrap.appendChild(createBadgeElement(badgeType));
    });
    return wrap;
  }

  function isLightHexColor(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return false;
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    // Perceived relative luminance (0..1)
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.62;
  }

  function createUsernameElement(user) {
    const nameEl = document.createElement('span');
    nameEl.className = 'username-text';
    if (user.tier === 'mod' || user.isMod) nameEl.classList.add('role-mod');
    else if (user.isTopGifter) nameEl.classList.add('role-gifter');
    else if (user.tier === 'vip' || user.isSub) nameEl.classList.add('role-sub');
    else if (user.tier === 'follower' || user.isFollower) nameEl.classList.add('role-follower');

    const picked = pickUsernameColor(user);
    nameEl.style.color = picked;
    if (isLightHexColor(picked)) {
      nameEl.classList.add('is-light-color');
    }
    nameEl.textContent = user.nickname;
    return nameEl;
  }

  function resolveRenderSticker(event) {
    const mode = config.art.charm.showOn;
    if (mode === 'none') return null;
    const explicit = event && event.user ? event.user.sticker : null;
    if (explicit === 'vip' || explicit === 'hearts') return explicit;
    if (mode === 'all') return 'vip';
    return null;
  }

  function createNineSliceGuides() {
    const guides = document.createElement('div');
    guides.className = 'bubble-guides';
    guides.setAttribute('aria-hidden', 'true');
    ['top', 'bottom', 'left', 'right'].forEach(function (side) {
      const line = document.createElement('span');
      line.className = 'guide-line guide-' + side;
      guides.appendChild(line);
    });
    return guides;
  }

  function createCharmElement(stickerType) {
    const posClass = config.art.charm.position === 'bottom-right' ? 'pos-bottom-right' : 'pos-top-right';
    const assetKey = stickerType === 'hearts' ? 'charmHearts' : 'charmVip';
    const stickerPath =
      resolvedAssetUrls[assetKey] ||
      (config.art.stickers && config.art.stickers[stickerType]) ||
      config.art.assets[assetKey];

    if (isAssetActive(assetKey) && stickerPath) {
      const img = document.createElement('img');
      img.className = 'bubble-charm charm--' + stickerType + ' ' + posClass;
      img.src = getAssetUrl(stickerPath);
      img.alt = '';
      img.width = 44;
      img.height = 44;
      img.decoding = 'async';
      img.setAttribute('aria-hidden', 'true');
      return img;
    }

    const fallback = document.createElement('div');
    fallback.className = 'bubble-charm bubble-charm-fallback charm--' + stickerType + ' ' + posClass;
    fallback.setAttribute('aria-hidden', 'true');
    fallback.appendChild(createSvgIcon(stickerType === 'hearts' ? 'follow' : 'charm'));
    return fallback;
  }

  function getFrameLayout(tier) {
    const layouts = config.art.frameLayouts || {};
    return layouts[tier] || { mode: 'nine-slice' };
  }

  function isTierCustomArtLoaded(tier) {
    const keyMap = {
      default: 'bubbleDefault',
      follower: 'bubbleFollower',
      vip: 'bubbleVip',
      mod: 'bubbleMod',
      gift: 'bubbleGift',
    };
    const key = keyMap[tier];
    return Boolean(key && isAssetActive(key));
  }

  function applyFixedLayoutVars(itemEl, layout) {
    if (!layout || layout.mode !== 'fixed') return;
    itemEl.classList.add('is-fixed-art');
    if (typeof layout.heightPx === 'number') {
      itemEl.style.setProperty('--fixed-height', layout.heightPx + 'px');
    }
    if (typeof layout.nameplateOffsetX === 'number') {
      itemEl.style.setProperty('--fixed-np-x', layout.nameplateOffsetX + 'px');
    }
    if (typeof layout.nameplateOffsetY === 'number') {
      itemEl.style.setProperty('--fixed-np-y', layout.nameplateOffsetY + 'px');
    }
    if (typeof layout.maxLines === 'number') {
      itemEl.style.setProperty('--fixed-max-lines', String(layout.maxLines));
    }
  }

  function buildChatBubbleElement(event) {
    const tier = event.user.tier || 'default';
    const isHighlighted = tier === 'vip' || tier === 'mod';
    const useNameplate = Boolean(config.art.nameplate.enabled);
    const frameLayout = getFrameLayout(tier);
    const useFixedArt = frameLayout.mode === 'fixed' && isTierCustomArtLoaded(tier);
    const anim = getAnimationsConfig();
    const entryPreset = resolveEntryPreset(event, anim);

    // Outer .chat-slot owns layout flow, overflow: visible, and FLIP vertical transform
    const item = document.createElement('div');
    item.className =
      'chat-slot chat-item is-bubble bubble--' +
      tier +
      ' ' +
      (isHighlighted ? 'type-chat-vip' : 'type-chat');
    if (useNameplate) item.classList.add('has-nameplate');
    if (useFixedArt) applyFixedLayoutVars(item, frameLayout);
    item.dataset.msgId = event.id;
    item.dataset.eventId = event.id;
    item.dataset.eventType = event.type;
    item.dataset.tier = tier;

    // Inner .chat-bubble owns entry/exit GPU @keyframes (transform + opacity only)
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble bubble--' + tier + ' anim-enter-' + entryPreset;
    if (entryPreset === 'none') {
      bubble.classList.add('no-entry-anim');
    }

    // Layer 0: 9-slice / fallback visual frame (owns --bubble-opacity)
    const frame = document.createElement('div');
    frame.className = 'bubble-frame';
    frame.setAttribute('aria-hidden', 'true');
    bubble.appendChild(frame);

    // Debug-only 9-slice calibration guides
    if (isDebugMode) {
      bubble.appendChild(createNineSliceGuides());
    }

    // Optional layered top-left nameplate tab
    if (useNameplate) {
      const nameplate = document.createElement('div');
      nameplate.className = 'bubble-nameplate';
      const badgeList = createBadgeList(event.user.badges);
      if (badgeList) nameplate.appendChild(badgeList);
      nameplate.appendChild(createUsernameElement(event.user));
      bubble.appendChild(nameplate);
    }

    // Optional overlapping corner charm ('vip' | 'hearts')
    const stickerType = resolveRenderSticker(event);
    if (stickerType) {
      bubble.appendChild(createCharmElement(stickerType));
    }

    // Layer 1: Opaque text content container
    const content = document.createElement('div');
    content.className = 'bubble-content';

    if (!useNameplate) {
      const inlineHeader = document.createElement('div');
      inlineHeader.className = 'bubble-header-inline';
      const badgeList = createBadgeList(event.user.badges);
      if (badgeList) inlineHeader.appendChild(badgeList);
      inlineHeader.appendChild(createUsernameElement(event.user));
      content.appendChild(inlineHeader);
    }

    const body = document.createElement('p');
    body.className = 'message-text';
    body.textContent = event.data.text;
    if (event.repeatCount && event.repeatCount > 1) {
      const pill = document.createElement('span');
      pill.className = 'repeat-pill';
      pill.textContent = '×' + event.repeatCount;
      body.appendChild(pill);
    }
    content.appendChild(body);

    bubble.appendChild(content);
    item.appendChild(bubble);
    return item;
  }

  function buildGiftElement(event) {
    const tier = event.data.giftTier || 'standard';
    const frameLayout = getFrameLayout('gift');
    const useFixedArt = frameLayout.mode === 'fixed' && isTierCustomArtLoaded('gift');
    const anim = getAnimationsConfig();
    const entryPreset = resolveEntryPreset(event, anim);

    const item = document.createElement('div');
    item.className = 'chat-slot chat-item type-gift bubble--gift';
    if (useFixedArt) applyFixedLayoutVars(item, frameLayout);
    item.dataset.msgId = event.id;
    item.dataset.eventId = event.id;
    item.dataset.eventType = 'gift';

    const card = document.createElement('div');
    card.className = 'chat-bubble gift-card bubble--gift tier-' + tier + ' anim-enter-' + entryPreset;
    if (entryPreset === 'none') {
      card.classList.add('no-entry-anim');
    }

    // Dedicated 9-slice / fallback frame for bubble-gift.png
    const bg = document.createElement('div');
    bg.className = 'bubble-frame';
    bg.setAttribute('aria-hidden', 'true');
    card.appendChild(bg);

    if (isDebugMode) {
      card.appendChild(createNineSliceGuides());
    }

    const inner = document.createElement('div');
    inner.className = 'gift-card-inner';

    const iconWrap = document.createElement('div');
    iconWrap.className = 'gift-icon-wrap';
    if (event.data.giftIconUrl) {
      iconWrap.classList.add('has-img');
      const iconImg = document.createElement('img');
      iconImg.className = 'gift-icon-img';
      iconImg.src = event.data.giftIconUrl;
      iconImg.alt = event.data.giftName || 'Gift';
      iconImg.width = 36;
      iconImg.height = 36;
      iconImg.decoding = 'async';
      iconImg.referrerPolicy = 'no-referrer';
      iconImg.onerror = function () {
        iconWrap.classList.remove('has-img');
        iconWrap.textContent = '';
        iconWrap.appendChild(createSvgIcon('gift'));
      };
      iconWrap.appendChild(iconImg);
    } else {
      iconWrap.appendChild(createSvgIcon('gift'));
    }
    inner.appendChild(iconWrap);

    const meta = document.createElement('div');
    meta.className = 'gift-meta';

    const senderRow = document.createElement('div');
    senderRow.className = 'gift-sender-row';
    const badgeList = createBadgeList(event.user.badges);
    if (badgeList) senderRow.appendChild(badgeList);
    senderRow.appendChild(createUsernameElement(event.user));
    meta.appendChild(senderRow);

    const detail = document.createElement('div');
    detail.className = 'gift-detail';
    const giftPrefix = t('giftPrefix');
    const giftSuffix = t('giftSuffix');
    if (giftPrefix) detail.appendChild(document.createTextNode(giftPrefix));

    const giftNameEl = document.createElement('span');
    giftNameEl.className = 'gift-name';
    giftNameEl.textContent = event.data.giftName;
    detail.appendChild(giftNameEl);

    if (giftSuffix) detail.appendChild(document.createTextNode(giftSuffix));

    if (tier !== 'standard') {
      const tierTag = document.createElement('span');
      tierTag.className = 'gift-tier-tag';
      tierTag.textContent = tier === 'mega' ? 'MEGA' : 'SUPER';
      detail.appendChild(tierTag);
    }
    meta.appendChild(detail);
    inner.appendChild(meta);

    const combo = document.createElement('div');
    combo.className = 'gift-combo';
    combo.textContent = 'x' + event.data.giftCount;
    inner.appendChild(combo);

    card.appendChild(inner);
    item.appendChild(card);
    return item;
  }

  function buildMicroEventElement(event) {
    const actionMap = {
      follow: t('actionFollow'),
      share: t('actionShare'),
      join: t('actionJoin'),
    };

    const item = document.createElement('div');
    item.className = 'chat-item type-micro type-' + event.type;
    item.dataset.eventId = event.id;
    item.dataset.eventType = event.type;

    const pill = document.createElement('div');
    pill.className = 'micro-pill micro-' + event.type;

    const icon = document.createElement('span');
    icon.className = 'micro-icon';
    icon.appendChild(createSvgIcon(event.type));
    pill.appendChild(icon);

    const userSpan = document.createElement('span');
    userSpan.className = 'micro-user';
    userSpan.textContent = event.user.nickname;
    pill.appendChild(userSpan);

    const actionSpan = document.createElement('span');
    actionSpan.className = 'micro-action';
    actionSpan.textContent = event.data.text || actionMap[event.type] || 'interacted';
    pill.appendChild(actionSpan);

    item.appendChild(pill);
    return item;
  }

  function buildEventNode(event) {
    if (event.type === 'chat' || event.type === 'chat_vip') {
      return buildChatBubbleElement(event);
    }
    if (event.type === 'gift') {
      return buildGiftElement(event);
    }
    return buildMicroEventElement(event);
  }

  /* --------------------------------------------------------------------------
   * 8. DEDICATED SINGLE-SLOT MICRO-EVENT TICKER + rAF CHAT FEED LIFECYCLE
   * ------------------------------------------------------------------------ */
  const incomingQueue = [];
  const activeEntries = [];
  let rafScheduled = false;

  const microTickerState = {
    pillEl: null,
    hideTimerId: null,
    removeTimerId: null,
    swapTimerId: null,
  };

  function clearMicroTickerTimers() {
    if (microTickerState.hideTimerId !== null) {
      clearTimeout(microTickerState.hideTimerId);
      microTickerState.hideTimerId = null;
    }
    if (microTickerState.removeTimerId !== null) {
      clearTimeout(microTickerState.removeTimerId);
      microTickerState.removeTimerId = null;
    }
    if (microTickerState.swapTimerId !== null) {
      clearTimeout(microTickerState.swapTimerId);
      microTickerState.swapTimerId = null;
    }
  }

  function clearMicroTicker() {
    clearMicroTickerTimers();
    microTickerState.pillEl = null;
    if (dom.microTicker) {
      dom.microTicker.textContent = '';
    }
  }

  function passesJoinFilter(event) {
    if (event.type !== 'join') return true;
    const filter = (config.limits && config.limits.joinAlertFilter) || 'all';
    if (filter === 'off') return false;
    if (filter === 'followers_only') {
      const u = event.user || {};
      return Boolean(u.isFollower || u.isSub || u.isMod || u.tier === 'follower' || u.tier === 'vip' || u.tier === 'mod');
    }
    return true;
  }

  function populateMicroPillContent(pill, event) {
    const actionMap = {
      follow: t('actionFollow'),
      share: t('actionShare'),
      join: t('actionJoin'),
    };
    pill.className = 'micro-pill micro-' + event.type;
    pill.dataset.eventType = event.type;
    pill.textContent = '';

    const icon = document.createElement('span');
    icon.className = 'micro-icon';
    icon.appendChild(createSvgIcon(event.type));
    pill.appendChild(icon);

    if (event.type === 'join' && event.data && event.data.text) {
      const combined = document.createElement('span');
      combined.className = 'micro-text-combined';
      combined.textContent = event.data.text;
      pill.appendChild(combined);
    } else {
      const userSpan = document.createElement('span');
      userSpan.className = 'micro-user';
      userSpan.textContent = event.user.nickname;
      pill.appendChild(userSpan);

      const actionSpan = document.createElement('span');
      actionSpan.className = 'micro-action';
      actionSpan.textContent = (event.data && event.data.text) || actionMap[event.type] || 'interacted';
      pill.appendChild(actionSpan);
    }
  }

  function renderMicroTickerEvent(event) {
    if (!dom.microTicker) return;
    if (!passesJoinFilter(event)) return;

    clearMicroTickerTimers();
    const ttlMs = clampNumber(config.limits.microEventLifetimeMs, 1000, 30000, 3000);

    function scheduleAutoHide(pill) {
      const anim = getAnimationsConfig();
      const hideDelay = anim.enabled && anim.applyToMicroTicker ? Math.min(anim.exit.durationMs, 360) + 20 : 0;
      microTickerState.hideTimerId = setTimeout(function () {
        if (microTickerState.pillEl !== pill) return;
        if (hideDelay <= 0) {
          if (pill.parentNode) pill.parentNode.removeChild(pill);
          microTickerState.pillEl = null;
          return;
        }
        pill.classList.add('is-hiding');
        microTickerState.removeTimerId = setTimeout(function () {
          if (microTickerState.pillEl !== pill) return;
          if (pill.parentNode) pill.parentNode.removeChild(pill);
          microTickerState.pillEl = null;
        }, hideDelay);
      }, ttlMs);
    }

    const existing = microTickerState.pillEl;
    if (existing && existing.parentNode === dom.microTicker) {
      // Strict single-slot rule: cross-fade & replace text in place, reset timer
      existing.classList.remove('is-hiding');
      existing.classList.add('is-swapping');
      microTickerState.swapTimerId = setTimeout(function () {
        if (microTickerState.pillEl !== existing) return;
        populateMicroPillContent(existing, event);
        scheduleAutoHide(existing);
      }, 110);
      return;
    }

    dom.microTicker.textContent = '';
    const pill = document.createElement('div');
    populateMicroPillContent(pill, event);
    dom.microTicker.appendChild(pill);
    microTickerState.pillEl = pill;
    scheduleAutoHide(pill);
  }

  function updateDomCounter() {
    if (!isDebugMode || !dom.domCountValue) return;
    const liveCount = activeEntries.filter(function (e) {
      return !e.removing && (!e.el || e.el.dataset.exiting !== 'true');
    }).length;
    dom.domCountValue.textContent = liveCount + ' / ' + config.limits.maxVisibleMessages;
  }

  function cancelSlotFlip(slot) {
    if (slot && typeof slot._flipCleanup === 'function') {
      slot._flipCleanup(false);
    }
  }

  /**
   * Mid-Flight FLIP Repositioning Engine:
   * 1. Snapshot rendered rect.top of active .chat-slot:not([data-exiting="true"])
   * 2. Mutate DOM via mutateFn()
   * 3. Measure natural untransformed Last rects (transition:none; transform:none)
   * 4. Invert with translate3d(0, deltaY, 0)
   * 5. Play via single reflow + GPU transform transition
   * 6. Cleanup on transitionend (propertyName === 'transform') + safety timeout
   * Returns a Map<HTMLElement, DOMRect> of natural untransformed Last rects.
   */
  function runWithFlip(feed, mutateFn, animateMove) {
    if (!feed) {
      if (typeof mutateFn === 'function') mutateFn();
      return new Map();
    }

    const anim = getAnimationsConfig();
    const moveDur = anim.move.durationMs;
    const moveCurve = ANIM_EASING_CURVES[anim.move.easing] || ANIM_EASING_CURVES.smooth;
    const shouldMove = Boolean(animateMove && anim.enabled && anim.move.enabled && moveDur > 0);

    // 1. Snapshot (First): capture live rendered top (including mid-flight transforms)
    const tracked = Array.from(
      feed.querySelectorAll(':scope > .chat-slot:not([data-exiting="true"])')
    );
    const firstTops = new Map();
    tracked.forEach(function (slot) {
      firstTops.set(slot, slot.getBoundingClientRect().top);
      cancelSlotFlip(slot);
    });

    // 2. Mutate
    if (typeof mutateFn === 'function') {
      mutateFn();
    }

    // 3. Measure Natural Targets (Last) without any active transform
    const activeAfter = Array.from(
      feed.querySelectorAll(':scope > .chat-slot:not([data-exiting="true"])')
    );
    activeAfter.forEach(function (slot) {
      slot.style.transition = 'none';
      slot.style.transform = 'none';
    });
    // Single forced layout read to get true untransformed targets
    const lastRects = new Map();
    activeAfter.forEach(function (slot) {
      lastRects.set(slot, slot.getBoundingClientRect());
    });

    // 4. Invert
    const moving = [];
    tracked.forEach(function (slot) {
      if (slot.parentNode !== feed || slot.dataset.exiting === 'true') return;
      const firstTop = firstTops.get(slot);
      const lastRect = lastRects.get(slot);
      if (firstTop === undefined || !lastRect) return;
      const deltaY = firstTop - lastRect.top;
      if (shouldMove && Math.abs(deltaY) > 0.5) {
        slot.style.transform = 'translate3d(0, ' + deltaY.toFixed(2) + 'px, 0)';
        moving.push(slot);
      } else {
        slot.style.transition = '';
        slot.style.transform = '';
      }
    });

    // Ensure newly inserted slots don't keep inline transition:none / transform:none
    activeAfter.forEach(function (slot) {
      if (!firstTops.has(slot)) {
        slot.style.transition = '';
        slot.style.transform = '';
      }
    });

    // 5. Play
    if (moving.length > 0) {
      void feed.offsetHeight;
      moving.forEach(function (slot) {
        slot.style.transition = 'transform ' + moveDur + 'ms ' + moveCurve;
        slot.style.transform = 'translate3d(0, 0, 0)';

        let cleaned = false;
        let guardTimer = null;

        const onEnd = function (ev) {
          if (ev.target !== slot || ev.propertyName !== 'transform') return;
          cleanup(true);
        };

        const cleanup = function (clearStyles) {
          if (cleaned) return;
          cleaned = true;
          slot.removeEventListener('transitionend', onEnd);
          if (guardTimer !== null) {
            clearTimeout(guardTimer);
            guardTimer = null;
          }
          if (clearStyles !== false) {
            slot.style.transition = '';
            slot.style.transform = '';
          }
          if (slot._flipCleanup === cleanup) {
            slot._flipCleanup = null;
          }
        };

        slot._flipCleanup = cleanup;
        slot.addEventListener('transitionend', onEnd);
        guardTimer = setTimeout(function () {
          cleanup(true);
        }, moveDur + 80);
      });
    }

    return lastRects;
  }

  function finalizeRemoval(entry) {
    if (entry.removed) return;
    entry.removed = true;
    if (entry.event && entry.event.user) {
      const rec = recentChatMap.get(entry.event.user.id);
      if (rec && rec.entry === entry) {
        recentChatMap.delete(entry.event.user.id);
      }
    }
    if (entry.lifetimeTimerId !== null) {
      clearTimeout(entry.lifetimeTimerId);
      entry.lifetimeTimerId = null;
    }
    if (entry.safetyTimerId !== null) {
      clearTimeout(entry.safetyTimerId);
      entry.safetyTimerId = null;
    }
    if (entry.el) {
      cancelSlotFlip(entry.el);
      if (entry.el.parentNode) {
        entry.el.parentNode.removeChild(entry.el);
      }
    }
    const idx = activeEntries.indexOf(entry);
    if (idx !== -1) {
      activeEntries.splice(idx, 1);
    }
    updateDomCounter();
  }

  function startBubbleExitAnimation(entry, slot, exitPreset, exitDur) {
    slot.classList.remove('no-entry-anim');
    const bubbleEl = slot.querySelector(':scope > .chat-bubble') || slot;
    Array.from(bubbleEl.classList).forEach(function (cls) {
      if (cls.indexOf('anim-enter-') === 0 || cls.indexOf('anim-exit-') === 0 || cls === 'no-entry-anim') {
        bubbleEl.classList.remove(cls);
      }
    });
    void bubbleEl.offsetWidth;
    bubbleEl.classList.add('anim-exit-' + exitPreset);

    let done = false;
    function removeOnce() {
      if (done) return;
      done = true;
      bubbleEl.removeEventListener('animationend', onAnimEnd);
      finalizeRemoval(entry);
    }

    function onAnimEnd(ev) {
      if (ev.target !== bubbleEl) return;
      removeOnce();
    }

    bubbleEl.addEventListener('animationend', onAnimEnd);
    entry.safetyTimerId = setTimeout(removeOnce, exitDur + 80);
  }

  function removeEntry(entry, opts) {
    if (!entry || entry.removing || entry.removed) return;
    const immediate = Boolean(opts && opts.immediate);
    const skipFlip = Boolean(opts && opts.skipFlip);
    const slot = entry.el;

    // 1. Active-count exclusion + duplicate-collapse Map cleanup immediately
    entry.removing = true;
    if (slot) {
      slot.dataset.exiting = 'true';
      slot.classList.add('is-exiting');
      slot.classList.remove('no-entry-anim');
    }
    if (entry.event && entry.event.user) {
      const rec = recentChatMap.get(entry.event.user.id);
      if (rec && rec.entry === entry) {
        recentChatMap.delete(entry.event.user.id);
      }
    }
    if (entry.lifetimeTimerId !== null) {
      clearTimeout(entry.lifetimeTimerId);
      entry.lifetimeTimerId = null;
    }

    updateDomCounter();

    const anim = getAnimationsConfig();
    const exitPreset = anim.exit.preset || 'shrink';
    const exitDur = anim.exit.durationMs;
    const skipExitAnim = immediate || !anim.enabled || exitPreset === 'none' || exitDur <= 0;

    if (skipExitAnim || !slot || !dom.feed) {
      if (skipFlip) {
        finalizeRemoval(entry);
      } else {
        const shouldFlip = !immediate && anim.enabled && anim.move.enabled;
        runWithFlip(
          dom.feed,
          function () {
            finalizeRemoval(entry);
          },
          shouldFlip
        );
      }
      return;
    }

    // 2. Gapless Exit Detach at current visible coordinates
    cancelSlotFlip(slot);
    const snapTop = slot.offsetTop;
    const snapLeft = slot.offsetLeft;
    const snapWidth = slot.offsetWidth;

    const detachSlot = function () {
      slot.style.transition = '';
      slot.style.transform = '';
      slot.style.position = 'absolute';
      slot.style.top = snapTop + 'px';
      slot.style.left = snapLeft + 'px';
      slot.style.width = snapWidth + 'px';
      slot.style.marginTop = '0px';
      slot.style.pointerEvents = 'none';
      slot.style.zIndex = '0';
    };

    if (skipFlip) {
      detachSlot();
    } else {
      runWithFlip(dom.feed, detachSlot, anim.enabled && anim.move.enabled);
    }

    // 3. Apply exit animation on inner .chat-bubble with background-tab removal guard
    startBubbleExitAnimation(entry, slot, exitPreset, exitDur);
  }

  function pruneOverflow(naturalRects) {
    const maxVisible = clampNumber(config.limits.maxVisibleMessages, 1, 50, 5);
    const liveEntries = activeEntries.filter(function (e) {
      return !e.removing && (!e.el || e.el.dataset.exiting !== 'true');
    });

    // Strictly honor maxVisibleMessages (oldest entries sit at index 0)
    const excess = liveEntries.length - maxVisible;
    for (let i = 0; i < excess; i++) {
      removeEntry(liveEntries[i]);
    }

    // Bottom-boundary viewport overflow check against natural untransformed Last rects
    if (naturalRects && dom.feed && config.viewport.direction === 'top-down') {
      const feedBottom = dom.feed.getBoundingClientRect().bottom;
      const remainingLive = activeEntries.filter(function (e) {
        return !e.removing && (!e.el || e.el.dataset.exiting !== 'true');
      });
      while (remainingLive.length > 1) {
        const oldest = remainingLive[0];
        const rect = oldest && oldest.el ? naturalRects.get(oldest.el) : null;
        if (rect && rect.bottom > feedBottom + 12) {
          remainingLive.shift();
          removeEntry(oldest);
        } else {
          break;
        }
      }
    }
  }

  const recentChatMap = new Map();

  function normalizeCompareText(text) {
    return String(text || '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  function updateBubbleRepeatPill(el, count) {
    if (!el) return;
    const body = el.querySelector('.message-text');
    if (!body) return;
    let pill = body.querySelector('.repeat-pill');
    if (count <= 1) {
      if (pill && pill.parentNode) pill.parentNode.removeChild(pill);
      return;
    }
    if (!pill) {
      pill = document.createElement('span');
      pill.className = 'repeat-pill';
      body.appendChild(pill);
    }
    pill.textContent = '×' + count;
    pill.classList.remove('is-pop');
    void pill.offsetWidth;
    pill.classList.add('is-pop');
  }

  function renderFeedEvent(event) {
    if (!dom.feed) return;
    const el = buildEventNode(event);
    const anim = getAnimationsConfig();
    if (event.isReplay || !anim.enabled) {
      el.classList.add('no-entry-anim');
    }

    const fullTtlMs = event.lifetimeOverrideMs
      ? clampNumber(event.lifetimeOverrideMs, 400, 300000, 2200)
      : clampNumber(config.limits.messageLifetimeMs, 2000, 300000, 18000);
    const ttlMs = event.isReplay
      ? Math.max(1000, fullTtlMs - Math.max(0, Date.now() - event.timestamp))
      : fullTtlMs;

    const entry = {
      id: event.id,
      event: event,
      el: el,
      removing: false,
      removed: false,
      lifetimeTimerId: null,
      safetyTimerId: null,
    };

    entry.lifetimeTimerId = setTimeout(function () {
      removeEntry(entry);
    }, ttlMs);

    // Pre-insert overflow check: detach any overflowing oldest bubble BEFORE
    // prepending the new one so its exit animation plays at its visible on-screen
    // position instead of getting pushed below #chat-feed's overflow:hidden edge!
    const maxVisible = clampNumber(config.limits.maxVisibleMessages, 1, 50, 5);
    const liveBefore = activeEntries.filter(function (e) {
      return !e.removing && (!e.el || e.el.dataset.exiting !== 'true');
    });
    const toExitCount = Math.max(0, liveBefore.length - maxVisible + 1);
    const preExitEntries = toExitCount > 0 ? liveBefore.slice(0, toExitCount) : [];

    const shouldFlip = !event.isReplay && anim.enabled && anim.move.enabled;
    const naturalRects = runWithFlip(
      dom.feed,
      function () {
        preExitEntries.forEach(function (oldEntry) {
          removeEntry(oldEntry, { immediate: Boolean(event.isReplay), skipFlip: true });
        });
        if (config.viewport.direction === 'top-down' && dom.feed.firstChild) {
          dom.feed.insertBefore(el, dom.feed.firstChild);
        } else {
          dom.feed.appendChild(el);
        }
      },
      shouldFlip
    );

    activeEntries.push(entry);

    if (event.type === 'chat' || event.type === 'chat_vip') {
      recentChatMap.set(event.user.id, {
        normalizedText: normalizeCompareText(event.data.text),
        entry: entry,
        count: event.repeatCount || 1,
        timestamp: event.timestamp,
      });
    }

    pruneOverflow(naturalRects);
    updateDomCounter();
  }

  /* --------------------------------------------------------------------------
   * 8b. ADAPTIVE CHAT PACING QUEUE (ChatPacingQueue)
   * ------------------------------------------------------------------------ */
  function createChatPacingQueue() {
    const priorityQueue = [];
    const regularQueue = [];
    let lastRenderTimestamp = 0;
    let drainTimerId = null;
    let droppedCount = 0;

    function getSpeedCfg() {
      return isPlainObject(config.speedControl)
        ? config.speedControl
        : {
            mode: 'adaptive',
            targetDwellTimeMs: 8000,
            fixedIntervalMs: 1000,
            maxQueueBacklog: 15,
            vipBypassQueue: true,
          };
    }

    function getEffectiveIntervalMs() {
      const sc = getSpeedCfg();
      const mode = sc.mode || 'adaptive';
      if (mode === 'realtime') return 0;
      if (mode === 'fixed') {
        return clampNumber(sc.fixedIntervalMs, 200, 3000, 1000);
      }
      const dwell = clampNumber(sc.targetDwellTimeMs, 3000, 20000, 8000);
      const maxVis = Math.max(1, clampNumber(config.limits.maxVisibleMessages, 1, 20, 5));
      return Math.round(dwell / maxVis);
    }

    function isPriorityEvent(event) {
      const sc = getSpeedCfg();
      if (!sc.vipBypassQueue) return false;
      if (event.type === 'gift') return true;
      const tier = event.user && event.user.tier;
      return tier === 'mod' || tier === 'vip';
    }

    function getQueuedCount() {
      return priorityQueue.length + regularQueue.length;
    }

    function updateTelemetry() {
      if (!isDebugMode) return;
      const stateEl = document.getElementById('telemetry-state');
      const queuedEl = document.getElementById('telemetry-queued');
      const droppedEl = document.getElementById('telemetry-dropped');
      const formulaEl = document.getElementById('val-speed-dwell-formula');

      const sc = getSpeedCfg();
      const interval = getEffectiveIntervalMs();
      const queued = getQueuedCount();
      const isPacing = queued > 0 && interval > 0;

      if (stateEl) {
        stateEl.classList.toggle('is-pacing', isPacing);
        stateEl.classList.toggle('is-idle', !isPacing);
        const unit = currentLang === 'en' ? 's' : '秒';
        stateEl.textContent = isPacing
          ? t('teleSlowing') + (interval / 1000).toFixed(1) + unit
          : t('teleReady');
      }
      if (queuedEl) {
        queuedEl.textContent = t('teleWaiting') + queued;
      }
      if (droppedEl) {
        droppedEl.textContent = t('teleSkipped') + droppedCount;
        droppedEl.classList.toggle('has-drops', droppedCount > 0);
      }
      if (formulaEl) {
        const dwell = clampNumber(sc.targetDwellTimeMs, 3000, 20000, 8000);
        const maxVis = Math.max(1, clampNumber(config.limits.maxVisibleMessages, 1, 20, 5));
        const perSec = (1000 / Math.max(1, dwell / maxVis)).toFixed(1);
        const dwellFmt = dwell.toLocaleString('en-US');
        formulaEl.textContent =
          currentLang === 'en'
            ? dwellFmt + ' ms / ' + perSec + ' msgs per sec'
            : dwellFmt + ' ms / 秒間 ' + perSec + '件';
      }
    }

    function scheduleDrain(delayMs) {
      if (drainTimerId !== null) return;
      drainTimerId = setTimeout(drainNext, Math.max(16, delayMs));
    }

    function drainNext() {
      drainTimerId = null;
      if (getQueuedCount() === 0) {
        updateTelemetry();
        return;
      }

      const nextEvent = priorityQueue.length > 0 ? priorityQueue.shift() : regularQueue.shift();
      lastRenderTimestamp = Date.now();
      window.requestAnimationFrame(function () {
        renderFeedEvent(nextEvent);
      });

      if (getQueuedCount() > 0) {
        const interval = getEffectiveIntervalMs();
        if (interval === 0) {
          drainNext();
          return;
        }
        scheduleDrain(interval);
      }
      updateTelemetry();
    }

    function enqueue(event) {
      const interval = getEffectiveIntervalMs();
      const now = Date.now();

      // Realtime mode: zero artificial delay
      if (interval === 0) {
        lastRenderTimestamp = now;
        window.requestAnimationFrame(function () {
          renderFeedEvent(event);
        });
        updateTelemetry();
        return;
      }

      // Instant passthrough when queue is empty and interval has elapsed
      if (getQueuedCount() === 0 && (now - lastRenderTimestamp) >= interval) {
        lastRenderTimestamp = now;
        window.requestAnimationFrame(function () {
          renderFeedEvent(event);
        });
        updateTelemetry();
        return;
      }

      // Priority bypass: VIP / Mod / Gift jump to front of the release queue
      if (isPriorityEvent(event)) {
        priorityQueue.push(event);
      } else {
        const sc = getSpeedCfg();
        const maxBacklog = clampNumber(sc.maxQueueBacklog, 5, 50, 15);
        regularQueue.push(event);
        while (regularQueue.length > maxBacklog) {
          regularQueue.shift();
          droppedCount += 1;
        }
      }

      const remaining = Math.max(16, interval - (now - lastRenderTimestamp));
      scheduleDrain(remaining);
      updateTelemetry();
    }

    function recalibrate() {
      const interval = getEffectiveIntervalMs();
      if (interval === 0 && getQueuedCount() > 0) {
        if (drainTimerId !== null) {
          clearTimeout(drainTimerId);
          drainTimerId = null;
        }
        while (getQueuedCount() > 0) {
          const ev = priorityQueue.length > 0 ? priorityQueue.shift() : regularQueue.shift();
          renderFeedEvent(ev);
        }
        lastRenderTimestamp = Date.now();
      } else if (drainTimerId !== null && getQueuedCount() > 0) {
        clearTimeout(drainTimerId);
        drainTimerId = null;
        const remaining = Math.max(16, interval - (Date.now() - lastRenderTimestamp));
        scheduleDrain(remaining);
      }
      updateTelemetry();
    }

    function clear() {
      if (drainTimerId !== null) {
        clearTimeout(drainTimerId);
        drainTimerId = null;
      }
      priorityQueue.length = 0;
      regularQueue.length = 0;
      droppedCount = 0;
      lastRenderTimestamp = 0;
      updateTelemetry();
    }

    function tryCollapsePending(event, normalizedText, dupWindowMs) {
      if (dupWindowMs <= 0) return false;
      const queues = [priorityQueue, regularQueue];
      for (let q = 0; q < queues.length; q++) {
        const list = queues[q];
        for (let i = list.length - 1; i >= 0; i--) {
          const item = list[i];
          if (item.type !== 'chat' && item.type !== 'chat_vip') continue;
          if (item.user.id !== event.user.id) continue;
          if (normalizeCompareText(item.data.text) !== normalizedText) continue;
          if (Math.abs(event.timestamp - item.timestamp) <= dupWindowMs) {
            item.repeatCount = (item.repeatCount || 1) + 1;
            item.timestamp = event.timestamp;
            return true;
          }
        }
      }
      return false;
    }

    return {
      enqueue: enqueue,
      tryCollapsePending: tryCollapsePending,
      recalibrate: recalibrate,
      clear: clear,
      updateTelemetry: updateTelemetry,
      getEffectiveIntervalMs: getEffectiveIntervalMs,
      getStats: function () {
        return {
          mode: getSpeedCfg().mode || 'adaptive',
          effectiveIntervalMs: getEffectiveIntervalMs(),
          queuedCount: getQueuedCount(),
          droppedCount: droppedCount,
        };
      },
    };
  }

  const chatPacingQueue = createChatPacingQueue();

  function enqueueRawEvent(rawEvent) {
    const normalized = normalizeEvent(rawEvent);
    if (!normalized) return;

    // Route join/follow/share directly to #micro-ticker outside ChatPacingQueue
    const isMicro =
      normalized.type === 'follow' ||
      normalized.type === 'share' ||
      normalized.type === 'join';
    if (isMicro) {
      renderMicroTickerEvent(normalized);
      return;
    }

    // Ring-buffer replays & explicit transition previews bypass ChatPacingQueue with zero stagger
    if (normalized.isReplay || normalized.bypassQueue) {
      renderFeedEvent(normalized);
      return;
    }

    // Queue-aware duplicate collapsing (chat / chat_vip only — never gift)
    if (normalized.type === 'chat' || normalized.type === 'chat_vip') {
      const dupWindowMs = clampNumber(
        config.moderation && config.moderation.duplicateWindowMs,
        0,
        120000,
        10000
      );
      if (dupWindowMs > 0) {
        const normText = normalizeCompareText(normalized.data.text);
        // 1. Check active visible bubble Map
        const rec = recentChatMap.get(normalized.user.id);
        if (
          rec &&
          rec.entry &&
          !rec.entry.removing &&
          !rec.entry.removed &&
          rec.normalizedText === normText &&
          Math.abs(normalized.timestamp - rec.timestamp) <= dupWindowMs
        ) {
          rec.count += 1;
          rec.timestamp = normalized.timestamp;
          rec.entry.event.repeatCount = rec.count;
          updateBubbleRepeatPill(rec.entry.el, rec.count);

          // Reset auto-fade timer to a fresh messageLifetimeMs
          if (rec.entry.lifetimeTimerId !== null) {
            clearTimeout(rec.entry.lifetimeTimerId);
          }
          const freshTtl = clampNumber(config.limits.messageLifetimeMs, 2000, 300000, 18000);
          rec.entry.lifetimeTimerId = setTimeout(function () {
            removeEntry(rec.entry);
          }, freshTtl);
          return;
        }

        // 2. Check pending ChatPacingQueue items
        if (chatPacingQueue.tryCollapsePending(normalized, normText, dupWindowMs)) {
          return;
        }
      }
    }

    // 3. Normal paced enqueue
    chatPacingQueue.enqueue(normalized);
  }

  function clearStage() {
    incomingQueue.length = 0;
    chatPacingQueue.clear();
    recentChatMap.clear();
    const snapshot = activeEntries.slice();
    snapshot.forEach(function (entry) {
      if (entry.lifetimeTimerId !== null) clearTimeout(entry.lifetimeTimerId);
      if (entry.safetyTimerId !== null) clearTimeout(entry.safetyTimerId);
      entry.removing = true;
      finalizeRemoval(entry);
    });
    if (dom.feed) dom.feed.textContent = '';
    clearMicroTicker();
    updateDomCounter();
  }

  /**
   * Live-updates active stage bubbles when Debug calibration switches
   * nameplate, charm visibility/position, or newly probed badge PNGs.
   */
  function refreshActiveBadges() {
    activeEntries.forEach(function (entry) {
      if (entry.removing || !entry.el) return;
      const badgeNodes = entry.el.querySelectorAll('.role-badge');
      badgeNodes.forEach(function (oldNode) {
        const badgeType = oldNode.dataset.badgeType;
        if (!badgeType || !oldNode.parentNode) return;
        oldNode.parentNode.replaceChild(createBadgeElement(badgeType), oldNode);
      });
    });
  }

  function syncActiveBubbleDecorations() {
    activeEntries.forEach(function (entry) {
      if (entry.removing || !entry.el) return;
      if (entry.event.type !== 'chat' && entry.event.type !== 'chat_vip') return;

      const fresh = buildChatBubbleElement(entry.event);
      // Preserve without replaying entrance jump during slider/toggle drag
      fresh.classList.add('no-entry-anim');
      if (entry.el.parentNode) {
        entry.el.parentNode.replaceChild(fresh, entry.el);
      }
      entry.el = fresh;
    });
  }

  /* --------------------------------------------------------------------------
   * 9. RESILIENT WEBSOCKET CLIENT (Exponential Backoff: 1s -> 2s -> 4s -> 15s)
   * ------------------------------------------------------------------------ */
  let syncHudControls = null;

  const wsState = {
    socket: null,
    attempt: 0,
    reconnectTimer: null,
    countdownTimer: null,
    destroyed: false,
    statusKind: 'connecting',
    retrySec: 0,
    backendStatus: null,
  };

  const overlayUiState = {
    running: false,
  };

  const captureUiState = {
    running: false,
  };

  const tunnelUiState = {
    installed: true,
    running: false,
    state: 'stopped',
    url: '',
    error: '',
  };

  function refreshTunnelUi() {
    if (!isDebugMode) return;
    const pill = document.getElementById('tunnel-status-pill');
    const toggleBtn = document.getElementById('btn-tunnel-toggle');
    const urlRow = document.getElementById('tunnel-url-row');
    const urlInput = document.getElementById('tunnel-url-input');
    const isStarting = tunnelUiState.state === 'starting';
    const isActive = Boolean(tunnelUiState.running && tunnelUiState.url);

    if (pill) {
      pill.classList.toggle('is-on', isActive);
      pill.classList.toggle('is-off', !isActive);
      pill.textContent = isStarting
        ? t('tunnelStatusStarting')
        : isActive
          ? t('ovStatusOn')
          : t('ovStatusOff');
    }
    if (toggleBtn) {
      toggleBtn.disabled = isStarting;
      toggleBtn.classList.toggle('btn-coral', isActive);
      toggleBtn.classList.toggle('btn-mint', !isActive);
      toggleBtn.textContent = isStarting
        ? t('btnTunnelStarting')
        : isActive
          ? t('btnTunnelStop')
          : t('btnTunnelStart');
    }
    if (urlRow) {
      urlRow.hidden = !isActive;
    }
    if (urlInput && isActive) {
      urlInput.value = tunnelUiState.url;
    }
  }

  function applyChromaAttribute(chroma, customColor) {
    if (!isChromaWindow) return;
    const safeKey = isValidChromaKey(chroma) ? chroma : 'green';
    const safeHex = resolveChromaHex(safeKey, customColor);
    document.documentElement.dataset.chroma = safeKey;
    document.documentElement.style.setProperty('--chroma-bg', safeHex);
  }

  function refreshCaptureUi() {
    if (!isDebugMode) return;
    const pill = document.getElementById('capture-status-pill');
    const toggleBtn = document.getElementById('btn-capture-toggle');
    const selChroma = document.getElementById('cal-capture-chroma');
    const customInput = document.getElementById('cal-capture-chroma-custom');
    const customChip = document.getElementById('capture-chroma-custom-chip');
    const hexPill = document.getElementById('val-capture-chroma-hex');
    const swatchBtns = document.querySelectorAll('#capture-chroma-swatches .chroma-swatch-btn');
    const cw = isPlainObject(config.captureWindow)
      ? config.captureWindow
      : { chroma: 'green', customColor: '#00FF00' };
    const activeKey = isValidChromaKey(cw.chroma) ? cw.chroma : 'green';
    const activeCustom = normalizeChromaHex(cw.customColor, '#00FF00');
    const activeHex = resolveChromaHex(activeKey, activeCustom);

    if (pill) {
      pill.classList.toggle('is-on', captureUiState.running);
      pill.classList.toggle('is-off', !captureUiState.running);
      pill.textContent = captureUiState.running ? t('ovStatusOn') : t('ovStatusOff');
    }
    if (toggleBtn) {
      toggleBtn.classList.toggle('btn-coral', captureUiState.running);
      toggleBtn.classList.toggle('btn-mint', !captureUiState.running);
      toggleBtn.textContent = captureUiState.running ? t('btnCaptureClose') : t('btnCaptureOpen');
    }
    if (selChroma) {
      selChroma.value = activeKey;
    }
    swatchBtns.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.chroma === activeKey);
    });
    if (customInput) {
      customInput.value = activeCustom.toLowerCase();
    }
    if (customChip) {
      customChip.classList.toggle('is-active', activeKey === 'custom');
      customChip.style.backgroundColor = activeKey === 'custom' ? activeCustom : '#ffffff';
    }
    if (hexPill) {
      hexPill.textContent = activeHex;
    }
  }

  function refreshOverlayUi() {
    if (!isDebugMode) return;
    const pill = document.getElementById('overlay-status-pill');
    const toggleBtn = document.getElementById('btn-overlay-toggle');
    const chkLocked = document.getElementById('cal-overlay-locked');
    const chkExclude = document.getElementById('cal-overlay-exclude');
    const ov = isPlainObject(config.overlay) ? config.overlay : { locked: true, excludeFromCapture: true };

    if (pill) {
      pill.classList.toggle('is-on', overlayUiState.running);
      pill.classList.toggle('is-off', !overlayUiState.running);
      pill.textContent = overlayUiState.running ? t('ovStatusOn') : t('ovStatusOff');
    }
    if (toggleBtn) {
      toggleBtn.classList.toggle('btn-coral', overlayUiState.running);
      toggleBtn.classList.toggle('btn-mint', !overlayUiState.running);
      toggleBtn.textContent = overlayUiState.running ? t('btnOverlayClose') : t('btnOverlayOpen');
    }
    if (chkLocked) {
      chkLocked.checked = ov.locked !== false;
    }
    if (chkExclude) {
      chkExclude.checked = ov.excludeFromCapture !== false;
    }
  }

  // Urgent connection-failure toast pop-up (3s auto-fade, pauses while hovered)
  let activeToastMsg = '';
  function showUrgentToast(message) {
    if (!isDebugMode || !message) return;
    const container = document.getElementById('toast-container');
    if (!container) return;

    const text = String(message).trim();
    if (!text) return;
    if (activeToastMsg === text && container.querySelector('.toast-urgent')) {
      return;
    }
    activeToastMsg = text;
    container.textContent = '';

    const toast = document.createElement('div');
    toast.className = 'toast-urgent';
    toast.setAttribute('role', 'alert');

    const icon = document.createElement('span');
    icon.className = 'toast-urgent-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '!';

    const msgEl = document.createElement('span');
    msgEl.className = 'toast-urgent-msg';
    msgEl.textContent = text;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-urgent-close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.textContent = '×';

    toast.appendChild(icon);
    toast.appendChild(msgEl);
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    let fadeTimer = null;
    let removeTimer = null;

    function clearTimers() {
      if (fadeTimer !== null) {
        clearTimeout(fadeTimer);
        fadeTimer = null;
      }
      if (removeTimer !== null) {
        clearTimeout(removeTimer);
        removeTimer = null;
      }
    }

    function dismissNow() {
      clearTimers();
      toast.classList.add('is-fading');
      removeTimer = setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
        if (activeToastMsg === text) activeToastMsg = '';
      }, 280);
    }

    function scheduleDismiss() {
      clearTimers();
      toast.classList.remove('is-fading');
      fadeTimer = setTimeout(dismissNow, 3000);
    }

    toast.addEventListener('mouseenter', function () {
      clearTimers();
      toast.classList.remove('is-fading');
    });

    toast.addEventListener('mouseleave', function () {
      scheduleDismiss();
    });

    closeBtn.addEventListener('click', dismissNow);
    scheduleDismiss();
  }

  function showInfoToast(message) {
    if (!isDebugMode || !message) return;
    const container = document.getElementById('toast-container');
    if (!container) return;
    const text = String(message).trim();
    if (!text) return;

    const existingInfo = container.querySelector('.toast-info');
    if (existingInfo && existingInfo.parentNode) {
      existingInfo.parentNode.removeChild(existingInfo);
    }

    const toast = document.createElement('div');
    toast.className = 'toast-urgent toast-info';
    toast.setAttribute('role', 'status');

    const icon = document.createElement('span');
    icon.className = 'toast-urgent-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '✓';

    const msgEl = document.createElement('span');
    msgEl.className = 'toast-urgent-msg';
    msgEl.textContent = text;

    toast.appendChild(icon);
    toast.appendChild(msgEl);
    container.appendChild(toast);

    setTimeout(function () {
      toast.classList.add('is-fading');
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 280);
    }, 2400);
  }

  function syncMockToggleButton() {
    if (!isDebugMode) return;
    const btn = document.getElementById('btn-mock-toggle');
    if (!btn) return;
    const bs = wsState.backendStatus;
    const isRunning =
      wsState.statusKind === 'connected' &&
      Boolean(bs && (bs.status === 'mock' || bs.mockRunning));
    btn.hidden = false;
    btn.classList.toggle('is-paused', !isRunning);
    btn.textContent = isRunning ? t('btnStopMock') : t('btnStartMock');
  }

  function refreshWsStatusLabel() {
    if (!isDebugMode || !dom.wsStatusPill || !dom.wsStatusText) return;
    const kind = wsState.statusKind;
    dom.wsStatusPill.classList.remove('status-connected', 'status-connecting', 'status-disconnected');
    syncMockToggleButton();

    if (kind === 'connected') {
      const bs = wsState.backendStatus;
      if (bs && typeof bs === 'object') {
        const handle = bs.username ? '@' + bs.username : '';
        if (bs.status === 'live') {
          dom.wsStatusPill.classList.add('status-connected');
          dom.wsStatusText.textContent = handle ? 'LIVE ' + handle : t('wsConnected');
          return;
        }
        if (bs.status === 'mock') {
          dom.wsStatusPill.classList.add('status-connected');
          dom.wsStatusText.textContent = t('statusMock');
          return;
        }
        if (bs.status === 'mock_paused') {
          dom.wsStatusPill.classList.add('status-connecting');
          dom.wsStatusText.textContent = t('statusMockPaused');
          return;
        }
        if (bs.status === 'waiting') {
          dom.wsStatusPill.classList.add('status-connecting');
          dom.wsStatusText.textContent = handle ? handle + t('statusWaitingSuffix') : t('wsConnecting');
          return;
        }
        if (bs.status === 'connecting') {
          dom.wsStatusPill.classList.add('status-connecting');
          dom.wsStatusText.textContent = handle ? handle + t('statusConnectingSuffix') : t('wsConnecting');
          return;
        }
        if (bs.status === 'idle') {
          dom.wsStatusPill.classList.add('status-connecting');
          dom.wsStatusText.textContent = t('statusIdle');
          return;
        }
        if (bs.status === 'error') {
          dom.wsStatusPill.classList.add('status-disconnected');
          dom.wsStatusText.textContent = bs.message || t('wsOffline');
          return;
        }
      }
      dom.wsStatusPill.classList.add('status-connected');
      dom.wsStatusText.textContent = t('wsConnected');
    } else if (kind === 'connecting') {
      dom.wsStatusPill.classList.add('status-connecting');
      dom.wsStatusText.textContent = t('wsConnecting');
    } else if (kind === 'retry') {
      dom.wsStatusPill.classList.add('status-disconnected');
      dom.wsStatusText.textContent = t('wsRetryPrefix') + wsState.retrySec + t('wsRetrySuffix');
    } else {
      dom.wsStatusPill.classList.add('status-disconnected');
      dom.wsStatusText.textContent = t('wsOffline');
    }
  }

  function setWsStatusUi(kind, retrySec) {
    wsState.statusKind = kind;
    wsState.retrySec = retrySec || 0;
    if (kind !== 'connected') {
      wsState.backendStatus = null;
    }
    refreshWsStatusLabel();
  }

  function handleIncomingWsPayload(payload) {
    if (!isPlainObject(payload)) return;

    if (payload.type === 'system_status') {
      wsState.backendStatus = isPlainObject(payload.data) ? payload.data : null;
      refreshWsStatusLabel();
      if (wsState.backendStatus && wsState.backendStatus.status === 'error' && wsState.backendStatus.message) {
        showUrgentToast(wsState.backendStatus.message);
      }
      return;
    }

    if (payload.type === 'overlay_status') {
      overlayUiState.running = Boolean(payload.running);
      if (isPlainObject(payload.overlay)) {
        if (!config.overlay) config.overlay = { locked: true, excludeFromCapture: true };
        if (typeof payload.overlay.locked === 'boolean') config.overlay.locked = payload.overlay.locked;
        if (typeof payload.overlay.excludeFromCapture === 'boolean') {
          config.overlay.excludeFromCapture = payload.overlay.excludeFromCapture;
        }
      }
      refreshOverlayUi();
      return;
    }

    if (payload.type === 'overlay_control') {
      if (isPlainObject(payload.overlay)) {
        if (!config.overlay) config.overlay = { locked: true, excludeFromCapture: true };
        if (typeof payload.overlay.locked === 'boolean') config.overlay.locked = payload.overlay.locked;
        if (typeof payload.overlay.excludeFromCapture === 'boolean') {
          config.overlay.excludeFromCapture = payload.overlay.excludeFromCapture;
        }
        refreshOverlayUi();
      }
      return;
    }

    if (payload.type === 'tunnel_status') {
      tunnelUiState.installed = payload.installed !== false;
      tunnelUiState.running = Boolean(payload.running);
      tunnelUiState.state = String(payload.state || 'stopped');
      tunnelUiState.url = String(payload.url || '');
      tunnelUiState.error = String(payload.error || '');
      refreshTunnelUi();
      if (tunnelUiState.error && isDebugMode) {
        showUrgentAlert(tunnelUiState.error);
      }
      return;
    }

    if (payload.type === 'capture_window_status') {
      captureUiState.running = Boolean(payload.running);
      if (isPlainObject(payload.captureWindow)) {
        if (!config.captureWindow) config.captureWindow = { chroma: 'green', customColor: '#00FF00' };
        if (isValidChromaKey(payload.captureWindow.chroma)) {
          config.captureWindow.chroma = payload.captureWindow.chroma;
        }
        if (payload.captureWindow.customColor) {
          config.captureWindow.customColor = normalizeChromaHex(
            payload.captureWindow.customColor,
            config.captureWindow.customColor
          );
        }
        applyChromaAttribute(config.captureWindow.chroma, config.captureWindow.customColor);
      }
      refreshCaptureUi();
      return;
    }

    if (payload.type === 'capture_window_control') {
      if (isPlainObject(payload.captureWindow)) {
        if (!config.captureWindow) config.captureWindow = { chroma: 'green', customColor: '#00FF00' };
        if (isValidChromaKey(payload.captureWindow.chroma)) {
          config.captureWindow.chroma = payload.captureWindow.chroma;
        }
        if (payload.captureWindow.customColor) {
          config.captureWindow.customColor = normalizeChromaHex(
            payload.captureWindow.customColor,
            config.captureWindow.customColor
          );
        }
        applyChromaAttribute(config.captureWindow.chroma, config.captureWindow.customColor);
        refreshCaptureUi();
        if (isDebugMode) refreshPastelSelects();
      }
      return;
    }

    if (payload.type === 'config_updated' && isPlainObject(payload.config)) {
      const loader = window.WIDGET_CONFIG_LOADER;
      if (loader) {
        // Recompute cleanly from defaults + pushed config + startup URL overrides
        // so per-scene Live Studio overrides (e.g. ?mode=live&max=5) are preserved!
        const nextCfg = deepClone(DEFAULT_CONFIG);
        loader.applyPersistentJson(nextCfg, payload.config);
        loader.applyUrlOverrides(nextCfg);
        config = nextCfg;
        if (config.captureWindow && config.captureWindow.chroma) {
          applyChromaAttribute(config.captureWindow.chroma, config.captureWindow.customColor);
        }
        applyVisualConfig();
        scanAndRegisterLocalFonts();
        probeCustomAssets(false);
        syncActiveBubbleDecorations();
        pruneOverflow();
        updateDomCounter();
        chatPacingQueue.recalibrate();
        if (typeof syncHudControls === 'function') {
          syncHudControls();
        }
        if (
          isDebugMode &&
          payload.sourceClientId &&
          payload.sourceClientId !== thisClientId
        ) {
          setUnsavedState(false);
          showInfoToast(t('toastSynced'));
        }
      }
      return;
    }

    if (payload.type === 'reload_art') {
      assetVersion = Number(payload.version) || Date.now();
      scanAndRegisterLocalFonts();
      probeCustomAssets(assetVersion);
      syncActiveBubbleDecorations();
      refreshActiveBadges();
      if (isDebugMode) {
        showInfoToast(t('toastArtReloaded'));
      }
      return;
    }

    if (payload.type === 'clear_chat') {
      clearStage();
      return;
    }

    enqueueRawEvent(payload);
  }

  function clearWsTimers() {
    if (wsState.reconnectTimer !== null) {
      clearTimeout(wsState.reconnectTimer);
      wsState.reconnectTimer = null;
    }
    if (wsState.countdownTimer !== null) {
      clearInterval(wsState.countdownTimer);
      wsState.countdownTimer = null;
    }
  }

  function teardownSocket() {
    if (!wsState.socket) return;
    const sock = wsState.socket;
    wsState.socket = null;
    sock.onopen = null;
    sock.onmessage = null;
    sock.onerror = null;
    sock.onclose = null;
    try {
      if (sock.readyState === WebSocket.OPEN || sock.readyState === WebSocket.CONNECTING) {
        sock.close();
      }
    } catch (_) {
      // Ignore close errors during teardown
    }
  }

  function scheduleWsReconnect() {
    if (wsState.destroyed) return;
    clearWsTimers();

    const baseMs = clampNumber(config.websocket.reconnectInitialMs, 250, 10000, 1000);
    const maxMs = clampNumber(config.websocket.reconnectMaxMs, baseMs, 60000, 15000);
    const mult = clampNumber(config.websocket.reconnectMultiplier, 1.5, 4, 2);

    const delayMs = Math.min(Math.round(baseMs * Math.pow(mult, wsState.attempt)), maxMs);
    if (wsState.attempt === 0) {
      showUrgentToast(t('toastWsFailed'));
    }
    wsState.attempt += 1;

    let remainingSec = Math.max(1, Math.ceil(delayMs / 1000));
    setWsStatusUi('retry', remainingSec);

    if (isDebugMode) {
      wsState.countdownTimer = setInterval(function () {
        remainingSec -= 1;
        if (remainingSec > 0) {
          setWsStatusUi('retry', remainingSec);
        }
      }, 1000);
    }

    wsState.reconnectTimer = setTimeout(function () {
      connectWebSocket();
    }, delayMs);
  }

  function resolveWebSocketUrl() {
    try {
      const proto = window.location.protocol;
      const host = window.location.host;
      const hostname = (window.location.hostname || '').toLowerCase();
      if (proto === 'https:') {
        return 'wss://' + host + '/ws';
      }
      if (
        proto === 'http:' &&
        host &&
        hostname !== 'localhost' &&
        hostname !== '127.0.0.1' &&
        hostname !== '[::1]'
      ) {
        return 'ws://' + host + '/ws';
      }
    } catch (_) {}
    return config.websocket.url;
  }

  function connectWebSocket(manualReset) {
    if (wsState.destroyed) return;
    clearWsTimers();
    teardownSocket();

    if (manualReset) {
      wsState.attempt = 0;
    }

    const url = resolveWebSocketUrl();
    if (!url || typeof WebSocket === 'undefined') {
      setWsStatusUi('offline');
      return;
    }

    setWsStatusUi('connecting');

    let sock;
    try {
      sock = new WebSocket(url);
    } catch (err) {
      scheduleWsReconnect();
      return;
    }

    wsState.socket = sock;

    sock.onopen = function () {
      if (wsState.socket !== sock) return;
      wsState.attempt = 0;
      clearWsTimers();
      setWsStatusUi('connected');
    };

    sock.onmessage = function (ev) {
      if (wsState.socket !== sock) return;
      let parsed;
      try {
        parsed = JSON.parse(ev.data);
      } catch (err) {
        if (isDebugMode) console.warn('[ChatWidget] Ignored malformed JSON payload:', err);
        return;
      }

      if (Array.isArray(parsed)) {
        parsed.forEach(handleIncomingWsPayload);
      } else {
        handleIncomingWsPayload(parsed);
      }
    };

    sock.onerror = function () {
      // onclose fires immediately after onerror and owns reconnect scheduling
    };

    sock.onclose = function () {
      if (wsState.socket !== sock) return;
      wsState.socket = null;
      scheduleWsReconnect();
    };
  }

  /* --------------------------------------------------------------------------
   * 10. BUILT-IN SIMULATOR ENGINE & ART CALIBRATION HUD (?mode=debug ONLY)
   * ------------------------------------------------------------------------ */
  let simSeq = 1;
  let floodTimerId = null;
  let floodActive = false;
  let giftCycleIndex = 0;
  let microCycleIndex = 0;

  function svgDataUri(markup) {
    return 'data:image/svg+xml,' + encodeURIComponent(markup);
  }

  const SIM_GIFT_ICONS = {
    rose: svgDataUri(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fde3ee"/><path d="M32 48V34" stroke="#4ca87b" stroke-width="4" stroke-linecap="round"/><path d="M32 42c-7-1-10-5-10-5s5-3 10 1" fill="#63be91"/><circle cx="32" cy="24" r="12" fill="#f06b9b"/><circle cx="28" cy="22" r="6" fill="#ff94bb"/><circle cx="36" cy="23" r="5" fill="#e6558a"/><circle cx="32" cy="21" r="4" fill="#ffc2d9"/></svg>'
    ),
    heart: svgDataUri(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#e3f2fd"/><path d="M32 48L18 35c-5-5-5-13 1-17 5-3 10-1 13 3 3-4 8-6 13-3 6 4 6 12 1 17L32 48z" fill="#f06b9b"/><circle cx="24" cy="24" r="3" fill="#ffd6e5"/></svg>'
    ),
    galaxy: svgDataUri(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#eee6fb"/><ellipse cx="32" cy="32" rx="22" ry="9" transform="rotate(-24 32 32)" fill="none" stroke="#9b78d6" stroke-width="4"/><circle cx="32" cy="32" r="11" fill="#f5c259"/><circle cx="48" cy="18" r="3" fill="#78b8f0"/><circle cx="17" cy="45" r="2.5" fill="#f078aa"/></svg>'
    ),
  };

  const SIM_FIXTURES = {
    ja: {
      users: [
        { id: 'u201', nickname: 'もちうさぎ', uniqueId: 'mochi_usagi' },
        { id: 'u202', nickname: 'そらねこ', uniqueId: 'soraneko_jp' },
        { id: 'u203', nickname: 'みるくティー', uniqueId: 'milk_tea_live' },
        { id: 'u204', nickname: 'ゆずポン', uniqueId: 'yuzupon99' },
      ],
      shortMessages: [
        '初見です！配信めちゃくちゃ可愛い！🌸',
        '通りすがりだけどコメント枠すごく見やすい✨',
        '音声すごくクリアで聞きやすい🎧',
        'こんばんは〜遊びに来たよ👋',
      ],
      longMessages: [
        'パステルカラーのふきだし本当に可愛くて見やすいですね！長いコメントを送ったときも文字が枠からはみ出さずにきれいに折り返されて、配信画面がとてもおしゃれに見えます✨🌸',
        'いつも楽しい配信ありがとうございます！仕事終わりにここに来るのが毎日の癒しになっています。今日もゆっくり応援しながら見てますね☕💛',
        '長いURLや英数字が入ったときの折り返しテストです：https://tiktok.com/live/pastel-chat-preview-test-2026 — 枠の中にきれいに収まります！',
      ],
      followerPresets: [
        {
          user: { id: 'fol_jp_01', nickname: 'こはる🌸', uniqueId: 'koharu_chan', tier: 'follower', isFollower: true, isMod: false, isSub: false, isTopGifter: false, badges: [] },
          text: 'フォローしてるよ！おさかなのふきだし可愛すぎる🐟🩵',
        },
        {
          user: { id: 'fol_jp_02', nickname: 'はるかぜ', uniqueId: 'harukaze_dayo', tier: 'follower', isFollower: true, isMod: false, isSub: false, isTopGifter: false, badges: [] },
          text: '今日も楽しみに待ってました！ちょっと長めのコメントを送っても、おさかなの形が崩れずにお腹の中にきれいに収まるね✨',
        },
      ],
      vipPresets: [
        {
          user: { id: 'vip_jp_01', nickname: 'ほしぞら', uniqueId: 'hoshizora_sub', tier: 'vip', isFollower: true, isMod: false, isSub: true, isTopGifter: true, badges: ['gifter', 'sub'] },
          text: 'サブスク8ヶ月目！VIP用のふきだしとステッカー可愛い💛👑',
        },
        {
          user: { id: 'vip_jp_02', nickname: 'さくらVIP', uniqueId: 'sakura_vip', tier: 'vip', isFollower: true, isMod: false, isSub: true, isTopGifter: false, badges: ['sub'] },
          text: '今日も全力で応援してるよ〜！💖✨',
        },
      ],
      modPresets: [
        {
          user: { id: 'mod_jp_01', nickname: 'のあ（モデ）', uniqueId: 'noa_mod', tier: 'mod', isFollower: true, isMod: true, isSub: true, isTopGifter: false, badges: ['mod', 'sub'] },
          text: 'みなさんいらっしゃい！ゆっくりコメントして楽しんでいってね🛡️✨',
        },
        {
          user: { id: 'mod_jp_02', nickname: 'こはく', uniqueId: 'kohaku_guard', tier: 'mod', isFollower: true, isMod: true, isSub: true, isTopGifter: true, badges: ['mod', 'gifter', 'sub'] },
          text: 'モデレーター専用枠にバッジ3つ並んでもきれい✨',
        },
      ],
      gifts: [
        {
          user: { id: 'g_jp_01', nickname: 'さくら', uniqueId: 'sakura_live', tier: 'vip', isFollower: true, isMod: false, isSub: true, isTopGifter: false, badges: ['sub'] },
          giftName: 'バラ',
          giftCount: 5,
          diamondCount: 1,
          giftIconUrl: SIM_GIFT_ICONS.rose,
        },
        {
          user: { id: 'g_jp_02', nickname: 'あおい', uniqueId: 'aoi_star', tier: 'vip', isFollower: true, isMod: false, isSub: true, isTopGifter: true, badges: ['gifter', 'sub'] },
          giftName: '指ハート',
          giftCount: 20,
          diamondCount: 5,
          giftIconUrl: SIM_GIFT_ICONS.heart,
        },
        {
          user: { id: 'g_jp_03', nickname: 'れお', uniqueId: 'reo_king', tier: 'vip', isFollower: true, isMod: false, isSub: true, isTopGifter: true, badges: ['gifter', 'sub'] },
          giftName: 'ギャラクシー',
          giftCount: 50,
          diamondCount: 1000,
          giftIconUrl: SIM_GIFT_ICONS.galaxy,
        },
      ],
    },
    en: {
      users: [
        { id: 'u101', nickname: 'PixelKitsune', uniqueId: 'pixel_kitsune' },
        { id: 'u102', nickname: 'NightOwl_GG', uniqueId: 'nightowl_gg' },
        { id: 'u103', nickname: 'KuroNeko', uniqueId: 'kuroneko_live' },
        { id: 'u104', nickname: 'AetherDrift', uniqueId: 'aether_drift' },
      ],
      shortMessages: [
        'First time catching the stream live 👋',
        'Love the stream setup! 🔥',
        'Audio levels sound super crisp tonight 🎧',
        'That pastel overlay is so clean ✨',
      ],
      longMessages: [
        'Just wanted to say the cozy vibes tonight are unmatched! The custom pastel chat looks super clean even on a longer multi-line message like this one ✨🌸',
        'I have been hanging out in stream all evening and everything from the audio to the artwork feels so warm and welcoming. Hope everyone is having an awesome night! 💛☕',
        'Checking how long links wrap cleanly inside the chat box: https://tiktok.com/live/cozy-pastel-chat-wrap-check-2026 — stays neatly inside the bubble!',
      ],
      followerPresets: [
        {
          user: { id: 'fol_01', nickname: 'MochiBoba', uniqueId: 'mochiboba', tier: 'follower', isFollower: true, isMod: false, isSub: false, isTopGifter: false, badges: [] },
          text: 'Following! So happy I caught the live stream tonight 🩵✨',
        },
        {
          user: { id: 'fol_02', nickname: 'SynthWave99', uniqueId: 'synthwave99', tier: 'follower', isFollower: true, isMod: false, isSub: false, isTopGifter: false, badges: [] },
          text: 'Fan club checking in! Loving the pastel sky follower bubble 🌸',
        },
      ],
      vipPresets: [
        {
          user: { id: 'vip_01', nickname: 'StarlightPatron', uniqueId: 'starlight_patron', tier: 'vip', isFollower: true, isMod: false, isSub: true, isTopGifter: true, badges: ['gifter', 'sub'] },
          text: 'Month 8 sub! VIP bubble and corner sticker look adorable 💛👑',
        },
        {
          user: { id: 'vip_02', nickname: 'BloomPetal', uniqueId: 'bloom_petal', tier: 'vip', isFollower: true, isMod: false, isSub: true, isTopGifter: false, badges: ['sub'] },
          text: 'Subscriber frame looks so warm and readable! ✨💖',
        },
      ],
      modPresets: [
        {
          user: { id: 'mod_01', nickname: 'NovaMod', uniqueId: 'nova_mod', tier: 'mod', isFollower: true, isMod: true, isSub: true, isTopGifter: false, badges: ['mod', 'sub'] },
          text: 'Welcome in everyone! Keep chat cozy and enjoy the stream 🛡️✨',
        },
        {
          user: { id: 'mod_02', nickname: 'CobaltGuard', uniqueId: 'cobalt_guard', tier: 'mod', isFollower: true, isMod: true, isSub: true, isTopGifter: true, badges: ['mod', 'gifter', 'sub'] },
          text: 'Moderator tier frame + all three role badges sitting crisp! ✨',
        },
      ],
      gifts: [
        {
          user: { id: 'g01', nickname: 'BloomPetal', uniqueId: 'bloom_petal', tier: 'vip', isFollower: true, isMod: false, isSub: true, isTopGifter: false, badges: ['sub'] },
          giftName: 'Rose',
          giftCount: 5,
          diamondCount: 1,
          giftIconUrl: SIM_GIFT_ICONS.rose,
        },
        {
          user: { id: 'g02', nickname: 'CyberPulse', uniqueId: 'cyber_pulse', tier: 'vip', isFollower: true, isMod: false, isSub: true, isTopGifter: true, badges: ['gifter', 'sub'] },
          giftName: 'Finger Heart',
          giftCount: 20,
          diamondCount: 5,
          giftIconUrl: SIM_GIFT_ICONS.heart,
        },
        {
          user: { id: 'g03', nickname: 'CelestialKing', uniqueId: 'celestial_king', tier: 'vip', isFollower: true, isMod: false, isSub: true, isTopGifter: true, badges: ['gifter', 'sub'] },
          giftName: 'Galaxy',
          giftCount: 50,
          diamondCount: 1000,
          giftIconUrl: SIM_GIFT_ICONS.galaxy,
        },
      ],
    },
  };

  function getFixtures() {
    return SIM_FIXTURES[currentLang] || SIM_FIXTURES.ja;
  }

  const SIM_MICRO_TYPES = ['follow', 'join', 'share'];

  function randomItem(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function makeSimId(prefix) {
    simSeq += 1;
    return 'sim_' + prefix + '_' + Date.now() + '_' + simSeq;
  }

  function triggerDefaultChat() {
    const fx = getFixtures();
    const u = randomItem(fx.users);
    enqueueRawEvent({
      type: 'chat',
      id: makeSimId('default'),
      timestamp: Date.now(),
      user: {
        id: u.id,
        nickname: u.nickname,
        uniqueId: u.uniqueId,
        tier: 'default',
        isFollower: false,
        isMod: false,
        isSub: false,
        isTopGifter: false,
        badges: [],
      },
      data: {
        text: randomItem(fx.shortMessages),
        giftName: null,
        giftCount: 0,
      },
    });
  }

  function triggerFollowerChat() {
    const fx = getFixtures();
    const preset = fx.followerPresets[simSeq % fx.followerPresets.length];
    enqueueRawEvent({
      type: 'chat',
      id: makeSimId('follower'),
      timestamp: Date.now(),
      user: deepClone(preset.user),
      data: {
        text: preset.text,
        giftName: null,
        giftCount: 0,
      },
    });
  }

  function triggerLongParagraph() {
    const fx = getFixtures();
    const u = randomItem(fx.users);
    enqueueRawEvent({
      type: 'chat',
      id: makeSimId('long'),
      timestamp: Date.now(),
      user: {
        id: u.id,
        nickname: u.nickname,
        uniqueId: u.uniqueId,
        tier: 'default',
        isFollower: false,
        isMod: false,
        isSub: false,
        isTopGifter: false,
        badges: [],
      },
      data: {
        text: randomItem(fx.longMessages),
        giftName: null,
        giftCount: 0,
      },
    });
  }

  function triggerVipChat() {
    const fx = getFixtures();
    const preset = fx.vipPresets[simSeq % fx.vipPresets.length];
    const u = deepClone(preset.user);
    u.sticker = 'vip';
    enqueueRawEvent({
      type: 'chat_vip',
      id: makeSimId('vip'),
      timestamp: Date.now(),
      user: u,
      data: {
        text: preset.text,
        giftName: null,
        giftCount: 0,
      },
    });
  }

  function triggerVipStickerChat() {
    const fx = getFixtures();
    const preset = fx.vipPresets[simSeq % fx.vipPresets.length];
    const u = deepClone(preset.user);
    u.sticker = 'vip';
    enqueueRawEvent({
      type: 'chat_vip',
      id: makeSimId('sticker_vip'),
      timestamp: Date.now(),
      user: u,
      data: {
        text: currentLang === 'en'
          ? 'VIP corner sticker alignment check! ✨⭐'
          : 'VIPステッカーの位置チェック！✨⭐',
        giftName: null,
        giftCount: 0,
      },
    });
  }

  function triggerHeartsStickerChat() {
    const fx = getFixtures();
    const preset = fx.followerPresets[simSeq % fx.followerPresets.length];
    const u = deepClone(preset.user);
    u.sticker = 'hearts';
    const milestone = clampNumber(config.limits.likesMilestone, 1, 100000, 100);
    enqueueRawEvent({
      type: 'chat',
      id: makeSimId('sticker_hearts'),
      timestamp: Date.now(),
      user: u,
      data: {
        text: currentLang === 'en'
          ? 'Reached ' + milestone + ' hearts! Love the heart corner charm 💖🐟'
          : 'ハート ' + milestone + ' 回達成！ハートのステッカー可愛い💖🐟',
        giftName: null,
        giftCount: 0,
      },
    });
  }

  function triggerModChat() {
    const fx = getFixtures();
    const preset = fx.modPresets[simSeq % fx.modPresets.length];
    enqueueRawEvent({
      type: 'chat_vip',
      id: makeSimId('mod'),
      timestamp: Date.now(),
      user: deepClone(preset.user),
      data: {
        text: preset.text,
        giftName: null,
        giftCount: 0,
      },
    });
  }

  function triggerGiftCombo() {
    const fx = getFixtures();
    const g = fx.gifts[giftCycleIndex % fx.gifts.length];
    giftCycleIndex += 1;
    enqueueRawEvent({
      type: 'gift',
      id: makeSimId('gift'),
      timestamp: Date.now(),
      user: deepClone(g.user),
      data: {
        text: null,
        giftName: g.giftName,
        giftCount: g.giftCount,
        diamondCount: g.diamondCount,
        giftIconUrl: g.giftIconUrl,
      },
    });
  }

  function triggerChatBurst20() {
    const fx = getFixtures();
    for (let i = 1; i <= 20; i++) {
      if (i === 12) {
        // Inject a VIP message mid-burst to demonstrate Priority Bypass
        const vipPreset = fx.vipPresets[0];
        const vu = deepClone(vipPreset.user);
        vu.sticker = 'vip';
        enqueueRawEvent({
          type: 'chat_vip',
          id: makeSimId('burst_vip_' + i),
          timestamp: Date.now(),
          user: vu,
          data: {
            text: currentLang === 'en'
              ? '[VIP Priority] Jumped ahead of the burst queue! ⭐'
              : '【VIP優先】待機キューを追い越して表示！⭐',
            giftName: null,
            giftCount: 0,
          },
        });
      } else if (i === 16) {
        // Inject a Gift mid-burst to demonstrate Gift Priority Bypass
        const giftPreset = fx.gifts[0];
        enqueueRawEvent({
          type: 'gift',
          id: makeSimId('burst_gift_' + i),
          timestamp: Date.now(),
          user: deepClone(giftPreset.user),
          data: {
            text: null,
            giftName: giftPreset.giftName,
            giftCount: giftPreset.giftCount,
            diamondCount: giftPreset.diamondCount,
            giftIconUrl: giftPreset.giftIconUrl,
          },
        });
      } else {
        const u = fx.users[i % fx.users.length];
        const isFol = i % 3 === 0;
        enqueueRawEvent({
          type: 'chat',
          id: makeSimId('burst_' + i),
          timestamp: Date.now(),
          user: {
            id: u.id + '_' + i,
            nickname: u.nickname,
            uniqueId: u.uniqueId,
            tier: isFol ? 'follower' : 'default',
            isFollower: isFol,
            isMod: false,
            isSub: false,
            isTopGifter: false,
            badges: [],
          },
          data: {
            text: currentLang === 'en'
              ? 'Burst msg #' + i + ' — smooth adaptive pacing check ✨'
              : '集中コメント #' + i + ' — 読みやすいペースで表示テスト ✨',
            giftName: null,
            giftCount: 0,
          },
        });
      }
    }
  }

  let transitionPreviewSeq = 0;
  function triggerTransitionPreview() {
    transitionPreviewSeq += 1;
    const tiers = ['default', 'follower', 'vip', 'mod'];
    const tier = tiers[(transitionPreviewSeq - 1) % tiers.length];
    enqueueRawEvent({
      type: tier === 'vip' || tier === 'mod' ? 'chat_vip' : 'chat',
      id: makeSimId('trans_preview_' + transitionPreviewSeq),
      timestamp: Date.now(),
      lifetimeOverrideMs: 2200,
      bypassQueue: true,
      user: {
        id: 'preview_u_' + transitionPreviewSeq,
        nickname: currentLang === 'en' ? 'MotionCheck #' + transitionPreviewSeq : '動きテスト #' + transitionPreviewSeq,
        uniqueId: 'motion_preview_' + transitionPreviewSeq,
        tier: tier,
        isFollower: tier !== 'default',
        isMod: tier === 'mod',
        isSub: tier === 'vip',
        isTopGifter: false,
        badges: tier === 'mod' ? ['mod'] : tier === 'vip' ? ['sub'] : [],
      },
      data: {
        text:
          currentLang === 'en'
            ? 'Watch appear → glide → disappear (2.2s) ✨'
            : '登場 → スムーズ移動 → 退場を2.2秒でプレビュー ✨',
        giftName: null,
        giftCount: 0,
      },
    });
  }

  function triggerEnglishSampleChat() {
    enqueueRawEvent({
      type: 'chat',
      id: makeSimId('en_sample'),
      timestamp: Date.now(),
      user: {
        id: 'sim_en_01',
        nickname: 'PastelVibe ✨',
        uniqueId: 'pastel_vibe_en',
        tier: 'default',
        isFollower: false,
        isMod: false,
        isSub: false,
        isTopGifter: false,
        badges: [],
      },
      data: {
        text: 'Hello chat! Cozy pastel stream vibes 100/10 ✨',
        giftName: null,
        giftCount: 0,
      },
    });
  }

  function triggerThaiSampleChat() {
    enqueueRawEvent({
      type: 'chat',
      id: makeSimId('thai_sample'),
      timestamp: Date.now(),
      user: {
        id: 'sim_thai_01',
        nickname: 'NongBoba 🧋',
        uniqueId: 'nong_boba_th',
        tier: 'follower',
        isFollower: true,
        isMod: false,
        isSub: false,
        isTopGifter: false,
        badges: [],
      },
      data: {
        text: 'สวัสดีครับ! น้ำปั่นกิ๊บเก๋มาก 100/10 🔥',
        giftName: null,
        giftCount: 0,
      },
    });
  }

  let simJoinRushTimer = null;
  function triggerJoinRush10() {
    if (simJoinRushTimer !== null) {
      clearTimeout(simJoinRushTimer);
      simJoinRushTimer = null;
    }

    const filter = (config.limits && config.limits.joinAlertFilter) || 'all';
    if (!config.events.showJoin || filter === 'off') {
      return;
    }

    const roster = currentLang === 'en'
      ? [
          { nickname: 'PixelKitsune', isFollower: false, tier: 'default' },
          { nickname: 'MochiBoba', isFollower: true, tier: 'follower' },
          { nickname: 'NightOwl_GG', isFollower: false, tier: 'default' },
          { nickname: 'StarlitMina', isFollower: true, tier: 'vip', isSub: true },
          { nickname: 'KuroNeko', isFollower: false, tier: 'default' },
          { nickname: 'SynthWave99', isFollower: true, tier: 'follower' },
          { nickname: 'AetherDrift', isFollower: false, tier: 'default' },
          { nickname: 'YukiSenpai', isFollower: true, tier: 'mod', isMod: true },
          { nickname: 'CozyMatcha', isFollower: false, tier: 'default' },
          { nickname: 'HaruKaze', isFollower: true, tier: 'follower' },
        ]
      : [
          { nickname: 'もちうさぎ', isFollower: false, tier: 'default' },
          { nickname: 'こはる🌸', isFollower: true, tier: 'follower' },
          { nickname: 'そらねこ', isFollower: false, tier: 'default' },
          { nickname: 'さくらVIP', isFollower: true, tier: 'vip', isSub: true },
          { nickname: 'ゆめみる', isFollower: false, tier: 'default' },
          { nickname: 'はるかぜ', isFollower: true, tier: 'follower' },
          { nickname: 'しろくま☕', isFollower: false, tier: 'default' },
          { nickname: 'のあ（モデ）', isFollower: true, tier: 'mod', isMod: true },
          { nickname: 'あおい', isFollower: false, tier: 'default' },
          { nickname: 'ほしぞら', isFollower: true, tier: 'follower' },
        ];

    const accepted = roster.filter(function (v) {
      if (filter === 'followers_only') {
        return Boolean(v.isFollower || v.isSub || v.isMod);
      }
      return true;
    });
    if (!accepted.length) return;

    const latest = accepted[accepted.length - 1];
    const count = accepted.length;
    const text =
      count === 1
        ? latest.nickname + ' joined'
        : latest.nickname + ' + ' + (count - 1) + ' others joined';

    // Show immediate coalescing feedback, then flush the 10-viewer batch after joinBatchWindowMs
    const windowMs = clampNumber(config.limits.joinBatchWindowMs, 250, 15000, 2000);
    const delayMs = Math.min(windowMs, 400);
    simJoinRushTimer = setTimeout(function () {
      simJoinRushTimer = null;
      enqueueRawEvent({
        type: 'join',
        id: makeSimId('join_rush'),
        timestamp: Date.now(),
        user: {
          id: 'rush_' + simSeq,
          nickname: latest.nickname,
          uniqueId: 'rush_viewer',
          tier: latest.tier,
          isFollower: latest.isFollower,
          isMod: Boolean(latest.isMod),
          isSub: Boolean(latest.isSub),
          isTopGifter: false,
          badges: [],
        },
        data: {
          text: text,
          joinCount: count,
          giftName: null,
          giftCount: 0,
        },
      });
    }, delayMs);
  }

  function triggerMicroEvent() {
    const fx = getFixtures();
    const u = randomItem(fx.users);
    const microType = SIM_MICRO_TYPES[microCycleIndex % SIM_MICRO_TYPES.length];
    microCycleIndex += 1;
    enqueueRawEvent({
      type: microType,
      id: makeSimId(microType),
      timestamp: Date.now(),
      user: {
        id: u.id,
        nickname: u.nickname,
        uniqueId: u.uniqueId,
        tier: 'default',
        isFollower: false,
        isMod: false,
        isSub: false,
        isTopGifter: false,
        badges: [],
      },
      data: {
        text: null,
        giftName: null,
        giftCount: 0,
      },
    });
  }

  function scheduleNextFloodTick() {
    if (!floodActive) return;
    const minMs = clampNumber(config.debug.floodMinIntervalMs, 80, 1000, 200);
    const maxMs = clampNumber(config.debug.floodMaxIntervalMs, minMs, 2000, 333);
    const nextDelay = Math.round(minMs + Math.random() * (maxMs - minMs));

    floodTimerId = setTimeout(function () {
      if (!floodActive) return;
      const roll = Math.random();
      if (roll < 0.30) triggerDefaultChat();
      else if (roll < 0.55) triggerFollowerChat();
      else if (roll < 0.65) triggerLongParagraph();
      else if (roll < 0.77) triggerVipChat();
      else if (roll < 0.85) triggerModChat();
      else if (roll < 0.93) triggerGiftCombo();
      else triggerMicroEvent();
      scheduleNextFloodTick();
    }, nextDelay);
  }

  function toggleChatFlood(btnEl) {
    floodActive = !floodActive;
    if (btnEl) {
      btnEl.classList.toggle('is-active', floodActive);
      btnEl.setAttribute('aria-pressed', String(floodActive));
    }
    if (floodActive) {
      triggerDefaultChat();
      scheduleNextFloodTick();
    } else if (floodTimerId !== null) {
      clearTimeout(floodTimerId);
      floodTimerId = null;
    }
  }

  function generateExportConfigSnippet() {
    const artExport = {
      useCustomArt: config.art.useCustomArt,
      artScale: config.art.artScale,
      showNineSliceGuidesInDebug: config.art.showNineSliceGuidesInDebug,
      sliceInset: {
        top: config.art.sliceInset.top,
        right: config.art.sliceInset.right,
        bottom: config.art.sliceInset.bottom,
        left: config.art.sliceInset.left,
      },
      padding: {
        top: config.art.padding.top,
        right: config.art.padding.right,
        bottom: config.art.padding.bottom,
        left: config.art.padding.left,
      },
      bubbleOpacity: Number(config.art.bubbleOpacity.toFixed(2)),
      nameplate: deepClone(config.art.nameplate),
      charm: deepClone(config.art.charm),
      assets: deepClone(config.art.assets),
    };

    const typographyExport = {
      fontSizePx: config.typography.fontSizePx,
      usernameFontSizePx: config.typography.usernameFontSizePx,
      lineHeight: config.typography.lineHeight,
    };

    return (
      '// Paste into window.WIDGET_CONFIG inside config.js:\n' +
      'art: ' +
      JSON.stringify(artExport, null, 2) +
      ',\n' +
      'typography: ' +
      JSON.stringify(typographyExport, null, 2) +
      ','
    );
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(function () {
        return legacyCopyText(text);
      });
    }
    return Promise.resolve(legacyCopyText(text));
  }

  function legacyCopyText(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus({ preventScroll: true });
    ta.select();
    try {
      document.execCommand('copy');
    } finally {
      ta.blur();
      document.body.removeChild(ta);
      const sel = window.getSelection && window.getSelection();
      if (sel && typeof sel.removeAllRanges === 'function') {
        sel.removeAllRanges();
      }
    }
  }

  // Custom Flat-Pastel Dropdown Enhancer (replaces native OS <select> popups)
  const pastelSelectControllers = [];

  function closeAllPastelSelects(exceptCtrl) {
    pastelSelectControllers.forEach(function (ctrl) {
      if (ctrl !== exceptCtrl) ctrl.close();
    });
  }

  function refreshPastelSelects() {
    pastelSelectControllers.forEach(function (ctrl) {
      ctrl.sync();
    });
  }

  function upgradePastelSelects() {
    if (!isDebugMode) return;
    const selects = document.querySelectorAll('select.pastel-select');
    selects.forEach(function (selectEl) {
      if (selectEl.dataset.pselectUpgraded === 'true') return;
      selectEl.dataset.pselectUpgraded = 'true';

      const wrap = document.createElement('div');
      wrap.className = 'pselect';
      if (selectEl.classList.contains('preset-select')) {
        wrap.classList.add('is-preset', 'open-up');
      }

      const parent = selectEl.parentNode;
      if (!parent) return;
      parent.insertBefore(wrap, selectEl);
      wrap.appendChild(selectEl);
      selectEl.classList.add('pselect-native');
      selectEl.tabIndex = -1;

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'pselect-trigger';
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');

      const labelSpan = document.createElement('span');
      labelSpan.className = 'pselect-label';
      trigger.appendChild(labelSpan);

      const chevron = document.createElementNS(SVG_NS, 'svg');
      chevron.setAttribute('viewBox', '0 0 24 24');
      chevron.setAttribute('fill', 'none');
      chevron.setAttribute('stroke', 'currentColor');
      chevron.setAttribute('stroke-width', '2.6');
      chevron.setAttribute('stroke-linecap', 'round');
      chevron.setAttribute('stroke-linejoin', 'round');
      chevron.setAttribute('class', 'pselect-chevron');
      chevron.setAttribute('aria-hidden', 'true');
      const poly = document.createElementNS(SVG_NS, 'polyline');
      poly.setAttribute('points', '6 9 12 15 18 9');
      chevron.appendChild(poly);
      trigger.appendChild(chevron);

      const menu = document.createElement('div');
      menu.className = 'pselect-menu';
      menu.setAttribute('role', 'listbox');
      menu.hidden = true;

      wrap.appendChild(trigger);
      wrap.appendChild(menu);

      let isOpen = false;

      function getOptionFontFamily(selectId, optValue) {
        if (selectId === 'cal-font-en') {
          return optValue === 'Custom Local'
            ? '"CustomLocalEN", "Nunito", sans-serif'
            : '"' + optValue + '", "Nunito", sans-serif';
        }
        if (selectId === 'cal-font-th') {
          return optValue === 'Custom Local'
            ? '"CustomLocalTH", "Mitr", "Nunito", sans-serif'
            : '"' + optValue + '", "Mitr", "Nunito", sans-serif';
        }
        if (selectId === 'cal-font-preset') {
          const p = FONT_PRESETS[optValue];
          if (p) {
            return '"' + p.english + '", "' + p.thai + '", sans-serif';
          }
        }
        return '';
      }

      function sync() {
        const opts = Array.prototype.slice.call(selectEl.options || []);
        const selectedOpt = opts.find(function (o) { return o.selected; }) || opts[0];
        labelSpan.textContent = selectedOpt ? selectedOpt.textContent : '';
        const selectedFont = selectedOpt ? getOptionFontFamily(selectEl.id, selectedOpt.value) : '';
        labelSpan.style.fontFamily = selectedFont || '';
        labelSpan.classList.toggle('is-font-preview', Boolean(selectedFont));

        menu.textContent = '';
        opts.forEach(function (opt) {
          const itemBtn = document.createElement('button');
          itemBtn.type = 'button';
          itemBtn.className = 'pselect-option' + (opt.value === selectEl.value ? ' is-selected' : '');
          itemBtn.setAttribute('role', 'option');
          itemBtn.setAttribute('aria-selected', String(opt.value === selectEl.value));
          itemBtn.dataset.value = opt.value;

          const optFont = getOptionFontFamily(selectEl.id, opt.value);
          if (optFont) {
            itemBtn.style.fontFamily = optFont;
            itemBtn.classList.add('is-font-preview');
          }

          const textSpan = document.createElement('span');
          textSpan.textContent = opt.textContent;
          itemBtn.appendChild(textSpan);

          if (opt.value === selectEl.value) {
            const check = document.createElement('span');
            check.className = 'pselect-check';
            check.textContent = '✓';
            itemBtn.appendChild(check);
          }

          itemBtn.addEventListener('click', function () {
            const changed = selectEl.value !== opt.value;
            selectEl.value = opt.value;
            close();
            sync();
            if (changed) {
              selectEl.dispatchEvent(new Event('change', { bubbles: true }));
            }
          });

          menu.appendChild(itemBtn);
        });
      }

      function open() {
        closeAllPastelSelects(ctrl);
        sync();
        // Auto-flip upward if close to bottom of viewport
        if (!wrap.classList.contains('is-preset')) {
          const rect = trigger.getBoundingClientRect();
          const spaceBelow = window.innerHeight - rect.bottom;
          wrap.classList.toggle('open-up', spaceBelow < 220 && rect.top > spaceBelow);
        }
        isOpen = true;
        wrap.classList.add('is-open');
        menu.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
      }

      function close() {
        if (!isOpen) return;
        isOpen = false;
        wrap.classList.remove('is-open');
        menu.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
      }

      trigger.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (isOpen) close();
        else open();
      });

      trigger.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') {
          close();
        } else if (ev.key === 'ArrowDown' || ev.key === 'Enter' || ev.key === ' ') {
          if (!isOpen) {
            ev.preventDefault();
            open();
          }
        }
      });

      const ctrl = { sync: sync, open: open, close: close, wrap: wrap, select: selectEl };
      pastelSelectControllers.push(ctrl);
      sync();
    });

    if (!document.documentElement.dataset.pselectDocBound) {
      document.documentElement.dataset.pselectDocBound = 'true';
      document.addEventListener('click', function (ev) {
        const inside = pastelSelectControllers.some(function (c) {
          return c.wrap.contains(ev.target);
        });
        if (!inside) closeAllPastelSelects(null);
      });
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') closeAllPastelSelects(null);
      });
    }
  }

  // Cute Flat-Pastel ELI5 Hover Tooltip Controller
  function initPastelTooltips() {
    if (!isDebugMode) return;
    const tipEl = document.getElementById('pastel-tooltip');
    if (!tipEl) return;

    let activeTarget = null;

    function positionTooltip(target) {
      const rect = target.getBoundingClientRect();
      tipEl.style.left = '0px';
      tipEl.style.top = '0px';
      const tipW = tipEl.offsetWidth || 220;
      const tipH = tipEl.offsetHeight || 48;

      let left = rect.left + rect.width / 2 - tipW / 2;
      left = Math.max(10, Math.min(window.innerWidth - tipW - 10, left));

      let top = rect.top - tipH - 8;
      if (top < 10) {
        top = rect.bottom + 8;
      }
      tipEl.style.left = Math.round(left) + 'px';
      tipEl.style.top = Math.round(top) + 'px';
    }

    function showTip(target) {
      const key = target && target.dataset ? target.dataset.tipKey : null;
      if (!key) return;
      const text = t(key);
      if (!text || text === key) return;
      activeTarget = target;
      tipEl.textContent = text;
      positionTooltip(target);
      tipEl.classList.add('is-visible');
    }

    function hideTip() {
      activeTarget = null;
      tipEl.classList.remove('is-visible');
    }

    document.addEventListener('mouseover', function (ev) {
      const target = ev.target && ev.target.closest ? ev.target.closest('[data-tip-key]') : null;
      if (target) {
        showTip(target);
      } else if (activeTarget) {
        hideTip();
      }
    });

    document.addEventListener('mouseout', function (ev) {
      if (!activeTarget) return;
      const related = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest('[data-tip-key]') : null;
      if (related !== activeTarget) {
        hideTip();
      }
    });

    const hudScroll = document.querySelector('.hud-scroll');
    if (hudScroll) {
      hudScroll.addEventListener('scroll', hideTip, { passive: true });
    }
  }

  // Unsaved Changes Reminder Controller
  function setUnsavedState(isDirty) {
    if (!isDebugMode) return;
    const banner = document.getElementById('unsaved-banner');
    const saveBtn = document.getElementById('btn-save-config');
    if (banner) banner.hidden = !isDirty;
    if (saveBtn) saveBtn.classList.toggle('has-unsaved', Boolean(isDirty));
  }

  function initDebugHud() {
    if (!isDebugMode) return;
    upgradePastelSelects();
    initPastelTooltips();

    // Mark unsaved whenever any setting input/checkbox/select changes inside either .hud-scroll panel
    const hudScrollEls = document.querySelectorAll('.hud-panel .hud-scroll');
    if (hudScrollEls.length > 0) {
      const markIfSetting = function (ev) {
        const target = ev.target;
        if (!target || !target.matches) return;
        if (target.id === 'sim-type-select') return;
        if (target.matches('input, select, textarea')) {
          setUnsavedState(true);
          refreshDefaultCues();
        }
      };
      hudScrollEls.forEach(function (el) {
        el.addEventListener('input', markIfSetting);
        el.addEventListener('change', markIfSetting);
      });
    }

    // Collapsible HUD button
    if (dom.btnToggleHud && dom.appShell) {
      dom.btnToggleHud.addEventListener('click', function () {
        const collapsed = dom.appShell.classList.toggle('hud-collapsed');
        dom.btnToggleHud.setAttribute('aria-expanded', String(!collapsed));
        dom.btnToggleHud.textContent = collapsed ? t('showControls') : t('hideControls');
      });
    }

    // Language switcher (日本語 <-> English)
    const langBtn = document.getElementById('btn-lang-toggle');
    if (langBtn) {
      langBtn.addEventListener('click', function () {
        currentLang = currentLang === 'ja' ? 'en' : 'ja';
        try {
          window.localStorage.setItem('widget_lang', currentLang);
        } catch (_) {
          // Ignore storage errors
        }
        applyLanguage();
        refreshOverlayUi();
        refreshCaptureUi();
        refreshTunnelUi();
        renderAssetStatusPanel();
        refreshPastelSelects();
        chatPacingQueue.updateTelemetry();
      });
    }

    // 3-column layout shows Preview & Live (left), Canvas (center), Design & Style (right) simultaneously.

    // Collapsible Section Accordions (persisted in localStorage)
    const accordions = document.querySelectorAll('.hud-accordion[data-accordion-id]');
    let savedAccordions = {};
    try {
      const rawAcc = window.localStorage.getItem('widget_accordions_v1');
      if (rawAcc) savedAccordions = JSON.parse(rawAcc) || {};
    } catch (_) {
      savedAccordions = {};
    }
    accordions.forEach(function (det) {
      const key = det.dataset.accordionId;
      if (key && typeof savedAccordions[key] === 'boolean') {
        det.open = savedAccordions[key];
      }
      det.addEventListener('toggle', function () {
        if (!key) return;
        savedAccordions[key] = det.open;
        try {
          window.localStorage.setItem('widget_accordions_v1', JSON.stringify(savedAccordions));
        } catch (_) {
          // Ignore storage errors
        }
      });
    });

    // Desktop Overlay Controls (On-Live Tab)
    const btnOverlayToggle = document.getElementById('btn-overlay-toggle');
    const btnOverlayReset = document.getElementById('btn-overlay-reset');
    const calOverlayLocked = document.getElementById('cal-overlay-locked');
    const calOverlayExclude = document.getElementById('cal-overlay-exclude');

    function postOverlayApi(bodyObj) {
      return fetch('/api/overlay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj),
      })
        .then(function (r) {
          return r.ok ? r.json() : null;
        })
        .then(function (data) {
          if (data && typeof data === 'object') {
            overlayUiState.running = Boolean(data.running);
            if (isPlainObject(data.overlay)) {
              if (!config.overlay) config.overlay = { locked: true, excludeFromCapture: true };
              if (typeof data.overlay.locked === 'boolean') config.overlay.locked = data.overlay.locked;
              if (typeof data.overlay.excludeFromCapture === 'boolean') {
                config.overlay.excludeFromCapture = data.overlay.excludeFromCapture;
              }
            }
            refreshOverlayUi();
          }
        })
        .catch(function () {
          // Ignore network errors when running static-only without run.py
        });
    }

    if (btnOverlayToggle) {
      btnOverlayToggle.addEventListener('click', function () {
        btnOverlayToggle.disabled = true;
        postOverlayApi({ action: 'toggle' }).finally(function () {
          btnOverlayToggle.disabled = false;
        });
      });
    }

    if (btnOverlayReset) {
      btnOverlayReset.addEventListener('click', function () {
        postOverlayApi({ action: 'reset' });
      });
    }

    if (calOverlayLocked) {
      calOverlayLocked.addEventListener('change', function () {
        if (!config.overlay) config.overlay = { locked: true, excludeFromCapture: true };
        config.overlay.locked = calOverlayLocked.checked;
        postOverlayApi({ action: 'update', locked: calOverlayLocked.checked });
      });
    }

    if (calOverlayExclude) {
      calOverlayExclude.addEventListener('change', function () {
        if (!config.overlay) config.overlay = { locked: true, excludeFromCapture: true };
        config.overlay.excludeFromCapture = calOverlayExclude.checked;
        postOverlayApi({ action: 'update', excludeFromCapture: calOverlayExclude.checked });
      });
    }

    // Fetch live desktop overlay running state on HUD init
    fetch('/api/overlay', { cache: 'no-store' })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (data && typeof data === 'object') {
          overlayUiState.running = Boolean(data.running);
          if (isPlainObject(data.overlay)) {
            if (!config.overlay) config.overlay = { locked: true, excludeFromCapture: true };
            if (typeof data.overlay.locked === 'boolean') config.overlay.locked = data.overlay.locked;
            if (typeof data.overlay.excludeFromCapture === 'boolean') {
              config.overlay.excludeFromCapture = data.overlay.excludeFromCapture;
            }
          }
          refreshOverlayUi();
        }
      })
      .catch(function () {
        // Static-only mode
      });

    // Transparent Link (Cloudflare Quick Tunnel for TikTok Live Studio Link Source)
    const btnTunnelToggle = document.getElementById('btn-tunnel-toggle');
    const btnTunnelCopy = document.getElementById('btn-tunnel-copy');
    const tunnelUrlInput = document.getElementById('tunnel-url-input');

    function applyTunnelPayload(data) {
      if (!data || typeof data !== 'object') return;
      tunnelUiState.installed = data.installed !== false;
      tunnelUiState.running = Boolean(data.running);
      tunnelUiState.state = String(data.state || 'stopped');
      tunnelUiState.url = String(data.url || '');
      tunnelUiState.error = String(data.error || '');
      refreshTunnelUi();
      if (tunnelUiState.error) {
        showUrgentAlert(tunnelUiState.error);
      }
    }

    if (btnTunnelToggle) {
      btnTunnelToggle.addEventListener('click', function () {
        const action = tunnelUiState.running ? 'stop' : 'start';
        if (action === 'start') {
          tunnelUiState.state = 'starting';
          refreshTunnelUi();
        }
        fetch('/api/tunnel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: action }),
        })
          .then(function (r) {
            return r.ok ? r.json() : null;
          })
          .then(applyTunnelPayload)
          .catch(function () {
            tunnelUiState.state = 'stopped';
            refreshTunnelUi();
          });
      });
    }

    if (btnTunnelCopy && tunnelUrlInput) {
      btnTunnelCopy.addEventListener('click', function () {
        const link = tunnelUrlInput.value;
        if (!link) return;
        const markCopied = function () {
          btnTunnelCopy.textContent = t('btnCopiedLink');
          setTimeout(function () {
            btnTunnelCopy.textContent = t('btnCopyLink');
          }, 1800);
        };
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(link).then(markCopied).catch(function () {
            tunnelUrlInput.select();
            document.execCommand('copy');
            markCopied();
          });
        } else {
          tunnelUrlInput.select();
          document.execCommand('copy');
          markCopied();
        }
      });
    }

    fetch('/api/tunnel', { cache: 'no-store' })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(applyTunnelPayload)
      .catch(function () {});

    // Stream Capture Window Controls (On-Live Tab — for Game Capture + Chroma Key)
    const btnCaptureToggle = document.getElementById('btn-capture-toggle');
    const calCaptureChroma = document.getElementById('cal-capture-chroma');
    const calCaptureChromaCustom = document.getElementById('cal-capture-chroma-custom');
    const chromaSwatchBtns = document.querySelectorAll('#capture-chroma-swatches .chroma-swatch-btn');

    function postCaptureApi(bodyObj) {
      return fetch('/api/capture-window', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Id': thisClientId,
        },
        body: JSON.stringify(Object.assign({ sourceClientId: thisClientId }, bodyObj)),
      })
        .then(function (r) {
          return r.ok ? r.json() : null;
        })
        .then(function (data) {
          if (data && typeof data === 'object') {
            captureUiState.running = Boolean(data.running);
            if (isPlainObject(data.captureWindow)) {
              if (!config.captureWindow) config.captureWindow = { chroma: 'green', customColor: '#00FF00' };
              if (isValidChromaKey(data.captureWindow.chroma)) {
                config.captureWindow.chroma = data.captureWindow.chroma;
              }
              if (data.captureWindow.customColor) {
                config.captureWindow.customColor = normalizeChromaHex(
                  data.captureWindow.customColor,
                  config.captureWindow.customColor
                );
              }
            }
            refreshCaptureUi();
            refreshPastelSelects();
          }
        })
        .catch(function () {
          // Ignore network errors in static-only mode
        });
    }

    function selectCaptureChroma(chromaKey, customHex) {
      if (!config.captureWindow) config.captureWindow = { chroma: 'green', customColor: '#00FF00' };
      const chosen = isValidChromaKey(chromaKey) ? chromaKey : 'green';
      config.captureWindow.chroma = chosen;
      if (customHex) {
        config.captureWindow.customColor = normalizeChromaHex(customHex, config.captureWindow.customColor);
      }
      refreshCaptureUi();
      refreshPastelSelects();
      postCaptureApi({
        action: 'update',
        chroma: config.captureWindow.chroma,
        customColor: config.captureWindow.customColor,
      });
    }

    if (btnCaptureToggle) {
      btnCaptureToggle.addEventListener('click', function () {
        btnCaptureToggle.disabled = true;
        postCaptureApi({ action: 'toggle' }).finally(function () {
          btnCaptureToggle.disabled = false;
        });
      });
    }

    if (calCaptureChroma) {
      calCaptureChroma.addEventListener('change', function () {
        const chosen = isValidChromaKey(calCaptureChroma.value) ? calCaptureChroma.value : 'green';
        selectCaptureChroma(chosen);
        if (chosen === 'custom' && calCaptureChromaCustom) {
          calCaptureChromaCustom.click();
        }
      });
    }

    chromaSwatchBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectCaptureChroma(btn.dataset.chroma);
      });
    });

    if (calCaptureChromaCustom) {
      let customChromaTimer = null;
      calCaptureChromaCustom.addEventListener('input', function () {
        const hex = normalizeChromaHex(calCaptureChromaCustom.value, '#00FF00');
        if (!config.captureWindow) config.captureWindow = { chroma: 'custom', customColor: hex };
        config.captureWindow.chroma = 'custom';
        config.captureWindow.customColor = hex;
        refreshCaptureUi();
        refreshPastelSelects();
        if (customChromaTimer) clearTimeout(customChromaTimer);
        customChromaTimer = setTimeout(function () {
          postCaptureApi({ action: 'update', chroma: 'custom', customColor: hex });
        }, 80);
      });
      calCaptureChromaCustom.addEventListener('change', function () {
        const hex = normalizeChromaHex(calCaptureChromaCustom.value, '#00FF00');
        selectCaptureChroma('custom', hex);
      });
    }

    fetch('/api/capture-window', { cache: 'no-store' })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (data && typeof data === 'object') {
          captureUiState.running = Boolean(data.running);
          if (isPlainObject(data.captureWindow)) {
            if (!config.captureWindow) config.captureWindow = { chroma: 'green', customColor: '#00FF00' };
            if (isValidChromaKey(data.captureWindow.chroma)) {
              config.captureWindow.chroma = data.captureWindow.chroma;
            }
            if (data.captureWindow.customColor) {
              config.captureWindow.customColor = normalizeChromaHex(
                data.captureWindow.customColor,
                config.captureWindow.customColor
              );
            }
          }
          refreshCaptureUi();
          refreshPastelSelects();
        }
      })
      .catch(function () {});

    // Event trigger buttons
    const bindClick = function (id, handler) {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', handler);
      return el;
    };

    // Compact Test Message selector + Send button
    const simTypeSelect = document.getElementById('sim-type-select');
    const simDispatchMap = {
      default: triggerDefaultChat,
      follower: triggerFollowerChat,
      vip: triggerVipChat,
      mod: triggerModChat,
      gift: triggerGiftCombo,
      long: triggerLongParagraph,
      'sticker-vip': triggerVipStickerChat,
      'sticker-hearts': triggerHeartsStickerChat,
      micro: triggerMicroEvent,
    };
    bindClick('sim-send-btn', function () {
      const chosen = simTypeSelect ? simTypeSelect.value : 'default';
      const fn = simDispatchMap[chosen] || triggerDefaultChat;
      fn();
    });
    const btnFlood = bindClick('sim-flood', function () {
      toggleChatFlood(btnFlood);
    });
    bindClick('sim-clear', clearStage);
    const panicClearModal = document.getElementById('panic-clear-modal-backdrop');
    const btnCancelPanicClear = document.getElementById('btn-cancel-panic-clear');
    const btnConfirmPanicClear = document.getElementById('btn-confirm-panic-clear');

    function closePanicClearModal() {
      if (panicClearModal) panicClearModal.hidden = true;
    }

    function executePanicClear() {
      clearStage();
      fetch('/api/clear-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Id': thisClientId,
        },
        body: JSON.stringify({ sourceClientId: thisClientId }),
      })
        .then(function () {
          showInfoToast(t('toastPanicCleared'));
        })
        .catch(function () {
          showInfoToast(t('toastPanicCleared'));
        });
    }

    bindClick('btn-panic-clear', function () {
      if (panicClearModal) {
        panicClearModal.hidden = false;
      } else {
        executePanicClear();
      }
    });
    if (btnCancelPanicClear) {
      btnCancelPanicClear.addEventListener('click', closePanicClearModal);
    }
    if (panicClearModal) {
      panicClearModal.addEventListener('click', function (ev) {
        if (ev.target === panicClearModal) closePanicClearModal();
      });
    }
    if (btnConfirmPanicClear) {
      btnConfirmPanicClear.addEventListener('click', function () {
        closePanicClearModal();
        executePanicClear();
      });
    }
    const triggerReloadArt = function () {
      fetch('/api/reload-art', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Id': thisClientId,
        },
        body: JSON.stringify({ sourceClientId: thisClientId }),
      })
        .then(function (r) {
          if (!r.ok) throw new Error('reload failed');
          return r.json();
        })
        .catch(function () {
          assetVersion = Date.now();
          scanAndRegisterLocalFonts();
          probeCustomAssets(assetVersion);
          syncActiveBubbleDecorations();
          refreshActiveBadges();
          showInfoToast(t('toastArtReloaded'));
        });
    };
    bindClick('btn-reload-art', triggerReloadArt);
    bindClick('btn-wardrobe-reload', triggerReloadArt);

    const wardrobeBackdrop = document.getElementById('art-wardrobe-modal-backdrop');
    function openArtWardrobeModal() {
      if (!wardrobeBackdrop) return;
      wardrobeBackdrop.hidden = false;
      fetchAssetVariants();
      renderArtWardrobe();
    }
    function closeArtWardrobeModal() {
      if (!wardrobeBackdrop) return;
      wardrobeBackdrop.hidden = true;
    }
    bindClick('btn-open-art-wardrobe', openArtWardrobeModal);
    bindClick('btn-close-art-wardrobe', closeArtWardrobeModal);
    const wardrobeImportBtn = document.getElementById('btn-wardrobe-import');
    const wardrobeFileInput = document.getElementById('wardrobe-file-input');
    if (wardrobeImportBtn && wardrobeFileInput) {
      wardrobeImportBtn.addEventListener('click', function () {
        wardrobeFileInput.value = '';
        wardrobeFileInput.click();
      });
    }
    if (wardrobeFileInput) {
      wardrobeFileInput.addEventListener('change', function () {
        const file = wardrobeFileInput.files && wardrobeFileInput.files[0];
        if (!file) return;
        const lowerName = (file.name || '').toLowerCase();
        if (!/\.(png|webp|svg)$/.test(lowerName)) {
          showUrgentAlert(t('errInvalidArtFile'));
          return;
        }
        const form = new FormData();
        form.append('slot', activeWardrobeSlotKey);
        form.append('file', file, file.name);
        fetch('/api/assets/upload', {
          method: 'POST',
          headers: { 'X-Client-Id': thisClientId },
          body: form,
        })
          .then(function (r) {
            return r.json().then(function (data) {
              return { ok: r.ok, data: data };
            });
          })
          .then(function (res) {
            if (!res.ok || !res.data || !res.data.ok) {
              const errMsg = (res.data && res.data.error) || 'Upload failed';
              showUrgentAlert(errMsg);
              return;
            }
            if (!config.art.assets) config.art.assets = {};
            if (!config.art.enabledAssets) config.art.enabledAssets = {};
            config.art.assets[activeWardrobeSlotKey] = res.data.path;
            config.art.enabledAssets[activeWardrobeSlotKey] = true;
            if (Array.isArray(res.data.variants)) {
              assetVariantsMap[activeWardrobeSlotKey] = res.data.variants;
            }
            probeCustomAssets(Date.now());
            renderArtWardrobe();
            showInfoToast(t('toastArtImported'));
          })
          .catch(function () {
            showUrgentAlert('Upload failed');
          });
      });
    }
    if (wardrobeBackdrop) {
      wardrobeBackdrop.addEventListener('click', function (ev) {
        if (ev.target === wardrobeBackdrop) closeArtWardrobeModal();
      });
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' && !wardrobeBackdrop.hidden) {
          closeArtWardrobeModal();
        }
      });
    }
    bindClick('ws-reconnect', function () {
      connectWebSocket(true);
    });
    const btnMockToggle = bindClick('btn-mock-toggle', function () {
      if (!btnMockToggle) return;
      btnMockToggle.disabled = true;
      fetch('/api/mock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle' }),
      })
        .then(function (r) { return r.json(); })
        .catch(function () { return null; })
        .finally(function () {
          btnMockToggle.disabled = false;
        });
    });
    syncMockToggleButton();
    bindClick('btn-rescan-assets', function () {
      probeCustomAssets(true);
    });

    // On-Live tab: Connect & Stop TikTok Live stream
    const btnLiveConnect = document.getElementById('btn-live-connect');
    const btnLiveStop = document.getElementById('btn-live-stop');
    if (btnLiveConnect) {
      btnLiveConnect.addEventListener('click', function () {
        const handle = String(config.tiktokUsername || '').replace(/^@+/, '').trim();
        if (!handle) {
          showUrgentToast(t('toastEnterHandle'));
          if (els.username) els.username.focus();
          return;
        }
        btnLiveConnect.disabled = true;
        fetch('/api/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'connect', username: handle }),
        })
          .then(function (r) {
            return r.json().then(function (d) {
              return { ok: r.ok, data: d };
            });
          })
          .then(function (res) {
            if (!res.ok) {
              showUrgentToast((res.data && res.data.error) || t('toastWsFailed'));
            }
          })
          .catch(function () {
            showUrgentToast(t('toastWsFailed'));
          })
          .finally(function () {
            btnLiveConnect.disabled = false;
          });
      });
    }
    if (btnLiveStop) {
      btnLiveStop.addEventListener('click', function () {
        btnLiveStop.disabled = true;
        fetch('/api/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'stop' }),
        })
          .catch(function () {
            showUrgentToast(t('toastWsFailed'));
          })
          .finally(function () {
            btnLiveStop.disabled = false;
          });
      });
    }

    // Stream background preview switcher
    const backdropBtns = document.querySelectorAll('[data-backdrop-choice]');
    function setBackdrop(choice) {
      if (dom.stage) dom.stage.dataset.backdrop = choice;
      backdropBtns.forEach(function (btn) {
        btn.classList.toggle('is-active', btn.dataset.backdropChoice === choice);
      });
    }
    backdropBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        setBackdrop(btn.dataset.backdropChoice);
      });
    });
    setBackdrop(config.debug.defaultBackdrop || 'checkerboard');

    // Calibration control DOM references
    const els = {
      username: document.getElementById('cal-username'),
      likesMilestone: document.getElementById('cal-likes-milestone'),
      joinFilter: document.getElementById('cal-join-filter'),
      joinBatchMs: document.getElementById('cal-join-batch-ms'),
      microLifeMs: document.getElementById('cal-micro-lifetime-ms'),
      speedMode: document.getElementById('cal-speed-mode'),
      speedDwellGroup: document.getElementById('cal-speed-dwell-group'),
      speedDwell: document.getElementById('cal-speed-dwell'),
      valSpeedDwell: document.getElementById('val-speed-dwell'),
      speedFixedGroup: document.getElementById('cal-speed-fixed-group'),
      speedFixed: document.getElementById('cal-speed-fixed'),
      valSpeedFixed: document.getElementById('val-speed-fixed'),
      speedBacklog: document.getElementById('cal-speed-backlog'),
      speedVipBypass: document.getElementById('cal-speed-vip-bypass'),
      useCustomArt: document.getElementById('cal-use-custom-art'),
      showGuides: document.getElementById('cal-show-guides'),
      showNameplate: document.getElementById('cal-show-nameplate'),
      charmMode: document.getElementById('cal-charm-mode'),
      charmPos: document.getElementById('cal-charm-pos'),

      sliceUniform: document.getElementById('cal-slice-uniform'),
      valSliceUniform: document.getElementById('val-slice-uniform'),
      sliceUnlock: document.getElementById('cal-slice-unlock'),
      slicePerSide: document.getElementById('cal-slice-per-side'),
      sliceTop: document.getElementById('cal-slice-top'),
      sliceRight: document.getElementById('cal-slice-right'),
      sliceBottom: document.getElementById('cal-slice-bottom'),
      sliceLeft: document.getElementById('cal-slice-left'),
      valSliceTop: document.getElementById('val-slice-top'),
      valSliceRight: document.getElementById('val-slice-right'),
      valSliceBottom: document.getElementById('val-slice-bottom'),
      valSliceLeft: document.getElementById('val-slice-left'),

      padTop: document.getElementById('cal-pad-top'),
      padRight: document.getElementById('cal-pad-right'),
      padBottom: document.getElementById('cal-pad-bottom'),
      padLeft: document.getElementById('cal-pad-left'),
      valPadTop: document.getElementById('val-pad-top'),
      valPadRight: document.getElementById('val-pad-right'),
      valPadBottom: document.getElementById('val-pad-bottom'),
      valPadLeft: document.getElementById('val-pad-left'),

      fontPreset: document.getElementById('cal-font-preset'),
      fontEn: document.getElementById('cal-font-en'),
      fontTh: document.getElementById('cal-font-th'),
      lineHeight: document.getElementById('cal-line-height'),
      valLineHeight: document.getElementById('val-line-height'),
      localFontsOnly: document.getElementById('cal-local-fonts-only'),
      fontSize: document.getElementById('cal-font-size'),
      valFontSize: document.getElementById('val-font-size'),
      usernameSize: document.getElementById('cal-username-size'),
      valUsernameSize: document.getElementById('val-username-size'),
      usernameAlign: document.getElementById('cal-username-align'),
      fontWeight: document.getElementById('cal-font-weight'),
      textOutline: document.getElementById('cal-text-outline'),
      valTextOutline: document.getElementById('val-text-outline'),
      textOutlineColor: document.getElementById('cal-text-outline-color'),
      hexTextOutlineColor: document.getElementById('hex-text-outline-color'),
      artHeight: document.getElementById('cal-art-height'),
      valArtHeight: document.getElementById('val-art-height'),
      bubbleOpacity: document.getElementById('cal-bubble-opacity'),
      valBubbleOpacity: document.getElementById('val-bubble-opacity'),
      maxMessages: document.getElementById('cal-max-messages'),
      valMaxMessages: document.getElementById('val-max-messages'),

      colorText: document.getElementById('cal-color-text'),
      colorUsername: document.getElementById('cal-color-username'),
      colorFollower: document.getElementById('cal-color-follower'),
      colorVip: document.getElementById('cal-color-vip'),
      colorMod: document.getElementById('cal-color-mod'),
      hexText: document.getElementById('hex-color-text'),
      hexUsername: document.getElementById('hex-color-username'),
      hexFollower: document.getElementById('hex-color-follower'),
      hexVip: document.getElementById('hex-color-vip'),
      hexMod: document.getElementById('hex-color-mod'),
      perUserColors: document.getElementById('cal-per-user-colors'),
      paletteVip: document.getElementById('cal-palette-vip'),
      usernamePaletteGrid: document.getElementById('username-palette-grid'),

      modMaxLen: document.getElementById('cal-mod-max-len'),
      modDupMs: document.getElementById('cal-mod-dup-ms'),
      modBlockLinks: document.getElementById('cal-mod-block-links'),
      modExemptMods: document.getElementById('cal-mod-exempt-mods'),
      modBlockedWords: document.getElementById('cal-mod-blocked-words'),

      animEnabled: document.getElementById('cal-anim-enabled'),
      animTicker: document.getElementById('cal-anim-ticker'),
      animControlsWrap: document.getElementById('anim-controls-wrap'),
      animPreset: document.getElementById('cal-anim-preset'),
      animEntryPreset: document.getElementById('cal-anim-entry-preset'),
      animEntryDuration: document.getElementById('cal-anim-entry-duration'),
      valAnimEntryDuration: document.getElementById('val-anim-entry-duration'),
      animEntryEasing: document.getElementById('cal-anim-entry-easing'),
      animGiftPreset: document.getElementById('cal-anim-gift-preset'),
      animMoveEnabled: document.getElementById('cal-anim-move-enabled'),
      animMoveDuration: document.getElementById('cal-anim-move-duration'),
      valAnimMoveDuration: document.getElementById('val-anim-move-duration'),
      animMoveEasing: document.getElementById('cal-anim-move-easing'),
      animExitPreset: document.getElementById('cal-anim-exit-preset'),
      animExitDuration: document.getElementById('cal-anim-exit-duration'),
      valAnimExitDuration: document.getElementById('val-anim-exit-duration'),
      animExitEasing: document.getElementById('cal-anim-exit-easing'),

      showGifts: document.getElementById('cal-show-gifts'),
      showFollows: document.getElementById('cal-show-follows'),
      showShares: document.getElementById('cal-show-shares'),
      showJoins: document.getElementById('cal-show-joins'),

      btnSave: document.getElementById('btn-save-config'),
      btnRestoreBackup: document.getElementById('btn-restore-backup'),
      btnCopy: document.getElementById('btn-copy-config'),
      btnReset: document.getElementById('btn-reset-config'),
    };

    function renderUsernamePaletteGrid() {
      if (!els.usernamePaletteGrid) return;
      if (!Array.isArray(config.colors.usernamePalette) || config.colors.usernamePalette.length === 0) {
        config.colors.usernamePalette = DEFAULT_CONFIG.colors.usernamePalette.slice();
      }
      els.usernamePaletteGrid.textContent = '';
      config.colors.usernamePalette.forEach(function (hex, idx) {
        const cleanHex = /^#[0-9a-fA-F]{6}$/.test(String(hex || '')) ? String(hex).toUpperCase() : '#BAE1FF';
        const item = document.createElement('label');
        item.className = 'palette-swatch-item';
        item.style.backgroundColor = cleanHex;
        item.title = cleanHex;

        const inp = document.createElement('input');
        inp.type = 'color';
        inp.value = cleanHex;
        inp.setAttribute('aria-label', 'Palette color ' + (idx + 1));

        inp.addEventListener('input', function () {
          const nextHex = inp.value.toUpperCase();
          config.colors.usernamePalette[idx] = nextHex;
          item.style.backgroundColor = nextHex;
          item.title = nextHex;
          syncActiveBubbleDecorations();
          setUnsavedState(true);
        });

        item.appendChild(inp);
        els.usernamePaletteGrid.appendChild(item);
      });
    }

    const defaultCueRegistry = [];

    function getFactoryControlDefaults() {
      const d = DEFAULT_CONFIG;
      return {
        'cal-use-custom-art': Boolean(d.art.useCustomArt),
        'cal-show-guides': Boolean(d.art.showNineSliceGuidesInDebug),
        'cal-show-nameplate': Boolean(d.art.nameplate.enabled),
        'cal-charm-mode': d.art.charm.showOn,
        'cal-charm-pos': d.art.charm.position,
        'cal-font-preset': d.fonts.preset,
        'cal-font-en': d.fonts.english,
        'cal-font-th': d.fonts.thai,
        'cal-line-height': d.fonts.lineHeight,
        'cal-local-fonts-only': Boolean(d.fonts.useLocalFontsOnly),
        'cal-slice-uniform': d.art.sliceInset.top,
        'cal-slice-top': d.art.sliceInset.top,
        'cal-slice-right': d.art.sliceInset.right,
        'cal-slice-bottom': d.art.sliceInset.bottom,
        'cal-slice-left': d.art.sliceInset.left,
        'cal-pad-top': d.art.padding.top,
        'cal-pad-right': d.art.padding.right,
        'cal-pad-bottom': d.art.padding.bottom,
        'cal-pad-left': d.art.padding.left,
        'cal-art-height': d.art.artHeightPx,
        'cal-font-size': d.typography.fontSizePx,
        'cal-username-size': d.typography.usernameFontSizePx,
        'cal-username-align': d.typography.usernameAlign,
        'cal-font-weight': d.typography.fontWeight,
        'cal-text-outline': d.typography.textOutlinePx,
        'cal-text-outline-color': d.typography.textOutlineColor,
        'cal-bubble-opacity': d.art.bubbleOpacity,
        'cal-max-messages': d.limits.maxVisibleMessages,
        'cal-color-text': d.colors.messageText,
        'cal-color-username': d.colors.usernameDefault,
        'cal-color-follower': d.colors.usernameFollower,
        'cal-color-vip': d.colors.usernameSub,
        'cal-color-mod': d.colors.usernameMod,
        'cal-per-user-colors': Boolean(d.colors.usePerUserColors),
        'cal-palette-vip': Boolean(d.colors.applyPaletteToVip),
        'cal-anim-enabled': Boolean(d.animations.enabled),
        'cal-anim-ticker': Boolean(d.animations.applyToMicroTicker),
        'cal-anim-preset': d.animations.preset,
        'cal-anim-entry-preset': d.animations.entry.preset,
        'cal-anim-entry-duration': d.animations.entry.durationMs,
        'cal-anim-entry-easing': d.animations.entry.easing,
        'cal-anim-gift-preset': d.animations.giftEntryPreset,
        'cal-anim-move-enabled': Boolean(d.animations.move.enabled),
        'cal-anim-move-duration': d.animations.move.durationMs,
        'cal-anim-move-easing': d.animations.move.easing,
        'cal-anim-exit-preset': d.animations.exit.preset,
        'cal-anim-exit-duration': d.animations.exit.durationMs,
        'cal-anim-exit-easing': d.animations.exit.easing,
        'cal-likes-milestone': d.limits.likesMilestone,
        'cal-join-filter': d.limits.joinAlertFilter,
        'cal-join-batch-ms': d.limits.joinBatchWindowMs,
        'cal-micro-lifetime-ms': d.limits.microEventLifetimeMs,
        'cal-speed-mode': d.speedControl.mode,
        'cal-speed-dwell': d.speedControl.targetDwellTimeMs,
        'cal-speed-fixed': d.speedControl.fixedIntervalMs,
        'cal-speed-backlog': d.speedControl.maxQueueBacklog,
        'cal-speed-vip-bypass': Boolean(d.speedControl.vipBypassQueue),
        'cal-show-gifts': Boolean(d.events.showGift),
        'cal-show-follows': Boolean(d.events.showFollow),
        'cal-show-shares': Boolean(d.events.showShare),
        'cal-show-joins': Boolean(d.events.showJoin),
        'cal-mod-max-len': d.moderation.maxMessageLength,
        'cal-mod-dup-ms': d.moderation.duplicateWindowMs,
        'cal-mod-block-links': Boolean(d.moderation.blockLinks),
        'cal-mod-exempt-mods': Boolean(d.moderation.exemptModsFromFilter),
      };
    }

    function formatDefaultCueLabel(el, defVal) {
      const prefix = currentLang === 'ja' ? '初期値: ' : 'Default: ';
      if (el.tagName === 'SELECT') {
        const opt = Array.from(el.options).find(function (o) {
          return o.value === String(defVal);
        });
        return prefix + (opt ? opt.textContent : String(defVal));
      }
      if (el.type === 'checkbox') {
        return prefix + (defVal ? 'ON' : 'OFF');
      }
      return prefix + String(defVal);
    }

    function initDefaultValueCues() {
      const defaultsMap = getFactoryControlDefaults();
      Object.keys(defaultsMap).forEach(function (id) {
        const el = document.getElementById(id);
        if (!el) return;
        const defVal = defaultsMap[id];
        const container =
          el.closest('.slider-row, .mini-slider, .select-field, .toggle-row, .color-row, .event-pill, .control-group') ||
          el.parentElement;

        let trackWrap = null;
        let tick = null;
        if (el.type === 'range' && el.parentElement) {
          const min = Number(el.min || 0);
          const max = Number(el.max || 100);
          const numDef = Number(defVal);
          if (Number.isFinite(numDef) && max > min) {
            const pct = Math.min(100, Math.max(0, ((numDef - min) / (max - min)) * 100));
            const thumbOffset = (0.5 - pct / 100) * 14;
            trackWrap = document.createElement('div');
            trackWrap.className = 'slider-track-wrap';
            el.parentElement.insertBefore(trackWrap, el);
            trackWrap.appendChild(el);

            tick = document.createElement('span');
            tick.className = 'slider-default-tick';
            tick.style.left = 'calc(' + pct.toFixed(2) + '% + ' + thumbOffset.toFixed(1) + 'px)';
            tick.title = formatDefaultCueLabel(el, defVal);
            tick.addEventListener('click', function (ev) {
              ev.preventDefault();
              ev.stopPropagation();
              el.value = String(defVal);
              el.dispatchEvent(new Event('input', { bubbles: true }));
              setUnsavedState(true);
            });
            trackWrap.appendChild(tick);
          }
        }

        let dot = null;
        if (container) {
          const anchor =
            container.querySelector('.slider-header label, .color-row-label, label, :scope > span:first-child') ||
            container;
          dot = document.createElement('span');
          dot.className = 'default-cue-dot';
          dot.title = formatDefaultCueLabel(el, defVal);
          anchor.appendChild(dot);
        }

        defaultCueRegistry.push({
          el: el,
          defVal: defVal,
          container: container,
          trackWrap: trackWrap,
          tick: tick,
          dot: dot,
        });
      });
    }

    function refreshDefaultCues() {
      defaultCueRegistry.forEach(function (item) {
        const el = item.el;
        let isAtDefault = false;
        if (el.type === 'checkbox') {
          isAtDefault = Boolean(el.checked) === Boolean(item.defVal);
        } else if (el.type === 'range' || el.type === 'number') {
          isAtDefault = Math.abs(Number(el.value) - Number(item.defVal)) < 0.001;
        } else if (el.type === 'color') {
          isAtDefault = String(el.value || '').toUpperCase() === String(item.defVal || '').toUpperCase();
        } else {
          isAtDefault = String(el.value) === String(item.defVal);
        }

        if (item.trackWrap) {
          item.trackWrap.classList.toggle('is-at-default', isAtDefault);
        }
        if (item.container) {
          item.container.dataset.modified = isAtDefault ? 'false' : 'true';
        }
        const tipText = formatDefaultCueLabel(el, item.defVal);
        if (item.tick) item.tick.title = tipText;
        if (item.dot) item.dot.title = tipText;
      });
    }

    function syncControlsFromConfig() {
      const si = config.art.sliceInset;
      const isUniform = si.top === si.right && si.right === si.bottom && si.bottom === si.left;

      if (els.username && document.activeElement !== els.username) {
        els.username.value = config.tiktokUsername ? '@' + config.tiktokUsername : '';
      }
      if (els.useCustomArt) els.useCustomArt.checked = Boolean(config.art.useCustomArt);
      if (els.showGuides) els.showGuides.checked = Boolean(config.art.showNineSliceGuidesInDebug);
      if (els.showNameplate) els.showNameplate.checked = Boolean(config.art.nameplate.enabled);
      if (els.charmMode) els.charmMode.value = config.art.charm.showOn;
      if (els.charmPos) els.charmPos.value = config.art.charm.position;

      if (els.sliceUniform) els.sliceUniform.value = String(si.top);
      if (els.valSliceUniform) {
        els.valSliceUniform.textContent = isUniform
          ? si.top + ' px'
          : si.top + ' / ' + si.right + ' / ' + si.bottom + ' / ' + si.left;
      }

      if (els.sliceUnlock && !isUniform) {
        els.sliceUnlock.checked = true;
      }
      if (els.slicePerSide && els.sliceUnlock) {
        els.slicePerSide.hidden = !els.sliceUnlock.checked;
      }

      if (els.sliceTop) els.sliceTop.value = String(si.top);
      if (els.sliceRight) els.sliceRight.value = String(si.right);
      if (els.sliceBottom) els.sliceBottom.value = String(si.bottom);
      if (els.sliceLeft) els.sliceLeft.value = String(si.left);
      if (els.valSliceTop) els.valSliceTop.textContent = String(si.top);
      if (els.valSliceRight) els.valSliceRight.textContent = String(si.right);
      if (els.valSliceBottom) els.valSliceBottom.textContent = String(si.bottom);
      if (els.valSliceLeft) els.valSliceLeft.textContent = String(si.left);

      if (els.padTop) els.padTop.value = String(config.art.padding.top);
      if (els.padRight) els.padRight.value = String(config.art.padding.right);
      if (els.padBottom) els.padBottom.value = String(config.art.padding.bottom);
      if (els.padLeft) els.padLeft.value = String(config.art.padding.left);
      if (els.valPadTop) els.valPadTop.textContent = config.art.padding.top + 'px';
      if (els.valPadRight) els.valPadRight.textContent = config.art.padding.right + 'px';
      if (els.valPadBottom) els.valPadBottom.textContent = config.art.padding.bottom + 'px';
      if (els.valPadLeft) els.valPadLeft.textContent = config.art.padding.left + 'px';

      const fCfg = isPlainObject(config.fonts) ? config.fonts : DEFAULT_CONFIG.fonts;
      if (els.fontPreset) els.fontPreset.value = fCfg.preset || 'clean_cute';
      if (els.fontEn) els.fontEn.value = fCfg.english || 'Nunito';
      if (els.fontTh) els.fontTh.value = fCfg.thai || 'Mitr';
      const lhVal = clampNumber(
        fCfg.lineHeight !== undefined ? fCfg.lineHeight : config.typography.lineHeight,
        1.2,
        2.0,
        1.55
      );
      if (els.lineHeight) els.lineHeight.value = lhVal.toFixed(2);
      if (els.valLineHeight) els.valLineHeight.textContent = lhVal.toFixed(2);
      if (els.localFontsOnly) els.localFontsOnly.checked = Boolean(fCfg.useLocalFontsOnly);

      if (els.fontSize) els.fontSize.value = String(config.typography.fontSizePx);
      if (els.valFontSize) els.valFontSize.textContent = config.typography.fontSizePx + 'px';

      const uSize = clampNumber(config.typography.usernameFontSizePx, 11, 28, 15);
      if (els.usernameSize) els.usernameSize.value = String(uSize);
      if (els.valUsernameSize) els.valUsernameSize.textContent = uSize + 'px';

      if (els.usernameAlign) els.usernameAlign.value = config.typography.usernameAlign || 'left';
      if (els.fontWeight) els.fontWeight.value = String(config.typography.fontWeight || 700);

      const outlineVal = clampNumber(config.typography.textOutlinePx, 0, 4, 0);
      if (els.textOutline) els.textOutline.value = String(outlineVal);
      if (els.valTextOutline) els.valTextOutline.textContent = outlineVal + 'px';

      const outlineHex = String(config.typography.textOutlineColor || '#FFFFFF').toUpperCase();
      if (els.textOutlineColor) els.textOutlineColor.value = outlineHex;
      if (els.hexTextOutlineColor) els.hexTextOutlineColor.textContent = outlineHex;

      const artH = clampNumber(config.art.artHeightPx, 48, 240, 124);
      if (els.artHeight) els.artHeight.value = String(artH);
      if (els.valArtHeight) els.valArtHeight.textContent = artH + 'px';

      if (els.bubbleOpacity) els.bubbleOpacity.value = String(config.art.bubbleOpacity);
      if (els.valBubbleOpacity) {
        els.valBubbleOpacity.textContent = Math.round(config.art.bubbleOpacity * 100) + '%';
      }

      if (els.maxMessages) els.maxMessages.value = String(config.limits.maxVisibleMessages);
      if (els.valMaxMessages) els.valMaxMessages.textContent = String(config.limits.maxVisibleMessages);
      if (els.likesMilestone) {
        els.likesMilestone.value = String(clampNumber(config.limits.likesMilestone, 1, 100000, 100));
      }
      if (els.joinFilter) {
        els.joinFilter.value = config.limits.joinAlertFilter || 'all';
      }
      if (els.joinBatchMs) {
        els.joinBatchMs.value = String(clampNumber(config.limits.joinBatchWindowMs, 250, 15000, 2000));
      }
      if (els.microLifeMs) {
        els.microLifeMs.value = String(clampNumber(config.limits.microEventLifetimeMs, 1000, 30000, 3000));
      }

      const sc = isPlainObject(config.speedControl)
        ? config.speedControl
        : { mode: 'adaptive', targetDwellTimeMs: 8000, fixedIntervalMs: 1000, maxQueueBacklog: 15, vipBypassQueue: true };
      const speedMode = sc.mode || 'adaptive';
      const dwellMs = clampNumber(sc.targetDwellTimeMs, 3000, 20000, 8000);
      const fixedMs = clampNumber(sc.fixedIntervalMs, 200, 3000, 1000);
      const maxBacklog = clampNumber(sc.maxQueueBacklog, 5, 50, 15);
      if (els.speedMode) els.speedMode.value = speedMode;
      if (els.speedDwellGroup) els.speedDwellGroup.hidden = speedMode !== 'adaptive';
      if (els.speedFixedGroup) els.speedFixedGroup.hidden = speedMode !== 'fixed';
      if (els.speedDwell) els.speedDwell.value = String(dwellMs);
      if (els.valSpeedDwell) els.valSpeedDwell.textContent = dwellMs.toLocaleString('en-US') + ' ms';
      if (els.speedFixed) els.speedFixed.value = String(fixedMs);
      if (els.valSpeedFixed) els.valSpeedFixed.textContent = fixedMs.toLocaleString('en-US') + ' ms';
      if (els.speedBacklog) els.speedBacklog.value = String(maxBacklog);
      if (els.speedVipBypass) els.speedVipBypass.checked = sc.vipBypassQueue !== false;
      chatPacingQueue.updateTelemetry();

      if (els.colorText) els.colorText.value = config.colors.messageText;
      if (els.colorUsername) els.colorUsername.value = config.colors.usernameDefault;
      if (els.colorFollower) els.colorFollower.value = config.colors.usernameFollower || '#2B6EA6';
      if (els.colorVip) els.colorVip.value = config.colors.usernameSub;
      if (els.colorMod) els.colorMod.value = config.colors.usernameMod || '#1F7A5C';
      if (els.hexText) els.hexText.textContent = String(config.colors.messageText || '').toUpperCase();
      if (els.hexUsername) els.hexUsername.textContent = String(config.colors.usernameDefault || '').toUpperCase();
      if (els.hexFollower) els.hexFollower.textContent = String(config.colors.usernameFollower || '#2B6EA6').toUpperCase();
      if (els.hexVip) els.hexVip.textContent = String(config.colors.usernameSub || '').toUpperCase();
      if (els.hexMod) els.hexMod.textContent = String(config.colors.usernameMod || '#1F7A5C').toUpperCase();
      if (els.perUserColors) {
        els.perUserColors.checked =
          config.colors.usePerUserColors !== undefined
            ? Boolean(config.colors.usePerUserColors)
            : Boolean(config.colors.usePerUserColorPalette);
      }
      if (els.paletteVip) els.paletteVip.checked = Boolean(config.colors.applyPaletteToVip);
      renderUsernamePaletteGrid();

      const mCfg = isPlainObject(config.moderation) ? config.moderation : DEFAULT_CONFIG.moderation;
      if (els.modMaxLen) els.modMaxLen.value = String(clampNumber(mCfg.maxMessageLength, 10, 500, 160));
      if (els.modDupMs) els.modDupMs.value = String(clampNumber(mCfg.duplicateWindowMs, 0, 120000, 10000));
      if (els.modBlockLinks) els.modBlockLinks.checked = mCfg.blockLinks !== false;
      if (els.modExemptMods) els.modExemptMods.checked = mCfg.exemptModsFromFilter !== false;
      if (els.modBlockedWords && document.activeElement !== els.modBlockedWords) {
        els.modBlockedWords.value = Array.isArray(mCfg.blockedPatterns) ? mCfg.blockedPatterns.join('\n') : '';
      }

      const aCfg = getAnimationsConfig();
      if (els.animEnabled) els.animEnabled.checked = aCfg.enabled;
      if (els.animTicker) els.animTicker.checked = aCfg.applyToMicroTicker;
      if (els.animControlsWrap) els.animControlsWrap.classList.toggle('anim-sub-disabled', !aCfg.enabled);
      if (els.animPreset) els.animPreset.value = aCfg.preset;
      if (els.animEntryPreset) els.animEntryPreset.value = aCfg.entry.preset;
      if (els.animEntryDuration) els.animEntryDuration.value = String(Math.min(1000, aCfg.entry.durationMs));
      if (els.valAnimEntryDuration) els.valAnimEntryDuration.textContent = aCfg.entry.durationMs + ' ms';
      if (els.animEntryEasing) els.animEntryEasing.value = aCfg.entry.easing;
      if (els.animGiftPreset) els.animGiftPreset.value = aCfg.giftEntryPreset;
      if (els.animMoveEnabled) els.animMoveEnabled.checked = aCfg.move.enabled;
      if (els.animMoveDuration) els.animMoveDuration.value = String(Math.min(1000, aCfg.move.durationMs));
      if (els.valAnimMoveDuration) els.valAnimMoveDuration.textContent = aCfg.move.durationMs + ' ms';
      if (els.animMoveEasing) els.animMoveEasing.value = aCfg.move.easing;
      if (els.animExitPreset) els.animExitPreset.value = aCfg.exit.preset;
      if (els.animExitDuration) els.animExitDuration.value = String(Math.min(1000, aCfg.exit.durationMs));
      if (els.valAnimExitDuration) els.valAnimExitDuration.textContent = aCfg.exit.durationMs + ' ms';
      if (els.animExitEasing) els.animExitEasing.value = aCfg.exit.easing;

      if (els.showGifts) els.showGifts.checked = Boolean(config.events.showGift);
      if (els.showFollows) els.showFollows.checked = Boolean(config.events.showFollow);
      if (els.showShares) els.showShares.checked = Boolean(config.events.showShare);
      if (els.showJoins) els.showJoins.checked = Boolean(config.events.showJoin);

      refreshOverlayUi();
      refreshCaptureUi();
      refreshTunnelUi();
      refreshPastelSelects();
      refreshDefaultCues();
    }

    syncHudControls = syncControlsFromConfig;

    // Bind TikTok username input
    if (els.username) {
      els.username.addEventListener('input', function () {
        config.tiktokUsername = els.username.value.replace(/^@+/, '').trim();
      });
    }

    if (els.likesMilestone) {
      els.likesMilestone.addEventListener('input', function () {
        config.limits.likesMilestone = clampNumber(els.likesMilestone.value, 1, 100000, 100);
      });
    }

    if (els.joinFilter) {
      els.joinFilter.addEventListener('change', function () {
        config.limits.joinAlertFilter = els.joinFilter.value;
      });
    }

    if (els.joinBatchMs) {
      els.joinBatchMs.addEventListener('input', function () {
        config.limits.joinBatchWindowMs = clampNumber(els.joinBatchMs.value, 250, 15000, 2000);
      });
    }

    if (els.microLifeMs) {
      els.microLifeMs.addEventListener('input', function () {
        config.limits.microEventLifetimeMs = clampNumber(els.microLifeMs.value, 1000, 30000, 3000);
      });
    }

    bindClick('btn-sim-join-rush', triggerJoinRush10);
    bindClick('btn-sim-chat-burst', triggerChatBurst20);

    function ensureSpeedConfig() {
      if (!isPlainObject(config.speedControl)) {
        config.speedControl = {
          mode: 'adaptive',
          targetDwellTimeMs: 8000,
          fixedIntervalMs: 1000,
          maxQueueBacklog: 15,
          vipBypassQueue: true,
        };
      }
      return config.speedControl;
    }

    if (els.speedMode) {
      els.speedMode.addEventListener('change', function () {
        const sc = ensureSpeedConfig();
        sc.mode = els.speedMode.value;
        chatPacingQueue.recalibrate();
        syncControlsFromConfig();
      });
    }

    if (els.speedDwell) {
      els.speedDwell.addEventListener('input', function () {
        const sc = ensureSpeedConfig();
        sc.targetDwellTimeMs = clampNumber(els.speedDwell.value, 3000, 20000, 8000);
        chatPacingQueue.recalibrate();
        syncControlsFromConfig();
      });
    }

    if (els.speedFixed) {
      els.speedFixed.addEventListener('input', function () {
        const sc = ensureSpeedConfig();
        sc.fixedIntervalMs = clampNumber(els.speedFixed.value, 200, 3000, 1000);
        chatPacingQueue.recalibrate();
        syncControlsFromConfig();
      });
    }

    if (els.speedBacklog) {
      els.speedBacklog.addEventListener('input', function () {
        const sc = ensureSpeedConfig();
        sc.maxQueueBacklog = clampNumber(els.speedBacklog.value, 5, 50, 15);
        chatPacingQueue.recalibrate();
      });
    }

    if (els.speedVipBypass) {
      els.speedVipBypass.addEventListener('change', function () {
        const sc = ensureSpeedConfig();
        sc.vipBypassQueue = els.speedVipBypass.checked;
        chatPacingQueue.updateTelemetry();
      });
    }

    // Bind toggles
    if (els.useCustomArt) {
      els.useCustomArt.addEventListener('change', function () {
        config.art.useCustomArt = els.useCustomArt.checked;
        probeCustomAssets(false);
      });
    }

    if (els.showGuides) {
      els.showGuides.addEventListener('change', function () {
        config.art.showNineSliceGuidesInDebug = els.showGuides.checked;
        applyVisualConfig();
      });
    }

    if (els.showNameplate) {
      els.showNameplate.addEventListener('change', function () {
        config.art.nameplate.enabled = els.showNameplate.checked;
        applyVisualConfig();
        syncActiveBubbleDecorations();
      });
    }

    if (els.charmMode) {
      els.charmMode.addEventListener('change', function () {
        config.art.charm.showOn = els.charmMode.value;
        syncActiveBubbleDecorations();
      });
    }

    if (els.charmPos) {
      els.charmPos.addEventListener('change', function () {
        config.art.charm.position = els.charmPos.value;
        syncActiveBubbleDecorations();
      });
    }

    // Bind uniform 9-slice slider
    if (els.sliceUniform) {
      els.sliceUniform.addEventListener('input', function () {
        const val = Number(els.sliceUniform.value);
        config.art.sliceInset.top = val;
        config.art.sliceInset.right = val;
        config.art.sliceInset.bottom = val;
        config.art.sliceInset.left = val;
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }

    if (els.sliceUnlock) {
      els.sliceUnlock.addEventListener('change', function () {
        if (els.slicePerSide) {
          els.slicePerSide.hidden = !els.sliceUnlock.checked;
        }
      });
    }

    // Bind per-side 9-slice sliders
    [
      ['top', els.sliceTop],
      ['right', els.sliceRight],
      ['bottom', els.sliceBottom],
      ['left', els.sliceLeft],
    ].forEach(function (pair) {
      const side = pair[0];
      const input = pair[1];
      if (!input) return;
      input.addEventListener('input', function () {
        config.art.sliceInset[side] = Number(input.value);
        applyVisualConfig();
        syncControlsFromConfig();
      });
    });

    // Bind internal text padding sliders
    [
      ['top', els.padTop],
      ['right', els.padRight],
      ['bottom', els.padBottom],
      ['left', els.padLeft],
    ].forEach(function (pair) {
      const side = pair[0];
      const input = pair[1];
      if (!input) return;
      input.addEventListener('input', function () {
        config.art.padding[side] = Number(input.value);
        applyVisualConfig();
        syncControlsFromConfig();
      });
    });

    // Bind font picker, line height, local-only toggle & Thai sample button
    function ensureFontsConfig() {
      if (!isPlainObject(config.fonts)) {
        config.fonts = deepClone(DEFAULT_CONFIG.fonts);
      }
      return config.fonts;
    }

    if (els.fontPreset) {
      els.fontPreset.addEventListener('change', function () {
        const fc = ensureFontsConfig();
        const chosen = els.fontPreset.value;
        fc.preset = chosen;
        if (FONT_PRESETS[chosen]) {
          fc.english = FONT_PRESETS[chosen].english;
          fc.thai = FONT_PRESETS[chosen].thai;
        }
        applyVisualConfig();
        scanAndRegisterLocalFonts();
        syncControlsFromConfig();
      });
    }

    if (els.fontEn) {
      els.fontEn.addEventListener('change', function () {
        const fc = ensureFontsConfig();
        fc.english = els.fontEn.value;
        fc.preset = 'custom';
        applyVisualConfig();
        scanAndRegisterLocalFonts();
        syncControlsFromConfig();
      });
    }

    if (els.fontTh) {
      els.fontTh.addEventListener('change', function () {
        const fc = ensureFontsConfig();
        fc.thai = els.fontTh.value;
        fc.preset = 'custom';
        applyVisualConfig();
        scanAndRegisterLocalFonts();
        syncControlsFromConfig();
      });
    }

    if (els.lineHeight) {
      els.lineHeight.addEventListener('input', function () {
        const fc = ensureFontsConfig();
        const val = clampNumber(els.lineHeight.value, 1.2, 2.0, 1.55);
        fc.lineHeight = val;
        config.typography.lineHeight = val;
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }

    if (els.localFontsOnly) {
      els.localFontsOnly.addEventListener('change', function () {
        const fc = ensureFontsConfig();
        fc.useLocalFontsOnly = els.localFontsOnly.checked;
        syncGoogleFontsLink();
        scanAndRegisterLocalFonts();
      });
    }

    bindClick('btn-sim-en-sample', triggerEnglishSampleChat);
    bindClick('btn-sim-thai-sample', triggerThaiSampleChat);

    // Bind font size, username size/align, weight, outline & bubble opacity sliders
    if (els.fontSize) {
      els.fontSize.addEventListener('input', function () {
        config.typography.fontSizePx = Number(els.fontSize.value);
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }

    if (els.usernameSize) {
      els.usernameSize.addEventListener('input', function () {
        config.typography.usernameFontSizePx = Number(els.usernameSize.value);
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }

    if (els.usernameAlign) {
      els.usernameAlign.addEventListener('change', function () {
        config.typography.usernameAlign = els.usernameAlign.value;
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }

    if (els.fontWeight) {
      els.fontWeight.addEventListener('change', function () {
        config.typography.fontWeight = Number(els.fontWeight.value) || 700;
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }

    if (els.textOutline) {
      els.textOutline.addEventListener('input', function () {
        config.typography.textOutlinePx = Number(els.textOutline.value) || 0;
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }

    if (els.textOutlineColor) {
      els.textOutlineColor.addEventListener('input', function () {
        config.typography.textOutlineColor = els.textOutlineColor.value.toUpperCase();
        if (els.hexTextOutlineColor) {
          els.hexTextOutlineColor.textContent = els.textOutlineColor.value.toUpperCase();
        }
        applyVisualConfig();
      });
    }

    if (els.bubbleOpacity) {
      els.bubbleOpacity.addEventListener('input', function () {
        config.art.bubbleOpacity = Number(els.bubbleOpacity.value);
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }

    if (els.artHeight) {
      els.artHeight.addEventListener('input', function () {
        config.art.artHeightPx = Number(els.artHeight.value);
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }

    if (els.maxMessages) {
      els.maxMessages.addEventListener('input', function () {
        config.limits.maxVisibleMessages = Number(els.maxMessages.value);
        applyVisualConfig();
        pruneOverflow();
        updateDomCounter();
        chatPacingQueue.recalibrate();
        syncControlsFromConfig();
      });
    }

    // Bind live color pickers
    if (els.colorText) {
      els.colorText.addEventListener('input', function () {
        config.colors.messageText = els.colorText.value;
        if (els.hexText) els.hexText.textContent = els.colorText.value.toUpperCase();
        applyVisualConfig();
      });
    }
    if (els.colorUsername) {
      els.colorUsername.addEventListener('input', function () {
        config.colors.usernameDefault = els.colorUsername.value;
        if (els.hexUsername) els.hexUsername.textContent = els.colorUsername.value.toUpperCase();
        applyVisualConfig();
        syncActiveBubbleDecorations();
      });
    }
    if (els.colorFollower) {
      els.colorFollower.addEventListener('input', function () {
        config.colors.usernameFollower = els.colorFollower.value;
        if (els.hexFollower) els.hexFollower.textContent = els.colorFollower.value.toUpperCase();
        applyVisualConfig();
        syncActiveBubbleDecorations();
      });
    }
    if (els.colorVip) {
      els.colorVip.addEventListener('input', function () {
        config.colors.usernameSub = els.colorVip.value;
        if (els.hexVip) els.hexVip.textContent = els.colorVip.value.toUpperCase();
        applyVisualConfig();
        syncActiveBubbleDecorations();
      });
    }
    if (els.colorMod) {
      els.colorMod.addEventListener('input', function () {
        config.colors.usernameMod = els.colorMod.value;
        if (els.hexMod) els.hexMod.textContent = els.colorMod.value.toUpperCase();
        applyVisualConfig();
        syncActiveBubbleDecorations();
      });
    }
    if (els.perUserColors) {
      els.perUserColors.addEventListener('change', function () {
        config.colors.usePerUserColors = els.perUserColors.checked;
        config.colors.usePerUserColorPalette = els.perUserColors.checked;
        syncActiveBubbleDecorations();
      });
    }
    if (els.paletteVip) {
      els.paletteVip.addEventListener('change', function () {
        config.colors.applyPaletteToVip = els.paletteVip.checked;
        syncActiveBubbleDecorations();
      });
    }

    // Bind Moderation & Anti-Spam controls
    function ensureModerationConfig() {
      if (!isPlainObject(config.moderation)) {
        config.moderation = deepClone(DEFAULT_CONFIG.moderation);
      }
      return config.moderation;
    }

    if (els.modMaxLen) {
      els.modMaxLen.addEventListener('input', function () {
        const mc = ensureModerationConfig();
        mc.maxMessageLength = clampNumber(els.modMaxLen.value, 10, 500, 160);
      });
    }
    if (els.modDupMs) {
      els.modDupMs.addEventListener('input', function () {
        const mc = ensureModerationConfig();
        mc.duplicateWindowMs = clampNumber(els.modDupMs.value, 0, 120000, 10000);
      });
    }
    if (els.modBlockLinks) {
      els.modBlockLinks.addEventListener('change', function () {
        const mc = ensureModerationConfig();
        mc.blockLinks = els.modBlockLinks.checked;
      });
    }
    if (els.modExemptMods) {
      els.modExemptMods.addEventListener('change', function () {
        const mc = ensureModerationConfig();
        mc.exemptModsFromFilter = els.modExemptMods.checked;
      });
    }
    if (els.modBlockedWords) {
      els.modBlockedWords.addEventListener('input', function () {
        const mc = ensureModerationConfig();
        mc.blockedPatterns = els.modBlockedWords.value
          .split(/[\r\n,]+/)
          .map(function (s) { return s.trim(); })
          .filter(Boolean);
      });
    }

    // Section-specific Reset: Moderation & Anti-Spam ONLY
    bindClick('btn-reset-moderation', function () {
      config.moderation = deepClone(DEFAULT_CONFIG.moderation);
      syncControlsFromConfig();
      setUnsavedState(true);
    });

    // Bind Transitions & Animations controls
    function ensureAnimConfig() {
      if (!isPlainObject(config.animations)) {
        config.animations = deepClone(DEFAULT_CONFIG.animations);
      }
      if (!isPlainObject(config.animations.entry)) {
        config.animations.entry = deepClone(DEFAULT_CONFIG.animations.entry);
      }
      if (!isPlainObject(config.animations.move)) {
        config.animations.move = deepClone(DEFAULT_CONFIG.animations.move);
      }
      if (!isPlainObject(config.animations.exit)) {
        config.animations.exit = deepClone(DEFAULT_CONFIG.animations.exit);
      }
      return config.animations;
    }

    if (els.animEnabled) {
      els.animEnabled.addEventListener('change', function () {
        const ac = ensureAnimConfig();
        ac.enabled = els.animEnabled.checked;
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }
    if (els.animTicker) {
      els.animTicker.addEventListener('change', function () {
        const ac = ensureAnimConfig();
        ac.applyToMicroTicker = els.animTicker.checked;
        applyVisualConfig();
      });
    }
    if (els.animPreset) {
      els.animPreset.addEventListener('change', function () {
        const ac = ensureAnimConfig();
        const chosen = els.animPreset.value;
        ac.preset = chosen;
        if (ANIM_MOTION_PRESETS[chosen]) {
          ac.entry = deepClone(ANIM_MOTION_PRESETS[chosen].entry);
          ac.move = deepClone(ANIM_MOTION_PRESETS[chosen].move);
          ac.exit = deepClone(ANIM_MOTION_PRESETS[chosen].exit);
        }
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }
    if (els.animEntryPreset) {
      els.animEntryPreset.addEventListener('change', function () {
        const ac = ensureAnimConfig();
        ac.entry.preset = els.animEntryPreset.value;
        ac.preset = 'custom';
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }
    if (els.animEntryDuration) {
      els.animEntryDuration.addEventListener('input', function () {
        const ac = ensureAnimConfig();
        ac.entry.durationMs = clampNumber(els.animEntryDuration.value, 0, 1500, 320);
        ac.preset = 'custom';
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }
    if (els.animEntryEasing) {
      els.animEntryEasing.addEventListener('change', function () {
        const ac = ensureAnimConfig();
        ac.entry.easing = els.animEntryEasing.value;
        ac.preset = 'custom';
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }
    if (els.animGiftPreset) {
      els.animGiftPreset.addEventListener('change', function () {
        const ac = ensureAnimConfig();
        ac.giftEntryPreset = els.animGiftPreset.value;
        applyVisualConfig();
      });
    }
    if (els.animMoveEnabled) {
      els.animMoveEnabled.addEventListener('change', function () {
        const ac = ensureAnimConfig();
        ac.move.enabled = els.animMoveEnabled.checked;
        ac.preset = 'custom';
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }
    if (els.animMoveDuration) {
      els.animMoveDuration.addEventListener('input', function () {
        const ac = ensureAnimConfig();
        ac.move.durationMs = clampNumber(els.animMoveDuration.value, 0, 1500, 280);
        ac.preset = 'custom';
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }
    if (els.animMoveEasing) {
      els.animMoveEasing.addEventListener('change', function () {
        const ac = ensureAnimConfig();
        ac.move.easing = els.animMoveEasing.value;
        ac.preset = 'custom';
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }
    if (els.animExitPreset) {
      els.animExitPreset.addEventListener('change', function () {
        const ac = ensureAnimConfig();
        ac.exit.preset = els.animExitPreset.value;
        ac.preset = 'custom';
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }
    if (els.animExitDuration) {
      els.animExitDuration.addEventListener('input', function () {
        const ac = ensureAnimConfig();
        ac.exit.durationMs = clampNumber(els.animExitDuration.value, 0, 1500, 220);
        ac.preset = 'custom';
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }
    if (els.animExitEasing) {
      els.animExitEasing.addEventListener('change', function () {
        const ac = ensureAnimConfig();
        ac.exit.easing = els.animExitEasing.value;
        ac.preset = 'custom';
        applyVisualConfig();
        syncControlsFromConfig();
      });
    }

    bindClick('btn-preview-transition', triggerTransitionPreview);

    // Section-specific Reset: Transitions & Animations ONLY
    bindClick('btn-reset-animations', function () {
      config.animations = deepClone(DEFAULT_CONFIG.animations);
      applyVisualConfig();
      syncControlsFromConfig();
      setUnsavedState(true);
    });

    // Bind event visibility toggles
    if (els.showGifts) {
      els.showGifts.addEventListener('change', function () {
        config.events.showGift = els.showGifts.checked;
      });
    }
    if (els.showFollows) {
      els.showFollows.addEventListener('change', function () {
        config.events.showFollow = els.showFollows.checked;
      });
    }
    if (els.showShares) {
      els.showShares.addEventListener('change', function () {
        config.events.showShare = els.showShares.checked;
      });
    }
    if (els.showJoins) {
      els.showJoins.addEventListener('change', function () {
        config.events.showJoin = els.showJoins.checked;
      });
    }

    // Section-specific Reset: Custom Art ONLY
    bindClick('btn-reset-art', function () {
      config.art.useCustomArt = initialConfig.art.useCustomArt;
      config.art.enabledAssets = deepClone(initialConfig.art.enabledAssets || {});
      applyVisualConfig();
      probeCustomAssets(false);
      syncActiveBubbleDecorations();
      syncControlsFromConfig();
      setUnsavedState(true);
    });

    // Section-specific Reset: Stickers & Name Tag ONLY
    bindClick('btn-reset-stickers', function () {
      config.art.nameplate.enabled = initialConfig.art.nameplate.enabled;
      config.art.showNineSliceGuidesInDebug = initialConfig.art.showNineSliceGuidesInDebug;
      config.art.charm.showOn = initialConfig.art.charm.showOn;
      config.art.charm.position = initialConfig.art.charm.position;
      applyVisualConfig();
      syncActiveBubbleDecorations();
      syncControlsFromConfig();
      setUnsavedState(true);
    });

    // Section-specific Reset: Sizing & Spacing ONLY
    bindClick('btn-reset-sizing', function () {
      config.art.sliceInset = deepClone(initialConfig.art.sliceInset);
      config.art.padding = deepClone(initialConfig.art.padding);
      config.art.artHeightPx = initialConfig.art.artHeightPx;
      config.art.bubbleOpacity = initialConfig.art.bubbleOpacity;
      config.typography.fontSizePx = initialConfig.typography.fontSizePx;
      config.typography.usernameFontSizePx = DEFAULT_CONFIG.typography.usernameFontSizePx;
      config.typography.usernameAlign = DEFAULT_CONFIG.typography.usernameAlign;
      config.typography.fontWeight = DEFAULT_CONFIG.typography.fontWeight;
      config.typography.textOutlinePx = DEFAULT_CONFIG.typography.textOutlinePx;
      config.typography.textOutlineColor = DEFAULT_CONFIG.typography.textOutlineColor;
      config.typography.lineHeight = DEFAULT_CONFIG.fonts.lineHeight;
      config.fonts = deepClone(DEFAULT_CONFIG.fonts);
      config.limits.maxVisibleMessages = initialConfig.limits.maxVisibleMessages;
      if (els.sliceUnlock) els.sliceUnlock.checked = false;
      applyVisualConfig();
      scanAndRegisterLocalFonts();
      pruneOverflow();
      updateDomCounter();
      chatPacingQueue.recalibrate();
      syncControlsFromConfig();
      setUnsavedState(true);
    });

    // Section-specific Reset: Colors ONLY
    bindClick('btn-reset-colors', function () {
      config.colors.messageText = initialConfig.colors.messageText;
      config.colors.usernameDefault = initialConfig.colors.usernameDefault;
      config.colors.usernameFollower = initialConfig.colors.usernameFollower;
      config.colors.usernameSub = initialConfig.colors.usernameSub;
      config.colors.usernameMod = initialConfig.colors.usernameMod;
      config.colors.usernameGifter = initialConfig.colors.usernameGifter;
      config.colors.usePerUserColors = DEFAULT_CONFIG.colors.usePerUserColors;
      config.colors.usePerUserColorPalette = DEFAULT_CONFIG.colors.usePerUserColors;
      config.colors.applyPaletteToVip = DEFAULT_CONFIG.colors.applyPaletteToVip;
      config.colors.usernamePalette = DEFAULT_CONFIG.colors.usernamePalette.slice();
      applyVisualConfig();
      syncActiveBubbleDecorations();
      syncControlsFromConfig();
      setUnsavedState(true);
    });

    // Section-specific Reset: TikTok Live Account & Hearts Goal ONLY
    bindClick('btn-reset-live', function () {
      config.tiktokUsername = '';
      config.limits.likesMilestone = initialConfig.limits.likesMilestone || 100;
      syncControlsFromConfig();
      setUnsavedState(true);
    });

    // Section-specific Reset: Chat Flow, Speed & Alerts ONLY
    bindClick('btn-reset-flow', function () {
      config.limits.joinAlertFilter = initialConfig.limits.joinAlertFilter || 'all';
      config.limits.joinBatchWindowMs = initialConfig.limits.joinBatchWindowMs || 2000;
      config.limits.microEventLifetimeMs = initialConfig.limits.microEventLifetimeMs || 3000;
      config.speedControl = deepClone(initialConfig.speedControl);
      config.events = deepClone(initialConfig.events);
      chatPacingQueue.recalibrate();
      syncControlsFromConfig();
      setUnsavedState(true);
    });

    // Named Presets Manager (Create / Select / Rename / Delete + Save & Run)
    const presetSelect = document.getElementById('preset-select');
    const btnPresetNew = document.getElementById('btn-preset-new');
    const btnPresetRename = document.getElementById('btn-preset-rename');
    const btnPresetDelete = document.getElementById('btn-preset-delete');
    const presetEditor = document.getElementById('preset-editor');
    const presetNameInput = document.getElementById('preset-name-input');
    const btnPresetConfirm = document.getElementById('btn-preset-confirm');
    const btnPresetCancel = document.getElementById('btn-preset-cancel');

    const presetState = {
      activeId: 'default',
      presets: [{ id: 'default', name: 'Default' }],
      editorMode: null, // 'create' | 'rename' | null
    };

    function renderPresetSelect() {
      if (!presetSelect) return;
      presetSelect.textContent = '';
      presetState.presets.forEach(function (p) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name;
        if (p.id === presetState.activeId) opt.selected = true;
        presetSelect.appendChild(opt);
      });
      if (btnPresetDelete) {
        btnPresetDelete.disabled = presetState.presets.length <= 1;
      }
      refreshPastelSelects();
    }

    function applyPresetApiResponse(data) {
      if (!data || typeof data !== 'object') return;
      if (Array.isArray(data.presets) && data.presets.length) {
        presetState.presets = data.presets;
      }
      if (typeof data.activePresetId === 'string') {
        presetState.activeId = data.activePresetId;
      }
      renderPresetSelect();
      if (isPlainObject(data.config) && window.WIDGET_CONFIG_LOADER) {
        const nextCfg = deepClone(config);
        window.WIDGET_CONFIG_LOADER.applyPersistentJson(nextCfg, data.config);
        window.WIDGET_CONFIG_LOADER.applyUrlOverrides(nextCfg);
        config = nextCfg;
        applyVisualConfig();
        probeCustomAssets(false);
        syncActiveBubbleDecorations();
        pruneOverflow();
        updateDomCounter();
        chatPacingQueue.recalibrate();
        syncControlsFromConfig();
        setUnsavedState(false);
      }
    }

    function openPresetEditor(mode, initialText) {
      if (!presetEditor || !presetNameInput) return;
      presetState.editorMode = mode;
      presetNameInput.placeholder = t('presetNamePlaceholder');
      presetNameInput.value = initialText || '';
      presetEditor.hidden = false;
      presetNameInput.focus();
      presetNameInput.select();
    }

    function closePresetEditor() {
      presetState.editorMode = null;
      if (presetEditor) presetEditor.hidden = true;
    }

    function submitPresetEditor() {
      if (!presetNameInput || !presetState.editorMode) return;
      const name = presetNameInput.value.trim();
      if (!name) return;
      const loader = window.WIDGET_CONFIG_LOADER;
      const payloadCfg = loader ? loader.toPersistentJson(config, currentLang) : {};
      const body =
        presetState.editorMode === 'create'
          ? { action: 'create', name: name, config: payloadCfg }
          : { action: 'rename', id: presetState.activeId, name: name };
      closePresetEditor();
      fetch('/api/presets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Id': thisClientId,
        },
        body: JSON.stringify(Object.assign({ sourceClientId: thisClientId }, body)),
      })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(applyPresetApiResponse)
        .catch(function () { showUrgentToast(t('toastWsFailed')); });
    }

    if (presetSelect) {
      presetSelect.addEventListener('change', function () {
        const targetId = presetSelect.value;
        fetch('/api/presets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Id': thisClientId,
          },
          body: JSON.stringify({ action: 'select', id: targetId, sourceClientId: thisClientId }),
        })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(applyPresetApiResponse)
          .catch(function () { showUrgentToast(t('toastWsFailed')); });
      });
    }

    if (btnPresetNew) {
      btnPresetNew.addEventListener('click', function () {
        openPresetEditor('create', '');
      });
    }

    if (btnPresetRename) {
      btnPresetRename.addEventListener('click', function () {
        const cur = presetState.presets.find(function (p) { return p.id === presetState.activeId; });
        openPresetEditor('rename', cur ? cur.name : '');
      });
    }

    if (btnPresetDelete) {
      btnPresetDelete.addEventListener('click', function () {
        if (presetState.presets.length <= 1) return;
        fetch('/api/presets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Id': thisClientId,
          },
          body: JSON.stringify({ action: 'delete', id: presetState.activeId, sourceClientId: thisClientId }),
        })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(applyPresetApiResponse)
          .catch(function () { showUrgentToast(t('toastWsFailed')); });
      });
    }

    if (btnPresetConfirm) btnPresetConfirm.addEventListener('click', submitPresetEditor);
    if (btnPresetCancel) btnPresetCancel.addEventListener('click', closePresetEditor);
    if (presetNameInput) {
      presetNameInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') submitPresetEditor();
        if (ev.key === 'Escape') closePresetEditor();
      });
    }

    renderPresetSelect();
    fetch('/api/presets', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && Array.isArray(data.presets)) {
          presetState.presets = data.presets;
          if (typeof data.activePresetId === 'string') presetState.activeId = data.activePresetId;
          renderPresetSelect();
        }
      })
      .catch(function () {});

    // Save & Run button -> saves into active preset + config.json & pushes live
    let saveResetTimer = null;
    if (els.btnSave) {
      els.btnSave.addEventListener('click', function () {
        const loader = window.WIDGET_CONFIG_LOADER;
        if (!loader) return;
        els.btnSave.disabled = true;
        const jsonPayload = loader.toPersistentJson(config, currentLang);
        fetch('/api/presets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Id': thisClientId,
          },
          body: JSON.stringify({
            action: 'save',
            id: presetState.activeId,
            config: jsonPayload,
            sourceClientId: thisClientId,
          }),
        })
          .then(function (r) {
            return r.json().then(function (d) {
              if (!r.ok) {
                const err = new Error((d && d.error) || 'HTTP ' + r.status);
                err.status = r.status;
                throw err;
              }
              return d;
            });
          })
          .then(function (data) {
            if (data && Array.isArray(data.presets)) {
              presetState.presets = data.presets;
              renderPresetSelect();
            }
            return { ok: true, persistedToDisk: true };
          })
          .catch(function (err) {
            if (err && err.status === 400) {
              return { ok: false, persistedToDisk: false, error: err.message };
            }
            return loader.savePersistentConfig(config, currentLang, thisClientId);
          })
          .then(function (res) {
            els.btnSave.disabled = false;
            if (res && res.ok === false) {
              showUrgentToast(res.error || t('toastWsFailed'));
              return;
            }
            setUnsavedState(false);
            els.btnSave.classList.add('is-saved');
            els.btnSave.textContent = res.persistedToDisk ? t('btnSavedDisk') : t('btnSavedLocal');
            if (saveResetTimer) clearTimeout(saveResetTimer);
            saveResetTimer = setTimeout(function () {
              els.btnSave.classList.remove('is-saved');
              els.btnSave.textContent = t('btnSave');
            }, 2000);
          });
      });
    }

    // Restore Backup confirmation modal
    const restoreModal = document.getElementById('restore-modal-backdrop');
    const btnCancelRestore = document.getElementById('btn-cancel-restore');
    const btnConfirmRestore = document.getElementById('btn-confirm-restore');

    function closeRestoreModal() {
      if (restoreModal) restoreModal.hidden = true;
    }

    if (els.btnRestoreBackup) {
      els.btnRestoreBackup.addEventListener('click', function () {
        if (restoreModal) restoreModal.hidden = false;
      });
    }
    if (btnCancelRestore) {
      btnCancelRestore.addEventListener('click', closeRestoreModal);
    }
    if (restoreModal) {
      restoreModal.addEventListener('click', function (ev) {
        if (ev.target === restoreModal) closeRestoreModal();
      });
    }
    if (btnConfirmRestore) {
      btnConfirmRestore.addEventListener('click', function () {
        closeRestoreModal();
        fetch('/api/config/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Id': thisClientId,
          },
          body: JSON.stringify({ sourceClientId: thisClientId }),
        })
          .then(function (r) {
            return r.json().then(function (d) {
              return { ok: r.ok, data: d };
            });
          })
          .then(function (res) {
            if (!res.ok) {
              showUrgentToast((res.data && res.data.error) || t('toastRestoreFailed'));
              return;
            }
            if (res.data && isPlainObject(res.data.config) && window.WIDGET_CONFIG_LOADER) {
              const nextCfg = deepClone(DEFAULT_CONFIG);
              window.WIDGET_CONFIG_LOADER.applyPersistentJson(nextCfg, res.data.config);
              window.WIDGET_CONFIG_LOADER.applyUrlOverrides(nextCfg);
              config = nextCfg;
              applyVisualConfig();
              scanAndRegisterLocalFonts();
              probeCustomAssets(false);
              syncActiveBubbleDecorations();
              pruneOverflow();
              updateDomCounter();
              chatPacingQueue.recalibrate();
              syncControlsFromConfig();
              setUnsavedState(false);
            }
            showInfoToast(t('toastRestored'));
          })
          .catch(function () {
            showUrgentToast(t('toastRestoreFailed'));
          });
      });
    }

    // Copy Config button
    let copyResetTimer = null;
    if (els.btnCopy) {
      els.btnCopy.addEventListener('click', function () {
        const loader = window.WIDGET_CONFIG_LOADER;
        const snippet = loader
          ? JSON.stringify(loader.toPersistentJson(config, currentLang), null, 2)
          : generateExportConfigSnippet();
        copyTextToClipboard(snippet).then(function () {
          els.btnCopy.classList.add('is-copied');
          els.btnCopy.textContent = t('btnCopied');
          if (copyResetTimer) clearTimeout(copyResetTimer);
          copyResetTimer = setTimeout(function () {
            els.btnCopy.classList.remove('is-copied');
            els.btnCopy.textContent = t('btnCopy');
          }, 1800);
        });
      });
    }

    // Full Reset Warning Modal
    const resetModal = document.getElementById('reset-modal-backdrop');
    const btnCancelResetAll = document.getElementById('btn-cancel-reset-all');
    const btnConfirmResetAll = document.getElementById('btn-confirm-reset-all');

    function closeResetModal() {
      if (resetModal) resetModal.hidden = true;
    }

    if (els.btnReset) {
      els.btnReset.addEventListener('click', function () {
        if (resetModal) {
          resetModal.hidden = false;
        }
      });
    }

    if (btnCancelResetAll) {
      btnCancelResetAll.addEventListener('click', closeResetModal);
    }

    if (resetModal) {
      resetModal.addEventListener('click', function (ev) {
        if (ev.target === resetModal) closeResetModal();
      });
    }

    if (btnConfirmResetAll) {
      btnConfirmResetAll.addEventListener('click', function () {
        closeResetModal();
        config = deepClone(initialConfig);
        if (els.sliceUnlock) els.sliceUnlock.checked = false;
        applyVisualConfig();
        probeCustomAssets(false);
        syncActiveBubbleDecorations();
        pruneOverflow();
        updateDomCounter();
        chatPacingQueue.recalibrate();
        syncControlsFromConfig();
        setUnsavedState(true);
      });
    }

    initDefaultValueCues();
    syncControlsFromConfig();

    // Seed initial preview bubbles in Debug Mode (never runs in ?mode=live)
    if (config.debug.seedWelcomePreview) {
      triggerDefaultChat();
      setTimeout(function () {
        triggerFollowerChat();
      }, 120);
    }
  }

  /* --------------------------------------------------------------------------
   * 11. LIFECYCLE BOOTSTRAP & CLEAN TEARDOWN
   * ------------------------------------------------------------------------ */
  function startAppWithConfig(loadedCfg) {
    config = deepMerge(DEFAULT_CONFIG, loadedCfg);
    if (!urlParams.get('lang')) {
      try {
        if (!window.localStorage.getItem('widget_lang') && (config.language === 'ja' || config.language === 'en')) {
          currentLang = config.language;
        }
      } catch (_) {
        if (config.language === 'ja' || config.language === 'en') currentLang = config.language;
      }
    }

    applyVisualConfig();
    applyLanguage();
    scanAndRegisterLocalFonts();
    probeCustomAssets(false);
    updateDomCounter();

    if (isDebugMode) {
      initDebugHud();
    }

    connectWebSocket(false);

    // Expose debug hook for console testing & integration checks
    window.ChatWidget = {
      pushEvent: enqueueRawEvent,
      clear: clearStage,
      getMode: function () {
        return isLiveMode ? 'live' : 'debug';
      },
      getClientId: function () {
        return thisClientId;
      },
      getConfig: function () {
        return deepClone(config);
      },
      getPacingStats: function () {
        return chatPacingQueue.getStats();
      },
      truncateGraphemeSafe: truncateGraphemeSafe,
      getAssetUrl: getAssetUrl,
    };
  }

  function syncLiveViewportScale() {
    if (!isLiveMode) return;
    const stage = document.getElementById('widget-stage');
    if (!stage) return;
    const baseW = clampNumber(config && config.stage ? config.stage.width : 450, 320, 900, 450);
    const vw = window.innerWidth || baseW;
    const vh = window.innerHeight || 800;

    let scale = 1;
    if (vw < baseW) {
      // Narrow container: scale down cleanly so fish art & text never clip
      scale = vw / baseW;
    } else if (vh > vw && vw >= 600) {
      // Portrait HiDPI container (e.g. 900x1600): scale up crisply for 2x art
      scale = vw / baseW;
    }

    stage.style.width = baseW + 'px';
    stage.style.maxWidth = 'none';
    if (Math.abs(scale - 1) > 0.005) {
      stage.style.height = Math.ceil(vh / scale) + 'px';
      stage.style.transform = 'scale(' + scale.toFixed(4) + ')';
    } else {
      stage.style.height = vh + 'px';
      stage.style.transform = '';
    }
  }

  function bootstrap() {
    if (isLiveMode) {
      syncLiveViewportScale();
      window.addEventListener('resize', syncLiveViewportScale);
    }
    const loader = window.WIDGET_CONFIG_LOADER;
    if (loader && typeof loader.loadEffectiveConfig === 'function') {
      loader
        .loadEffectiveConfig(initialConfig)
        .then(function (result) {
          startAppWithConfig(result && result.config ? result.config : initialConfig);
        })
        .catch(function () {
          startAppWithConfig(initialConfig);
        });
    } else {
      startAppWithConfig(initialConfig);
    }
  }

  window.addEventListener('beforeunload', function () {
    wsState.destroyed = true;
    floodActive = false;
    if (floodTimerId !== null) clearTimeout(floodTimerId);
    clearWsTimers();
    teardownSocket();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
