/**
 * 底部面板（m2160 SheetContent）：参考版用 @lodev09/react-native-true-sheet 3.10.x（原生 BottomSheet），这里同版本。
 *
 * 参考版传给 TrueSheetView 的参数：
 * - detents 默认 ['auto']（按内容高度）、grabber false（本版不画抓手）、elevation 0、
 *   insetAdjustment 'never'（面板延伸到导航栏下，底部安全区由内容 paddingBottom 补）、dimmed 默认 true
 * - uniProps：backgroundColor = colors.surfaceSheet（本版 2026-12-23 起透明，底是 GlassPanelBackdrop）；cornerRadius 不传 → 库默认 16dp
 *   （参考版录屏量到面板圆角 ≈ 42px = 16dp）
 * - 本版 2026-12-23：贴边面板的上圆角统一 xxl；短内容用 floating
 * - 内容 View 样式 content：sheetBackground、marginTop spacing.sm、paddingBottom 底部安全区
 * 动画全部交给原生：遮罩整屏淡入、面板从底部滑入，可下拉 / 点遮罩 / 返回键关闭。
 *
 * 用法：受控 visible；用户手势关闭时回调 onClose，调用方把 visible 置 false。
 */
import { TrueSheet, type PositionChangeEvent, type PositionChangeEventPayload, type SheetDetent, type TrueSheetProps } from '@lodev09/react-native-true-sheet';
import { useEffect, useRef, useState, type MutableRefObject, type ReactElement, type ReactNode } from 'react';
import { BackHandler, Keyboard, View, type EmitterSubscription, type StyleProp, type ViewStyle } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useEvent, useHandler } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useSheetStore } from '../state/sheetStore';
import { rootBlurTarget } from '../theme/rootBlurTarget';
import { GLASS_PANEL_INSET, GlassPanelBackdrop } from './GlassPanelBackdrop';

/** 面板位置事件走 UI 线程时用的壳（见 onPositionWorklet） */
const AnimatedTrueSheet = Animated.createAnimatedComponent(TrueSheet);

export type SheetPositionWorklet = (payload: PositionChangeEventPayload) => void;

/**
 * 面板位置每帧回调的 UI 线程版：TrueSheet 的 onPositionChange 是原生 direct event，
 * 经 Reanimated 的 useEvent 注册后由 UI 线程直接派发，不过 JS 线程。
 * 跟着面板位置走的动画必须这样接：JS 线程这会儿正忙（面板里的评论在取数据、后面的页面在重渲染），
 * 走 JS 的回调会一卡一跳（2026-12-03 用户反馈元素页评论面板展开卡顿）。
 * 自己写一份而不是用库的 ReanimatedTrueSheet：那个要配 ReanimatedTrueSheetProvider、
 * 还会把 position / index / detent 三个共享值都算一遍，这里只要 position。
 */
const noopPositionWorklet: SheetPositionWorklet = () => {
  'worklet';
};

function usePositionChangeWorklet(onPosition: SheetPositionWorklet | undefined) {
  // useHandler 只收 worklet，没传的面板给一个空 worklet（没包 Animated 壳的面板根本不会注册这个事件）
  const worklet = onPosition ?? noopPositionWorklet;
  const { doDependenciesDiffer } = useHandler({ onPositionChange: worklet }, [worklet]);
  return useEvent<PositionChangeEvent>(
    (event) => {
      'worklet';
      if (event.eventName.endsWith('onPositionChange')) worklet(event);
    },
    ['onPositionChange'],
    doDependenciesDiffer,
  );
}

/** 等一个面板关闭的上限（正常收起动画约 200 ~ 300ms） */
const DISMISS_WAIT_MAX_MS = 800;

/** 等键盘收完的上限（正常收起约 250ms）：键盘事件没来也照样往下走 */
const KEYBOARD_HIDE_MAX_MS = 320;

/** 最近一次由代码发起的面板关闭；新的 present 排在它后面 */
let pendingDismiss: Promise<unknown> = Promise.resolve();

/**
 * 键盘开着就先收键盘、等它收完再继续（收不干净最多等 KEYBOARD_HIDE_MAX_MS），没开着直接过。
 *
 * 面板滑出前必须这样：TrueSheet 的 dismiss() 自己会收键盘，而收键盘的 keyboardWillHide 又去重算面板档位和遮罩
 * （TrueSheetViewController：isKeyboardDismissProgrammatic 时仍 setupSheetDetents + updateDimAmount），
 * 这一下正好压在滑出动画上，面板高度和遮罩各跳一帧（2026-12-03 用户反馈发帖弹窗收起时抖动）。
 * 键盘先收完，滑出时就没有这次重算。AppSheet 的关闭路径统一走它，所有面板一视同仁。
 */
export function afterKeyboardHidden(): Promise<void> {
  if (!Keyboard.isVisible()) return Promise.resolve();
  return new Promise<void>((resolve) => {
    let sub: EmitterSubscription | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      sub?.remove();
      sub = null;
      if (timer != null) clearTimeout(timer);
      timer = null;
      resolve();
    };
    sub = Keyboard.addListener('keyboardDidHide', finish);
    timer = setTimeout(finish, KEYBOARD_HIDE_MAX_MS);
    Keyboard.dismiss();
  });
}

/**
 * 在当前面板上面再开一层（相册 / 选择受众 / 选人 / 链接 / 规则这类）：先把键盘收完再开。
 * 不收的话键盘压在新面板上面挡住它的底部按钮，而且新面板量档位时键盘正在收，首帧高度会错一次。
 */
export function openAfterKeyboardHidden(open: () => void) {
  void afterKeyboardHidden().then(open);
}

/**
 * 等当前正在关闭的面板都关完再执行（m2160 safeDismissSheetRef 返回的 Promise：
 * m2109 菜单项 dismissOnPress false，动作里先 await 关菜单再复制链接 / 分享 / 跳转）。
 * 要在面板 visible=false 的那次提交之后调用（父组件 effect 里），子组件的关闭 effect 先跑、已登记 pendingDismiss。
 */
export function afterSheetsDismissed(fn: () => void) {
  pendingDismiss.then(fn, fn);
}

/** 不是原生面板的弹层（OverlaySheet）关闭时也登记进来，排在后面的动作照样等它收完 */
export function trackSheetDismiss(done: Promise<unknown>) {
  const capped = Promise.race([done, new Promise((resolve) => setTimeout(resolve, DISMISS_WAIT_MAX_MS))]);
  pendingDismiss = pendingDismiss.then(() => capped);
}

export type AppSheetControl = { resize: (index: number) => Promise<void> };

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
  scrollableOptions,
  controlRef,
  onDragBegin,
  onDragChange,
  onDragEnd,
  onPositionWorklet,
  dismissible,
  draggable,
  onBackPress,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  detents?: SheetDetent[];
  /**
   * 浮起的弹层（2026-12-23，DESIGN.md 3.6）：四边离屏幕 8、圆角 xxl、按内容高；不传是贴边。
   * 两种都是毛玻璃底：原生面板画在同一个窗口里，能模糊主栈（theme/rootBlurTarget）；盖在另一个面板上面时模糊不到那个面板，换成同色实底
   */
  floating?: boolean;
  dimmed?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** 内容底部是否补底部安全区（原 content 的 paddingBottom） */
  bottomInset?: boolean;
  scrollable?: boolean;
  onDidPresent?: () => void;
  /**
   * 面板完全收起（收起动画放完）：手势 / 遮罩 / 返回键关的、调用方把 visible 置 false 关的都发一次。
   * 代码关时最多等 KEYBOARD_HIDE_MAX_MS + DISMISS_WAIT_MAX_MS（还没弹出就被关、原生不回调的情况也会发）
   */
  onDidDismiss?: () => void;
  /**
   * 固定在面板底部的内容（TrueSheet footer）：原生把它摆在面板底边，键盘弹出时顶到键盘上面
   * （元素互动面板的评论输入栏，2026-11-27）。底部安全区由调用方自己补
   */
  footer?: ReactElement;
  /** false：footer 后面不垫底，内容从它周围露出来（评论面板的胶囊输入框浮在列表上） */
  footerBackdrop?: boolean;
  /** 可滚动面板的选项（scrollingExpandsSheet false：滚内容不展开面板，只有拖顶部拖动区才展开；元素互动面板用） */
  scrollableOptions?: TrueSheetProps['scrollableOptions'];
  /** 调用方要用代码改高度时传（resize(detent 下标)；元素互动面板的输入栏拖动展开） */
  controlRef?: MutableRefObject<AppSheetControl | null>;
  /** 拖动开始 / 过程中 / 结束（结束是松手后吸附到档位以后才发，position 是 dp，面板顶边离屏幕顶的距离） */
  onDragBegin?: TrueSheetProps['onDragBegin'];
  onDragChange?: TrueSheetProps['onDragChange'];
  onDragEnd?: TrueSheetProps['onDragEnd'];
  /**
   * 面板位置每帧回调（滑入 / 滑出动画和拖动都发），**worklet，跑在 UI 线程**：
   * payload.position 是面板顶边离屏幕顶的距离（dp，也就是面板上面还剩多少），
   * realtime=false 表示这一下不是实时的（配置变化等），由调用方自己补动画。
   * 元素互动面板用它把后面的主内容区按比例缩小（2026-12-03）
   */
  onPositionWorklet?: SheetPositionWorklet;
  /** false：下拉 / 点遮罩 / 返回键都关不掉，只能代码关（发帖弹窗：有内容要先问存不存草稿） */
  dismissible?: boolean;
  /** false：面板不能拖动改高度 */
  draggable?: boolean;
  /** 安卓返回键（面板在最上层时才收到）；返回 true 表示处理掉了，面板不关 */
  onBackPress?: () => boolean;
  children: ReactNode;
}) {
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const ref = useRef<TrueSheet>(null);
  if (controlRef) controlRef.current = { resize: (index) => ref.current?.resize(index).catch(() => {}) ?? Promise.resolve() };
  const presented = useRef(false);
  /** 弹出时下面还压着别的面板 */
  const [overSheet, setOverSheet] = useState(false);
  /** 底只在开着时挂：一直挂着的面板（频道管理）早就挂上的话，那时主栈的模糊目标还没好，也白白占着一层实时模糊 */
  const [shown, setShown] = useState(visible);
  if (visible && !shown) setShown(true);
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
  // 返回键自己接：库的 onBackPress 返回什么都会接着关面板。监听后加的先收到，所以要在库弹出后加自己的监听之后再加（onDidPresent 里）
  const onBackPressRef = useRef(onBackPress);
  onBackPressRef.current = onBackPress;
  const backSub = useRef<{ remove: () => void } | null>(null);
  const dropBack = () => {
    backSub.current?.remove();
    backSub.current = null;
  };
  useEffect(() => dropBack, []);
  // m2160 SheetContent：onDidPresent 时未计入就 sheetDidPresent；onDidDismiss 时已计入就 sheetDidDismiss；
  // 卸载时仍计入也 sheetDidDismiss（t5 effect cleanup / t8 / t9），保证计数不残留
  const counted = useRef(false);
  useEffect(
    () => () => {
      if (counted.current) {
        counted.current = false;
        useSheetStore.getState().sheetDidDismiss();
      }
    },
    [],
  );

  useEffect(() => {
    if (visible && !presented.current) {
      presented.current = true;
      // m2109 ElementMenuSheet：菜单里点 Report 先关菜单，在菜单的 onDidDismiss 里才 present 举报面板。
      // 这里统一成：有面板正在关闭时，等它完全关掉再弹新面板（参考版录屏：菜单约 200ms 收起后举报面板带遮罩弹出）
      // 先让出一个微任务：同一次提交里别的面板的关闭 effect 可能排在后面，要等它登记完 pendingDismiss
      Promise.resolve()
        .then(() => pendingDismiss)
        .then(() => {
          if (!presented.current) return;
          setOverSheet(useSheetStore.getState().openSheetCount > 0);
          ref.current?.present().catch(() => {
            presented.current = false;
          });
        });
    } else if (!visible && presented.current) {
      presented.current = false;
      // 先收键盘再滑出，避免原生在滑出动画里重算档位 / 遮罩造成的抖动（afterKeyboardHidden 注释里有原因）
      const dismissing = afterKeyboardHidden().then(() => ref.current?.dismiss().catch(() => {}));
      // 还没真正弹出就被关掉时，原生 dismiss() 可能永远不 resolve，整条 pendingDismiss 链卡死、之后所有面板都弹不出来
      // （2026-11-23 群设置里连点菜单项 + 退群确认实测卡住）；最多等 KEYBOARD_HIDE_MAX_MS + DISMISS_WAIT_MAX_MS
      const capped = Promise.race([dismissing, new Promise((resolve) => setTimeout(resolve, KEYBOARD_HIDE_MAX_MS + DISMISS_WAIT_MAX_MS))]);
      pendingDismiss = pendingDismiss.then(() => capped);
      void capped.then(() => onDidDismissRef.current?.());
    }
  }, [visible]);

  const fill = scrollable === true || !detents.includes('auto');
  // 位置回调要走 UI 线程的面板才包 Animated 壳（Reanimated 要在原生视图上注册事件），其余面板照旧
  const positionHandler = usePositionChangeWorklet(onPositionWorklet);
  const Sheet = (onPositionWorklet ? AnimatedTrueSheet : TrueSheet) as typeof TrueSheet;

  return (
    <Sheet
      ref={ref}
      detents={detents}
      grabber={false}
      elevation={0}
      cornerRadius={floating ? 0 : theme.borderRadius.xxl}
      insetAdjustment="never"
      dimmed={dimmed}
      // 底由里面的 GlassPanelBackdrop 画
      backgroundColor="transparent"
      // 库只有 scrollable 时才让内容容器铺满面板（TrueSheet.js：scrollableContainer absoluteFill + content flex 1），
      // 固定比例高度的面板（新建合集 [1]）要撑满也走这条
      scrollable={fill}
      footer={
        footer ? (
          // footer 是另一个原生根：里面的手势库按钮要自己的根才点得动
          <GestureHandlerRootView style={styles.fit}>
            {shown && footerBackdrop ? <GlassPanelBackdrop shape="footer" blurTarget={rootBlurTarget} solid={overSheet} /> : null}
            {footer}
          </GestureHandlerRootView>
        ) : undefined
      }
      scrollableOptions={scrollableOptions}
      onDragBegin={onDragBegin}
      onDragChange={onDragChange}
      onDragEnd={onDragEnd}
      onPositionChange={onPositionWorklet ? (positionHandler as unknown as TrueSheetProps['onPositionChange']) : undefined}
      dismissible={dismissible}
      draggable={draggable}
      onDidPresent={() => {
        if (!counted.current) {
          counted.current = true;
          useSheetStore.getState().sheetDidPresent();
        }
        dropBack();
        backSub.current = BackHandler.addEventListener('hardwareBackPress', () => presented.current && onBackPressRef.current?.() === true);
        onDidPresent?.();
      }}
      onDidDismiss={() => {
        dropBack();
        setShown(false);
        if (counted.current) {
          counted.current = false;
          useSheetStore.getState().sheetDidDismiss();
        }
        // 手势 / 遮罩 / 返回键关闭：通知调用方；调用方自己置 false 触发的关闭不重复回调
        if (presented.current) {
          presented.current = false;
          onCloseRef.current();
          onDidDismissRef.current?.();
        }
      }}
    >
      {/* 面板内 RNGH 手势（价格滑杆等）需要自己的根。GestureHandlerRootView 默认 flex 1，
          在 auto 高度的原生容器里会塌成 0 高、不触发 onMount，present() 一直挂起（实测），所以 auto 高度改 flex 0；
          固定比例高度（如新建合集 [1]）或可滚动面板要撑满，仍用 flex 1 */}
      <GestureHandlerRootView style={fill ? styles.flex : styles.fit}>
        {floating ? (
          <View style={[styles.floating, { marginBottom: insets.bottom + GLASS_PANEL_INSET }]}>
            {shown ? <GlassPanelBackdrop blurTarget={rootBlurTarget} solid={overSheet} /> : null}
            <View style={[styles.floatingBody, contentStyle]}>{children}</View>
          </View>
        ) : (
          <View style={fill ? styles.flex : null}>
            {shown ? <GlassPanelBackdrop shape="docked" blurTarget={rootBlurTarget} solid={overSheet} /> : null}
            <View style={[styles.content, { paddingBottom: bottomInset ? insets.bottom : 0 }, fill ? styles.flex : null, contentStyle]}>{children}</View>
          </View>
        )}
      </GestureHandlerRootView>
    </Sheet>
  );
}

const styles = StyleSheet.create((theme) => ({
  flex: { flex: 1 },
  fit: { flex: 0 },
  content: {
    borderTopLeftRadius: theme.borderRadius.xxl,
    borderTopRightRadius: theme.borderRadius.xxl,
    marginTop: theme.spacing.sm,
    overflow: 'hidden',
  },
  floating: { marginHorizontal: GLASS_PANEL_INSET, borderRadius: theme.borderRadius.xxl },
  floatingBody: { borderRadius: theme.borderRadius.xxl, overflow: 'hidden' },
}));
