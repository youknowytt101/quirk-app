/**
 * react-native-web ScrollView 的替身（metro.config.js 按解析出的文件路径换掉 RNW 内部的 exports/ScrollView；
 * 本文件自己引 RNW 自带的那个时不替换）。RN 的 ScrollView、FlatList、FlashList、Reanimated 的 Animated.ScrollView 底下都是它。
 *
 * 为什么要换：RNW 的 ScrollView 只发 onScroll。onScrollBeginDrag / onScrollEndDrag / onMomentumScrollBegin /
 * onMomentumScrollEnd 只是被原样挂到 DOM 节点上，浏览器没有这些事件，回调永远不会被调。而 App 里靠它们的逻辑不少：
 * - 首页 / 标签页顶栏随滚动收起（components/collapsibleHeader.ts）：只有「正在拖」时顶栏才跟着滚动走，web 上从不收起
 * - 主页三个标签列表的同步（features/profile/useProfilePagerScroll.ts）、日期滚轮停下吸附（components/DatePickerDialog.tsx）
 * 这里用浏览器能拿到的信号合成这几个事件，语义和原生对齐：
 * - 触摸：手指按下后第一次滚动 = onScrollBeginDrag；抬手 = onScrollEndDrag（带速度）；抬手后还在滚 = 惯性开始，
 *   滚动停下 SETTLE_MS = onMomentumScrollEnd。抬手后没再滚就不发惯性事件（同安卓没甩动时）
 * - 滚轮 / 触控板：滚轮让本节点第一次滚动 = onScrollBeginDrag（冒泡上来、本节点没滚的不算）；停下 SETTLE_MS = onScrollEndDrag（速度 0）+ onMomentumScrollEnd
 *   （触控板自带惯性也是一串 wheel 事件，停了才算结束）
 * - 拖滚动条、键盘、代码里 scrollTo 不算拖动，不发拖动事件（同原生）
 * - 代码里带动画的 scrollTo / scrollToEnd（animated 缺省为 true）：滚动停下 SETTLE_MS 后发 onMomentumScrollEnd，同原生
 *   （iOS 动画滚完走 scrollViewDidEndScrollingAnimation、安卓平滑滚动结束都会发）。没真滚起来（已在目标位置）、不带动画的不发。
 *   2026-12-12：点底栏回顶后顶栏停在半收起（scrollY 已是 0、顶栏还差 31px）——顶栏往回露出有速度上限，回顶最后几帧跟不上，
 *   原生靠这次 onMomentumScrollEnd 把剩下的展开（collapsibleHeader.ts onMomentumEnd），web 以前不发
 * onScroll 也由本替身按 DOM 的 scroll 事件发（2026-12-12 起，不再转 RNW 的 onScroll），和安卓一样每帧一次：
 * - RNW 按 scrollEventThrottle 用 Date.now 节流，16 在 120Hz 屏（iPhone ProMotion、高刷安卓浏览器）上每隔一帧丢一个事件，
 *   60Hz 上帧间隔抖到 15ms 也会丢；顶栏收起只能隔帧跟，和内容对不上，iPhone 上看着一顿一顿的。
 *   安卓原生每帧都发、不看这个值，所以 ≤ FRAME_THROTTLE_MS 一律当「每帧」；更大的值（如 64）才节流，并补发最后一个位置
 * - RNW 在滚动停下 100ms 后还会补发一次 onScroll（原生没有），横滑分页会把它当成新一段滚动的开始，这里不再转发
 * - 事件补上 timestamp（毫秒）：原生滚动事件有，RNW 没有，顶栏露出的限速按两次事件的时间差算；也带上当前速度（同原生）
 * 抬手（touchend / touchcancel）挂在这次触摸的目标元素上，不只挂在滚动节点上：手指按着的格子在拖动中被列表回收 / 换掉、
 * 离开 DOM 后，事件只发给那个脱离的元素，不再冒泡到滚动节点，以前会一直停在「正在拖」（顶栏跟着惯性走、松手不吸附）。
 * 横向、不分页的列表另外支持鼠标按住拖（mouseDragScroll.ts），当成触摸拖动发同样的事件。
 * 速度单位和方向同原生：px/ms，内容往下滚（contentOffset 变大）时 velocity.y 为负。
 */
import { forwardRef, useCallback, useEffect, useRef, useState, type ComponentType, type ForwardedRef } from 'react';

import { attachMouseDragScroll } from './mouseDragScroll';

// RNW 自带的 ScrollView（metro 对本文件不做替换）。模块名必须写全到 index.js、和别处不同：
// babel-plugin-react-native-web 会把 `import { ScrollView } from 'react-native'` 改写成 'react-native-web/dist/exports/ScrollView'，
// metro 按「所在目录 + 模块名」缓存解析结果，同目录别的文件（如 keyboardController.tsx）先解析成本替身后，
// 本文件再用同一个模块名会命中缓存、引到自己（2026-12-11 首屏报 Element type is invalid）
// eslint-disable-next-line @typescript-eslint/no-require-imports
const RNWScrollView = require('react-native-web/dist/exports/ScrollView/index.js').default as ComponentType<Record<string, unknown>> & Record<string, unknown>;

/** 滚动停下多久算结束（滚轮 / 惯性） */
const SETTLE_MS = 120;
/** 抬手时按最近这段时间的位移算速度 */
const VELOCITY_WINDOW_MS = 100;
/** scrollEventThrottle 不超过这个值就每个 DOM scroll 事件（每帧）都发 onScroll（见文件头） */
const FRAME_THROTTLE_MS = 17;
/** 节流时的容差：帧对齐的事件间隔有抖动，差几毫秒不该整帧丢掉 */
const THROTTLE_TOLERANCE_MS = 4;

/** programmatic = 代码里带动画的 scrollTo 引起的滚动（见文件头） */
type Phase = 'idle' | 'touching' | 'dragging' | 'awaitMomentum' | 'momentum' | 'wheelPending' | 'wheel' | 'programmatic';
type Handler = ((event: unknown) => void) | undefined;
type ScrollHandle = { getScrollableNode?: () => HTMLElement | null } & Record<string, unknown>;

/** RN 的 scrollTo 两种写法：scrollTo({ x, y, animated }) / 旧的 scrollTo(y, x, animated)；scrollToEnd({ animated })。animated 缺省 true */
function isAnimatedCall(method: 'scrollTo' | 'scrollToEnd', args: unknown[]) {
  const first = args[0];
  if (first != null && typeof first === 'object') return (first as { animated?: boolean }).animated !== false;
  if (method === 'scrollTo' && typeof first === 'number') return args[2] !== false;
  return true;
}
type Sample = { t: number; x: number; y: number };
type SyntheticName = 'onScrollBeginDrag' | 'onScrollEndDrag' | 'onMomentumScrollBegin' | 'onMomentumScrollEnd';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** offset 不给就取节点当前的滚动位置 */
function scrollEvent(node: HTMLElement, velocity: { x: number; y: number } = { x: 0, y: 0 }, offset?: { x: number; y: number }) {
  const timestamp = now();
  return {
    nativeEvent: {
      contentOffset: offset ?? { x: node.scrollLeft, y: node.scrollTop },
      contentSize: { width: node.scrollWidth, height: node.scrollHeight },
      layoutMeasurement: { width: node.clientWidth, height: node.clientHeight },
      velocity,
      zoomScale: 1,
      timestamp,
    },
    timeStamp: timestamp,
    target: node,
    currentTarget: node,
    persist() {},
  };
}

function velocityOf(samples: Sample[]) {
  const last = samples[samples.length - 1];
  if (!last) return { x: 0, y: 0 };
  const first = samples.find((s) => last.t - s.t <= VELOCITY_WINDOW_MS) ?? last;
  const dt = last.t - first.t;
  if (dt <= 0) return { x: 0, y: 0 };
  return { x: -(last.x - first.x) / dt, y: -(last.y - first.y) / dt };
}

function assignRef<T>(ref: ForwardedRef<T>, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref) ref.current = value;
}

const WebScrollView = forwardRef(function WebScrollView(props: Record<string, unknown>, ref: ForwardedRef<unknown>) {
  const latest = useRef(props);
  latest.current = props;
  const instance = useRef<ScrollHandle | null>(null);
  /** 滚动 DOM 节点放 state：节点换了（重新挂载）要重新挂监听 */
  const [node, setNode] = useState<HTMLElement | null>(null);
  const phase = useRef<Phase>('idle');
  const samples = useRef<Sample[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 上次发 onScroll 的时间、节流时补发最后位置的定时器 */
  const lastScrollEmit = useRef(-Infinity);
  const trailingScroll = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** 鼠标拖动借用触摸那套阶段，函数由下面挂监听的 effect 填 */
  const beginDrag = useRef(() => {});
  const finishDrag = useRef(() => {});

  const emit = useCallback((name: SyntheticName, event: unknown) => {
    (latest.current[name] as Handler)?.(event);
  }, []);

  const emitScroll = useCallback((el: HTMLElement) => {
    if (trailingScroll.current != null) clearTimeout(trailingScroll.current);
    trailingScroll.current = null;
    lastScrollEmit.current = now();
    (latest.current.onScroll as Handler)?.(scrollEvent(el, velocityOf(samples.current)));
  }, []);

  const clearTimer = useCallback(() => {
    if (timer.current != null) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  /** 代码滚动期间真的滚起来过（没动就不发 onMomentumScrollEnd） */
  const programmaticMoved = useRef(false);

  // 滚动停下：滚轮手势结束（补 EndDrag），惯性结束，代码动画滚动结束
  const settle = useCallback(() => {
    timer.current = null;
    const el = instance.current?.getScrollableNode?.();
    const current = phase.current;
    phase.current = 'idle';
    samples.current = [];
    if (!el) return;
    if (current === 'wheel') {
      emit('onScrollEndDrag', scrollEvent(el));
      emit('onMomentumScrollEnd', scrollEvent(el));
    } else if (current === 'momentum' || (current === 'programmatic' && programmaticMoved.current)) {
      emit('onMomentumScrollEnd', scrollEvent(el));
    }
  }, [emit]);

  /** 代码里开始一次带动画的滚动：空闲时才算（拖动 / 惯性中被代码打断的按原阶段走）；一直没滚起来就在 SETTLE_MS 后回空闲、不发事件 */
  const beginProgrammatic = useCallback(() => {
    if (phase.current !== 'idle') return;
    phase.current = 'programmatic';
    programmaticMoved.current = false;
    samples.current = [];
    clearTimer();
    timer.current = setTimeout(settle, SETTLE_MS);
  }, [clearTimer, settle]);

  const setRef = useCallback(
    (value: ScrollHandle | null) => {
      instance.current = value;
      setNode(value?.getScrollableNode?.() ?? null);
      // RNW 的 scrollTo / scrollToEnd 是实例自己的箭头函数属性：包一层，带动画时记下「代码滚动开始」（见文件头）
      if (value != null) {
        for (const method of ['scrollTo', 'scrollToEnd'] as const) {
          const original = value[method] as ((...args: unknown[]) => unknown) & { quirkWrapped?: boolean };
          if (typeof original !== 'function' || original.quirkWrapped) continue;
          const wrapped = Object.assign(
            (...args: unknown[]) => {
              if (isAnimatedCall(method, args)) beginProgrammatic();
              return original(...args);
            },
            { quirkWrapped: true },
          );
          value[method] = wrapped;
        }
      }
      assignRef(ref, value);
    },
    [beginProgrammatic, ref],
  );

  useEffect(() => {
    if (!node) return undefined;
    /**
     * 按下（滚轮来了）那一刻的滚动位置：BeginDrag 是在本节点第一次真滚了才发的，那时位置已经变了，
     * 带当前位置的话第一下的位移就被吞了（滚轮一格跳 200px 时顶栏完全不动，触摸时每次起手也少跟几像素）。
     * 原生的 BeginDrag 在内容动之前，这里带按下时的位置，同原生
     */
    let dragOrigin = { x: 0, y: 0 };
    /** 这次触摸的目标元素上挂的抬手监听（见文件头）；null = 没挂 */
    let touchTarget: EventTarget | null = null;
    const detachTouchTarget = () => {
      if (touchTarget == null) return;
      touchTarget.removeEventListener('touchend', onTouchEnd as EventListener);
      touchTarget.removeEventListener('touchcancel', onTouchEnd as EventListener);
      touchTarget = null;
    };
    const onTouchStart = (e: TouchEvent) => {
      // 第二根手指按下：还是同一次拖动，不重新开始（同原生）
      if (e.touches.length > 1) return;
      clearTimer();
      // 上一次触摸的抬手没收到（目标元素离开了 DOM 又没触发 touchcancel）：先把那次拖动结束掉
      if (phase.current === 'dragging') emit('onScrollEndDrag', scrollEvent(node));
      // 按住正在惯性滚动的列表会让它停下：先结束这次惯性 / 滚轮手势 / 代码动画滚动
      if (phase.current === 'momentum' || (phase.current === 'programmatic' && programmaticMoved.current)) emit('onMomentumScrollEnd', scrollEvent(node));
      if (phase.current === 'wheel') {
        emit('onScrollEndDrag', scrollEvent(node));
        emit('onMomentumScrollEnd', scrollEvent(node));
      }
      phase.current = 'touching';
      samples.current = [];
      dragOrigin = { x: node.scrollLeft, y: node.scrollTop };
      detachTouchTarget();
      // 目标元素在滚动节点里面：抬手事件一定先发到它身上，冒泡到滚动节点前就在这里处理
      if (e.target != null && e.target !== node) {
        touchTarget = e.target;
        touchTarget.addEventListener('touchend', onTouchEnd as EventListener, { passive: true });
        touchTarget.addEventListener('touchcancel', onTouchEnd as EventListener, { passive: true });
      }
    };
    /** 已处理过的抬手事件：目标元素上处理过的同一个事件还会冒泡到滚动节点 */
    let handledEnd: Event | null = null;
    function onTouchEnd(e: TouchEvent) {
      if (e === handledEnd) return;
      handledEnd = e;
      // 还有手指按着：拖动没结束
      if (e.touches.length > 0) return;
      detachTouchTarget();
      endDrag();
    }
    function endDrag() {
      if (phase.current === 'dragging' && node != null) {
        emit('onScrollEndDrag', scrollEvent(node, velocityOf(samples.current)));
        phase.current = 'awaitMomentum';
        clearTimer();
        // 抬手后没再滚：没有惯性，不发惯性事件
        timer.current = setTimeout(() => {
          timer.current = null;
          if (phase.current === 'awaitMomentum') phase.current = 'idle';
        }, SETTLE_MS);
      } else if (phase.current === 'touching') {
        phase.current = 'idle';
      }
    }
    // wheel 会冒泡到外层滚动容器：只记下「滚轮来了」（wheelPending），等本节点真的滚了（onNodeScroll）才算开始拖、发 BeginDrag，
    // 同触摸。不然嵌套时外层没滚也会发一串拖动事件（原生只有真在滚的那个列表发）
    // 只认主方向和本节点滚动方向一致的滚轮：竖向滚轮冒泡到横向分页时，分页窗口里的代码翻页（点频道栏）不该被当成拖动
    const onWheel = (e: WheelEvent) => {
      if (phase.current === 'touching' || phase.current === 'dragging') return;
      const horizontal = latest.current.horizontal === true;
      if (horizontal ? Math.abs(e.deltaX) <= Math.abs(e.deltaY) : Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      clearTimer();
      if (phase.current === 'wheel') {
        timer.current = setTimeout(settle, SETTLE_MS);
        return;
      }
      if (phase.current === 'momentum' || (phase.current === 'programmatic' && programmaticMoved.current)) emit('onMomentumScrollEnd', scrollEvent(node));
      phase.current = 'wheelPending';
      samples.current = [];
      dragOrigin = { x: node.scrollLeft, y: node.scrollTop };
      // 这一下滚轮没让本节点滚动：回到空闲，不发任何事件
      timer.current = setTimeout(() => {
        timer.current = null;
        if (phase.current === 'wheelPending') phase.current = 'idle';
      }, SETTLE_MS);
    };
    // 阶段、速度采样和 onScroll 都按 DOM 的 scroll 事件走，不按 RNW 转来的 onScroll：RNW 的 onScroll 按 scrollEventThrottle 节流，
    // 而且滚动停下 100ms 后会再补发一次（ScrollViewBase 的 handleScrollEnd），补发那次会落进抬手后的等待窗口、被当成惯性开始。
    // 同一个事件里先发 BeginDrag / MomentumBegin 再发 onScroll（同原生顺序）。
    // capture 监听会收到里面嵌套的滚动容器的 scroll（scroll 不冒泡但会经过捕获阶段）：只认本节点自己的，
    // 不然横向分页里的竖向列表一滚，分页也会以为自己被拖了
    const onNodeScroll = (e: Event) => {
      if (e.target !== node) return;
      const t = now();
      samples.current.push({ t, x: node.scrollLeft, y: node.scrollTop });
      if (samples.current.length > 20) samples.current.shift();
      if (phase.current === 'touching') {
        phase.current = 'dragging';
        emit('onScrollBeginDrag', scrollEvent(node, undefined, dragOrigin));
      } else if (phase.current === 'wheelPending') {
        phase.current = 'wheel';
        clearTimer();
        emit('onScrollBeginDrag', scrollEvent(node, undefined, dragOrigin));
        timer.current = setTimeout(settle, SETTLE_MS);
      } else if (phase.current === 'awaitMomentum') {
        phase.current = 'momentum';
        clearTimer();
        emit('onMomentumScrollBegin', scrollEvent(node));
        timer.current = setTimeout(settle, SETTLE_MS);
      } else if (phase.current === 'momentum' || phase.current === 'wheel' || phase.current === 'programmatic') {
        if (phase.current === 'programmatic') programmaticMoved.current = true;
        clearTimer();
        timer.current = setTimeout(settle, SETTLE_MS);
      }
      const throttle = Number(latest.current.scrollEventThrottle) || 0;
      const elapsed = t - lastScrollEmit.current;
      if (throttle <= FRAME_THROTTLE_MS || elapsed >= throttle - THROTTLE_TOLERANCE_MS) {
        emitScroll(node);
      } else if (trailingScroll.current == null) {
        // 节流跳过的这一下：到点补发最新位置，停下来时最后一个位置不会丢
        trailingScroll.current = setTimeout(() => emitScroll(node), throttle - elapsed);
      }
    };
    beginDrag.current = () => {
      clearTimer();
      phase.current = 'touching';
      samples.current = [];
      dragOrigin = { x: node.scrollLeft, y: node.scrollTop };
    };
    finishDrag.current = endDrag;
    node.addEventListener('touchstart', onTouchStart, { passive: true });
    node.addEventListener('touchend', onTouchEnd, { passive: true });
    node.addEventListener('touchcancel', onTouchEnd, { passive: true });
    node.addEventListener('wheel', onWheel, { passive: true });
    node.addEventListener('scroll', onNodeScroll, { passive: true, capture: true });
    return () => {
      node.removeEventListener('touchstart', onTouchStart);
      node.removeEventListener('touchend', onTouchEnd);
      node.removeEventListener('touchcancel', onTouchEnd);
      node.removeEventListener('wheel', onWheel);
      node.removeEventListener('scroll', onNodeScroll, { capture: true });
      detachTouchTarget();
      clearTimer();
      if (trailingScroll.current != null) clearTimeout(trailingScroll.current);
      trailingScroll.current = null;
    };
  }, [clearTimer, emit, emitScroll, node, settle]);

  const mouseDrag = props.horizontal === true && props.pagingEnabled !== true && props.scrollEnabled !== false;
  useEffect(() => {
    if (!node || !mouseDrag) return undefined;
    return attachMouseDragScroll(node, { onStart: () => beginDrag.current(), onEnd: () => finishDrag.current() });
  }, [node, mouseDrag]);

  // onScroll 由上面按 DOM scroll 事件发（见文件头），不交给 RNW（它节流、还会在停下后补发一次）
  return <RNWScrollView {...props} ref={setRef} onScroll={undefined} />;
});

// RNW 自带 ScrollView 的静态成员照搬，别处按 ScrollView.xxx 取的照常能用。
// RNW 的 ScrollView 本身也是 forwardRef 对象：$$typeof / render / displayName 是 React 认组件用的，不能拷，
// 拷了 render 就把本替身的渲染函数换成 RNW 的，替身等于没生效（2026-12-11 网页版顶栏照旧不收起）
WebScrollView.displayName = 'ScrollView';
for (const key of Object.keys(RNWScrollView)) {
  if (key === '$$typeof' || key === 'render' || key === 'displayName') continue;
  (WebScrollView as unknown as Record<string, unknown>)[key] = RNWScrollView[key];
}

export default WebScrollView;
