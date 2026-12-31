/**
 * 浮在页面底部的毛玻璃弹层（本版自有，2026-12-22 用户要求，照 X 手机 App 的帖子菜单）：四边离屏幕 8，圆角 xxl，从底部滑出，后面变暗。
 * 帖子页、时间线帖子的三点菜单和 AI 面板共用。
 *
 * - 画在页面里、不是原生面板：毛玻璃要模糊 blurTarget 里的内容（安卓模糊不到别的窗口，见 GlassBackdrop），所以放在页面最外层、BlurTargetView 外面
 * - 高度：不传 fill 按内容，内容逐帧变高变矮时跟着走（GlassMenu 的展开）；在里面换页用 useGlassSheetMorph，高度从旧页平滑过渡到新页，不硬切
 *   （2026-12-23 用户要求）。内容比屏幕高时能滚，这时不能往下拖着关。传了是屏幕高的几成，键盘弹出时整块贴到键盘上面、放不下就变矮
 * - 关闭：点暗处、往下拖（header；没有 header 时整块都能拖）、返回键。放完收起动画才卸载并调 onClosed，要接着开别的东西等它
 * - 开着时底部导航收起，侧边栏的右滑手势停用（state/glassOverlay）
 */
import { SHEET_HALF } from '../theme/sheetHeights';
import { useIsFocused } from '@react-navigation/native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Keyboard, Platform, ScrollView, useWindowDimensions, View, type ViewInstance } from 'react-native';
import { Gesture, GestureDetector, Pressable } from 'react-native-gesture-handler';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { runOnJS, runOnUI, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useRegisterGlassOverlay } from '../state/glassOverlay';
import { useTabBarStore } from '../state/tabBarStore';
import { BAR_SHADOW } from '../theme/barConstants';
import { MOTION_DURATION, MOTION_EASING, MOTION_SPRING } from '../theme/motion';
import { GLASS_PANEL_INSET, GlassPanelBackdrop } from './GlassPanelBackdrop';

const INSET = GLASS_PANEL_INSET;
/** 往下拖过这么多，或松手时这么快，就关 */
const CLOSE_DISTANCE = 96;
const CLOSE_VELOCITY = 800;
/** 竖着划过这么多才算拖，免得抢了里面的点按和横滑 */
const DRAG_START = 8;

/** 换页后等新一页量出高度的时限：高度正好一样时不会再报，到点放开 */
const MORPH_WAIT_MS = 400;
/** 过渡放完也至少按住这么久：换页前的旧内容可能还会报一次高度，别被它提前放开 */
const MORPH_MIN_MS = 200;
/** 多久没再变才判断内容放不放得下（展开动画每帧都在变） */
const OVERFLOW_SETTLE_MS = 100;
/** heldHeight 的「不管，跟内容走」 */
const AUTO = -1;

type Morph = (swap: () => void) => void;
type SheetContext = { morph: Morph; setBack: (back: (() => void) | null) => void };
export const GlassSheetContext = createContext<SheetContext>({ morph: (swap) => swap(), setBack: () => undefined });
/** 在弹层里换页：morph(() => 换内容)。先按住当前高度再换，量到新高度后平滑过去；不在弹层里（或 fill 的弹层）就直接换 */
export const useGlassSheetMorph = () => useContext(GlassSheetContext).morph;
/** 弹层里的下一页（GlassSheetPage）登记安卓返回键做什么；没登记就是关弹层。只有弹层自己一个监听，不靠注册先后 */
export const useGlassSheetBack = () => useContext(GlassSheetContext).setBack;

type Props = {
  visible: boolean;
  onClose: () => void;
  onClosed?: () => void;
  blurTarget: RefObject<ViewInstance | null>;
  /** 占屏幕高的几成；不传按内容高 */
  fill?: number;
  /** 顶上能拖的一条 */
  header?: ReactNode;
  testID?: string;
  children: ReactNode;
};

export function GlassSheet({ visible, onClose, onClosed, blurTarget, fill, header, testID, children }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);

  const isFocused = useIsFocused();
  useRegisterGlassOverlay(mounted && isFocused);
  const requestHide = useTabBarStore((s) => s.requestHide);
  useEffect(() => (mounted && isFocused ? requestHide() : undefined), [mounted, isFocused, requestHide]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const close = useRef(() => onCloseRef.current()).current;
  const pageBack = useRef<(() => void) | null>(null);
  const setBack = useCallback((back: (() => void) | null) => {
    pageBack.current = back;
  }, []);
  useEffect(() => {
    if (!visible || !isFocused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      (pageBack.current ?? close)();
      return true;
    });
    return () => sub.remove();
  }, [visible, isFocused, close]);

  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  const areaHeight = useSharedValue(windowHeight);
  const panelHeight = useSharedValue(windowHeight);
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  const finish = useRef(() => {
    setMounted(false);
    onClosedRef.current?.();
  }).current;
  const wasVisible = useRef(false);
  useEffect(() => {
    if (visible) {
      wasVisible.current = true;
      drag.set(0);
      progress.set(withSpring(1, MOTION_SPRING.settle));
    } else if (wasVisible.current) {
      wasVisible.current = false;
      Keyboard.dismiss();
      progress.set(
        withTiming(0, { duration: MOTION_DURATION.base, easing: MOTION_EASING.accelerate }, (done) => {
          if (done) runOnJS(finish)();
        }),
      );
    }
  }, [visible, progress, drag, finish]);

  const { height: keyboardHeight } = useReanimatedKeyboardAnimation();
  const rest = insets.bottom + INSET;
  const bottom = useDerivedValue(() => (Platform.OS === 'web' ? rest : Math.max(rest, -keyboardHeight.get() + INSET)));
  const panelStyle = useAnimatedStyle(() => ({
    bottom: bottom.get(),
    maxHeight: Math.min(areaHeight.get() - insets.top - INSET - bottom.get(), areaHeight.get() * SHEET_HALF),
    ...(fill != null ? { height: areaHeight.get() * fill } : null),
    transform: [{ translateY: (1 - progress.get()) * (panelHeight.get() + bottom.get()) + drag.get() }],
  }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));

  /** 按内容高时：换页期间按住 / 过渡中的高度，平时 AUTO */
  const heldHeight = useSharedValue(AUTO);
  const contentHeight = useSharedValue(0);
  /** 换页开始的时刻；null = 不在换页 */
  const morphStart = useRef<number | null>(null);
  const morphTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overflowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (morphTimer.current) clearTimeout(morphTimer.current);
      if (overflowTimer.current) clearTimeout(overflowTimer.current);
    },
    [],
  );
  const releaseIn = useCallback(
    (ms: number) => {
      if (morphTimer.current) clearTimeout(morphTimer.current);
      morphTimer.current = setTimeout(() => {
        morphTimer.current = null;
        morphStart.current = null;
        heldHeight.set(AUTO);
      }, ms);
    },
    [heldHeight],
  );
  const onMorphSettled = useCallback(() => {
    if (morphStart.current != null) releaseIn(Math.max(0, morphStart.current + MORPH_MIN_MS - Date.now()));
  }, [releaseIn]);
  const morph = useCallback<Morph>(
    (swap) => {
      const swapNow = () => {
        swap();
        morphStart.current = Date.now();
        releaseIn(MORPH_WAIT_MS);
      };
      // 先在界面线程按住高度，再回来换内容，中间不会闪一帧新高度
      runOnUI(() => {
        'worklet';
        heldHeight.set(heldHeight.get() === AUTO ? contentHeight.get() : heldHeight.get());
        runOnJS(swapNow)();
      })();
    },
    [heldHeight, contentHeight, releaseIn],
  );
  const maxContentHeight = windowHeight * SHEET_HALF;
  const [overflows, setOverflows] = useState(false);
  // 放不放得下按实际露出来的高度比：键盘弹出时弹层会变矮
  const sizes = useRef({ content: 0, viewport: 0 });
  const checkOverflow = () => {
    if (overflowTimer.current) clearTimeout(overflowTimer.current);
    overflowTimer.current = setTimeout(() => {
      // 换页时露出来的高度是按住的，等放开后视口变了会再来
      if (morphStart.current != null) checkOverflow();
      else setOverflows(sizes.current.content > sizes.current.viewport + 1);
    }, OVERFLOW_SETTLE_MS);
  };
  const onContentHeight = (height: number) => {
    sizes.current.content = height;
    checkOverflow();
    const target = Math.min(height, maxContentHeight);
    contentHeight.set(target);
    if (morphStart.current == null) return;
    // 过渡途中内容又变了（退回来时作者那列还展开着）：改到新目标接着走
    if (morphTimer.current) clearTimeout(morphTimer.current);
    morphTimer.current = null;
    heldHeight.set(
      withSpring(target, { ...MOTION_SPRING.settle, overshootClamping: true }, (done) => {
        if (done) runOnJS(onMorphSettled)();
      }),
    );
  };
  const contentStyle = useAnimatedStyle(() => ({ height: heldHeight.get() === AUTO ? 'auto' : heldHeight.get() }));

  const sheet = useMemo(() => ({ morph, setBack }), [morph, setBack]);

  const canPan = !overflows || header != null;
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canPan)
        .activeOffsetY(DRAG_START)
        .failOffsetX([-DRAG_START, DRAG_START])
        .onUpdate((e) => {
          drag.set(Math.max(0, e.translationY));
        })
        .onEnd((e) => {
          if (e.translationY > CLOSE_DISTANCE || e.velocityY > CLOSE_VELOCITY) runOnJS(close)();
          else drag.set(withSpring(0, { ...MOTION_SPRING.settle, velocity: e.velocityY }));
        }),
    [drag, close, canPan],
  );

  if (!mounted) return null;
  const panel = (
    <Animated.View testID={testID} accessibilityViewIsModal style={[styles.panel, panelStyle]} onLayout={(e) => panelHeight.set(e.nativeEvent.layout.height)}>
      <GlassPanelBackdrop blurTarget={blurTarget} />
      {header != null ? (
        <GestureDetector gesture={pan}>
          <View collapsable={false}>{header}</View>
        </GestureDetector>
      ) : null}
      {fill != null ? (
        <View style={styles.body}>{children}</View>
      ) : (
        <GlassSheetContext.Provider value={sheet}>
          <Animated.View style={[{ flexShrink: 1, overflow: 'hidden', borderRadius: theme.borderRadius.xxl }, contentStyle]}>
            <ScrollView
              style={SCROLL_STYLE}
              // 网页版一直开着：关掉时 react-native-web 会给它加 touch-action: none，里面的胶囊排在 iOS 上可能横滑不动
              scrollEnabled={overflows || Platform.OS === 'web'}
              overScrollMode="never"
              bounces={false}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={(_, height) => onContentHeight(height)}
              onLayout={(e) => {
                sizes.current.viewport = e.nativeEvent.layout.height;
                checkOverflow();
              }}
            >
              {children}
            </ScrollView>
          </Animated.View>
        </GlassSheetContext.Provider>
      )}
    </Animated.View>
  );
  return (
    <View
      style={[styles.area, styles.above]}
      onLayout={(e) => {
        areaHeight.set(e.nativeEvent.layout.height);
      }}
    >
      <Animated.View style={[styles.area, { backgroundColor: theme.colors.scrim }, scrimStyle]}>
        {/* 有一点点底色：手势库在安卓上把没底色的容器当透明，点按会落到下面 */}
        <Pressable
          style={[styles.area, styles.touchable]}
          accessibilityRole="button"
          accessibilityLabel={t('common.close', { defaultValue: 'Close' })}
          onPress={onClose}
        />
      </Animated.View>
      {header != null ? (
        panel
      ) : (
        // 网页版：只拦竖向，里面的横滑（快捷提问）留给浏览器
        <GestureDetector gesture={pan} touchAction="pan-x">
          {panel}
        </GestureDetector>
      )}
      {/* 收起动画放完前（onClosed 还没调）整层接住点按：漏到下面又打开一次的话，这次的 onClosed 就不来了，选中的操作会丢 */}
      {visible ? null : <Pressable style={[styles.area, styles.touchable]} accessible={false} />}
    </View>
  );
}

/** 平时和内容一样高；外层按住高度时跟着外层，内容多出来的裁掉 */
const SCROLL_STYLE = { flexGrow: 0, flexShrink: 1 } as const;

const styles = StyleSheet.create((theme) => ({
  area: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  // 盖过顶栏（ScreenHeader 是 110）
  above: { zIndex: 120 },
  touchable: { backgroundColor: 'rgba(0, 0, 0, 0.01)' },
  panel: { position: 'absolute', left: INSET, right: INSET, borderRadius: theme.borderRadius.xxl, boxShadow: BAR_SHADOW },
  body: { flexShrink: 1, flexGrow: 1, overflow: 'hidden', borderRadius: theme.borderRadius.xxl },
}));
