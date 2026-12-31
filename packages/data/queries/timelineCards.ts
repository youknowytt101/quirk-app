/**
 * 首页时间线卡片的补充数据（本版新增，参考版没有对应模块；2026-12-17，models/timeline.ts）。
 *
 * feed 的 Document 只带格子要的字段（瀑布流用不上作者名 / 时间 / 计数，不为它们加重每一页），时间线布局下按一页元素 id
 * 成批补（HomeTimelineCards → 服务端 elementTiles，只回看得见的）：
 * - requestTimelineCards(ids)：列表数据一到就调（不等滑到），同一轮事件里攒起来一次发，一次最多 BATCH 个；
 *   已有且没过期的、正在取的跳过。服务端没回的（不可见了）记成 null，过期前不再问
 * - useTimelineCard(id)：undefined = 还没取到；null = 拿不到（卡片只画格子已有的部分）
 * - 换了看的人（登录 / 登出 / 换账号、游客身份建好）整份作废：收藏状态、拉黑过滤都按人算；列表按 viewer id 重新 request（useTimelineLayout）
 * - 译文（2026-12-22）按界面语言要；服务端回 PENDING 的先画原文，画在屏幕上的由 useAwaitTranslation 登记，挂着等服务端翻好（有一条好了就回），
 *   滑走的不再等。换界面语言时整份重取，取到前先画着旧的
 * - 计数缓存 STALE_MS，过期了下次 request 再取；自己收藏成功后 markTimelineCardSaved 先改本地
 */
import { useEffect, useSyncExternalStore } from 'react';

import i18n from '@quirk/i18n';

import { ElementTranslationsDocument, HomeTimelineCardsDocument } from '../api/documents';
import { gql } from '../api/graphqlClient';
import { imageFromUrl, mapElementTile, type ElementTileDto, type PublicUserDto } from '../api/mappers';
import type { AuthorMute, TimelineCard } from '../models/timeline';
import { currentViewerId, useSessionStore } from '../state/session';

const BATCH = 30;
const STALE_MS = 5 * 60 * 1000;
/** 一批没取到（网络断了一下）过这么久自动再试一次；不试的话已经画出来的列表会一直缺作者 / 标题，直到下次进页面 */
const RETRY_MS = 2000;
/** 屏幕上等译文：攒这么久一起要；一次最多几条；同时最多几个请求挂着；出错歇多久 */
const AWAIT_GATHER_MS = 120;
const AWAIT_BATCH = 20;
const AWAIT_PARALLEL = 3;
const AWAIT_BACKOFF_MS = 5000;

type CardDto = {
  id: string;
  createdAt: string;
  owner: PublicUserDto & { username: string | null; viewerMute: AuthorMute };
  post?: {
    title?: string | null;
    body?: string | null;
    article?: TimelineCard['article'];
    translation?: { status: 'READY' | 'PENDING'; text: string | null; sourceLang: string | null } | null;
    mentions?: { userId: string; username: string | null }[] | null;
  } | null;
  engagementSummary: { commentCount: number; saveCount: number };
  userContext?: { connections?: { meta?: { count?: number | null } | null } | null } | null;
  generatedCaption?: { text?: string | null } | null;
  group?: { members: ElementTileDto[] } | null;
};

type Entry = { card: TimelineCard | null; at: number };

let entries = new Map<string, Entry>();
let entriesViewer: string | null = null;
/** 换人时 +1，在飞的批次按它判断作废 */
let generation = 0;
/** 本次会话自己刚收藏的（收藏前发出的批次回来时不拿旧的 saved = false 盖掉） */
const savedLocally = new Set<string>();
const inFlight = new Set<string>();
/** 译文已经有请求替它等着的（文件末尾「屏幕上等译文」） */
const awaiting = new Set<string>();
let queued = new Set<string>();
let flushScheduled = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function mapCard(dto: CardDto, requestedAt: number): TimelineCard {
  const title = dto.post?.title?.trim() || '';
  const body = dto.post?.body?.trim() || '';
  const postText = [title, body].filter(Boolean).join('\n');
  const caption = dto.generatedCaption?.text?.trim() || '';
  return {
    id: dto.id,
    requestedAt,
    createdAt: dto.createdAt,
    author: {
      id: dto.owner.id,
      name: dto.owner.fullName || dto.owner.name || dto.owner.username || '',
      username: dto.owner.username || null,
      avatar: imageFromUrl(dto.owner.avatarUrl),
      isPro: dto.owner.isPremium === true,
      isFollowed: dto.owner.isFollowed === true,
      mute: dto.owner.viewerMute,
    },
    text: postText || caption || null,
    translation: dto.post?.translation?.text ? { text: dto.post.translation.text, sourceLang: dto.post.translation.sourceLang } : null,
    translationPending: dto.post?.translation?.status === 'PENDING',
    article: dto.post?.article ?? null,
    mentions: dto.post?.mentions ?? [],
    commentCount: dto.engagementSummary.commentCount,
    saveCount: dto.engagementSummary.saveCount,
    saved: (dto.userContext?.connections?.meta?.count ?? 0) > 0,
    groupMembers: dto.group?.members.map(mapElementTile) ?? [],
  };
}

/** 看的人换了就清空（收藏状态、拉黑过滤按人算）；在飞的批次一并作废（回来不写、不占着 inFlight，新的人照常取） */
function ensureViewer() {
  const viewer = currentViewerId();
  if (viewer === entriesViewer) return;
  entriesViewer = viewer;
  generation += 1;
  entries = new Map();
  queued = new Set();
  inFlight.clear();
  awaiting.clear();
  savedLocally.clear();
  emit();
}

const uiLanguage = () => i18n.language?.split('-')[0] ?? 'en';

// 换界面语言：译文要换一种，已有的都当过期重取；取到前先画着旧的
i18n.on('languageChanged', () => {
  const known = new Set([...entries.keys(), ...inFlight]);
  generation += 1;
  inFlight.clear();
  awaiting.clear();
  entries = new Map([...entries].map(([id, entry]) => [id, { ...entry, at: 0 }]));
  if (known.size > 0) requestTimelineCards([...known]);
});

async function fetchBatch(ids: string[], retry = true) {
  const gen = generation;
  const session = useSessionStore.getState();
  const userId = session.status === 'signedIn' ? (session.user?.id ?? null) : null;
  const requestedAt = Date.now();
  ids.forEach((id) => inFlight.add(id));
  try {
    const data = await gql<{ elementTiles: CardDto[] }>(HomeTimelineCardsDocument, { elementIds: ids, userId, lang: uiLanguage() });
    // 取的过程中换了人：这批作废
    if (gen !== generation) return;
    const at = Date.now();
    const next = new Map(entries);
    const returned = new Map(data.elementTiles.map((dto) => [dto.id, mapCard(dto, requestedAt)]));
    for (const id of ids) {
      const card = returned.get(id) ?? null;
      next.set(id, { card: card != null && !card.saved && savedLocally.has(id) ? { ...card, saved: true } : card, at });
    }
    entries = next;
    emit();
  } catch {
    // 离线 / 出错：不记，自动再试一次，还不行等下次 request；卡片先只画格子已有的部分
    if (retry)
      setTimeout(() => {
        if (gen !== generation) return;
        const missing = ids.filter((id) => !entries.has(id) && !inFlight.has(id));
        if (missing.length > 0) void fetchBatch(missing, false);
      }, RETRY_MS);
  } finally {
    if (gen === generation) ids.forEach((id) => inFlight.delete(id));
  }
}

function flush() {
  flushScheduled = false;
  const ids = [...queued];
  queued = new Set();
  for (let i = 0; i < ids.length; i += BATCH) void fetchBatch(ids.slice(i, i + BATCH));
}

/** 这些元素的卡片数据要用了（列表数据一到就调）；已有且没过期 / 正在取的跳过 */
export function requestTimelineCards(ids: readonly string[]) {
  ensureViewer();
  const now = Date.now();
  for (const id of ids) {
    const entry = entries.get(id);
    if ((entry != null && now - entry.at < STALE_MS) || inFlight.has(id)) continue;
    queued.add(id);
  }
  if (queued.size === 0 || flushScheduled) return;
  flushScheduled = true;
  setTimeout(flush, 0);
}

/** 要拿到这一条的卡片才能往下走时用：缓存里没有就现取；拿不到是 null */
export async function fetchTimelineCard(id: string): Promise<TimelineCard | null> {
  ensureViewer();
  if (!entries.has(id)) await fetchBatch([id], false);
  return entries.get(id)?.card ?? null;
}

/** 自己收藏成功后先改本地（不等计数过期）；收藏数不算作者本人（同服务端 saverCount），作者收自己的只改状态 */
export function markTimelineCardSaved(id: string) {
  savedLocally.add(id);
  const entry = entries.get(id);
  if (entry?.card == null || entry.card.saved) return;
  const own = entry.card.author.id === currentViewerId();
  entries = new Map(entries).set(id, { ...entry, card: { ...entry.card, saved: true, saveCount: entry.card.saveCount + (own ? 0 : 1) } });
  emit();
}

/** 评论面板 / 帖子页取到、发出或删掉评论后，把卡片上的数字对齐 */
export function setTimelineCardCommentCount(id: string, commentCount: number) {
  const entry = entries.get(id);
  if (entry?.card == null || entry.card.commentCount === commentCount) return;
  entries = new Map(entries).set(id, { ...entry, card: { ...entry.card, commentCount } });
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** 非 hook 版（选自动播放对象时看组里有没有视频）；undefined = 还没取到 */
export const getTimelineCard = (id: string): TimelineCard | null | undefined => entries.get(id)?.card;
/** 卡片数据有变化（到了 / 换人作废）时通知 */
export const subscribeTimelineCards = subscribe;

/** undefined = 还没取到；null = 拿不到（不可见了 / 被删了） */
export function useTimelineCard(id: string): TimelineCard | null | undefined {
  return useSyncExternalStore(subscribe, () => entries.get(id)?.card);
}

// ---- 屏幕上等译文 ----

type TranslationDto = { status: 'READY' | 'PENDING'; text: string | null; sourceLang: string | null };
/** 画在屏幕上、还在等译文的（同一条可能画了两处：时间线和帖子页） */
const onScreen = new Map<string, number>();
let awaitRequests = 0;
let awaitScheduled = false;
/** 出错后到这个时间才再要 */
let awaitPausedUntil = 0;

function scheduleAwait(delay = AWAIT_GATHER_MS) {
  if (awaitScheduled) return;
  awaitScheduled = true;
  setTimeout(() => {
    awaitScheduled = false;
    const paused = awaitPausedUntil - Date.now();
    if (paused > 0) return scheduleAwait(paused);
    const ids = [...onScreen.keys()].filter((id) => !awaiting.has(id) && entries.get(id)?.card?.translationPending);
    if (ids.length > 0 && awaitRequests < AWAIT_PARALLEL) void awaitTranslations(ids.slice(0, AWAIT_BATCH));
  }, delay);
}

async function awaitTranslations(ids: string[]) {
  const gen = generation;
  awaitRequests += 1;
  ids.forEach((id) => awaiting.add(id));
  try {
    const data = await gql<{ elementTranslations: { elementId: string; translation: TranslationDto }[] }>(ElementTranslationsDocument, {
      elementIds: ids,
      lang: uiLanguage(),
    });
    // 等的过程中换了人 / 换了语言：作废
    if (gen !== generation) return;
    const found = new Map(data.elementTranslations.map((x) => [x.elementId, x.translation]));
    const next = new Map(entries);
    for (const id of ids) {
      const entry = next.get(id);
      const translation = found.get(id);
      if (entry?.card == null || translation?.status === 'PENDING') continue;
      next.set(id, {
        ...entry,
        card: {
          ...entry.card,
          translation: translation?.text ? { text: translation.text, sourceLang: translation.sourceLang } : null,
          translationPending: false,
        },
      });
    }
    entries = next;
    emit();
  } catch {
    awaitPausedUntil = Date.now() + AWAIT_BACKOFF_MS;
  } finally {
    awaitRequests -= 1;
    ids.forEach((id) => awaiting.delete(id));
    // 还没好的接着等，滑进来的新的也在这里带上
    if (onScreen.size > 0) scheduleAwait();
  }
}

/** 这条画在屏幕上、译文还没好：替它等着，好了卡片自己更新；划走 / 好了就不等了 */
export function useAwaitTranslation(id: string, waiting: boolean) {
  useEffect(() => {
    if (!waiting) return;
    onScreen.set(id, (onScreen.get(id) ?? 0) + 1);
    scheduleAwait();
    return () => {
      const left = (onScreen.get(id) ?? 1) - 1;
      if (left > 0) onScreen.set(id, left);
      else onScreen.delete(id);
    };
  }, [id, waiting]);
}
