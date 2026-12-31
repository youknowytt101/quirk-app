/**
 * 无限画布页（m2717 InfiniteCanvasScreen）。路由 InfiniteCanvas（Home / Explore / Shop / Profile 栈都有，
 * 选项 animation 'fade'、freezeOnBlur）。Home 点 Logo、All Elements 的画布入口、元素页 / 合集页 / 主页菜单「查看画布」会进来。
 *
 * 入口（原 route.params.source，缺省 'for-you'；m2764 loadEntryCanvasDataset 按来源分发到 m2763）：
 * - for-you（m2757 useInfiniteCanvasEntryDataset 的 for-you 分支）：
 *   - 元素来自 useForYouFeed({ pageSize: CANVAS_PAGE_SIZE, enabled: 页面聚焦 && 来源是 for-you, minimumInitialDataItems: CANVAS_PAGE_SIZE,
 *     requestPolicy: 'cache-and-network' })，再过 toCanvasElements（m2159：去掉没有媒体的链接元素）
 *   - 留着的元素（retained）+ 进程内缓存（canvasCache，m2762）：实时的比留着的多、且没冻结才换成实时的；冻结 = 有种子 / 相似画布 / 相似请求中
 *   - 加载更多 = loadMoreForYouCanvas：hasNextPage && !isFetchingMore && !loading && canFetchMore；
 *     上次请求时元素数一样且不到 900ms 就不再发（m2757 slot8 = 900）
 * - element（m2109 元素菜单 t14 → m2158 createCanvasEntryHandoff + pushInfiniteCanvasOntoActiveStack，
 *   m2763 loadElementCanvasDataset）：参数 { source: 'element', elementId, handoffId, requestAt }。
 *   种子取交接里的元素（没有就按 id 拉详情），不是画布元素（没媒体的链接）就空着；
 *   similarElementsV2({ elementIds: [id], pageSize: 120 }, network-only)，失败当空；种子放第 0 个、后接相似（去种子），截 120；
 *   focusElementIndex 0 / focusSourceIndex 0：种子在第 0 格（中间列顶端），镜头一开始就对准它。没有下一页。
 *   镜头缓存键 `<userId>:element:<elementId>`。
 * - cluster（m3084 合集菜单 t22：先关菜单，再 push { source: 'cluster', clusterId, clusterName }，不带交接；m2763 loadClusterCanvasDataset）：
 *   画布里是这个合集的元素——交接里有元素就用，否则 clusterConnections（pageSize 120，network-only），到边按游标翻页（loadClusterCanvasPage）
 * - user（m2763 loadUserCanvasDataset；参考版只有深链 canvas?u= 用）：这个人的公开元素 userPublicElements（pageSize 120），可翻页
 * - elements（m2639 全部元素页 / m3343 认证主页：createCanvasEntryHandoff({ elements: 页面已加载的元素 }) →
 *   push { source: 'elements', handoffId, datasetKey, title }；m2763 buildElementsCanvasDataset）：只有交接来的那批（截 120），不翻页
 * - 在这些入口画布里点格子，照样换成以它为种子的相似画布（m2767，和来源无关）
 * - 加载中：只在没有任何元素时（原 isInitialLoading = loading && 元素为空）——loaderOverlay 里一个 large RefreshLoader（m2462）
 * - 页头浮在画布上：ScreenHeader 透明底、pointerEvents box-none，左返回
 * - 分享钮：参考版 source 为 element / cluster 且有 shareUrl（参考版站点/canvas?e=<id> / ?c=<id>）时显示 → useShare.shareLink。
 *   【本版，用户要求 2026-11-23】右上角一直显示；点了先截当前画布（Skia makeImageFromView，web 按 DOM 画，见 share/viewSnapshot；只截画布不含页头 / 种子条），
 *   再弹 ShareCanvasSheet（和分享合集同款面板，卡片 = 截图套合集第一种模板 branded_fullscreen）。
 *   归属行：名称 = 数据集 sourceTitle（合集名 / 入口标题）→ 入口带的合集名；都没有（首页 For You 等）时只显示用户药丸，
 *   不显示名称和 by（用户 2026-11-23 要求）；用户 = 当前登录的人（分享者）。链接：有种子（相似画布）→ ?e=<种子>，否则按入口
 *   element ?e= / cluster ?c= / user ?u=（m2226 深链认这三个参数）/ 其余只给 /canvas
 * - 点格子（6f-2b）：先聚焦成种子并换相似画布，再点放大，放大后再点才进 ElementsViewer（InfiniteCanvas 文件头）
 * - 种子历史（m2717 t9 onFocusElement）：头插 {createdAt, datasetKey, element, elementId, sourceIndex}、按 elementId 去重、
 *   截断到 5；Medium 触感；focusCanvasElement → m2767 useSimilarCanvasDataset：
 *   similarElementsV2(elementId, pageSize 120, network-only)，buildSimilarCanvasDataset（见 canvasDatasets），insertIndex = sourceIndex
 * - 相似画布翻页（m2767 t5）：有 seedElementId、nextPageCursor，不在请求相似 / 翻页中，且这个游标没请求过 → 拉下一页，
 *   回来时数据集还是同一个种子、同一个游标才合并（mergeCanvasPageElements 按 id 去重追加，resolveNextCanvasPageCursor）
 * - 种子条（m2718 SeedHistoryBar）点卡（t10）：不是当前种子 → Medium 触感 + focusCanvasSeed（m2767 t7）：
 *   种子历史不重排；有缓存的相似页（每颗种子第一页，LRU 5 条）就直接换画布、种子放第 0 格，没有就请求；
 *   镜头经 externalFocusRequest 对准第 0 份重复里的第 0 格（m2723 t9 → focusWorldPoint）
 * - 长按格子 → 存入合集面板（m2717 t11 → m2643 useElementMoveLongPress，6f）
 * - 取数失败：静默落空数据集，不出错误态（m2757 loadEntryDataset 的 catch，KI-15）
 * - 动态栏收起（设计参考里这一页没有动态栏）
 */
import { useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CANVAS_URL_BASE } from '@quirk/core/links';
import { elementViewerRouteName, elementViewerRouteParams, openElementViewer } from '../../navigation/openElementViewer';
import { USER_INTERACTION_SOURCE_CANVAS } from '../../state/elementViewerStore';
import { useTranslation } from 'react-i18next';
import { View, type ViewInstance } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { HeaderIconButton } from '../../components/HeaderIconButton';
import { RefreshLoader } from '../../components/RefreshLoader';
import { ScreenHeader } from '../../components/ScreenHeader';
import { ShareIcon } from '../../components/icons/SvgIcons';
import { useToastStore } from '../../state/toastStore';
import type { SkImage } from '@shopify/react-native-skia';
import { ShareCanvasSheet } from './ShareCanvasSheet';
import { snapshotView } from '../share/viewSnapshot';
import { repositories } from '@quirk/data';
import type { FeedElement } from '@quirk/data';
import { useForYouFeed } from '../home/useForYouFeed';
import { useHapticsEnabled } from '../../state/preferences';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { InfiniteCanvas } from './InfiniteCanvas';
import { CANVAS_PAGE_SIZE } from './canvasLayout';
import {
  EMPTY_CANVAS_ELEMENTS,
  canUseForYouElements,
  getActiveForYouElements,
  getCachedCanvasCamera,
  getCachedCanvasElements,
  getCanvasCameraCacheKey,
  resetCachedCanvas,
  setCachedCanvasCamera,
  setCachedCanvasElements,
  type CanvasEntry,
} from './canvasCache';
import {
  buildClusterCanvasDataset,
  buildElementCanvasDataset,
  buildElementsCanvasDataset,
  buildSimilarCanvasDataset,
  buildUserCanvasDataset,
  clearCanvasEntryHandoff,
  feedElementFromDetails,
  getSeedFromHandoff,
  mergeCanvasPageElements,
  peekCanvasEntryHandoff,
  resolveNextCanvasPageCursor,
  toCanvasElements,
  type CanvasDataset,
} from './canvasDatasets';
import { useSessionStore, useViewerId } from '@quirk/data/state/session';
import { SEED_HISTORY_LIMIT, SeedHistoryBar, type SeedHistoryItem } from './SeedHistoryBar';
import type { InfiniteCanvasParams } from '../../navigation/types';

/** m2767 slot3：种子相似页缓存最多 5 条 */
const SIMILAR_PAGE_CACHE_LIMIT = 5;
/** m2757 slot8：For You 加载更多的节流（元素数没变时） */
const FOR_YOU_LOAD_MORE_THROTTLE_MS = 900;

/** m2158 buildElementCanvasUrl / buildClusterCanvasUrl；user 按 m2226 深链参数 u 拼；for-you / elements 没有参数 */
function buildCanvasShareUrl(entry: CanvasEntry, seedElementId: string | null) {
  const query = (key: string, value: string) => `${CANVAS_URL_BASE}?${key}=${encodeURIComponent(value)}`;
  if (seedElementId != null) return query('e', seedElementId);
  switch (entry.source) {
    case 'element':
      return query('e', entry.elementId);
    case 'cluster':
      return query('c', entry.clusterId);
    case 'user':
      return query('u', entry.userId);
    default:
      return CANVAS_URL_BASE;
  }
}

/** 没有交接数据时按 id 拉元素详情当种子（m2763 resolveElementById → mapElementTileToMasonryElement） */
async function resolveSeedElement(elementId: string): Promise<FeedElement | null> {
  return feedElementFromDetails(await repositories.element.getElement(elementId));
}

export function InfiniteCanvasScreen() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const navigation = useNavigation<{ goBack: () => void; navigate: (route: string, params?: object) => void }>();
  const route = useRoute<{ key: string; name: string; params?: InfiniteCanvasParams }>();
  useHideDynamicBar();

  const params = route.params;
  const handoffId = params?.handoffId ?? null;
  const requestAt = params?.requestAt ?? null;
  const paramSource = params?.source;
  const paramElementId = params?.elementId ?? null;
  const paramClusterId = params?.clusterId ?? null;
  const paramUserId = params?.userId ?? null;
  const paramDatasetKey = params?.datasetKey ?? null;
  const clusterName = params?.clusterName ?? null;
  const entryTitle = params?.title ?? null;
  // m2764：缺 id 的来源当 for-you
  const entry = useMemo<CanvasEntry>(() => {
    if (paramSource === 'element' && paramElementId != null) return { source: 'element', elementId: paramElementId };
    if (paramSource === 'cluster' && paramClusterId != null) return { source: 'cluster', clusterId: paramClusterId };
    if (paramSource === 'user' && paramUserId != null) return { source: 'user', userId: paramUserId };
    if (paramSource === 'elements') return { source: 'elements', datasetKey: paramDatasetKey, handoffId };
    return { source: 'for-you' };
  }, [handoffId, paramClusterId, paramDatasetKey, paramElementId, paramSource, paramUserId]);
  const source = entry.source;

  // 分享卡片上的作者是登录用户自己；画布数据按读者 id（游客按游客 id，2026-12-13 游客浏览：For You 画布和首页推荐同一个队列）
  const sessionUser = useSessionStore((s) => s.user);
  const userId = useViewerId();
  const isFocused = useIsFocused();
  /** 相似画布（m2767 similarCanvasDataset）；null = 显示入口数据集 */
  const [similarDataset, setSimilarDataset] = useState<CanvasDataset | null>(null);
  const [seedHistory, setSeedHistory] = useState<SeedHistoryItem[]>([]);
  const [isRefiningSimilar, setIsRefiningSimilar] = useState(false);
  const [isLoadingMoreSimilar, setIsLoadingMoreSimilar] = useState(false);
  const similarRequestId = useRef(0);
  const similarMoreRequestId = useRef(0);
  const requestedSimilarCursor = useRef<string | null>(null);
  const hapticsEnabled = useHapticsEnabled();
  const moveLongPress = useElementMoveLongPress({ notInterested: true });
  // m2767 currentSeedElementId：点格子 / 点种子条时设成那颗种子（不是种子历史的第一条）
  const [currentSeedElementId, setCurrentSeedElementId] = useState<string | null>(null);
  const [externalFocusRequest, setExternalFocusRequest] = useState<{ elementId: string; requestId: number; sourceIndex: number } | null>(null);
  /** m2767 slot4：每颗种子的相似第一页（LRU，最多 5 条） */
  const similarPageCache = useRef(new Map<string, { items: FeedElement[]; nextCursor: string | null }>());
  // m2717：freezeForYouElements = 有种子 || 有相似画布 || 相似请求中
  const freezeForYouElements = currentSeedElementId != null || similarDataset != null || isRefiningSimilar;

  // ---- For You 入口（m2757） ----
  const forYou = useForYouFeed({
    pageSize: CANVAS_PAGE_SIZE,
    enabled: isFocused && source === 'for-you',
    minimumInitialDataItems: CANVAS_PAGE_SIZE,
    requestPolicy: 'cache-and-network',
    persist: false,
  });
  // 原 toCanvasElements(mapElementTilesToMasonryElements(elements))
  const forYouElements = toCanvasElements(forYou.elements);
  // 原 slot7：留着的元素，挂载时取进程内缓存
  const retained = useRef<{ elements: FeedElement[]; userId: string | null }>({ elements: getCachedCanvasElements(userId), userId });
  // m2757 第一个 effect（只在 for-you 来源跑）：实时的更多、且没冻结，就存成留着的 + 写进程内缓存；换号清掉
  useEffect(() => {
    if (source !== 'for-you') return;
    if (userId == null) {
      resetCachedCanvas();
      retained.current = { elements: EMPTY_CANVAS_ELEMENTS, userId: null };
      return;
    }
    if (!canUseForYouElements(userId)) {
      resetCachedCanvas(userId);
      retained.current = { elements: EMPTY_CANVAS_ELEMENTS, userId };
      return;
    }
    const kept = retained.current.userId === userId ? retained.current.elements : EMPTY_CANVAS_ELEMENTS;
    if (!freezeForYouElements && kept.length < forYouElements.length && forYouElements.length > 0) {
      setCachedCanvasElements(userId, forYouElements);
      retained.current = { elements: forYouElements, userId };
    }
  }, [forYouElements, freezeForYouElements, source, userId]);
  const activeForYouElements = getActiveForYouElements({
    cachedElements: getCachedCanvasElements(userId),
    canUseLiveForYouElements: canUseForYouElements(userId),
    forYouElements,
    freezeForYouElements,
    retainedCanvasElements: retained.current.userId === userId ? retained.current.elements : EMPTY_CANVAS_ELEMENTS,
  });

  // 原 loadMoreForYouCanvas
  const lastForYouLoadMore = useRef<{ elementCount: number; requestedAt: number } | null>(null);
  const { loadMore: loadMoreForYouFeed, hasNextPage, isFetchingMore, loading: forYouLoading, canFetchMore } = forYou;
  const forYouElementCount = forYouElements.length;
  const loadMoreForYou = useCallback(() => {
    if (!hasNextPage || isFetchingMore || forYouLoading || !canFetchMore) return;
    const now = Date.now();
    const last = lastForYouLoadMore.current;
    if (last != null && last.elementCount === forYouElementCount && now - last.requestedAt < FOR_YOU_LOAD_MORE_THROTTLE_MS) return;
    lastForYouLoadMore.current = { elementCount: forYouElementCount, requestedAt: now };
    loadMoreForYouFeed();
  }, [canFetchMore, forYouElementCount, forYouLoading, hasNextPage, isFetchingMore, loadMoreForYouFeed]);

  // ---- 其余入口（m2764 loadEntryCanvasDataset → m2763 load*CanvasDataset） ----
  const [loadedEntryDataset, setLoadedEntryDataset] = useState<CanvasDataset | null>(null);
  const [isLoadingEntryDataset, setIsLoadingEntryDataset] = useState(source !== 'for-you');
  const requestedEntryCursor = useRef<string | null>(null);
  const [isLoadingMoreEntry, setIsLoadingMoreEntry] = useState(false);
  useEffect(() => {
    if (entry.source === 'for-you') return;
    let cancelled = false;
    setIsLoadingEntryDataset(true);
    setLoadedEntryDataset(null);
    requestedEntryCursor.current = null;
    const handoff = peekCanvasEntryHandoff(handoffId);
    (async (): Promise<CanvasDataset | null> => {
      switch (entry.source) {
        case 'element': {
          const seed = getSeedFromHandoff(handoff, entry.elementId) ?? (await resolveSeedElement(entry.elementId));
          if (seed == null) return null;
          // 参考版相似请求失败当空（catch 后 similar = []），种子照样上画布
          const similar = await repositories.element
            .getRelated(entry.elementId, null, CANVAS_PAGE_SIZE)
            .then((page) => page.items)
            .catch(() => [] as FeedElement[]);
          return buildElementCanvasDataset(seed, similar, requestAt);
        }
        case 'cluster': {
          if (handoff != null && handoff.elements.length > 0) {
            return buildClusterCanvasDataset({
              clusterId: entry.clusterId,
              elements: handoff.elements,
              nextPageCursor: null,
              requestAt,
              title: handoff.cluster?.name ?? clusterName,
            });
          }
          const page = await repositories.cluster.getElements(entry.clusterId, null, CANVAS_PAGE_SIZE);
          return buildClusterCanvasDataset({
            clusterId: entry.clusterId,
            elements: page.items,
            nextPageCursor: page.nextCursor,
            requestAt,
            title: clusterName,
          });
        }
        case 'user': {
          const page = await repositories.profile.getElements(entry.userId, null, CANVAS_PAGE_SIZE);
          return buildUserCanvasDataset({ userId: entry.userId, elements: page.items, nextPageCursor: page.nextCursor, requestAt });
        }
        case 'elements':
          return buildElementsCanvasDataset({ datasetKey: entry.datasetKey, handoff, handoffId, title: entryTitle });
      }
    })()
      // m2757 loadEntryDataset 的 catch：数据集置空，不出错误态（KI-15）
      .catch(() => null)
      .then((dataset) => {
        if (cancelled) return;
        setLoadedEntryDataset(dataset);
        setIsLoadingEntryDataset(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clusterName, entry, entryTitle, handoffId, requestAt]);

  // m2757 loadMoreEntryDataset：只有 cluster / user 来源、有游标、这个游标没请求过；回来时还是同一份数据集、同一个游标才合并
  const entryDatasetKey = loadedEntryDataset?.key ?? null;
  const entryCursor = loadedEntryDataset?.source === 'cluster' || loadedEntryDataset?.source === 'user' ? (loadedEntryDataset.nextPageCursor ?? null) : null;
  const loadMoreEntry = useCallback(() => {
    if (entryCursor == null || entryDatasetKey == null || requestedEntryCursor.current === entryCursor) return;
    if (entry.source !== 'cluster' && entry.source !== 'user') return;
    requestedEntryCursor.current = entryCursor;
    setIsLoadingMoreEntry(true);
    const request =
      entry.source === 'cluster'
        ? repositories.cluster.getElements(entry.clusterId, entryCursor, CANVAS_PAGE_SIZE)
        : repositories.profile.getElements(entry.userId, entryCursor, CANVAS_PAGE_SIZE);
    request
      .then((page) => {
        setLoadedEntryDataset((prev) => {
          if (prev == null || prev.key !== entryDatasetKey || prev.nextPageCursor !== entryCursor) return prev;
          return {
            ...prev,
            elements: mergeCanvasPageElements(prev.elements, toCanvasElements(page.items)),
            nextPageCursor: resolveNextCanvasPageCursor(entryCursor, page.nextCursor),
          };
        });
      })
      .catch(() => {})
      .finally(() => {
        if (requestedEntryCursor.current === entryCursor) requestedEntryCursor.current = null;
        setIsLoadingMoreEntry(false);
      });
  }, [entry, entryCursor, entryDatasetKey]);
  useEffect(
    () => () => {
      if (handoffId != null) clearCanvasEntryHandoff(handoffId);
    },
    [handoffId],
  );

  // 原 buildForYouCanvasDataset：key 固定 'for-you:root'
  const forYouDataset = useMemo<CanvasDataset>(
    () => ({ key: 'for-you:root', source: 'for-you', elements: activeForYouElements, focusElementIndex: null, focusSourceIndex: null }),
    [activeForYouElements],
  );
  const entryDataset = source === 'for-you' ? forYouDataset : loadedEntryDataset;
  const dataset = similarDataset ?? entryDataset;
  const elements = dataset?.elements ?? EMPTY_CANVAS_ELEMENTS;
  const datasetKey = dataset?.key ?? 'empty';
  const entryLoading = source === 'for-you' ? forYou.loading : isLoadingEntryDataset;
  const isInitialLoading = similarDataset == null && entryLoading && (entryDataset?.elements.length ?? 0) === 0;

  // ---- 相似画布（m2767） ----
  /**
   * m2767 t4 请求相似页：requestId + 1、清翻页游标、当前种子 = 它、外部聚焦请求清空、请求中；
   * 回来（还是最新请求）时把这一页存进种子缓存（按 elementId，LRU 最多 5 条），换成相似画布（种子插回 insertIndex）；
   * shouldFocusAfterLoad（点种子条、没缓存）时再发外部聚焦请求，镜头对准种子所在格位。失败静默（KI-15）
   */
  const requestSimilarCanvas = useCallback(
    ({
      element,
      insertIndex,
      sourceIndex,
      shouldFocusAfterLoad,
    }: {
      element: FeedElement;
      insertIndex: number;
      sourceIndex: number;
      shouldFocusAfterLoad: boolean;
    }) => {
      const requestId = ++similarRequestId.current;
      similarMoreRequestId.current += 1;
      requestedSimilarCursor.current = null;
      setCurrentSeedElementId(element.id);
      setExternalFocusRequest(null);
      setIsRefiningSimilar(true);
      setIsLoadingMoreSimilar(false);
      repositories.element
        .getRelated(element.id, null, CANVAS_PAGE_SIZE)
        .then((page) => {
          if (requestId !== similarRequestId.current) return;
          const cache = similarPageCache.current;
          cache.delete(element.id);
          cache.set(element.id, { items: page.items, nextCursor: page.nextCursor });
          if (cache.size > SIMILAR_PAGE_CACHE_LIMIT) {
            const oldest = cache.keys().next().value;
            if (oldest != null) cache.delete(oldest);
          }
          setSimilarDataset(
            buildSimilarCanvasDataset({ seed: element, sourceIndex, insertIndex, requestId, similar: page.items, nextPageCursor: page.nextCursor }),
          );
          if (shouldFocusAfterLoad) setExternalFocusRequest({ elementId: element.id, requestId, sourceIndex });
        })
        .catch(() => {})
        .finally(() => {
          if (requestId === similarRequestId.current) setIsRefiningSimilar(false);
        });
    },
    [],
  );

  // m2767 t6 focusCanvasElement（点画布格子）：种子插在被点的格位
  const focusCanvasElement = useCallback(
    (element: FeedElement, sourceIndex: number) => requestSimilarCanvas({ element, insertIndex: sourceIndex, sourceIndex, shouldFocusAfterLoad: false }),
    [requestSimilarCanvas],
  );

  /**
   * m2767 t7 focusCanvasSeed（点种子条小图）：种子缓存里没有 → 请求（种子放第 0 格、回来后聚焦）；
   * 有 → 直接用缓存页换画布（种子在第 0 格、key similar:<id>:<新 requestId>），当前种子 = 它，发外部聚焦请求（第 0 格）。
   * 种子历史不变（不重排）
   */
  const focusCanvasSeed = useCallback(
    (element: FeedElement) => {
      const cache = similarPageCache.current;
      const cached = cache.get(element.id);
      if (cached == null) {
        requestSimilarCanvas({ element, insertIndex: 0, sourceIndex: 0, shouldFocusAfterLoad: true });
        return;
      }
      const requestId = ++similarRequestId.current;
      similarMoreRequestId.current += 1;
      requestedSimilarCursor.current = null;
      cache.delete(element.id);
      cache.set(element.id, cached);
      setCurrentSeedElementId(element.id);
      setExternalFocusRequest({ elementId: element.id, requestId, sourceIndex: 0 });
      setIsRefiningSimilar(false);
      setIsLoadingMoreSimilar(false);
      setSimilarDataset(
        buildSimilarCanvasDataset({ seed: element, sourceIndex: 0, insertIndex: 0, requestId, similar: cached.items, nextPageCursor: cached.nextCursor }),
      );
    },
    [requestSimilarCanvas],
  );

  // m2767 t5 loadMoreSimilarCanvas
  const similarSeedId = similarDataset?.seedElementId ?? null;
  const similarCursor = similarDataset?.nextPageCursor ?? null;
  const loadMoreSimilar = useCallback(() => {
    if (similarSeedId == null || similarCursor == null || isRefiningSimilar || isLoadingMoreSimilar) return;
    if (requestedSimilarCursor.current === similarCursor) return;
    requestedSimilarCursor.current = similarCursor;
    const requestId = ++similarMoreRequestId.current;
    setIsLoadingMoreSimilar(true);
    repositories.element
      .getRelated(similarSeedId, similarCursor, CANVAS_PAGE_SIZE)
      .then((page) => {
        if (requestId !== similarMoreRequestId.current) return;
        setSimilarDataset((prev) => {
          if (prev == null || prev.seedElementId !== similarSeedId || prev.nextPageCursor !== similarCursor) return prev;
          const fresh = toCanvasElements(page.items).filter((e) => e.id !== similarSeedId);
          return {
            ...prev,
            elements: mergeCanvasPageElements(prev.elements, fresh),
            nextPageCursor: resolveNextCanvasPageCursor(similarCursor, page.nextCursor),
          };
        });
      })
      .catch(() => {})
      .finally(() => {
        if (requestedSimilarCursor.current === similarCursor) requestedSimilarCursor.current = null;
        if (requestId === similarMoreRequestId.current) setIsLoadingMoreSimilar(false);
      });
  }, [isLoadingMoreSimilar, isRefiningSimilar, similarCursor, similarSeedId]);

  // m2717：相似画布 > For You > 入口数据集（cluster / user 有游标才有下一页）
  const hasMore = similarDataset != null ? similarCursor != null : source === 'for-you' ? forYou.hasNextPage : entryCursor != null;
  // For You：后台刷新第一页 / 页面失焦暂停时 loadMore 拉不了，也当「加载中」，等能拉了 InfiniteCanvas 的判定会再跑一次
  const isLoadingMore =
    similarDataset != null
      ? isLoadingMoreSimilar
      : source === 'for-you'
        ? forYou.isFetchingMore || (forYou.hasNextPage && !forYou.canFetchMore)
        : isLoadingMoreEntry;
  const loadMore = similarDataset != null ? loadMoreSimilar : source === 'for-you' ? loadMoreForYou : loadMoreEntry;

  // m2762 getCachedCanvasCamera：挂载时取一次
  const cameraKey = getCanvasCameraCacheKey(userId, entry);
  const [initialCamera] = useState(() => getCachedCanvasCamera(cameraKey));

  const onFocusElement = (element: FeedElement, sourceIndex: number) => {
    setSeedHistory((prev) =>
      [{ createdAt: Date.now(), datasetKey, element, elementId: element.id, sourceIndex }, ...prev.filter((it) => it.elementId !== element.id)].slice(
        0,
        SEED_HISTORY_LIMIT,
      ),
    );
    if (hapticsEnabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    focusCanvasElement(element, sourceIndex);
  };

  // ---- 分享（本版：截图 + ShareCanvasSheet） ----
  const canvasViewRef = useRef<ViewInstance>(null);
  const [shareSnapshot, setShareSnapshot] = useState<SkImage | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const sharingRef = useRef(false);
  const shareLink = buildCanvasShareUrl(entry, dataset?.source === 'similar' ? (dataset.seedElementId ?? null) : null);
  const openShare = async () => {
    if (sharingRef.current) return;
    sharingRef.current = true;
    try {
      // web 上 Skia 不截视图，snapshotView 自己按 DOM 画（features/share/viewSnapshot.web.ts）；截不出来（null）照开面板，卡片显示占位、分享退回链接
      const snapshot = elements.length > 0 ? await snapshotView(canvasViewRef) : null;
      setShareSnapshot(snapshot);
      setShareOpen(true);
    } catch {
      useToastStore.getState().showError({ text: t('canvas.shareUnavailable') });
    } finally {
      sharingRef.current = false;
    }
  };

  return (
    <View testID="screen.canvas" style={styles.screen}>
      {/* 截图范围：只有画布（页头、种子条、加载圈都在外面）；collapsable false 让安卓保留这层原生 View */}
      <View ref={canvasViewRef} collapsable={false} style={styles.canvasLayer}>
        {elements.length > 0 ? (
          <InfiniteCanvas
            elements={elements}
            initialCamera={initialCamera}
            datasetKey={datasetKey}
            focusElementIndex={dataset?.focusElementIndex ?? null}
            focusSourceIndex={dataset?.focusSourceIndex ?? null}
            currentSeedElementId={currentSeedElementId}
            externalFocusRequest={externalFocusRequest}
            isRefiningSimilar={isRefiningSimilar}
            onFocusElement={onFocusElement}
            hasMore={hasMore}
            isLoadingMore={isLoadingMore}
            onLoadMore={loadMore}
            onOpenElement={(element, camera) => {
              // m2717 t8：先 cacheCamera(camera)，再打开
              if (cameraKey != null) setCachedCanvasCamera(cameraKey, camera);
              openElementViewer(element, (p) => navigation.navigate(elementViewerRouteName(p), elementViewerRouteParams(p)), {
                userInteractionSource: USER_INTERACTION_SOURCE_CANVAS,
                // 推荐 V2 埋点（本版 2026-11-25）：上下文 = 当前种子（相似画布）；曝光见 InfiniteCanvas impressions
                interactionContextId: currentSeedElementId,
              });
            }}
            impressions={{ enabled: isFocused, source: USER_INTERACTION_SOURCE_CANVAS, contextId: currentSeedElementId }}
            onLongPressElement={(element) =>
              moveLongPress.onLongPressElement(element.id, { source: USER_INTERACTION_SOURCE_CANVAS, contextId: currentSeedElementId })
            }
          />
        ) : null}
      </View>
      {isInitialLoading ? (
        <View style={styles.loaderOverlay} pointerEvents="none">
          <RefreshLoader size="large" />
        </View>
      ) : null}
      <View style={styles.headerOverlay} pointerEvents="box-none">
        <ScreenHeader
          onBack={navigation.goBack}
          backLabel={t('common.back')}
          containerStyle={styles.headerContainer}
          pointerEvents="box-none"
          // m2717：showShare = (params.source ∈ {'element','cluster'}) && shareUrl != null；本版一直显示（见文件头）
          actions={
            <HeaderIconButton
              Icon={<ShareIcon size={24} color={theme.colors.textPrimary} />}
              onPress={() => void openShare()}
              accessibilityLabel={t('cluster.share')}
            />
          }
        />
      </View>
      {/* 待确认：参考版 MOVE 面板从画布长按打开时的标题文案没取证，沿用整理态的 cluster.move（同 For You） */}
      <SeedHistoryBar
        items={seedHistory}
        onItemPress={(item) => {
          // m2717 t10：不是当前种子才响应 → Medium 触感 → focusCanvasSeed({ element })；种子历史不变
          if (item.elementId === currentSeedElementId) return;
          if (hapticsEnabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          focusCanvasSeed(item.element);
        }}
      />
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
      <ShareCanvasSheet
        visible={shareOpen}
        link={shareLink}
        snapshot={shareSnapshot}
        title={loadedEntryDataset?.sourceTitle ?? clusterName ?? ''}
        ownerUsername={sessionUser?.username ?? ''}
        ownerAvatar={sessionUser?.avatar ?? null}
        blurHash={elements.find((e) => e.blurHash)?.blurHash}
        onClose={() => setShareOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  canvasLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: theme.colors.surfacePage,
  },
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  headerContainer: {
    backgroundColor: 'transparent',
  },
}));
