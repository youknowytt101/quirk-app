/**
 * 无限画布（m2723 InfiniteCanvas + m2724 useCanvasCamera + m2751 PlaceholderRect / FadingCanvasAtlasPage）。
 *
 * 参考版用 Skia 把元素图拼进图集再画；这里用普通 View + expo-image：
 * - 每个格子先是占位色块（placeholderColor、圆角 borderRadius.element），图片加载后淡入 280ms（ATLAS_PAGE_FADE_MS）
 * - 点格子（6f-2b，m2723 handleTapRequest）：不是当前种子 → 镜头聚焦过去 + onFocusElement（换相似画布）；
 *   是当前种子：没到 MAX_SCALE 先放大，到了才打开元素；没传 onFocusElement 时直接打开
 * - 长按格子（6f，m2729 createCanvasLongPressGesture）交给 onLongPressElement
 *
 * 手势（2026-12-24 重做，canvasMotion）：
 * - 拖动和捏合是同一套增量更新，可以边捏边移，增减手指不跳
 * - 松手惯性是和帧率无关的指数衰减；滑行中按下手指立刻停住，这一下不算点击
 * - 缩放越过上下限有阻尼，松手回弹（MIN_SCALE 0.55 ~ MAX_SCALE 3.25）
 *
 * 加载和卸载（2026-12-24 重做）：
 * - 挂哪些、先下哪些由 canvasScheduler 按镜头位置、落点和速度定
 * - 原生视图按槽位复用（canvasLayout assignViewSlots）
 * - 放大到 SHARP_DECODE_SCALE 起按原始像素解码
 * - 沿用还对得上的实例对象（m2746 preserveVisibleInstanceIdentity），格子组件不跟着整屏重渲染
 * - 布局只按前 CANVAS_PAGE_SIZE 个元素排，加载更多只追加、前面 id 不变就不重建布局（getLayoutElements）
 * - 加载更多（6f-2，m2756 useInfiniteCanvasPagination）：判定照参考版，距离按落点算；格子分配照 m2752 / m2736（几何只按第一页、
 *   新页按环序号分给新格子、看过的格子缓存不换图，见 canvasLayout createRenderResolver）
 * - initialCamera：再进画布回到上次打开元素时的镜头（m2762 镜头缓存）
 */
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, runOnJS, runOnUI, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { FeedElement } from '@quirk/data';
import { useHapticsEnabled } from '../../state/preferences';
import {
  CANVAS_MAX_RENDER_ELEMENTS,
  CANVAS_PAGE_SIZE,
  CANVAS_PAGINATION_DISTANCE,
  CANVAS_WARM_RENDER_PAGE_COUNT,
  CULLING_BUCKET_SIZE,
  INITIAL_SCALE,
  MAX_SCALE,
  OPEN_VIEWER_ARM_SCALE,
  OPEN_VIEWER_BACKGROUND_MIN_OPACITY,
  OPEN_VIEWER_SCALE,
  OPEN_VIEWER_TRIGGER_SCALE,
  ZOOM_OPEN_RETURN_DURATION,
  MIN_SCALE,
  SHARP_DECODE_SCALE,
  assignViewSlots,
  buildCanvasLayout,
  getInitialWorldCenter,
  getSlotCenter,
  getVisibleInstances,
  hitTest,
  type CanvasInstance,
  type CanvasLayout,
  createRenderResolver,
  getLayoutElements,
  getRenderPageCount,
  isInstanceInRect,
  preserveInstanceIdentity,
} from './canvasLayout';
import type { CanvasCamera } from './canvasCache';
import { FLING_FRICTION, anchoredCamera, flingProgress, planFling, rubberScale } from './canvasMotion';
import { planCanvasTiles, type CameraSample, type TileState } from './canvasScheduler';
import { useCanvasImpressionTracking } from '../recommendation/canvasImpressionTracking';
import { MOTION_DURATION, MOTION_EASING } from '../../theme/motion';
import { CanvasOpenPillOverlay, OPEN_PILL_MOUNT_SCALE, useCanvasOpenPills } from './CanvasOpenPill';
import { CanvasTile } from './CanvasTile';

type Props = {
  /** 数据集元素（原 dataset.elements）；布局几何只按前 CANVAS_PAGE_SIZE 个排，后面的是加载更多追加的 */
  elements: FeedElement[];
  /** 原 initialCamera（m2762 getCachedCanvasCamera）：再进画布时回到上次打开元素时的镜头 */
  initialCamera?: CanvasCamera | null;
  /** 数据集标识（原 dataset.key）；变了就重置分页 / 列循环分配，并按 m2754 保持种子位置 */
  datasetKey: string;
  /** 原 dataset.focusElementIndex / focusSourceIndex：聚焦格位放哪个元素、在第几格（相似画布 / 元素入口） */
  focusElementIndex?: number | null;
  focusSourceIndex?: number | null;
  /** 当前种子（原 currentSeedElementId）；点它才走放大 / 打开 */
  currentSeedElementId?: string | null;
  /** 外部聚焦请求（原 externalFocusRequest，m2767 点种子条时发）：镜头对准第 0 份重复里 sourceIndex 那一格 */
  externalFocusRequest?: { elementId: string; requestId: number; sourceIndex: number } | null;
  /** 相似画布请求中（原 isRefiningSimilar）：这期间点别的格子不聚焦 */
  isRefiningSimilar?: boolean;
  /** 原 onFocusElement：sourceIndex 是被点格子的格位序号（原 item.sourceIndex） */
  onFocusElement?: (element: FeedElement, sourceIndex: number) => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  /** camera：打开时的镜头（m2717 t8 拿去 cacheCamera） */
  onOpenElement: (element: FeedElement, camera: CanvasCamera) => void;
  onLongPressElement?: (element: FeedElement) => void;
  /** 推荐 V2 埋点（本版 2026-11-25）：画布曝光的来源 / 上下文（种子），enabled = 画布正在显示；不传不记 */
  impressions?: { enabled: boolean; source: string; contextId: string | null };
};

export function InfiniteCanvas({
  elements,
  initialCamera = null,
  datasetKey,
  focusElementIndex = null,
  focusSourceIndex = null,
  currentSeedElementId = null,
  externalFocusRequest = null,
  isRefiningSimilar = false,
  onFocusElement,
  hasMore,
  isLoadingMore,
  onLoadMore,
  onOpenElement: onOpenElementProp,
  onLongPressElement,
  impressions,
}: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { width, height } = useWindowDimensions();
  // 布局只按前 CANVAS_PAGE_SIZE 个排；加载更多只往后追加，前面的 id 没变就沿用同一个数组，布局不重建
  const layoutElementsRef = useRef<FeedElement[] | null>(null);
  const firstPage = getLayoutElements(layoutElementsRef.current, elements);
  layoutElementsRef.current = firstPage;
  // m2752：有聚焦时沿用上一份布局的格位几何（换相似画布时周围的格子不挪位，只换图）
  const previousLayoutRef = useRef<CanvasLayout | null>(null);
  const layout = useMemo(
    () => buildCanvasLayout(firstPage, width, { focusElementIndex, focusSourceIndex }, previousLayoutRef.current),
    [firstPage, width, focusElementIndex, focusSourceIndex],
  );
  previousLayoutRef.current = layout;

  // 格子 → 渲染元素的分配（m2736，见 canvasLayout createRenderResolver）：看过的格子不换图
  const renderElements = useMemo(() => (elements.length > CANVAS_MAX_RENDER_ELEMENTS ? elements.slice(0, CANVAS_MAX_RENDER_ELEMENTS) : elements), [elements]);
  const renderRef = useRef(renderElements);
  renderRef.current = renderElements;
  const firstPageLengthRef = useRef(firstPage.length);
  firstPageLengthRef.current = firstPage.length;
  const focusRef = useRef({ focusElementIndex, focusSourceIndex });
  focusRef.current = { focusElementIndex, focusSourceIndex };
  const renderResolver = useRef(
    createRenderResolver(
      () => renderRef.current,
      () => firstPageLengthRef.current,
      () => focusRef.current,
    ),
  ).current;
  // 布局签名变（数据集 / 第一页 / 聚焦 / 屏宽变）时在渲染里清缓存（m2736 prepareRenderSlotCache，签名含 datasetKey）。
  // 只在这里清：渲染后再清（原先 m2754 effect 里多清一次）会让之后新页到达时远处已显示的格子被重新分配、换图
  const resolverSignature = useRef({ layout, datasetKey });
  if (resolverSignature.current.layout !== layout || resolverSignature.current.datasetKey !== datasetKey) {
    resolverSignature.current = { layout, datasetKey };
    renderResolver.clear();
  }
  const renderPageCount = getRenderPageCount(renderElements.length, firstPage.length);

  /**
   * 镜头：屏幕中心对着的世界坐标 + 缩放。有缓存镜头就用它（原 initialCamera → setCamera）；
   * 没有就对准布局的初始中心（m2752 initialWorldCenterX / Y：聚焦格子的中心，否则中间列循环高的一半），进场时稍微放大到 INITIAL_SCALE
   */
  const [startCamera] = useState<CanvasCamera>(() => {
    if (initialCamera != null) return initialCamera;
    const center = getInitialWorldCenter(layout, focusSourceIndex);
    return { camX: center.x, camY: center.y, scale: REVEAL_START_SCALE };
  });
  const camX = useSharedValue(startCamera.camX);
  const camY = useSharedValue(startCamera.camY);
  const scale = useSharedValue(startCamera.scale);
  const onOpenElement = (element: FeedElement) => onOpenElementProp(element, { camX: camX.value, camY: camY.value, scale: scale.value });

  // ---- 运动状态 → 采样（只在换档时回 JS 线程） ----
  const motion = useSharedValue(MOTION_IDLE);
  const restX = useSharedValue(startCamera.camX);
  const restY = useSharedValue(startCamera.camY);
  const dragSpeed = useSharedValue(0);
  const [sample, setSample] = useState<CameraSample>(() => ({
    x: startCamera.camX,
    y: startCamera.camY,
    scale: startCamera.scale,
    restX: startCamera.camX,
    restY: startCamera.camY,
    fast: false,
  }));
  const fastSpeed = height * FAST_VIEWPORTS_PER_SECOND;
  useAnimatedReaction(
    () => {
      const x = camX.value;
      const y = camY.value;
      const s = scale.value;
      const mode = motion.value;
      const toX = mode === MOTION_IDLE ? x : restX.value;
      const toY = mode === MOTION_IDLE ? y : restY.value;
      // 指数衰减：当前速度 = 剩下的距离 × 衰减系数
      const speed = mode === MOTION_DRAG ? dragSpeed.value : mode === MOTION_FLING ? Math.hypot(toX - x, toY - y) * s * FLING_FRICTION : 0;
      return { x, y, scale: s, restX: toX, restY: toY, fast: speed > fastSpeed };
    },
    (next, prev) => {
      const bucket = (v: number) => Math.floor(v / CULLING_BUCKET_SIZE);
      if (
        prev == null ||
        next.fast !== prev.fast ||
        bucket(next.x) !== bucket(prev.x) ||
        bucket(next.y) !== bucket(prev.y) ||
        bucket(next.restX) !== bucket(prev.restX) ||
        bucket(next.restY) !== bucket(prev.restY) ||
        Math.round(next.scale * 4) !== Math.round(prev.scale * 4)
      ) {
        runOnJS(setSample)(next);
      }
    },
  );

  /**
   * 图已加载的元素（m2738 getLoadedAtlasKeys：按 renderAtlasKey，同一元素在各重复份里共用一张图集贴图，
   * 本版按元素 id 记，一个实例加载过，其它重复份的同一元素也算备好）。
   * 每张图加载完都 setState 会让整个画布重渲染一次；只在还要用到的时候（出「打开」胶囊、放聚焦锁）才通知，且一帧最多一次。
   */
  const readyKeys = useRef<Set<string>>(new Set());
  const [readyTick, setReadyTick] = useState(0);
  const needsReadyTick = useRef(false);
  const readyTickFrame = useRef<number | null>(null);
  const onTileReady = useCallback((elementId: string) => {
    if (readyKeys.current.has(elementId)) return;
    readyKeys.current.add(elementId);
    if (!needsReadyTick.current || readyTickFrame.current != null) return;
    readyTickFrame.current = requestAnimationFrame(() => {
      readyTickFrame.current = null;
      setReadyTick((n) => n + 1);
    });
  }, []);
  useEffect(
    () => () => {
      if (readyTickFrame.current != null) cancelAnimationFrame(readyTickFrame.current);
    },
    [],
  );

  // ---- 挂载计划 ----
  const [planTick, setPlanTick] = useState(0);
  const previousStates = useRef<ReadonlyMap<string, TileState>>(new Map());
  // 上一轮的实例（m2746 preserveVisibleInstanceIdentity）：还对得上的沿用旧对象，格子组件不重渲染
  const previousInstances = useRef<{ map: ReadonlyMap<string, CanvasInstance>; list: CanvasInstance[] }>({ map: new Map(), list: [] });
  const plan = useMemo(() => {
    const next = planCanvasTiles({
      sample,
      width,
      height,
      query: (rect) => getVisibleInstances(layout, rect, renderResolver.resolve),
      previous: previousStates.current,
      isImageLoaded: (id) => readyKeys.current.has(id),
    });
    previousStates.current = next.states;
    const preserved = preserveInstanceIdentity(previousInstances.current.map, next.instances);
    // 一个都没变就连数组也沿用，下游 memo / effect 不跑
    const list = preserved.unchanged && sameOrder(previousInstances.current.list, preserved.instances) ? previousInstances.current.list : preserved.instances;
    previousInstances.current = { map: preserved.map, list };
    return { instances: list, states: next.states, pending: next.pending };
    // renderElements：新页到了，之后首次算到的格子才能分到新页；planTick：上一帧没挂完的接着挂
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 两个是有意加的触发依赖
  }, [layout, sample, width, height, renderResolver, renderElements, planTick]);
  const { instances } = plan;
  useEffect(() => {
    if (!plan.pending) return;
    const frame = requestAnimationFrame(() => setPlanTick((n) => n + 1));
    return () => cancelAnimationFrame(frame);
  }, [plan]);

  // 视图槽位：离开的格子把原生视图让给新进来的。按槽位排序渲染，已有视图不挪层级
  const viewSlots = useRef<ReadonlyMap<string, number>>(new Map());
  const slotted = useMemo(() => {
    const slots = assignViewSlots(viewSlots.current, instances);
    viewSlots.current = slots;
    return instances.map((it) => ({ slot: slots.get(it.instanceKey)!, it })).sort((a, b) => a.slot - b.slot);
  }, [instances]);
  const sharp = !sample.fast && sample.scale >= SHARP_DECODE_SCALE;

  // 推荐 V2 埋点：按镜头算格子露出比例，记曝光 / 有效曝光（features/recommendation/canvasImpressionTracking.ts）
  useCanvasImpressionTracking({
    enabled: impressions?.enabled ?? false,
    instances,
    camX,
    camY,
    scale,
    viewportWidth: width,
    viewportHeight: height,
    userInteractionSource: impressions?.source ?? 'CANVAS',
    contextId: impressions?.contextId ?? null,
  });

  /**
   * 加载更多判定（m2756 t2，按采样跑一次，近似参考版「镜头空闲时」检查）：
   * hasMore && onLoadMore && !isLoadingMore && 渲染元素 < CANVAS_MAX_RENDER_ELEMENTS && items > 0；
   * 镜头落点 center；锚点为空 → 设锚点，元素 ≤ 一页就拉；
   * 渲染页 < CANVAS_WARM_RENDER_PAGE_COUNT → 拉；可见实例最大 renderPageOrdinal ≥ max(1, 渲染页数 − 1) → 设锚点再拉；
   * 否则 hypot(center − 锚点) ≥ CANVAS_PAGINATION_DISTANCE × max(scale, 0.01) → 设锚点再拉。
   */
  const paginationAnchor = useRef<{ x: number; y: number } | null>(null);
  const renderElementCount = renderElements.length;
  useEffect(() => {
    if (!hasMore || onLoadMore == null || isLoadingMore === true) return;
    if (renderElementCount >= CANVAS_MAX_RENDER_ELEMENTS || renderElementCount === 0) return;
    const center = { x: sample.restX, y: sample.restY };
    const anchor = paginationAnchor.current;
    if (anchor == null) {
      paginationAnchor.current = center;
      if (renderElementCount <= CANVAS_PAGE_SIZE) onLoadMore();
      return;
    }
    if (renderPageCount < CANVAS_WARM_RENDER_PAGE_COUNT) {
      onLoadMore();
      return;
    }
    const maxOrdinal = instances.reduce((m, it) => Math.max(m, it.pageOrdinal), 0);
    const scaleNow = Math.max(sample.scale, 0.01);
    if (maxOrdinal >= Math.max(1, renderPageCount - 1) || Math.hypot(center.x - anchor.x, center.y - anchor.y) >= CANVAS_PAGINATION_DISTANCE * scaleNow) {
      paginationAnchor.current = center;
      onLoadMore();
    }
  }, [sample, instances, renderPageCount, renderElementCount, hasMore, isLoadingMore, onLoadMore]);

  const openAt = (worldX: number, worldY: number) => {
    const hit = hitTest(instances, worldX, worldY);
    if (hit) onOpenElement(hit.element);
  };

  // ---- 手势 ----
  /** 停住平移；缩放动画（越界回弹、聚焦）接着走，只有捏合接管缩放 */
  const stopPan = () => {
    'worklet';
    cancelAnimation(camX);
    cancelAnimation(camY);
    motion.value = MOTION_IDLE;
  };
  /** velocity：手指方向上的屏幕速度（dp/s） */
  const startFling = (velocityX: number, velocityY: number) => {
    'worklet';
    const fling = planFling(velocityX, velocityY);
    if (fling == null) {
      motion.value = MOTION_IDLE;
      return;
    }
    const s = scale.value;
    const toX = camX.value - fling.dx / s;
    const toY = camY.value - fling.dy / s;
    const duration = fling.duration;
    const easing = (u: number) => {
      'worklet';
      return flingProgress(u, duration);
    };
    restX.value = toX;
    restY.value = toY;
    motion.value = MOTION_FLING;
    camX.value = withTiming(toX, { duration, easing }, (finished) => {
      if (finished) motion.value = MOTION_IDLE;
    });
    camY.value = withTiming(toY, { duration, easing });
  };
  /** 这一下是用来停住滑行的：不当点击 */
  const caught = useSharedValue(false);
  const pinched = useSharedValue(false);
  const pan = Gesture.Pan()
    .averageTouches(true)
    .onBegin(() => {
      caught.value = motion.value === MOTION_FLING;
      pinched.value = false;
      if (caught.value) stopPan();
    })
    .onStart(() => {
      stopPan();
    })
    .onChange((e) => {
      const s = scale.value;
      camX.value -= e.changeX / s;
      camY.value -= e.changeY / s;
      dragSpeed.value = Math.hypot(e.velocityX, e.velocityY);
      restX.value = camX.value - (e.velocityX / s) * DRAG_LOOKAHEAD_SECONDS;
      restY.value = camY.value - (e.velocityY / s) * DRAG_LOOKAHEAD_SECONDS;
      motion.value = MOTION_DRAG;
    })
    .onEnd((e, success) => {
      // 捏过之后抬手的速度不准，不甩
      if (success && !pinched.value) startFling(e.velocityX, e.velocityY);
      else motion.value = MOTION_IDLE;
    })
    .onFinalize(() => {
      if (motion.value === MOTION_DRAG) motion.value = MOTION_IDLE;
    });

  // ---- 捏合（含 m2727 / m2728 捏合开启元素页，6e）----
  const pinchStart = useSharedValue({ scale: 1, worldX: 0, worldY: 0 });
  /** 两指中点相对屏幕中心 */
  const focal = useSharedValue({ x: 0, y: 0 });
  const openArmed = useSharedValue(false);
  const openThresholdReached = useSharedValue(false);
  /** 原 zoomOpenProgress：(scale − ARM) / (OPEN_VIEWER_SCALE − ARM) 的 smoothstep */
  const zoomOpenProgress = useSharedValue(0);
  /**
   * 捏合开启时聚焦的格子（m2748 useZoomOpenFocus：按两指焦点 hitTestCanvas 得到 focusedInstance，
   * m2733 把它单独放进 'focused:' 图集页保持不透明）。回弹期间保持，背景亮回来后清掉
   */
  const [zoomFocusKey, setZoomFocusKey] = useState<string | null>(null);
  const updateZoomOpenFocus = (active: boolean, worldX: number, worldY: number) => {
    setZoomFocusKey(active ? (hitTest(instances, worldX, worldY)?.instanceKey ?? null) : null);
  };
  const pinch = Gesture.Pinch()
    .onStart((e) => {
      pinched.value = true;
      stopPan();
      cancelAnimation(scale);
      const x = e.focalX - width / 2;
      const y = e.focalY - height / 2;
      const s = scale.value;
      pinchStart.value = { scale: s, worldX: camX.value + x / s, worldY: camY.value + y / s };
      focal.value = { x, y };
      // 原 Ts4：canOpen = state.scale >= OPEN_VIEWER_ARM_SCALE
      openArmed.value = s >= OPEN_VIEWER_ARM_SCALE;
      openThresholdReached.value = false;
      runOnJS(updateZoomOpenFocus)(openArmed.value, pinchStart.value.worldX, pinchStart.value.worldY);
    })
    .onChange((e) => {
      const requested = pinchStart.value.scale * e.scale;
      // 上膛且在放大：画面可越过 MAX_SCALE 一直放到 OPEN_VIEWER_SCALE；否则越界加阻尼
      const next = openArmed.value && e.scale > 1 ? Math.min(OPEN_VIEWER_SCALE, Math.max(MIN_SCALE, requested)) : rubberScale(requested, MIN_SCALE, MAX_SCALE);
      const x = e.focalX - width / 2;
      const y = e.focalY - height / 2;
      // 两指中点下的世界点保持不动；中点移动由拖动手势管
      camX.value = anchoredCamera(camX.value, x, scale.value, next);
      camY.value = anchoredCamera(camY.value, y, scale.value, next);
      scale.value = next;
      focal.value = { x, y };
      openThresholdReached.value = openArmed.value && e.scale > 1 && requested >= OPEN_VIEWER_TRIGGER_SCALE;
      const raw = openArmed.value ? Math.min(1, Math.max(0, (next - OPEN_VIEWER_ARM_SCALE) / (OPEN_VIEWER_SCALE - OPEN_VIEWER_ARM_SCALE))) : 0;
      zoomOpenProgress.value = raw * raw * (3 - 2 * raw);
    })
    .onEnd(() => {
      const s = scale.value;
      const target = Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
      const toX = anchoredCamera(camX.value, focal.value.x, s, target);
      const toY = anchoredCamera(camY.value, focal.value.y, s, target);
      const shouldOpen = openArmed.value && openThresholdReached.value;
      openArmed.value = false;
      openThresholdReached.value = false;
      if (shouldOpen) {
        // 参考版：镜头直接落回不越界的位置，再请求打开两指起点下的元素
        scale.value = target;
        camX.value = toX;
        camY.value = toY;
        zoomOpenProgress.value = 0;
        runOnJS(setZoomFocusKey)(null);
        runOnJS(openAt)(pinchStart.value.worldX, pinchStart.value.worldY);
        return;
      }
      // 原 ZOOM_OPEN_RETURN_CONFIG，C17：240ms bezier(0.22, 1, 0.36, 1)
      const config = { duration: ZOOM_OPEN_RETURN_DURATION, easing: MOTION_EASING.emphasized };
      zoomOpenProgress.value = withTiming(0, config, (finished) => {
        if (finished) runOnJS(setZoomFocusKey)(null);
      });
      if (Math.abs(s - target) < 0.001) return;
      scale.value = withTiming(target, config);
      camX.value = withTiming(toX, config);
      camY.value = withTiming(toY, config);
    });

  /**
   * m2724 focusWorldPoint(x, y, scale?)：目标缩放 = min(传入值 ?? (当前 < 1 ? 1 : FOCUS_DEFAULT_SCALE 2), MAX_SCALE)，
   * 镜头中心 / 缩放都 withTiming(TIMING_CONFIG：m2725 260ms Easing.out(cubic))。
   * 2026-11-16 取证更正：原字节码 case 38 是 `r1 = 1; r0 = 2; r4 < r1 ? r1 : r0`，缺省值是常量 2，
   * 之前误写成「保持当前缩放」，导致点新格子聚焦时不放大（参考版第一下就放到 2 倍）。
   */
  const [focusAnimationActive, setFocusAnimationActive] = useState(false);
  /** 聚焦动画的计时：缩放已在目标值时它的动画会当场回调，不能靠它收尾。新的一次把上一次顶掉 */
  const moveClock = useSharedValue(0);
  const moveTo = (x: number, y: number, s: number) => {
    restX.value = x;
    restY.value = y;
    motion.value = MOTION_ANIMATE;
    camX.value = withTiming(x, FOCUS_TIMING);
    camY.value = withTiming(y, FOCUS_TIMING);
    scale.value = withTiming(s, FOCUS_TIMING);
    moveClock.value = 0;
    moveClock.value = withTiming(1, FOCUS_TIMING, (finished) => {
      'worklet';
      if (!finished) return;
      if (motion.value === MOTION_ANIMATE) motion.value = MOTION_IDLE;
      runOnJS(setFocusAnimationActive)(false);
    });
  };
  const focusWorldPoint = (x: number, y: number, targetScale?: number) => {
    // 原 focusAnimationActive：放开聚焦锁要等聚焦动画结束
    setFocusAnimationActive(true);
    moveTo(x, y, Math.min(targetScale ?? (scale.value < 1 ? 1 : FOCUS_DEFAULT_SCALE), MAX_SCALE));
  };

  /**
   * 聚焦锁（m2732 useCanvasFocusLock + m2755 useCanvasFocusRelease + m2733 buildCanvasRenderState）：
   * - 点非种子格子时 startFocusLock({ datasetKey: 当前数据集, 被点的实例 })
   * - 锁的 datasetKey 还等于当前数据集（相似画布还没回来）时 replaceSurroundingWithPlaceholders：
   *   除被点格子外，所有格子画成主题 emptyCardBackground 的纯色块（灰卡），不画图
   * - 相似数据集回来（datasetKey 变了）灰卡就撤；新图没到时画元素平均色，图到了淡入 280ms
   * - 请求中 markDidRefine；放锁：不在请求、聚焦动画结束、（数据集换了或请求过了）、被点元素的图和屏幕内格子的图都到了 → 稍后清掉
   *   （相似请求失败时数据集没换，直接放锁撤掉灰卡）
   */
  const [focusLock, setFocusLock] = useState<{ datasetKey: string; instanceKey: string; elementId: string; hasRefined: boolean } | null>(null);
  const refining = focusLock != null && focusLock.datasetKey === datasetKey;
  useEffect(() => {
    if (focusLock != null && isRefiningSimilar && !focusLock.hasRefined) setFocusLock({ ...focusLock, hasRefined: true });
  }, [focusLock, isRefiningSimilar]);
  /** 原 InfiniteCanvasTsx1：背景（除聚焦格子外）不透明度 = 1 − zoomOpenProgress × (1 − 0.16) */
  const backgroundOpacityStyle = useAnimatedStyle(() => ({
    opacity: 1 - zoomOpenProgress.get() * (1 - OPEN_VIEWER_BACKGROUND_MIN_OPACITY),
  }));
  const zoomFocusInstance = zoomFocusKey == null ? null : (instances.find((it) => it.instanceKey === zoomFocusKey) ?? null);

  /** 最近一次聚焦的种子实例（m2754 换数据集后按它保持位置） */
  const focused = useRef<{ elementId: string; slotIndex: number; repeatX: number; repeatY: number; center: { x: number; y: number } } | null>(null);

  const tapAt = (worldX: number, worldY: number) => {
    const hit = hitTest(instances, worldX, worldY);
    if (hit == null) return;
    setZoomFocusKey(null);
    if (onFocusElement == null) {
      onOpenElement(hit.element);
      return;
    }
    const center = { x: hit.worldX + hit.width / 2, y: hit.worldY + hit.height / 2 };
    if (hit.element.id !== currentSeedElementId) {
      if (isRefiningSimilar) return;
      focused.current = { elementId: hit.element.id, slotIndex: hit.slotIndex, repeatX: hit.repeatX, repeatY: hit.repeatY, center };
      // m2723 handleTapRequest：startFocusLock(instance, dataset.key) → focusWorldPoint(中心) → onFocusElement({ elementIndex, sourceIndex: item.sourceIndex })
      setFocusLock({ datasetKey, instanceKey: hit.instanceKey, elementId: hit.element.id, hasRefined: false });
      focusWorldPoint(center.x, center.y);
      onFocusElement(hit.element, hit.slotIndex);
      return;
    }
    if (scale.value < MAX_SCALE - 0.01) {
      focusWorldPoint(center.x, center.y, MAX_SCALE);
      return;
    }
    onOpenElement(hit.element);
  };

  // 换数据集（m2754 usePreserveFocusedCanvasPosition）：同一种子在新布局里的位置 − 旧位置 → shiftWorldBy，种子留在原处
  const lastDatasetKey = useRef(datasetKey);
  useLayoutEffect(() => {
    if (lastDatasetKey.current === datasetKey) return;
    lastDatasetKey.current = datasetKey;
    paginationAnchor.current = null;
    // m2754 只在有聚焦锁（点格子换相似画布）时保持种子位置；点种子条换画布没有锁，镜头交给 externalFocusRequest
    const f = focusLock != null ? focused.current : null;
    if (f == null) return;
    // 聚焦格位（focusSourceIndex）放的就是种子；没有聚焦信息时按 id 找
    const slot = focusSourceIndex ?? firstPage.findIndex((e) => e.id === f.elementId);
    if (slot < 0) return;
    const next = getSlotCenter(layout, slot, f.repeatX, f.repeatY);
    if (next == null) return;
    const dx = next.x - f.center.x;
    const dy = next.y - f.center.y;
    f.center = next;
    runOnUI((sx: number, sy: number, tx: number, ty: number) => {
      'worklet';
      // 还在滑行：平移会把动画顶掉，先记下当前速度（指数衰减：剩下的距离 × 衰减系数），挪完接着滑
      const flinging = motion.value === MOTION_FLING;
      const k = scale.value * FLING_FRICTION;
      const vx = (camX.value - restX.value) * k;
      const vy = (camY.value - restY.value) * k;
      camX.value = camX.value + sx;
      camY.value = camY.value + sy;
      if (flinging) startFling(vx, vy);
      // 聚焦动画还在走就改目标，接着走完
      else if (motion.value === MOTION_ANIMATE) {
        restX.value = tx;
        restY.value = ty;
        camX.value = withTiming(tx, FOCUS_TIMING);
        camY.value = withTiming(ty, FOCUS_TIMING);
      }
    })(dx, dy, next.x, next.y);
  }, [datasetKey, firstPage, focusSourceIndex, focusLock, layout, camX, camY, restX, restY, motion]);

  /**
   * 外部聚焦请求（m2723 t9 ← m2767 focusCanvasSeed / 请求完 shouldFocusAfterLoad）：requestId 没处理过时，
   * 取第 0 份重复（repeatX 0 / repeatY 0）里 sourceIndex 那一格的中心 → focusWorldPoint（缺省缩放：当前 < 1 时 1，否则 2）
   */
  const handledFocusRequest = useRef<number | null>(null);
  useEffect(() => {
    if (externalFocusRequest == null || handledFocusRequest.current === externalFocusRequest.requestId) return;
    const center = getSlotCenter(layout, externalFocusRequest.sourceIndex, 0, 0);
    if (center == null) return;
    handledFocusRequest.current = externalFocusRequest.requestId;
    focusWorldPoint(center.x, center.y);
    // focusWorldPoint 每次渲染都是新函数，只看请求和布局
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalFocusRequest, layout]);

  const tap = Gesture.Tap()
    .maxDuration(250)
    .onEnd((e, success) => {
      if (!success || caught.value) return;
      const worldX = camX.value + (e.x - width / 2) / scale.value;
      const worldY = camY.value + (e.y - height / 2) / scale.value;
      runOnJS(tapAt)(worldX, worldY);
    });

  /**
   * 长按（m2729 createCanvasLongPressGesture：LongPress().maxDistance(10).minDuration(180).numberOfPointers(1)；
   * canvasPressGestureTs3 在捏合 / 拖动中不触发）→ m2737 useCanvasPressFocus t7：
   * 命中格子且它的图已加载（loadedAtlasKeysRef.has(renderAtlasKey)）才算 → triggerImpactFeedback(Light) → onLongPressElement。
   * 没做：t7 里按住格子的聚焦视觉（pressFocus 进度、setTimeout 收回），同 KI-36 的聚焦一起补。
   */
  const hapticsEnabled = useHapticsEnabled();
  const longPressAt = (worldX: number, worldY: number) => {
    if (onLongPressElement == null) return;
    const hit = hitTest(instances, worldX, worldY);
    if (hit == null || !readyKeys.current.has(hit.element.id)) return;
    if (hapticsEnabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onLongPressElement(hit.element);
  };
  const longPress = Gesture.LongPress()
    .maxDistance(10)
    .minDuration(180)
    .numberOfPointers(1)
    .onStart((e) => {
      if (caught.value) return;
      const worldX = camX.value + (e.x - width / 2) / scale.value;
      const worldY = camY.value + (e.y - height / 2) / scale.value;
      runOnJS(longPressAt)(worldX, worldY);
    });

  const gesture = Gesture.Race(Gesture.Simultaneous(pan, pinch), longPress, tap);

  // 放开聚焦锁（m2755）：屏幕内格子的图都到了（原 atlasReady）、被点元素的图到了（原 focusedImageReady）
  useEffect(() => {
    if (focusLock == null || isRefiningSimilar || focusAnimationActive) return;
    if (focusLock.datasetKey === datasetKey) {
      // 请求过了、数据集没换 = 相似请求失败：灰卡里的图没在加载，等不到，直接放
      if (focusLock.hasRefined) setFocusLock(null);
      return;
    }
    const s = scale.value;
    const rect = {
      left: camX.value - width / s / 2,
      right: camX.value + width / s / 2,
      top: camY.value - height / s / 2,
      bottom: camY.value + height / s / 2,
    };
    if (!readyKeys.current.has(focusLock.elementId)) return;
    if (!instances.every((it) => !isInstanceInRect(it, rect) || readyKeys.current.has(it.element.id))) return;
    const lock = focusLock;
    const timer = setTimeout(() => setFocusLock((current) => (current === lock ? null : current)), FOCUS_RELEASE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [focusLock, isRefiningSimilar, focusAnimationActive, datasetKey, instances, readyTick, camX, camY, scale, width, height]);

  /**
   * 换布局（m2747 t6，布局签名变了）：
   * - 有聚焦锁（preserveCameraOnLayoutChange）→ 镜头不动（m2754 保持种子位置）
   * - 没有锁、之前已经显示过一份布局 → 镜头动画回到新布局的初始中心、缩放 INITIAL_SCALE
   *   （resetCamera(true, cx, cy)；比如点种子条换回某个种子的相似画布）
   */
  const shownLayoutRef = useRef<CanvasLayout | null>(null);
  useLayoutEffect(() => {
    const prev = shownLayoutRef.current;
    shownLayoutRef.current = layout;
    if (prev == null || prev === layout || focusLock != null) return;
    const center = getInitialWorldCenter(layout, focusSourceIndex);
    moveTo(center.x, center.y, INITIAL_SCALE);
    // 只在布局换了时跑；focusLock 是读当时的值
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  // 进场：淡入，缓存镜头之外再从稍小放大到 1。不等图（占位是图的平均色，图到了自己淡入）
  const revealOpacity = useSharedValue(0);
  useEffect(() => {
    revealOpacity.value = withTiming(1, { duration: MOTION_DURATION.slow });
    if (initialCamera == null) scale.value = withTiming(INITIAL_SCALE, REVEAL_CAMERA_CONFIG);
    // 只在进场时跑一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const revealStyle = useAnimatedStyle(() => ({ opacity: revealOpacity.value }));

  const worldStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: width / 2 - camX.value * scale.value }, { translateY: height / 2 - camY.value * scale.value }, { scale: scale.value }],
  }));

  const { openPillItems, openPillInteractive, openPillOpacity } = useCanvasOpenPills({
    camera: sample,
    instances,
    readyKeys,
    readyTick,
    scale,
    zoomOpenProgress,
  });
  // 到了出胶囊的缩放、或有聚焦锁时，图加载完才要通知重渲染（见 onTileReady）
  needsReadyTick.current = sample.scale >= OPEN_PILL_MOUNT_SCALE - 0.125 || focusLock != null;

  return (
    <View style={styles.viewport}>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.viewport, revealStyle]} collapsable={false}>
          <Animated.View style={[styles.world, worldStyle, backgroundOpacityStyle]}>
            {slotted.map(({ slot, it }) => {
              const state = plan.states.get(it.instanceKey);
              return (
                <CanvasTile
                  key={slot}
                  instance={it}
                  onReady={onTileReady}
                  emptyColor={theme.colors.surfaceSheetCard}
                  skeleton={refining && it.instanceKey !== focusLock?.instanceKey}
                  load={state?.load}
                  high={state?.high}
                  sharp={sharp}
                />
              );
            })}
          </Animated.View>
          {/* m2733 'focused:' 图集页：聚焦格子单独一层，不跟背景一起淡（KI-36） */}
          {zoomFocusInstance ? (
            <Animated.View pointerEvents="none" style={[styles.world, worldStyle]}>
              <CanvasTile instance={zoomFocusInstance} onReady={noopReady} emptyColor={theme.colors.surfaceSheetCard} sharp={sharp} />
            </Animated.View>
          ) : null}
        </Animated.View>
      </GestureDetector>
      <CanvasOpenPillOverlay
        openPillItems={openPillItems}
        openPillInteractive={openPillInteractive}
        openPillOpacity={openPillOpacity}
        camX={camX}
        camY={camY}
        scale={scale}
        width={width}
        height={height}
        label={t('canvas.open')}
        onOpenElement={onOpenElement}
      />
    </View>
  );
}

function sameOrder(a: CanvasInstance[], b: CanvasInstance[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
const noopReady = () => {};

/** 镜头运动状态 */
const MOTION_IDLE = 0;
const MOTION_DRAG = 1;
const MOTION_FLING = 2;
const MOTION_ANIMATE = 3;
/** 每秒划过这么多屏高算快：路过的格子先不下图 */
const FAST_VIEWPORTS_PER_SECOND = 1.5;
/** 拖动时按当前速度往前看多久 */
const DRAG_LOOKAHEAD_SECONDS = 0.25;
/** m2755 slot2：放开聚焦锁前等 100ms */
const FOCUS_RELEASE_DELAY_MS = 100;
const REVEAL_START_SCALE = 0.86;
const REVEAL_CAMERA_CONFIG = { duration: 500, easing: MOTION_EASING.emphasized };
/** m2725 TIMING_CONFIG */
const FOCUS_TIMING = { duration: MOTION_DURATION.slow, easing: MOTION_EASING.decelerate };
/** m2724 focusWorldPoint 不传缩放、当前 ≥ 1 时的目标缩放 */
const FOCUS_DEFAULT_SCALE = 2;

const styles = StyleSheet.create(() => ({
  viewport: {
    flex: 1,
    overflow: 'hidden',
  },
  world: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 1,
    height: 1,
    transformOrigin: 'left top',
  },
}));
