/**
 * 【本版新增】游廊（2026-12-19；服务端 server/src/graphql/gamesSchema.ts、modules/games/）。参考版没有对应接口。
 * 调用方：app features/games（探索页「游廊」GamesPage、详情页、游戏页、开发者后台）。
 * - useGames：游戏列表（cache-and-network，回到页面先出缓存）
 * - recordGameView：点开一个游戏时计浏览量（服务端同一个人 30 分钟内只算一次，游客也算）
 * 玩家游戏（2026-12-19，docs/GAME_PUBLISHING.md）：
 * - useGameDetail：详情页（按 id 或 slug）；startGameSession / refreshGameSession / endGameSession：游戏页开局、续令牌、关掉
 * - fetchGameLeaderboard：宿主原生排行榜面板（全球 / 关注的人）
 * - 开发者后台：useMyGames / useMyGame、createGame、updateGameListing、uploadGameVersion（传 zip / html）、importGameVersion（从链接导入）、
 *   deleteGameVersion、submitGameVersion
 * - 命令行提交（quirk login）：useCommandLines、useCommandLineRequest、approveCommandLine、disconnectCommandLine
 */
import { useCallback, useMemo } from 'react';
import { useQuery } from 'urql';

import type { ImageSource } from '../models/content';
import {
  ApproveCommandLineDocument,
  CommandLineRequestDocument,
  CommandLinesDocument,
  CreateGameDocument,
  CreateGameVersionDocument,
  DeleteGameVersionDocument,
  DisconnectCommandLineDocument,
  EndGameSessionDocument,
  GameDetailDocument,
  GameLoadedDocument,
  GameDashboardDocument,
  ManageGameDocument,
  SetGameLikeDocument,
  GameLeaderboardDocument,
  GamesDocument,
  ImportGameVersionDocument,
  MyGameDocument,
  MyGamesDocument,
  RecordGameViewDocument,
  RefreshGameSessionDocument,
  ReportGameDocument,
  StartGameSessionDocument,
  SubmitGameVersionDocument,
  UpdateGameListingDocument,
  UserGamesDocument,
} from '../api/documents';
import { gql } from '../api/graphqlClient';
import { API_URL } from '@quirk/core/dataSource';
import { uploadGamePackage, uploadImage } from '../api/upload';

/** game 游戏 / tool 工具（2026-12-20：工具和游戏共用一套平台，探索页两个分类） */
export function formatGameScore(value: number, format?: string) {
  if (format !== 'time') return String(value);
  const ms = Math.abs(value);
  return (value < 0 ? '-' : '') + Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0');
}
export type GameCategory = 'game' | 'tool';
const categoryOf = (v: string | null | undefined): GameCategory => (v === 'tool' ? 'tool' : 'game');

type GameDto = {
  id: string;
  kind?: string | null;
  category?: string | null;
  title: string;
  url: string;
  genre: string;
  viewCount: number;
  playCount?: number;
  authorName?: string | null;
  cover: { url: string; width: number; height: number } | null;
};

export type GameSummary = {
  authorName?: string | null;
  playCount?: number;
  id: string;
  /** external 站外游戏（点了开网页）/ hosted 玩家游戏（点了进详情页） */
  kind: 'external' | 'hosted';
  category: GameCategory;
  /** 玩家游戏的 slug（网页版地址 /games/<slug>），站外游戏为空 */
  slug: string | null;
  title: string;
  /** 游戏网页地址（玩家游戏是网页版的游戏页） */
  url: string;
  /** 类型键（文案 games.genres.<键>） */
  genre: string;
  /** 浏览量 */
  viewCount: number;
  cover: { source: ImageSource; width: number; height: number } | null;
};

const slugOf = (url: string) => /\/games\/([a-z0-9-]{3,30})(?:[/?#]|$)/.exec(url)?.[1] ?? null;

const summary = (dto: GameDto): GameSummary => ({
  id: dto.id,
  kind: dto.kind === 'hosted' ? 'hosted' : 'external',
  category: categoryOf(dto.category),
  slug: dto.kind === 'hosted' ? slugOf(dto.url) : null,
  title: dto.title,
  url: dto.url,
  genre: dto.genre,
  authorName: dto.authorName,
  playCount: dto.playCount,
  viewCount: dto.viewCount ?? 0,
  cover: dto.cover?.url ? { source: { uri: dto.cover.url }, width: dto.cover.width, height: dto.cover.height } : null,
});

export function recordGameLoaded(playId: string) {
  void gql(GameLoadedDocument, { playId }).catch(() => {});
}
export function setGameLike(gameId: string, liked: boolean) {
  return gql(SetGameLikeDocument, { gameId, liked });
}
export type Dashboard = {
  plays: number;
  players: number;
  avgMs: number;
  loadMs: number | null;
  retention: number | null;
  likes: number;
  testers: string[];
  /** format：榜单显示格式（score / time），用 formatGameScore 显示 */
  scores: { username: string | null; board: string; format: string; playId: string | null; value: number }[];
};
export function useGameDashboard(gameId: string) {
  const [r, refresh] = useQuery<{ gameDashboard: Dashboard }>({ query: GameDashboardDocument, variables: { gameId }, requestPolicy: 'cache-and-network' });
  return { data: r.data?.gameDashboard, error: r.error, refresh: () => refresh({ requestPolicy: 'network-only' }) };
}
export function manageGame(gameId: string, op: 'ADD' | 'REMOVE' | 'DELETE' | 'CLEAR', target: string, playId?: string | null) {
  return gql(ManageGameDocument, { gameId, op, target, playId });
}
export function useGames(category: GameCategory = 'game') {
  const [result, reexecute] = useQuery<{ games: GameDto[] }>({ query: GamesDocument, variables: { category }, requestPolicy: 'cache-and-network' });
  const games = useMemo(() => (result.data?.games ?? []).map(summary), [result.data]);
  const refetch = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);
  return {
    games,
    loading: result.fetching && result.data == null,
    refreshing: result.fetching && result.data != null,
    error: result.error != null && result.data == null,
    refetch,
  };
}

/** 作者主页「游戏」栏：这个人上架的游戏和工具 */
export function useUserGames(userId: string | null) {
  const [result, reexecute] = useQuery<{ userGames: GameDto[] }>({
    query: UserGamesDocument,
    variables: { userId },
    pause: userId == null,
    requestPolicy: 'cache-and-network',
  });
  const games = useMemo(() => (result.data?.userGames ?? []).map(summary), [result.data]);
  const refetch = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);
  return { games, loading: userId != null && result.fetching && result.data == null, refetch };
}

export const GAME_REPORT_REASONS = ['phishing', 'nudity', 'offensive', 'violence', 'broken', 'other'] as const;
export type GameReportReason = (typeof GAME_REPORT_REASONS)[number];

/** 举报玩家游戏 / 工具（要登录；other 要写说明） */
export async function reportGame(gameId: string, reason: GameReportReason, comment?: string): Promise<void> {
  await gql(ReportGameDocument, { input: { gameId, reason, comment: comment ?? null } });
}

/** 点开了一个游戏：浏览量 +1；回来的 viewCount 写进缓存里的 Game 实体，卡片跟着变。失败不提示（只是计数） */
export function recordGameView(gameId: string): void {
  gql(RecordGameViewDocument, { gameId }).catch(() => {});
}

// ---- 玩家游戏：详情、开局 ----

export type LocalizedText = { lang: string; text: string };

export type GameDetail = {
  liked: boolean;
  likes: number;
  releaseNotes: string | null;
  id: string;
  category: GameCategory;
  slug: string;
  title: string;
  genre: string;
  playCount: number;
  cover: { source: ImageSource; width: number; height: number } | null;
  author: { id: string; username: string | null; name: string | null; avatarUrl: string | null } | null;
  description: LocalizedText[];
  screenshots: { url: string; width: number; height: number }[];
  orientation: 'portrait' | 'landscape';
  leaderboards: { id: string; order: string; format: string }[];
};

type GameDetailDto = {
  liked: boolean;
  likes: number;
  releaseNotes: string | null;
  slug: string;
  orientation: string;
  game: GameDto;
  author: { id: string; username: string | null; fullName: string | null; avatarUrl: string | null } | null;
  description: LocalizedText[];
  screenshots: { url: string; width: number; height: number }[];
  leaderboards: { id: string; order: string; format: string }[];
};

/** 按界面语言挑简介：完全一致 → 同语种 → 英文 → 第一条 */
export function pickLocalized(list: LocalizedText[], lang: string): string | null {
  const l = lang.toLowerCase();
  const base = l.split('-')[0];
  const hit =
    list.find((d) => d.lang.toLowerCase() === l) ??
    list.find((d) => d.lang.toLowerCase().split('-')[0] === base) ??
    list.find((d) => d.lang.toLowerCase().startsWith('en')) ??
    list[0];
  return hit?.text ?? null;
}

export function useGameDetail(ref: { id?: string | null; slug?: string | null }) {
  const pause = !ref.id && !ref.slug;
  const [result, reexecute] = useQuery<{ gameDetail: GameDetailDto | null }>({
    query: GameDetailDocument,
    variables: { id: ref.id ?? null, slug: ref.id ? null : (ref.slug ?? null) },
    pause,
    requestPolicy: 'cache-and-network',
  });
  const dto = result.data?.gameDetail ?? null;
  const detail = useMemo<GameDetail | null>(
    () =>
      dto
        ? {
            id: dto.game.id,
            likes: dto.likes,
            liked: dto.liked,
            releaseNotes: dto.releaseNotes,
            category: categoryOf(dto.game.category),
            slug: dto.slug,
            title: dto.game.title,
            genre: dto.game.genre,
            playCount: dto.game.playCount ?? 0,
            cover: summary(dto.game).cover,
            author: dto.author ? { id: dto.author.id, username: dto.author.username, name: dto.author.fullName, avatarUrl: dto.author.avatarUrl } : null,
            description: dto.description,
            screenshots: dto.screenshots,
            orientation: dto.orientation === 'landscape' ? 'landscape' : 'portrait',
            leaderboards: dto.leaderboards,
          }
        : null,
    [dto],
  );
  const refetch = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);
  return {
    detail,
    loading: !pause && result.fetching && result.data == null,
    /** 取回来了但没有（不在架、拉黑了作者、slug 不存在） */
    missing: !result.fetching && result.data != null && dto == null,
    error: result.error != null && result.data == null,
    refetch,
  };
}

export type GamePlayer = { playerId: string; nickname: string | null; avatarUrl: string | null; guest: boolean; guestTag: string | null };

export type GameManifest = { leaderboards: { id: string; format?: string }[]; achievements: { id: string; title: Record<string, string> }[] };

export type GameSession = {
  playId: string;
  sessionToken: string;
  launchUrl: string;
  expiresAt: string;
  env: 'live' | 'preview';
  orientation: 'portrait' | 'landscape';
  /** 规范化后的 game.json（排行榜、成就） */
  manifest: GameManifest;
  player: GamePlayer;
};

type GameSessionDto = Omit<GameSession, 'manifest' | 'env' | 'orientation'> & { env: string; orientation: string; manifestJson: string };

function sessionOf(dto: GameSessionDto): GameSession {
  let manifest: GameManifest = { leaderboards: [], achievements: [] };
  try {
    const m = JSON.parse(dto.manifestJson) as Partial<GameManifest>;
    manifest = { leaderboards: m.leaderboards ?? [], achievements: m.achievements ?? [] };
  } catch {
    // 解析不了就当没有排行榜 / 成就
  }
  return {
    playId: dto.playId,
    sessionToken: dto.sessionToken,
    launchUrl: dto.launchUrl,
    expiresAt: dto.expiresAt,
    env: dto.env === 'preview' ? 'preview' : 'live',
    orientation: dto.orientation === 'landscape' ? 'landscape' : 'portrait',
    manifest,
    player: dto.player,
  };
}

/** 开一局：正式（在架的游戏，游客也能开）或预览（开发者本人 / 测试玩家，versionId 不给 = 最新可预览版本） */
export async function startGameSession(input: { gameId: string; preview?: boolean; versionId?: string | null }): Promise<GameSession> {
  const r = await gql<{ startGameSession: GameSessionDto }>(StartGameSessionDocument, {
    input: { gameId: input.gameId, preview: input.preview ?? null, versionId: input.versionId ?? null },
  });
  return sessionOf(r.startGameSession);
}

/** 续令牌（快过期，或游客中途登录后换成账号身份） */
export async function refreshGameSession(playId: string): Promise<GameSession> {
  return sessionOf((await gql<{ refreshGameSession: GameSessionDto }>(RefreshGameSessionDocument, { playId })).refreshGameSession);
}

/** 关掉游戏页：这一局结束、记时长。失败不提示 */
export function endGameSession(playId: string): void {
  gql(EndGameSessionDocument, { playId }).catch(() => {});
}

/**
 * 网页关标签页 / 刷新时补报结束（pagehide 里调）：GraphQL 请求在卸载时发不完，改用 keepalive 的简单请求（text/plain，不触发预检），
 * 凭这一局的游戏会话令牌结束这一局（服务端 /games-sdk/v1/exit）
 */
export function beaconGameExit(sessionToken: string): void {
  let origin: string;
  try {
    origin = new URL(API_URL).origin;
  } catch {
    return;
  }
  void fetch(`${origin}/games-sdk/v1/exit`, { method: 'POST', keepalive: true, credentials: 'omit', body: sessionToken }).catch(() => {});
}

export type GameLeaderboardEntry = GamePlayer & { rank: number; userId: string | null; value: number; me: boolean };
export type GameLeaderboard = { order: string; entries: GameLeaderboardEntry[]; me: { rank: number; value: number } | null };

/** 原生排行榜面板：全球 / 关注的人；条目带用户 id（点了进主页） */
export async function fetchGameLeaderboard(input: { gameId: string; board: string; following?: boolean; preview?: boolean }): Promise<GameLeaderboard | null> {
  const r = await gql<{ gameLeaderboard: GameLeaderboard | null }>(GameLeaderboardDocument, {
    input: { gameId: input.gameId, board: input.board, scope: input.following ? 'FOLLOWING' : 'GLOBAL', preview: input.preview ?? null, limit: 50 },
  });
  return r.gameLeaderboard;
}

// ---- 开发者后台 ----

export type GameCheckIssue = { level: 'error' | 'warning' | 'info'; rule: string; message: string; file: string | null; line: number | null };

export type DevGameVersion = {
  id: string;
  seq: number;
  /** checking / check_failed / ready / in_review / approved / rejected / removed */
  status: string;
  hash: string | null;
  sizeBytes: number;
  live: boolean;
  createdAt: string;
  submittedAt: string | null;
  approvedAt: string | null;
  checkReport: {
    ok: boolean;
    fileCount: number;
    totalBytes: number;
    firstLoadBytes: number;
    usesSdk: boolean;
    strippedPrefix: string | null;
    issues: GameCheckIssue[];
  } | null;
  review: {
    stage: string;
    verdict: { verdict: string; reasons: { rule: string; detail: string }[] } | null;
  } | null;
};

export type DevGameImage = { key: string; url: string; width: number; height: number };
export type DevGameListing = { title: string; genre: string; description: LocalizedText[]; icon: DevGameImage | null; cover: DevGameImage | null };

export type DevGame = {
  id: string;
  category: GameCategory;
  slug: string;
  /** draft / in_review / live / suspended / removed */
  status: string;
  statusReason: string | null;
  siteUrl: string;
  playCount: number;
  createdAt: string;
  listing: DevGameListing;
  pendingListing: DevGameListing | null;
  pendingListingInReview: boolean;
  listingReview: { verdict: string; reasons: { rule: string; detail: string }[] } | null;
  liveVersion: { id: string } | null;
  versions: DevGameVersion[];
};

export type GameStorage = { usedBytes: number; limitBytes: number; games: number; gamesLimit: number };

export function useMyGames(enabled = true) {
  const [result, reexecute] = useQuery<{ myGames: DevGame[]; myGameStorage: GameStorage }>({
    query: MyGamesDocument,
    pause: !enabled,
    requestPolicy: 'cache-and-network',
  });
  const refetch = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);
  return {
    games: result.data?.myGames ?? [],
    storage: result.data?.myGameStorage ?? null,
    /** 这一次从网络回来了（cache-and-network 先出的缓存不算），判「找不到」用它 */
    fresh: enabled && !result.fetching && !result.stale && result.data != null,
    loading: enabled && result.fetching && result.data == null,
    error: result.error != null && result.data == null,
    refetch,
  };
}

export function useMyGame(id: string | null) {
  const [result, reexecute] = useQuery<{ myGame: DevGame | null }>({
    query: MyGameDocument,
    variables: { id },
    pause: id == null,
    requestPolicy: 'cache-and-network',
  });
  const refetch = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);
  return {
    game: result.data?.myGame ?? null,
    loading: id != null && result.fetching && result.data == null,
    missing: !result.fetching && result.data != null && result.data.myGame == null,
    error: result.error != null && result.data == null,
    refetch,
  };
}

export async function createGame(input: { slug: string; title: string; genre: string; category: GameCategory }): Promise<DevGame> {
  return (await gql<{ createGame: DevGame }>(CreateGameDocument, { input })).createGame;
}

export async function updateGameListing(input: {
  gameId: string;
  title: string;
  genre: string;
  description: LocalizedText[];
  /** 不给 = 不改。方图，边长至少 512，不对时 detail 是 GAME_ICON_SHAPE */
  icon?: { uploadId: string };
  /** 不给 = 不改；{ uploadId } = 换一张新传的（purpose COVER）；{ key: null, uploadId: null } = 去掉 */
  cover?: { key?: string | null; uploadId?: string | null } | null;
}): Promise<DevGame> {
  return (await gql<{ updateGameListing: DevGame }>(UpdateGameListingDocument, { input })).updateGameListing;
}

/** 传图标或封面（网页版选的文件 → object URL），返回 uploadId，交给 updateGameListing */
export function uploadGameImage(uri: string): Promise<string> {
  return uploadImage(uri, 'COVER');
}

/** 传一个包（zip 或单个 index.html）建新版本；几秒后快速检查出结果（刷新 useMyGame 看）。uri：网页版是 object URL，App 是选文件拿到的 file:// */
export async function uploadGameVersion(gameId: string, uri: string, fileName: string): Promise<DevGameVersion> {
  const uploadId = await uploadGamePackage(uri, fileName);
  return (await gql<{ createGameVersion: DevGameVersion }>(CreateGameVersionDocument, { input: { gameId, uploadId } })).createGameVersion;
}

/** 从链接导入（直接的 zip / html 链接或 GitHub）；出错 detail 是 GAME_URL_* */
export async function importGameVersion(gameId: string, url: string): Promise<DevGameVersion> {
  return (await gql<{ importGameVersion: DevGameVersion }>(ImportGameVersionDocument, { input: { gameId, url } })).importGameVersion;
}

export async function deleteGameVersion(versionId: string): Promise<void> {
  await gql(DeleteGameVersionDocument, { versionId });
}

export async function submitGameVersion(versionId: string, notes?: string): Promise<DevGameVersion> {
  return (await gql<{ submitGameVersion: DevGameVersion }>(SubmitGameVersionDocument, { versionId, notes })).submitGameVersion;
}

export type CommandLine = { id: string; device: string; createdAt: string; lastUsedAt: string | null };

/** 连着我账号的命令行 */
export function useCommandLines(enabled: boolean) {
  const [result, reexecute] = useQuery<{ commandLines: CommandLine[] }>({ query: CommandLinesDocument, pause: !enabled, requestPolicy: 'cache-and-network' });
  const refetch = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);
  return { lines: result.data?.commandLines ?? [], refetch };
}

/** quirk login 打开的网页：这个码是哪台电脑来要的。码过期、用过了是 expired */
export function useCommandLineRequest(code: string | null) {
  const [result] = useQuery<{ commandLineRequest: { code: string; device: string } }>({
    query: CommandLineRequestDocument,
    variables: { code },
    pause: code == null,
    requestPolicy: 'network-only',
  });
  return {
    request: result.data?.commandLineRequest ?? null,
    loading: code != null && result.fetching && result.data == null,
    expired: code == null || (!result.fetching && result.error != null),
  };
}

/** 允许这个码对应的命令行用我的账号提交游戏 */
export async function approveCommandLine(code: string): Promise<void> {
  await gql(ApproveCommandLineDocument, { code });
}

export async function disconnectCommandLine(id: string): Promise<void> {
  await gql(DisconnectCommandLineDocument, { id });
}
