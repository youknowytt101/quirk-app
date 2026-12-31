/**
 * 宿主和游戏之间的桥（docs/GAME_PUBLISHING.md 5.4）。SDK（tools/games-sdk/src/v1.ts）、本地模拟宿主（tools/games-sdk/sim/）、网页版宿主（app features/games）、以后的安卓宿主 / 无头试玩进程都按这一份。
 *
 * 每条消息 `{ v: 1, id, type, payload }`，`type` 是固定白名单，不认识的丢掉。
 * - 安卓：游戏 → 宿主 `window.ReactNativeWebView.postMessage(JSON 字符串)`；宿主 → 游戏 `injectJavaScript` 执行
 *   `window.dispatchEvent(new MessageEvent('message', { data: <JSON 字符串> }))`
 * - 网页版：iframe 和父页面互相 `postMessage(对象)`；游戏只认 `event.source === window.parent`，宿主只认 `event.source === iframe.contentWindow`
 *   且 `event.origin` 是这个游戏的子域
 *
 * 开局：SDK 一加载就发 `hello`（每秒重发，直到收到回复），宿主回 `reply`，`data` 是 LaunchPayload（含会话令牌）。
 * 会话令牌只走桥，不进 URL。
 *
 * 请求 / 回复：要结果的消息（hello / refresh / login / share / back）对方回一条 `reply`，`payload.to` 是原消息的 id。
 */

export const BRIDGE_VERSION = 1;

export type SafeArea = { top: number; right: number; bottom: number; left: number };

/** 宿主画在游戏右上角的胶囊按钮（菜单 + 关闭）：离游戏区域上边、右边多远，多大。CSS 像素 */
export type MenuButton = { top: number; right: number; width: number; height: number };

/** 游戏能看到的玩家（GAME_PUBLISHING 6.3）：按游戏区分的 playerId，昵称 / 头像是 Quirk 上本来公开的；游客没有昵称头像，给 guestTag */
export type Player = {
  playerId: string;
  nickname: string | null;
  avatarUrl: string | null;
  guest: boolean;
  /** 游客的 4 位编号（显示成「游客 1a2b」），登录用户是 null */
  guestTag: string | null;
};

/** 一局的会话（GraphQL startGameSession / refreshGameSession 的结果，宿主转给 SDK） */
export type SessionPayload = {
  /** 游戏会话令牌：只能调 /games-sdk/v1/*，只能动这个游戏的数据 */
  token: string;
  /** ISO 时间 */
  expiresAt: string;
  playId: string;
  env: 'live' | 'preview';
};

/** 游戏区域四边要让开多少，胶囊按钮在哪 */
export type LayoutPayload = {
  /** 四边被宿主 / 系统挡住的 CSS 像素。上边已经算上胶囊按钮那一行 */
  safeArea: SafeArea;
  /** 想把东西放在胶囊按钮左边同一行的，按它的位置让开。胶囊没压在游戏上时没有 */
  menuButton?: MenuButton;
};

/** hello 的回复 */
export type LaunchPayload = LayoutPayload & {
  roomCode?: string;
  session: SessionPayload;
  /** SDK 接口的地址前缀，线上是 https://api.uniiapp.com；模拟宿主给它自己的 */
  apiBase: string;
  /** 宿主界面语言（BCP 47，如 zh-CN、en） */
  lang: string;
  muted: boolean;
};

/**
 * 游戏能放进三点菜单「更多」页的几项。只收这几个 id，名字和图标由宿主出（跟着界面语言走），游戏不能往宿主的界面里塞文字：
 * - raytracing：所有材质都开光追；关着时怎么样由游戏定
 * - stats：屏幕角上的性能信息
 * - benchmark：在这台机器上量一遍性能
 */
export const GAME_MENU_IDS = ['raytracing', 'stats', 'benchmark'] as const;
/** on 是开关现在开没开；没有 on 的不是开关，点一下做一件事 */
export type GameMenuItem = { id: (typeof GAME_MENU_IDS)[number]; on?: boolean };

export type ReplyPayload = { to: string; ok: true; data?: unknown } | { to: string; ok: false; error: string };

/** 游戏 → 宿主 */
export type GameToHost = {
  /** 请求开局参数；回复 data: LaunchPayload */
  hello: { sdk: string };
  /** 加载进度 0～1 */
  loading: { progress: number };
  /** 加载完，宿主撤掉封面 */
  ready: Record<string, never>;
  /** 一局结束（局还开着），宿主记结果 */
  gameover: { score: number | null };
  /** 会话快过期 / 服务端说 sessionEnded：请宿主续；回复 data: SessionPayload，失败回 ok: false（宿主随后会关掉游戏页） */
  refresh: Record<string, never>;
  /** 请宿主弹原生登录；回复 data: SessionPayload（登录成功，同一局换成账号身份）| null（玩家取消） */
  login: Record<string, never>;
  /** 打开宿主的原生排行榜面板 */
  'leaderboard.show': { board: string };
  /** 刚解锁了成就（服务端已记下），宿主弹原生提示 */
  achievement: { id: string };
  /** 宿主分享面板；image 是 data: URL（png / jpeg / webp）；回复 data: { shared: boolean } */
  share: { roomCode?: string; text: string | null; image: string | null };
  /** 三点菜单里要有哪几项（整份换掉，空的就是都不要）；开新的一局时宿主清空 */
  menu: { items: GameMenuItem[] };
  /** 回复宿主发来的请求（现在只有 back：data: { handled: boolean }） */
  reply: ReplyPayload;
};

/** 宿主 → 游戏 */
export type HostToGame = {
  pause: Record<string, never>;
  resume: Record<string, never>;
  /** 安卓返回键 / 宿主返回：游戏 1 秒内回 { handled: true } 就不关游戏页 */
  back: Record<string, never>;
  mute: { muted: boolean };
  /** 开局以后安全区或胶囊的位置变了（转屏）。老 SDK 不认识，会丢掉 */
  layout: LayoutPayload;
  /** 玩家点了游戏放进三点菜单的一项；开关的带上新的 on，宿主那边已经拨过去了 */
  menu: GameMenuItem;
  reply: ReplyPayload;
};

export type BridgeMessage<M, K extends keyof M = keyof M> = { v: typeof BRIDGE_VERSION; id: string; type: K; payload: M[K] };

export const GAME_TO_HOST_TYPES: ReadonlyArray<keyof GameToHost> = [
  'hello',
  'loading',
  'ready',
  'gameover',
  'refresh',
  'login',
  'leaderboard.show',
  'achievement',
  'share',
  'menu',
  'reply',
];
export const HOST_TO_GAME_TYPES: ReadonlyArray<keyof HostToGame> = ['pause', 'resume', 'back', 'mute', 'layout', 'menu', 'reply'];

/** 一条消息最大多少（JSON 长度）：分享图 2 MB 的 base64 再留点余量 */
export const MAX_MESSAGE_CHARS = 3 * 1024 * 1024;

/** 安卓消息是 JSON 字符串，网页版是对象；不像桥消息的返回 null。宿主拿到后还要过 validGamePayload，并按类型限频（GAME_PUBLISHING 5.4） */
export function parseBridgeMessage<M>(raw: unknown, types: ReadonlyArray<keyof M>): BridgeMessage<M> | null {
  let data = raw;
  if (typeof data === 'string') {
    if (data.length > MAX_MESSAGE_CHARS) return null;
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (data == null || typeof data !== 'object') return null;
  const m = data as { v?: unknown; id?: unknown; type?: unknown; payload?: unknown };
  if (m.v !== BRIDGE_VERSION || typeof m.id !== 'string' || m.id.length > 64 || typeof m.type !== 'string') return null;
  if (!(types as ReadonlyArray<string>).includes(m.type)) return null;
  return { v: BRIDGE_VERSION, id: m.id, type: m.type as keyof M, payload: (m.payload ?? {}) as M[keyof M] };
}

const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isMenuItem = (v: unknown): v is GameMenuItem => {
  const i = v as Partial<GameMenuItem> | null;
  return i != null && typeof i === 'object' && GAME_MENU_IDS.includes(i.id!) && (i.on === undefined || typeof i.on === 'boolean');
};
const isEmpty = (v: unknown) => v != null && typeof v === 'object' && Object.keys(v).length === 0;

/**
 * 宿主逐条校验游戏发来的 payload（游戏可以绕过 SDK 直接 postMessage，宿主不能只靠 SDK 那边的检查）。
 * 对象形式（网页版）先在这里量大小；字符串形式在 parseBridgeMessage 已经量过。
 */
export function validGamePayload(msg: BridgeMessage<GameToHost>): boolean {
  const p = msg.payload as unknown as Record<string, unknown>;
  if (p == null || typeof p !== 'object' || Array.isArray(p)) return false;
  switch (msg.type) {
    case 'hello':
      return isStr(p.sdk, 20);
    case 'loading':
      return typeof p.progress === 'number' && p.progress >= 0 && p.progress <= 1;
    case 'ready':
    case 'refresh':
    case 'login':
      return isEmpty(p);
    case 'gameover':
      return p.score === null || (typeof p.score === 'number' && Number.isFinite(p.score));
    case 'leaderboard.show':
      return isStr(p.board, 40);
    case 'achievement':
      return isStr(p.id, 40);
    case 'share':
      return (
        (p.roomCode == null || (typeof p.roomCode === 'string' && /^[A-Za-z0-9_-]{12}$/.test(p.roomCode))) &&
        (p.text === null || isStr(p.text, 500)) &&
        (p.image === null || (isStr(p.image, MAX_MESSAGE_CHARS) && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p.image))) &&
        (p.text !== null || p.image !== null)
      );
    case 'menu':
      return (
        Array.isArray(p.items) &&
        p.items.length <= GAME_MENU_IDS.length &&
        p.items.every(isMenuItem) &&
        new Set(p.items.map((i) => i.id)).size === p.items.length
      );
    case 'reply':
      return isStr(p.to, 64) && typeof p.ok === 'boolean';
    default:
      return false;
  }
}
