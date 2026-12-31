/**
 * 游戏宿主的逻辑（2026-12-20 从网页版 GamePlayScreen.web.tsx 抽出来，网页版 iframe 和安卓 WebView 共用；docs/GAME_PUBLISHING.md 5.1、5.4、6.1）。
 * 平台只管怎么把消息送进 / 收出游戏（post / handleMessage）、返回键、切后台，其余都在这里：
 * - 找游戏：正式按详情（slug / id），预览按自己的游戏；开局 startGameSession（正式局游客也能开；预览要登录、要是开发者本人或测试玩家）
 * - 桥（@quirk/core/games/protocol）：handleMessage 收到的是已经验过来源的原始消息，这里做白名单 + 逐类型校验 + 限频
 *   hello → 开局参数；refresh → 续令牌；login → 弹登录（登录永远在宿主里），登录成功换成账号身份；leaderboard.show → 宿主排行榜面板；
 *   achievement → 提示；share → 平台分享；menu → 三点菜单里多几项；back 回复 → 返回键
 * - 加载封面：loading 进度；ready 撤掉；30 秒没有进展判加载失败（网慢、游戏大时光下载就不止 30 秒，进度在动就接着等）；没接 SDK 的页面 load 后 3 秒自动撤掉（onFrameLoad）
 * - 返回键 onBack：先关面板 / 菜单；游戏起来了先发 back，1 秒内游戏没说处理了就关游戏页
 * - 离开页面：endGameSession 记时长
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { API_URL } from '@quirk/core/dataSource';
import {
  GAME_TO_HOST_TYPES,
  parseBridgeMessage,
  validGamePayload,
  type GameMenuItem,
  type GameToHost,
  type HostToGame,
  type LaunchPayload,
  type LayoutPayload,
} from '@quirk/core/games/protocol';
import { GAMES_SITE_DOMAIN, GAMES_WEB_URL_BASE } from '@quirk/core/links';
import { toAppError } from '@quirk/data/appError';
import { spacing } from '@quirk/tokens/tokens';
import {
  recordGameLoaded,
  endGameSession,
  fetchGameLeaderboard,
  refreshGameSession,
  startGameSession,
  useGameDetail,
  useMyGames,
  type GameCategory,
  type GameLeaderboard,
  type GameSession,
} from '@quirk/data/queries/gamesQueries';
import { useSessionStore } from '@quirk/data/state/session';
import { requireSignIn } from '../../../navigation/requireSignIn';
import { useToastStore } from '../../../state/toastStore';

export type GamePlayParams = { room?: string; gameId?: string; slug?: string; preview?: string; v?: string };
export type GamePhase = 'resolving' | 'starting' | 'loading' | 'ready' | 'failed' | 'ended' | 'missing' | 'needLogin';
/** 右上角胶囊的三点打开的面板里的标签页：介绍 / 排行榜 / 更多（GameInfoSheet） */
export type GameSheetTab = 'info' | 'board' | 'more';
export type BoardState = { id: string; following: boolean; data: GameLeaderboard | null; loading: boolean } | null;
export type SafeInsets = { top: number; right: number; bottom: number; left: number };

const READY_TIMEOUT_MS = 30_000;
const NO_SDK_COVER_MS = 3_000;
const BACK_WAIT_MS = 1_000;
/** 右上角的胶囊按钮（GameHostView 画，开局时把位置告诉游戏）；gap 是它和下面的东西隔多远 */
export const GAME_MENU = { top: spacing.xs, right: spacing.sm, width: 92, height: 34, gap: spacing.xs };
/** 每种消息每秒最多几条（loading 进度多给一些）；* 是总闸 */
const RATE: Partial<Record<keyof GameToHost | '*', number>> = { loading: 30, reply: 10, '*': 60 };
const RATE_DEFAULT = 5;
/** 单条消息最大（序列化后） */
export const BRIDGE_MAX_CHARS = 3 * 1024 * 1024;

export const API_ORIGIN = (() => {
  try {
    return new URL(API_URL).origin;
  } catch {
    return 'https://api.uniiapp.com';
  }
})();

/** 游戏站点的来源（https://<slug>.<游戏域>；开发时本机模拟宿主 http://localhost）；不是游戏站点为空 */
export function gameOriginOf(launchUrl: string | null | undefined): string | null {
  try {
    if (!launchUrl) return null;
    const u = new URL(launchUrl);
    const ok =
      (u.protocol === 'https:' && u.hostname.endsWith(`.${GAMES_SITE_DOMAIN}`)) ||
      (__DEV__ && u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'));
    return ok ? u.origin : null;
  } catch {
    return null;
  }
}

export function useGameHost({
  params,
  focused,
  insets,
  frameTop,
  settled = true,
  post,
  share,
  close,
}: {
  params: GamePlayParams;
  focused: boolean;
  /** 设备安全区 */
  insets: SafeInsets;
  /** 游戏区域离页面顶边多远（网页版横屏游戏上下留黑边）；不给就是 0，铺满整页 */
  frameTop?: () => number;
  /** 屏幕转好了、安全区是最终的了；没好之前先不回开局参数，免得游戏按旧的位置摆界面 */
  settled?: boolean;
  /** 把一条消息送进游戏（平台负责只送给这个游戏的来源） */
  post: (msg: { v: 1; id: string; type: string; payload: unknown }, origin: string) => void;
  /** 平台分享：分享了 / 复制了返回 true */
  share: (info: { title: string; text: string | null; image?: string | null; url: string }) => Promise<boolean>;
  close: () => void;
}) {
  const { t, i18n } = useTranslation();
  const p = params;
  const preview = p.preview === '1' || p.preview === 'true';
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  // 能不能开局：正式局游客也能开（中途登录走 refresh 在同一局换身份，不重开）；预览局要先登录
  const canStart = !preview || signedIn;
  const insetsRef = useRef(insets);
  insetsRef.current = insets;
  const frameTopRef = useRef(frameTop);
  frameTopRef.current = frameTop;
  const settledRef = useRef(settled);
  settledRef.current = settled;
  const heldHello = useRef<string | null>(null);
  /** 上次告诉游戏的位置 */
  const sentLayout = useRef('');
  const postRef = useRef(post);
  postRef.current = post;
  const shareRef = useRef(share);
  shareRef.current = share;

  // —— 找到游戏 id：正式按详情（slug），预览按自己的游戏 ——
  const detail = useGameDetail({ id: preview ? null : p.gameId, slug: preview || p.gameId ? null : p.slug });
  const mine = useMyGames(preview && signedIn);
  const mineGame = mine.games.find((g) => (p.gameId ? g.id === p.gameId : g.slug === p.slug));
  const gameId = p.gameId ?? (preview ? mineGame?.id : detail.detail?.id) ?? null;
  const title = (preview ? mineGame?.listing.title : detail.detail?.title) ?? p.slug ?? '';
  const slug = p.slug ?? detail.detail?.slug ?? mineGame?.slug ?? '';
  const category: GameCategory = (preview ? mineGame?.category : detail.detail?.category) ?? 'game';

  const [phase, setPhase] = useState<GamePhase>('resolving');
  const [progress, setProgress] = useState(0);
  const [session, setSession] = useState<GameSession | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [board, setBoard] = useState<BoardState>(null);
  // 面板开着没有、停在哪个标签页
  const [menuOpen, setMenuState] = useState(false);
  const [sheetTab, setSheetTab] = useState<GameSheetTab>('info');
  /** 游戏放进「更多」页的几项 */
  const [menuItems, setMenuItems] = useState<GameMenuItem[]>([]);
  /** 关面板时排行榜也清掉：下次打开重新拉，返回键也不会先白按一下 */
  const setMenuOpen = useCallback((open: boolean) => {
    setMenuState(open);
    if (!open) setBoard(null);
  }, []);

  const sessionRef = useRef<GameSession | null>(null);
  const measured = useRef<string | null>(null);
  useEffect(() => {
    if (phase === 'ready' && session && measured.current !== session.playId) {
      measured.current = session.playId;
      recordGameLoaded(session.playId);
    }
  }, [phase, session]);
  const mutedRef = useRef(false);
  const [muted, setMuted] = useState(false);
  const gotHello = useRef(false);
  const pendingLogin = useRef<string | null>(null);
  const backWaits = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; done: (handled: boolean) => void }>());
  const rate = useRef(new Map<string, { at: number; n: number }>());
  const shownAchievements = useRef(new Set<string>());
  const seq = useRef(0);

  const gameOrigin = useMemo(() => gameOriginOf(session?.launchUrl), [session]);

  // —— 没登录开预览：先登录 ——
  useEffect(() => {
    if (preview && !signedIn) setPhase('needLogin');
  }, [preview, signedIn]);

  // —— 找不到游戏 ——
  useEffect(() => {
    // 预览：自己的游戏列表从网络回来了还找不到这个 slug（只看缓存会把刚建的游戏误判成没有）
    const previewListed = preview && signedIn && !p.gameId && mine.fresh;
    if (gameId == null && ((!preview && detail.missing) || previewListed)) setPhase('missing');
  }, [preview, detail.missing, signedIn, mine.fresh, gameId, p.gameId]);

  // —— 开局 ——
  useEffect(() => {
    if (gameId == null || !canStart) return;
    let alive = true;
    setPhase('starting');
    setProgress(0);
    gotHello.current = false;
    heldHello.current = null;
    shownAchievements.current.clear();
    setMenuItems([]);
    startGameSession({ gameId, preview, versionId: preview ? (p.v ?? null) : null }).then(
      (s) => {
        if (!alive) {
          endGameSession(s.playId);
          return;
        }
        sessionRef.current = s;
        setSession(s);
        setPhase('loading');
      },
      (e: unknown) => {
        if (!alive) return;
        const err = toAppError(e);
        setPhase(err.code === 'UNAUTHENTICATED' ? 'needLogin' : err.code === 'NOT_FOUND' ? 'missing' : 'failed');
      },
    );
    return () => {
      alive = false;
    };
  }, [gameId, preview, canStart, p.v, attempt]);

  // —— 离开页面：这一局结束，等返回键回复的计时也撤掉 ——
  useEffect(
    () => () => {
      const s = sessionRef.current;
      if (s) endGameSession(s.playId);
      for (const w of backWaits.current.values()) clearTimeout(w.timer);
      backWaits.current.clear();
    },
    [],
  );

  /** 续令牌 / 登录换身份回来时，这一局还是当前这一局（重新开始后旧局的回调不能覆盖新局） */
  const isCurrent = (playId: string) => sessionRef.current?.playId === playId;

  // —— 发给游戏 ——
  const toGame = useCallback(
    <K extends keyof HostToGame>(type: K, payload: HostToGame[K], id = `h-${++seq.current}`) => {
      if (gameOrigin) postRef.current({ v: 1, id, type, payload }, gameOrigin);
      return id;
    },
    [gameOrigin],
  );
  const reply = useCallback((to: string, data: unknown) => toGame('reply', { to, ok: true, data }), [toGame]);
  const fail = useCallback((to: string, error: string) => toGame('reply', { to, ok: false, error }), [toGame]);

  /** 续令牌失败：局真的没了（NOT_FOUND）才算结束；断网 / 超时让 SDK 过一会儿再续 */
  const onRefreshError = (playId: string, to: string, e: unknown) => {
    if (!isCurrent(playId)) return;
    if (toAppError(e).code === 'NOT_FOUND') {
      fail(to, 'sessionEnded');
      setPhase('ended');
    } else {
      fail(to, 'timeout');
    }
  };

  const sessionPayload = (s: GameSession) => ({ token: s.sessionToken, expiresAt: s.expiresAt, playId: s.playId, env: s.env });

  const openBoard = useCallback(
    (id: string, following = false) => {
      const s = sessionRef.current;
      if (!s || gameId == null) return;
      // 游戏调 quirk.leaderboard.show 也走这里：打开面板、停在排行榜页
      setSheetTab('board');
      setMenuOpen(true);
      setBoard({ id, following, data: null, loading: true });
      fetchGameLeaderboard({ gameId, board: id, following, preview: s.env === 'preview' }).then(
        (data) => setBoard((cur) => (cur && cur.id === id && cur.following === following ? { ...cur, data, loading: false } : cur)),
        () => setBoard((cur) => (cur ? { ...cur, loading: false } : cur)),
      );
    },
    [gameId, setMenuOpen],
  );

  /** 游戏铺满整页，胶囊浮在它上面：上边让出胶囊那一行。游戏区域在胶囊下面时不用让 */
  const layoutOf = (): LayoutPayload => {
    const i = insetsRef.current;
    const menuTop = i.top + GAME_MENU.top - (frameTopRef.current?.() ?? 0);
    const menuBottom = menuTop + GAME_MENU.height;
    if (menuBottom <= 0) return { safeArea: { top: 0, right: i.right, bottom: i.bottom, left: i.left } };
    // 只压住一截时（网页版横着拿手机），报压住的那一截
    const top = Math.max(0, menuTop);
    return {
      safeArea: { top: menuBottom + GAME_MENU.gap, right: i.right, bottom: i.bottom, left: i.left },
      menuButton: { top, right: i.right + GAME_MENU.right, width: GAME_MENU.width, height: menuBottom - top },
    };
  };
  /** 回开局参数 */
  const answerHello = (id: string, s: GameSession) => {
    const layout = layoutOf();
    const launch: LaunchPayload = {
      session: sessionPayload(s),
      ...(p.room ? { roomCode: p.room } : {}),
      apiBase: API_ORIGIN,
      lang: i18n.language,
      ...layout,
      muted: mutedRef.current,
    };
    sentLayout.current = JSON.stringify(layout);
    reply(id, launch);
  };
  /** 开局以后位置变了：再告诉游戏一次。网页版地址栏收放、拖窗口会连着触发，没变的不发 */
  const sendLayout = () => {
    if (!gotHello.current || heldHello.current != null) return;
    const layout = layoutOf();
    if (JSON.stringify(layout) === sentLayout.current) return;
    sentLayout.current = JSON.stringify(layout);
    toGame('layout', layout);
  };
  const latest = useRef({ answerHello, sendLayout });
  latest.current = { answerHello, sendLayout };
  useEffect(() => {
    const id = heldHello.current;
    if (!settled || id == null) return;
    heldHello.current = null;
    if (sessionRef.current) latest.current.answerHello(id, sessionRef.current);
  }, [settled]);
  useEffect(() => latest.current.sendLayout(), [insets.top, insets.right, insets.bottom, insets.left]);

  const allowed = (type: string) => {
    const now = Date.now();
    const r = rate.current.get(type);
    const limit = RATE[type as keyof typeof RATE] ?? RATE_DEFAULT;
    if (!r || now - r.at >= 1000) {
      rate.current.set(type, { at: now, n: 1 });
      return true;
    }
    r.n += 1;
    return r.n <= limit;
  };

  /** 收到一条游戏的消息（平台已经验过是这个游戏、这个来源发的）；raw 是对象或 JSON 文本 */
  const handleMessage = (raw: unknown) => {
    // 总闸先于解析：连发超大消息也只耗得了这么多次序列化
    if (!allowed('*')) return;
    let data = raw;
    if (typeof raw === 'string') {
      if (raw.length > BRIDGE_MAX_CHARS) return;
      try {
        data = JSON.parse(raw);
      } catch {
        return;
      }
    } else if (typeof raw === 'object' && raw != null && JSON.stringify(raw).length > BRIDGE_MAX_CHARS) return;
    const msg = parseBridgeMessage<GameToHost>(data, GAME_TO_HOST_TYPES);
    if (msg == null || !validGamePayload(msg) || !allowed(msg.type)) return;
    const s = sessionRef.current;
    if (!s) return;
    switch (msg.type) {
      case 'hello':
        gotHello.current = true;
        if (settledRef.current) answerHello(msg.id, s);
        else heldHello.current = msg.id;
        return;
      case 'loading':
        setProgress((msg.payload as GameToHost['loading']).progress);
        // 判了失败又动起来：接着等
        setPhase((cur) => (cur === 'failed' ? 'loading' : cur));
        return;
      case 'ready':
        // 30 秒超时判了失败、游戏后来还是好了：照样撤封面
        setPhase((cur) => (cur === 'loading' || cur === 'failed' ? 'ready' : cur));
        return;
      case 'refresh':
        refreshGameSession(s.playId).then(
          (next) => {
            if (!isCurrent(s.playId)) return;
            sessionRef.current = next;
            reply(msg.id, sessionPayload(next));
          },
          (err: unknown) => onRefreshError(s.playId, msg.id, err),
        );
        return;
      case 'login':
        if (!s.player.guest) {
          reply(msg.id, sessionPayload(s));
          return;
        }
        // 登录页已经弹着：不再弹第二次，这一条直接回「没登录」
        if (pendingLogin.current) {
          reply(msg.id, null);
          return;
        }
        pendingLogin.current = msg.id;
        requireSignIn(() => {
          const id = pendingLogin.current;
          pendingLogin.current = null;
          if (!id) return;
          refreshGameSession(s.playId).then(
            (next) => {
              if (!isCurrent(s.playId)) return;
              sessionRef.current = next;
              reply(id, sessionPayload(next));
            },
            (err: unknown) => onRefreshError(s.playId, id, err),
          );
        });
        return;
      case 'leaderboard.show':
        openBoard((msg.payload as GameToHost['leaderboard.show']).board);
        return;
      case 'achievement': {
        const a = s.manifest.achievements.find((x) => x.id === (msg.payload as GameToHost['achievement']).id);
        // 只提示清单里登记过的，同一个成就一局只提示一次
        if (!a || shownAchievements.current.has(a.id)) return;
        shownAchievements.current.add(a.id);
        const name = a.title[i18n.language] ?? a.title[i18n.language.split('-')[0] ?? ''] ?? a.title.en ?? Object.values(a.title)[0] ?? a.id;
        useToastStore.getState().showSuccess({ text: t('games.player.achievement', { title: name }) });
        return;
      }
      case 'menu':
        setMenuItems((msg.payload as GameToHost['menu']).items);
        return;
      case 'share': {
        const payload = msg.payload as GameToHost['share'];
        shareRef
          .current({
            title,
            text: payload.text ?? null,
            image: payload.image,
            url: GAMES_WEB_URL_BASE + slug + (payload.roomCode ? '/play?room=' + encodeURIComponent(payload.roomCode) : ''),
          })
          .then(
            (shared) => reply(msg.id, { shared }),
            () => reply(msg.id, { shared: false }),
          );
        return;
      }
      case 'reply': {
        const r = msg.payload as GameToHost['reply'];
        const wait = backWaits.current.get(r.to);
        if (wait) {
          backWaits.current.delete(r.to);
          clearTimeout(wait.timer);
          wait.done(r.ok && (r.data as { handled?: unknown } | undefined)?.handled === true);
        }
        return;
      }
      case 'gameover':
        return;
    }
  };

  // 登录页关掉回到这里还没登录：当玩家取消了登录
  useEffect(() => {
    if (focused && pendingLogin.current && useSessionStore.getState().status !== 'signedIn') {
      const id = pendingLogin.current;
      // 刚弹出登录页时本页也会先失焦再聚焦一次：等登录页真的关了（再聚焦时）才算取消
      const timer = setTimeout(() => {
        if (pendingLogin.current === id && useSessionStore.getState().status !== 'signedIn') {
          pendingLogin.current = null;
          reply(id, null);
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [focused, reply]);

  // —— 加载超时 ——
  useEffect(() => {
    if (phase !== 'loading') return;
    const timer = setTimeout(() => setPhase((cur) => (cur === 'loading' ? 'failed' : cur)), READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
    // progress：每动一下重新计
  }, [phase, session, progress]);

  /** 游戏页面 load 完：没接 SDK 的 3 秒后撤封面 */
  const onFrameLoad = () => {
    const playId = sessionRef.current?.playId;
    setTimeout(() => {
      // 重新开始过：上一个页面的计时不管新一局
      if (playId == null || !isCurrent(playId)) return;
      if (!gotHello.current) setPhase((cur) => (cur === 'loading' ? 'ready' : cur));
    }, NO_SDK_COVER_MS);
  };

  // —— 本页失焦（弹了别的页）：pause / resume ——
  useEffect(() => {
    if (!gameOrigin) return;
    toGame(focused ? 'resume' : 'pause', {});
  }, [focused, gameOrigin, toGame]);

  /** 返回键：先关面板 / 菜单；游戏起来了先问游戏，1 秒内没说处理了就关游戏页。总是返回 true（宿主处理了） */
  const onBack = () => {
    if (menuOpen) {
      setMenuOpen(false);
      return true;
    }
    if (phase !== 'ready' || !gotHello.current) {
      close();
      return true;
    }
    const id = toGame('back', {});
    const timer = setTimeout(() => {
      backWaits.current.delete(id);
      close();
    }, BACK_WAIT_MS);
    backWaits.current.set(id, {
      timer,
      done: (handled) => {
        if (!handled) close();
      },
    });
    return true;
  };

  const restart = () => {
    setMenuOpen(false);
    const s = sessionRef.current;
    if (s) endGameSession(s.playId);
    sessionRef.current = null;
    setSession(null);
    setAttempt((n) => n + 1);
  };

  return {
    gameId,
    authorId: preview ? null : detail.detail?.author?.id,
    /** 正式局的详情（介绍页、点赞、更新说明）；预览局为空 */
    detail: preview ? null : detail.detail,
    refetchDetail: detail.refetch,
    sheetTab,
    setSheetTab,
    muted,
    toggleMute() {
      mutedRef.current = !mutedRef.current;
      setMuted(mutedRef.current);
      toGame('mute', { muted: mutedRef.current });
      setMenuOpen(false);
    },
    menuItems,
    /** 开关：先拨过去再告诉游戏，面板不收，能接着看画面变没变；按钮：收起面板再告诉游戏 */
    pickMenuItem({ id, on }: GameMenuItem) {
      if (on === undefined) {
        setMenuOpen(false);
        toGame('menu', { id });
        return;
      }
      setMenuItems((items) => items.map((i) => (i.id === id ? { id, on: !on } : i)));
      toGame('menu', { id, on: !on });
    },
    shareGame() {
      setMenuOpen(false);
      void shareRef.current({ title, text: null, url: GAMES_WEB_URL_BASE + slug }).catch(() => false);
    },
    title,
    slug,
    category,
    preview,
    phase,
    progress,
    session,
    currentSession: sessionRef,
    gameOrigin,
    board,
    openBoard,
    menuOpen,
    setMenuOpen,
    toGame,
    sendLayout,
    handleMessage,
    onFrameLoad,
    onBack,
    restart,
    close,
  };
}

export type GameHost = ReturnType<typeof useGameHost>;
