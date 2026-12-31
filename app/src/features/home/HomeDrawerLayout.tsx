/**
 * 首页侧边栏（本版新增，参考版没有；2026-11-21 用户要求首页左上角三道杠打开；11-28 加入口，内容见 HomeDrawerMenu）。
 *
 * 2026-11-23 用户要求和当时的最近搜索抽屉（SearchHistoryDrawer，2026-11-29 随搜索页改版删掉）一个做法：
 * - 面板是共用容器 DrawerPanel（宽见 DRAWER_PANEL_WIDTH、elevated 底、右边 hairline、标题头）
 * - **推着整屏走**：抽屉打开时整个主界面（各标签栈 + 底部动态栏）一起右移 DRAWER_PANEL_WIDTH，面板贴在内容左边一起滑进来；
 *   所以挂在 MainNavigator 最外层（动态栏也在这一层），由 openHomeDrawer() / closeHomeDrawer() 控制
 * - 弹簧用 MOTION_SPRING.settle（2026-12-22，不回弹，以前那组会冲过头再弹回来），甩开 / 甩回时接上手指的速度；系统减弱动效时直接到位
 * - 被推开的内容跟着面板的位置变暗（colors.scrim，2026-12-22）：看得出此刻能操作的是面板，点暗的地方就关
 * - 打开时：点右边被推开的内容、安卓返回键都关闭。挡误触靠给内容那层设 `pointerEvents="none"`，
 *   **不能只靠上面盖一层按钮**：全站可点元素是手势库的 Pressable（见 components/CustomPressable），
 *   手势库在原生层自己遍历视图树找手势，上面盖一个没挂手势的普通 View 挡不住它，底下照样点得动
 *   （2026-12-04 用户反馈「边栏滑出后边栏以外的内容还能点」）。手势库认 `pointerEvents`（PointerEventsConfig.NONE
 *   整棵子树都不收），所以这层一关，手势库和 RN 两套都点不到。盖的那层按钮只管「点一下关边栏」，也换成手势库的 Pressable
 * - **关上后等收回动画跑完才放开内容**（contentLocked，2026-12-16 用户反馈「手机网页版在漫画页展开侧边栏，点右边封面进了阅读页」）：
 *   手机浏览器一次触摸结束后还会补发一串兼容鼠标事件（mousedown / mouseup / click），落在同一个点上。
 *   以前遮罩一收到点按就关边栏、内容同一帧变回可点、遮罩也卸掉，紧跟着的补发 click 就打在下面的内容上
 *   （漫画卡片当时是 RN 自带的 Pressable，网页上认 click）。现在关上时遮罩和 pointerEvents none 都留着，
 *   等收回弹簧跑完（系统减弱动效时等 CLOSE_UNLOCK_FALLBACK_MS）再放开；收回途中又打开，就一直锁着
 * - 外层 root 要有底色（同搜索页 container 有底色 + 裁切）：以前的弹簧打开时会冲过面板宽再回弹，面板左缘短暂离开屏幕左边，
 *   之前 root 没底色，露出窗口的白色（2026-11-24 用户反馈「侧边栏展开时露出白边」）。用面板同色 elevated，冲过头时看不出缝
 *
 * 右滑带出（2026-12-02 用户要求）：底栏主页面（首页 / 消息 / 我的，2026-12-16 起加探索，12-17 起加 AI）的根页在**横滑分栏已经到最左一栏**时，
 * 右滑直接把面板拖出来（手指跟手，松手按位置 / 甩速吸附）；开着时左滑拖回去。哪一页此刻允许由 useDrawerSwipeTarget 登记，
 * 没有登记（推进来的二级页、分栏不在最左）就完全不装手势，页面照旧自己处理横滑。
 * 阈值 PAN_ACTIVATE_DX 比系统触摸阈值大一截：页面里的横滑列表（手势库的 ScrollView）会先认领手势，不会被这里抢走；
 * 分栏的 PagerView 不是手势库的组件，抢不过这里——所以「最左一栏再右滑」才落到侧边栏上。
 * **网页版不装这个手势**（2026-12-16 用户要求）：只能点左上角按钮打开，点右边内容 / 浏览器返回关闭，开着时也不能左滑拖回。
 *
 * 两份内容（2026-12-22 用户要求 AI 页有自己的侧边栏）：外壳、手势、开合共用，画哪份看 panel——home 是 HomeDrawerMenu，assistant 由 MainNavigator
 * 传进来（assistantPanel，这里不能引 features/assistant，它反过来引这个文件）。AI 页登记手势时带 panel: 'assistant'，其他页登记就换回来；
 * 收回动画没跑完不换，免得滑出去的过程中内容变样。
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Platform, StyleSheet as RNStyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, Pressable } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { DRAWER_PANEL_WIDTH, DrawerPanel } from '../../components/DrawerPanel';
import { createStore } from '@quirk/core/createStore';
import { useHasGlassOverlay } from '../../state/glassOverlay';
import { MOTION_SPRING } from '../../theme/motion';
import { HomeDrawerMenu } from './HomeDrawerMenu';

type DrawerPanelKey = 'home' | 'assistant';
const useHomeDrawerStore = createStore<{ open: boolean; panel: DrawerPanelKey }>(() => ({ open: false, panel: 'home' }));

export const openHomeDrawer = () => useHomeDrawerStore.setState({ open: true, panel: 'home' });
/** AI 页的侧边栏 */
export const openAssistantDrawer = () => useHomeDrawerStore.setState({ open: true, panel: 'assistant' });
export const useHomeDrawerOpen = () => useHomeDrawerStore((s) => s.open);
export const closeHomeDrawer = () => useHomeDrawerStore.setState({ open: false });

/** 右滑带出：拖多远算一次横滑（比系统触摸阈值大，页面里的横滑列表先认领） */
const PAN_ACTIVATE_DX = 24;
/** 竖着走这么多就不算横滑了（交还给列表） */
const PAN_FAIL_DY = 14;
/** 甩手速度（dp/s）：超过就按方向定开 / 关，不看拖了多远 */
const PAN_FLING_VX = 500;
/** 网页版只用按钮开关，不装右滑 / 左滑手势（见文件头） */
const SWIPE_ENABLED = Platform.OS !== 'web';
/** 系统减弱动效时没有收回动画：关上后再锁这么久（盖过浏览器补发兼容鼠标事件的延迟，最长约 300ms） */
const CLOSE_UNLOCK_FALLBACK_MS = 400;

/** 此刻哪一页允许右滑带出侧边栏（只存一个，谁登记谁负责在失焦时撤销） */
const useSwipeTargetStore = createStore<{ owner: string | null }>(() => ({ owner: null }));

/**
 * 底栏主页面的根页登记自己：active = 这一页在前台 **且** 横滑分栏已经在最左一栏（没有分栏的页面就只看前台）。
 * 二级页推上来、切到别的标签、分栏滑走，active 变 false，手势跟着撤掉。
 */
export function useDrawerSwipeTarget(id: string, active: boolean, panel: DrawerPanelKey = 'home') {
  useEffect(() => {
    if (!active) return;
    useSwipeTargetStore.setState({ owner: id });
    useHomeDrawerStore.setState({ panel });
    return () => useSwipeTargetStore.setState((s) => (s.owner === id ? { owner: null } : s));
  }, [id, active, panel]);
}

export function HomeDrawerLayout({ children, assistantPanel }: { children: ReactNode; assistantPanel: ReactNode }) {
  const { t } = useTranslation();
  const open = useHomeDrawerStore((s) => s.open);
  const reducedMotion = useReducedMotion();
  const shift = useSharedValue(0);
  /** 内容层不收触摸、遮罩盖着：打开时立刻锁上，关上后等收回动画跑完才放开（见文件头） */
  const [contentLocked, setContentLocked] = useState(false);
  const panel = useHomeDrawerStore((s) => s.panel);
  const [shownPanel, setShownPanel] = useState(panel);
  // 开着 / 正在收回时不换内容（见文件头）
  if (!contentLocked && shownPanel !== panel) setShownPanel(panel);
  const unlockIfClosed = useCallback(() => {
    if (!useHomeDrawerStore.getState().open) setContentLocked(false);
  }, []);

  /** 弹到目标位置；收回到 0 且跑完了才放开内容（被下一次打开打断时 finished 为 false，保持锁着） */
  const animateTo = useCallback(
    (target: number, velocity = 0) => {
      'worklet';
      if (reducedMotion) {
        shift.set(target);
        return;
      }
      shift.set(
        withSpring(target, { ...MOTION_SPRING.settle, velocity, overshootClamping: true }, (finished) => {
          if (finished && target === 0) runOnJS(unlockIfClosed)();
        }),
      );
    },
    [reducedMotion, shift, unlockIfClosed],
  );

  useEffect(() => {
    if (open) setContentLocked(true);
    animateTo(open ? DRAWER_PANEL_WIDTH : 0);
    if (open || !reducedMotion) return;
    const timer = setTimeout(unlockIfClosed, CLOSE_UNLOCK_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [open, reducedMotion, animateTo, unlockIfClosed]);

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeHomeDrawer();
      return true;
    });
    return () => sub.remove();
  }, [open]);

  const shiftStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shift.get() }] }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: shift.get() / DRAWER_PANEL_WIDTH }));

  const hasOverlay = useHasGlassOverlay();
  const canSwipe = useSwipeTargetStore((s) => s.owner != null) && !hasOverlay;
  // 滑出来的是登记的那份，不改 panel
  const setOpen = useCallback((next: boolean) => useHomeDrawerStore.setState({ open: next }), []);
  // 手指跟手拖面板；松手按位置过半 / 甩速定开关，自己把弹簧跑完（上面那个 effect 只在 open 真的变了时再跑一次同样的目标）
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(SWIPE_ENABLED && (canSwipe || open))
        .activeOffsetX(open ? [-PAN_ACTIVATE_DX, PAN_ACTIVATE_DX] : PAN_ACTIVATE_DX)
        .failOffsetY([-PAN_FAIL_DY, PAN_FAIL_DY])
        .onUpdate((e) => {
          const base = open ? DRAWER_PANEL_WIDTH : 0;
          shift.set(Math.min(DRAWER_PANEL_WIDTH, Math.max(0, base + e.translationX)));
        })
        .onEnd((e) => {
          const next = e.velocityX > PAN_FLING_VX ? true : e.velocityX < -PAN_FLING_VX ? false : shift.get() > DRAWER_PANEL_WIDTH / 2;
          animateTo(next ? DRAWER_PANEL_WIDTH : 0, e.velocityX);
          runOnJS(setOpen)(next);
        }),
    [canSwipe, open, setOpen, shift, animateTo],
  );

  return (
    <View style={styles.root}>
      <GestureDetector
        gesture={pan}
        // 网页版：手势库缺省 touch-action none，会让手机浏览器里整页竖向滑不动；横向手势只要拦横向
        touchAction="pan-y"
      >
        {/* 移动层包含面板和主界面，避免安卓把父视图外的菜单项无障碍区域裁成一条线。 */}
        <Animated.View style={[styles.content, shiftStyle]}>
          {/* 边栏开着（和收回途中）整个主界面不收触摸（手势库和 RN 两套都认 pointerEvents，见文件头） */}
          <View style={styles.fill} pointerEvents={contentLocked ? 'none' : 'auto'}>
            {children}
          </View>
          <Animated.View pointerEvents="none" style={[styles.scrim, scrimStyle]} />
          {contentLocked ? (
            <Pressable style={styles.dismiss} accessibilityRole="button" accessibilityLabel={t('a11y.close')} onPress={closeHomeDrawer} />
          ) : null}
          {/* 面板贴在内容左边（屏幕外），随内容一起右移进来 */}
          <View style={styles.drawer} pointerEvents={open ? 'auto' : 'none'}>
            <DrawerPanel>{shownPanel === 'assistant' ? assistantPanel : <HomeDrawerMenu />}</DrawerPanel>
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { flex: 1, overflow: 'hidden', backgroundColor: theme.colors.surfaceCard },
  // 移动层向左扩出一块面板宽度，主界面和关闭遮罩仍从屏幕左边缘开始。
  content: { flex: 1, marginLeft: -DRAWER_PANEL_WIDTH },
  fill: { flex: 1, marginLeft: DRAWER_PANEL_WIDTH },
  dismiss: { ...RNStyleSheet.absoluteFill, left: DRAWER_PANEL_WIDTH },
  scrim: { ...RNStyleSheet.absoluteFill, left: DRAWER_PANEL_WIDTH, backgroundColor: theme.colors.scrim },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: DRAWER_PANEL_WIDTH,
  },
}));
