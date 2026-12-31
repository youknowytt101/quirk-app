/**
 * 底部面板的 web 实现（m2160 SheetContent；原生版见 AppSheet.tsx，导出和参数一致）。
 *
 * 不用 true-sheet 的 web 实现：它底下是 @gorhom/bottom-sheet 的 BottomSheetModal，内容经 @gorhom/portal 渲染到根部，
 * 调用处的 React context（导航、页面级 context）全部丢掉。这里用 react-dom 的 createPortal 挂到 #root
 * （web 版居中的手机宽度栏，public/index.html），context 照常传下去，面板和遮罩也落在栏内。
 *
 * 和原生版一致的：受控 visible / onClose；detents（'auto' 按内容高度，数字是可用高度的比例）、resize(下标)；
 * dimmed 遮罩；footer 贴面板底边；onDidPresent / onDidDismiss；面板计数（sheetStore）；
 * 「有面板正在关就等它关完再弹」（pendingDismiss）；onPositionWorklet（面板顶边离栏顶的距离）。
 * web 上的关闭方式：点遮罩、按 Esc（最上层面板先给 onBackPress）；dismissible false 时都关不掉。
 * 手机上可以往下拖动关闭（2026-12-10，见下面 dragRef）；不做往上拖改高度（onDragBegin / onDragChange / onDragEnd 不会触发，scrollableOptions 不起作用），
 * 改高度只走 controlRef.resize。
 */
import type { PositionChangeEventPayload, SheetDetent, TrueSheetProps } from '@lodev09/react-native-true-sheet';
import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Pressable, StyleSheet as RNStyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle, type ViewInstance } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { borderRadius, colors } from '@quirk/tokens/tokens';
import { addPriorityBackListener } from '../platform/web/backHandler';
import { useSheetStore } from '../state/sheetStore';
import { GLASS_PANEL_INSET, GlassPanelBackdrop } from './GlassPanelBackdrop';
import { useWebVerticalPull } from './useWebVerticalPull';
import { MOTION_DURATION, MOTION_EASING } from '../theme/motion';

export type SheetPositionWorklet = (payload: PositionChangeEventPayload) => void;

export type AppSheetControl = { resize: (index: number) => Promise<void> };

/** 滑入时长和缓动（原生滑入是 BottomSheetBehavior 自己的减速归位，同量级）；拖动松手弹回也用这一档 */
const SLIDE_MS = MOTION_DURATION.slow;
const SLIDE_EASING = MOTION_EASING.decelerate;
/**
 * 滑出（关闭）：同 true-sheet 安卓的 animateDismiss（DISMISS_DURATION 200ms、AccelerateInterpolator 即 t²，越走越快），
 * 遮罩跟着面板位置变淡，所以用同一时长和缓动
 */
const DISMISS_MS = MOTION_DURATION.base;
const DISMISS_EASING = MOTION_EASING.accelerate;
/** 遮罩颜色（原生 dimmed 的默认遮罩） */
const DIM_COLOR = colors.light.scrim;
/** 面板上圆角（同原生版传的 cornerRadius） */
const SHEET_CORNER_RADIUS = borderRadius.xxl;
/** 往下拖动：判定距离、松手关闭的位移比例（相对面板高度）和速度（px/s） */
const DRAG_DECISION_DISTANCE = 6;
const DRAG_CLOSE_RATIO = 0.3;
const DRAG_CLOSE_VELOCITY = 800;
/** 等一个面板关闭的上限 */
const DISMISS_WAIT_MAX_MS = 800;

/** 最近一次由代码发起的面板关闭；新的 present 排在它后面 */
let pendingDismiss: Promise<unknown> = Promise.resolve();

/** 打开着的面板，后开的在最后；Esc 只交给最上层 */
const openStack: symbol[] = [];

/** web 上没有软键盘事件可等：有输入框聚焦就让它失焦，直接往下走 */
export function afterKeyboardHidden(): Promise<void> {
  const active = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) active.blur();
  return Promise.resolve();
}

export function openAfterKeyboardHidden(open: () => void) {
  void afterKeyboardHidden().then(open);
}

export function afterSheetsDismissed(fn: () => void) {
  pendingDismiss.then(fn, fn);
}

function portalHost(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.getElementById('root') ?? document.body;
}

export function AppSheet({
  visible,
  onClose,
  detents = ['auto'],
  floating = false,
  dimmed = true,
  contentStyle,
  bottomInset = true,
  scrollable,
  onDidPresent,
  onDidDismiss,
  footer,
  footerBackdrop = true,
  controlRef,
  onPositionWorklet,
  dismissible,
  draggable,
  onBackPress,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  detents?: SheetDetent[];
  /** 浮起的毛玻璃弹层，见原生版。网页的毛玻璃能模糊背后的任何东西，不用换实底 */
  floating?: boolean;
  dimmed?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  bottomInset?: boolean;
  scrollable?: boolean;
  onDidPresent?: () => void;
  onDidDismiss?: () => void;
  footer?: ReactElement;
  footerBackdrop?: boolean;
  scrollableOptions?: TrueSheetProps['scrollableOptions'];
  controlRef?: MutableRefObject<AppSheetControl | null>;
  onDragBegin?: TrueSheetProps['onDragBegin'];
  onDragChange?: TrueSheetProps['onDragChange'];
  onDragEnd?: TrueSheetProps['onDragEnd'];
  onPositionWorklet?: SheetPositionWorklet;
  dismissible?: boolean;
  draggable?: boolean;
  onBackPress?: () => boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height: containerHeight } = useWindowDimensions();
  /** 当前这次弹出的令牌：0 = 没挂上；每次弹出取新值，滑入 effect 跟着它跑（关了马上再开，批量更新里也是不同的值） */
  const [shownToken, setShownToken] = useState(0);
  const mounted = shownToken !== 0;
  /** 关闭分支要读的「现在挂着没有」，不能读闭包里的 state */
  const mountedRef = useRef(false);
  /** 最近一次发起弹出的令牌；等 pendingDismiss 的打开链醒来时核对自己还是不是最新的那次 */
  const openToken = useRef(0);
  const [detentIndex, setDetentIndex] = useState(0);
  const detent = detents[Math.min(detentIndex, detents.length - 1)] ?? 'auto';
  // 可用高度 = 栏高减顶部安全区：面板顶边不进状态栏，同 true-sheet 的 maxAvailableHeight（realScreenHeight - topInset）。
  // 数字档位按栏高的比例算（同原生 detent × screenHeight），再按可用高度封顶——不封顶的话满档面板在 iOS 主屏幕模式
  // （状态栏透明、页面从屏幕最顶上开始）会盖住电量那一行（2026-12-11 用户：首页频道面板盖住状态栏）。
  // 'auto' 的可滚动面板按可用高度撑满（原生是内容高度、上限可用高度；web 的滚动容器量不出内容高度）
  const availableHeight = containerHeight - insets.top;
  const fixedHeight = typeof detent === 'number' ? Math.min(Math.round(detent * containerHeight), availableHeight) : scrollable ? availableHeight : null;

  /** 面板相对停靠位置的下移量：containerHeight = 完全在栏外，0 = 停稳 */
  const offset = useSharedValue(containerHeight);
  const dim = useSharedValue(0);
  const sheetHeight = useSharedValue(0);
  /** 按内容高度的面板：内容自然高度，和换内容时的高度过渡值（-1 = 不限高，跟内容走；见 onContentLayout） */
  const contentHeight = useSharedValue(0);
  const animatedHeight = useSharedValue(-1);

  const presented = useRef(false);
  const counted = useRef(false);
  const stackId = useRef(Symbol('sheet'));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // 登录弹层要弹出时关掉所有面板（state/sheetStore requestCloseAll）：按用户关闭处理，调用方把 visible 置 false
  const closeAllRequest = useSheetStore((st) => st.closeAllRequest);
  const seenCloseAll = useRef(closeAllRequest);
  useEffect(() => {
    if (closeAllRequest === seenCloseAll.current) return;
    seenCloseAll.current = closeAllRequest;
    if (visible) onCloseRef.current();
  }, [closeAllRequest, visible]);
  const onDidDismissRef = useRef(onDidDismiss);
  onDidDismissRef.current = onDidDismiss;
  const onDidPresentRef = useRef(onDidPresent);
  onDidPresentRef.current = onDidPresent;
  const onBackPressRef = useRef(onBackPress);
  onBackPressRef.current = onBackPress;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;

  if (controlRef) {
    controlRef.current = {
      resize: (index) => {
        setDetentIndex(Math.max(0, Math.min(detents.length - 1, index)));
        return Promise.resolve();
      },
    };
  }

  const markPresented = useCallback(() => {
    if (!counted.current) {
      counted.current = true;
      useSheetStore.getState().sheetDidPresent();
    }
    onDidPresentRef.current?.();
  }, []);

  /** 滑出放完：token 是滑出开始时的弹出令牌；这期间又弹出过（令牌变了）就只结掉计数，不卸载 */
  const markDismissed = useCallback(
    (token: number) => {
      if (counted.current) {
        counted.current = false;
        useSheetStore.getState().sheetDidDismiss();
      }
      if (token !== openToken.current) return;
      const i = openStack.indexOf(stackId.current);
      if (i >= 0) openStack.splice(i, 1);
      mountedRef.current = false;
      // 高度清零：下次弹出的内容可能不一样高，滑入起点要等新面板自己的 onLayout（见 slideIn）
      sheetHeight.set(0);
      contentHeight.set(0);
      animatedHeight.set(-1);
      setShownToken(0);
    },
    [sheetHeight, contentHeight, animatedHeight],
  );

  /** 滑出，放完 resolve */
  const slideOut = useCallback(
    () =>
      new Promise<void>((resolve) => {
        const token = openToken.current;
        const done = () => {
          markDismissed(token);
          resolve();
        };
        // 滑到面板顶边刚好出栏（面板高度处），同滑入的起点；还没量到高度就退到栏高
        const height = sheetHeight.get();
        dim.set(withTiming(0, { duration: DISMISS_MS, easing: DISMISS_EASING }));
        offset.set(
          withTiming(height > 0 ? height : containerHeight, { duration: DISMISS_MS, easing: DISMISS_EASING }, (finished) => {
            if (finished) runOnJS(done)();
          }),
        );
      }),
    [containerHeight, dim, markDismissed, offset, sheetHeight],
  );

  /** 用户关（遮罩 / Esc）：滑出后通知调用方，和原生 onDidDismiss 里 presented 为真的分支一致 */
  const dismissByUser = useCallback(() => {
    if (!presented.current) return;
    presented.current = false;
    void slideOut().then(() => {
      onCloseRef.current();
      onDidDismissRef.current?.();
    });
  }, [slideOut]);

  // 卸载时计数不残留
  useEffect(
    () => () => {
      if (counted.current) {
        counted.current = false;
        useSheetStore.getState().sheetDidDismiss();
      }
      const i = openStack.indexOf(stackId.current);
      if (i >= 0) openStack.splice(i, 1);
    },
    [],
  );

  useEffect(() => {
    if (visible && !presented.current) {
      presented.current = true;
      openToken.current += 1;
      const token = openToken.current;
      Promise.resolve()
        .then(() => pendingDismiss)
        .then(() => {
          // 等的这段时间里被关掉、或又开了一次（以最新那次为准）
          if (!presented.current || token !== openToken.current) return;
          setDetentIndex(0);
          if (!mountedRef.current) offset.set(containerHeight);
          if (!openStack.includes(stackId.current)) openStack.push(stackId.current);
          mountedRef.current = true;
          setShownToken(token);
        });
    } else if (!visible && presented.current) {
      presented.current = false;
      const dismissing = afterKeyboardHidden().then(() => (mountedRef.current ? slideOut() : undefined));
      const capped = Promise.race([dismissing, new Promise((resolve) => setTimeout(resolve, DISMISS_WAIT_MAX_MS))]);
      pendingDismiss = pendingDismiss.then(() => capped);
      void capped.then(() => onDidDismissRef.current?.());
    }
    // slideOut 只在关闭分支读当时的值；不随它重跑
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // 每次弹出（令牌变了）都滑入。起点是面板自身高度（面板顶边刚好在栏底，同原生），不是栏高：
  // 从栏高滑的话，面板矮时前大半段都在栏外，看着像停顿一下才猛地冒出来、遮罩却早已在变暗（2026-12-11）。
  // 面板高度要等首次 onLayout 才有，所以弹出和量到高度两边都调 slideIn，两样都齐了才开始
  const slideInPending = useRef(false);
  const slideIn = useCallback(() => {
    const height = sheetHeight.get();
    if (!slideInPending.current || height <= 0 || !presented.current) return;
    slideInPending.current = false;
    // 关到一半又弹出：从当前位置接着滑回来；从栏外（刚挂上）则先放到面板高度处
    offset.set(Math.min(offset.get(), height));
    // 遮罩随面板位置变化（同原生 updateDimAmount），用同一时长和缓动
    dim.set(withTiming(1, { duration: SLIDE_MS, easing: SLIDE_EASING }));
    offset.set(
      withTiming(0, { duration: SLIDE_MS, easing: SLIDE_EASING }, (finished) => {
        if (finished) runOnJS(markPresented)();
      }),
    );
  }, [dim, offset, sheetHeight, markPresented]);
  useEffect(() => {
    if (shownToken === 0 || !presented.current) return;
    slideInPending.current = true;
    slideIn();
  }, [shownToken, slideIn]);

  // 返回（Esc、浏览器返回 / 手机返回手势，对应安卓返回键）：只交给最上层的面板。和原生一致：先问 onBackPress（返回 true = 处理掉了，不关），
  // 能关就关；dismissible false 时收回到第一档。浏览器返回走 BackHandler 的优先监听（platform/web/backHandler.ts，先于页面自己的监听，
  // 同安卓面板在原生层先拦返回键），按 openStack 只认最上层的面板。dismissByUser 从 ref 读，面板高度变了不重新注册
  const dismissByUserRef = useRef(dismissByUser);
  dismissByUserRef.current = dismissByUser;
  useEffect(() => {
    if (!mounted) return undefined;
    // 已经在关（滑出中）的面板不再接返回：它还在 openStack 顶上，接了就白白吞掉这次返回
    const isTop = () => presented.current && openStack[openStack.length - 1] === stackId.current;
    const back = () => {
      if (onBackPressRef.current?.() === true) return;
      if (dismissibleRef.current !== false) dismissByUserRef.current();
      else setDetentIndex(0);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !isTop()) return;
      back();
    };
    window.addEventListener('keydown', onKey);
    const removeBack = addPriorityBackListener(() => {
      if (!isTop()) return false;
      back();
      return true;
    });
    return () => {
      window.removeEventListener('keydown', onKey);
      removeBack();
    };
  }, [mounted]);

  // 面板位置（顶边离栏顶的距离），给跟着面板走的动画
  const positionWorklet = onPositionWorklet;
  const detentValue = typeof detent === 'number' ? detent : 0;
  useAnimatedReaction(
    () => containerHeight - sheetHeight.get() + offset.get(),
    (position, previous) => {
      if (positionWorklet && position !== previous) positionWorklet({ index: detentIndex, position, detent: detentValue, realtime: true });
    },
    [positionWorklet, containerHeight, detentIndex, detentValue],
  );

  // 按内容高度的面板弹出以后换了内容（新建元素面板里点链接 / 合集行，2026-12-13）：高度从旧值过渡到新值，
  // 同原生 auto 档位内容变高时 setPeekHeight 带动画，不一下跳过去。-1 = 不限高（跟内容走）
  const heightClipNode = useRef<HTMLElement | null>(null);
  /** 量内容自然高度的那一层：不随裁剪框收缩（measured 样式），裁剪框在过渡中多高都量到内容本身的高度 */
  const contentNode = useRef<HTMLElement | null>(null);
  const onContentLayout = (height: number) => {
    const previous = contentHeight.get();
    contentHeight.set(height);
    // 第一次量到、高度没变、还没滑入放完（滑入从面板高度处起步，不另做高度动画）都直接跟内容走
    if (previous <= 0 || previous === height || !counted.current) return;
    const from = animatedHeight.get() >= 0 ? animatedHeight.get() : previous;
    // ResizeObserver 在这一帧绘制前回调，Reanimated 却要下一帧才写样式：先直接把旧高度钉到 DOM 上，
    // 新内容不会按新高度先露一帧再被拉回
    if (heightClipNode.current) heightClipNode.current.style.height = `${from}px`;
    animatedHeight.set(from);
    animatedHeight.set(
      withTiming(height, { duration: SLIDE_MS, easing: SLIDE_EASING }, (finished) => {
        if (finished) animatedHeight.set(-1);
      }),
    );
  };
  // 不用 onLayout：RN-web 的 onLayout 要晚一帧才回调，新内容会按新高度先露一帧。直接挂 ResizeObserver，
  // 回调在布局之后、绘制之前（2026-12-13 网页版实测：量到的若是会跟着裁剪框收缩的那层，过渡会一路追到 0，看着像先收起再弹出）
  const onContentLayoutRef = useRef(onContentLayout);
  onContentLayoutRef.current = onContentLayout;
  useEffect(() => {
    const node = contentNode.current;
    if (!mounted || node == null || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => onContentLayoutRef.current(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, [mounted]);
  const heightStyle = useAnimatedStyle(() => (animatedHeight.get() < 0 ? { height: 'auto' } : { height: animatedHeight.get() }));

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.get() }));

  // 手机上往下拖面板（同原生下拉关闭）：跟手下移、遮罩跟着变淡；松手超过面板高度的 DRAG_CLOSE_RATIO 或速度够快就关，
  // 否则弹回。按在可滚动内容上、而内容没在顶部时交给内容自己滚；draggable false 时不拖；dismissible false 时只能弹回
  const sheetNode = useRef<HTMLElement | null>(null);
  const dragRef = useWebVerticalPull({
    decisionDistance: DRAG_DECISION_DISTANCE,
    shouldActivate: (dx, dy, target) => {
      // 只在面板完全滑入后、关闭开始前能拖（counted = 滑入放完已计数）：拖动会改 offset、打断正在放的滑入 / 滑出，
      // 它们放完的回调（markPresented / markDismissed）就不会执行，面板计数错、或关到一半卡住
      if (!presented.current || !counted.current) return false;
      if (draggable === false || dy <= 0 || Math.abs(dy) <= Math.abs(dx)) return false;
      for (let el = target as HTMLElement | null; el != null && el !== sheetNode.current; el = el.parentElement) {
        if (el.scrollTop > 0) return false;
      }
      return true;
    },
    onMove: (dy) => {
      const down = Math.max(0, dy);
      offset.set(down);
      dim.set(1 - Math.min(1, down / Math.max(1, sheetHeight.get())));
    },
    onEnd: (dy, velocityY) => {
      const close = dismissibleRef.current !== false && (dy > sheetHeight.get() * DRAG_CLOSE_RATIO || velocityY > DRAG_CLOSE_VELOCITY);
      if (close) {
        dismissByUser();
        return;
      }
      offset.set(withTiming(0, { duration: SLIDE_MS, easing: SLIDE_EASING }));
      dim.set(withTiming(1, { duration: SLIDE_MS }));
    },
  });
  const sheetRef = useCallback(
    (view: ViewInstance | null) => {
      sheetNode.current = view as unknown as HTMLElement | null;
      dragRef?.(view);
    },
    [dragRef],
  );

  const host = portalHost();
  if (!mounted || host == null) return null;

  const fill = scrollable === true || fixedHeight != null;
  const clipped = (
    <Animated.View
      ref={(view: ViewInstance | null) => {
        heightClipNode.current = view as unknown as HTMLElement | null;
      }}
      style={[styles.heightClip, heightStyle]}
    >
      <View
        ref={(view: ViewInstance | null) => {
          contentNode.current = view as unknown as HTMLElement | null;
        }}
        style={styles.measured}
      >
        <GestureHandlerRootView style={styles.fit}>
          {floating ? (
            <View style={contentStyle}>{children}</View>
          ) : (
            <View style={[styles.content, { paddingBottom: bottomInset ? insets.bottom : 0 }, contentStyle]}>{children}</View>
          )}
        </GestureHandlerRootView>
      </View>
    </Animated.View>
  );

  return createPortal(
    <View style={styles.overlay} pointerEvents="box-none">
      {dimmed ? <Animated.View pointerEvents="none" style={[styles.dim, dimStyle]} /> : null}
      {/* dimmed false：后面的页面要点得到（图片页 / 视频页面板上沿的钮），点哪里收面板由页面自己定 */}
      {dimmed ? (
        <Pressable
          style={RNStyleSheet.absoluteFill}
          accessibilityRole="button"
          onPress={() => {
            if (dismissibleRef.current !== false) dismissByUser();
          }}
        />
      ) : null}
      <Animated.View
        ref={sheetRef}
        style={[
          styles.sheet,
          floating ? styles.sheetFloating : null,
          fixedHeight != null ? { height: fixedHeight } : { maxHeight: availableHeight },
          sheetStyle,
        ]}
        onLayout={(e) => {
          sheetHeight.set(e.nativeEvent.layout.height);
          slideIn();
        }}
      >
        {floating ? null : <GlassPanelBackdrop shape="docked" />}
        {fill ? (
          <GestureHandlerRootView style={styles.flex}>
            <View style={[styles.content, { paddingBottom: bottomInset ? insets.bottom : 0 }, styles.flex, contentStyle]}>{children}</View>
          </GestureHandlerRootView>
        ) : floating ? (
          <View style={[styles.floating, { marginBottom: insets.bottom + GLASS_PANEL_INSET }]}>
            <GlassPanelBackdrop />
            <View style={styles.floatingBody}>{clipped}</View>
          </View>
        ) : (
          clipped
        )}
        {footer ? (
          <View style={styles.footer}>
            {footerBackdrop ? <GlassPanelBackdrop shape="footer" /> : null}
            {footer}
          </View>
        ) : null}
      </Animated.View>
    </View>,
    host,
  );
}

const styles = StyleSheet.create((theme) => ({
  overlay: { ...RNStyleSheet.absoluteFill, zIndex: 1000 },
  dim: { ...RNStyleSheet.absoluteFill, backgroundColor: DIM_COLOR },
  // 面板本体铺面板色、上圆角（同原生 TrueSheet 的 backgroundColor + cornerRadius），content 的 marginTop 那条也是面板色
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: SHEET_CORNER_RADIUS,
    borderTopRightRadius: SHEET_CORNER_RADIUS,
    overflow: 'hidden',
  },
  sheetFloating: { borderTopLeftRadius: 0, borderTopRightRadius: 0, overflow: 'visible' },
  floating: { marginHorizontal: GLASS_PANEL_INSET, borderRadius: theme.borderRadius.xxl, flexShrink: 1 },
  floatingBody: { borderRadius: theme.borderRadius.xxl, overflow: 'hidden', flexShrink: 1 },
  flex: { flex: 1 },
  fit: { flex: 0 },
  // 高度过渡时裁掉超出的部分。用 clip 不用 hidden：hidden 是滚动容器，过渡途中新内容里的输入框自动聚焦会把它滚上去
  heightClip: { overflow: 'clip' as 'hidden' },
  // 裁剪框里的内容保持自然高度、不跟着裁剪框收缩（超出的部分由裁剪框裁掉）
  measured: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  content: {
    borderTopLeftRadius: theme.borderRadius.xxl,
    borderTopRightRadius: theme.borderRadius.xxl,
    marginTop: theme.spacing.sm,
    overflow: 'hidden',
  },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0 },
}));
