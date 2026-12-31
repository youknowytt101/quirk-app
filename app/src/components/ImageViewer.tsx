/**
 * 【本版新增】看大图：点聊天、AI 对话、评论里的图片打开（docs/CHAT_PLAN.md C7 第 2 项；2026-12-22 评论也用，从 features/chat 挪来）。
 * - 全屏 Modal，黑底（两套主题都黑底，看图惯例），图片 contentFit contain 铺满可用区域
 * - 双指缩放（1 ~ 4 倍，按焦点缩放）、放大后单指拖动；双击在 1 倍 / 2.5 倍之间切换；缩到 1 以下松手回弹
 * - 左上角关闭按钮（白色图标）、安卓返回键关闭；1 倍时单击空白也关闭
 * - 1 倍时上下拖走关闭（2026-12-24，和帖子图片页一致）
 * Modal 在安卓上是独立窗口，RNGH 手势要自己包一层 GestureHandlerRootView。
 * 出场照 components/Dialog 那套（2026-12-03 统一）：Modal animationType 'none' + onShow 置 shown 后才挂内容，
 * 淡入淡出交给 Reanimated（MOTION_DURATION.fast）。
 * 不这样的话原生 animationType 'fade' 的第一帧按非透明状态栏 / 导航栏布局，下一帧再重排，看图时能看到画面跳一下。
 */
import { Modal, Pressable, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { AppImage } from './AppImage';
import { CloseIcon } from './icons/AppIcons';
import { useModalPresence } from './useModalPresence';
import { MOTION_DURATION } from '../theme/motion';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const SNAP_MS = MOTION_DURATION.base;
/** 拖出这么远、或松手时这么快（dp/秒）就关 */
const DISMISS_DISTANCE = 90;
const DISMISS_VELOCITY = 700;

export function ImageViewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  // web 上关闭时 Modal 多留到淡出放完（同 components/Dialog）
  const { modalVisible, contentPresent } = useModalPresence(uri != null, MOTION_DURATION.fast);
  /** 窗口真正显示后才挂内容（见文件头注释） */
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!modalVisible) setShown(false);
  }, [modalVisible]);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);

  // 每次打开新图复位
  useEffect(() => {
    scale.set(1);
    savedScale.set(1);
    tx.set(0);
    ty.set(0);
    savedTx.set(0);
    savedTy.set(0);
  }, [uri, scale, savedScale, tx, ty, savedTx, savedTy]);

  const reset = () => {
    'worklet';
    scale.set(withTiming(1, { duration: SNAP_MS }));
    savedScale.set(1);
    tx.set(withTiming(0, { duration: SNAP_MS }));
    ty.set(withTiming(0, { duration: SNAP_MS }));
    savedTx.set(0);
    savedTy.set(0);
  };

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.set(Math.min(MAX_SCALE, Math.max(0.8, savedScale.get() * e.scale)));
    })
    .onEnd(() => {
      if (scale.get() <= 1) reset();
      else savedScale.set(scale.get());
    });

  const pan = Gesture.Pan()
    .averageTouches(true)
    .onUpdate((e) => {
      if (scale.get() <= 1) {
        ty.set(e.translationY);
        return;
      }
      tx.set(savedTx.get() + e.translationX);
      ty.set(savedTy.get() + e.translationY);
    })
    .onEnd((e) => {
      if (scale.get() <= 1) {
        const away = Math.abs(ty.get()) > DISMISS_DISTANCE || Math.abs(e.velocityY) > DISMISS_VELOCITY;
        if (away && Math.abs(ty.get()) > Math.abs(e.translationX)) runOnJS(onClose)();
        else ty.set(withTiming(0, { duration: SNAP_MS }));
        return;
      }
      savedTx.set(tx.get());
      savedTy.set(ty.get());
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.get() > 1) {
        reset();
      } else {
        scale.set(withTiming(DOUBLE_TAP_SCALE, { duration: SNAP_MS }));
        savedScale.set(DOUBLE_TAP_SCALE);
      }
    });

  const singleTap = Gesture.Tap()
    .requireExternalGestureToFail(doubleTap)
    .onEnd(() => {
      if (scale.get() <= 1) runOnJS(onClose)();
    });

  const gesture = Gesture.Simultaneous(pinch, pan, Gesture.Exclusive(doubleTap, singleTap));

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  return (
    <Modal
      visible={modalVisible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={() => setShown(true)}
      onRequestClose={onClose}
    >
      {shown && contentPresent ? (
        <Animated.View entering={FadeIn.duration(MOTION_DURATION.fast)} exiting={FadeOut.duration(MOTION_DURATION.fast)} style={styles.fill}>
          <GestureHandlerRootView style={styles.root}>
            <GestureDetector gesture={gesture}>
              <Animated.View style={[styles.fill, imageStyle]}>{uri ? <AppImage source={uri} style={styles.fill} contentFit="contain" /> : null}</Animated.View>
            </GestureDetector>
            <View style={[styles.closeBar, { top: insets.top + theme.spacing.xs }]} pointerEvents="box-none">
              <Pressable accessibilityRole="button" accessibilityLabel={t('a11y.close')} hitSlop={12} onPress={onClose} style={styles.closeButton}>
                <CloseIcon size={24} color={theme.colors.onMedia} />
              </Pressable>
            </View>
          </GestureHandlerRootView>
        </Animated.View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create((theme) => ({
  // 看图固定黑底（不随主题）
  root: { flex: 1, backgroundColor: theme.colors.mediaBackground },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  closeBar: { position: 'absolute', left: theme.spacing.md },
  closeButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
}));
