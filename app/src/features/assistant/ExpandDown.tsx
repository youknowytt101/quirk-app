/**
 * 【本版新增，2026-12-21 用户反馈】往下展开 / 收起的一段内容（AI 回答的「已深度思考」）：高度做动画，收起放完再卸载。
 * 展开时先让列表不再贴底（AssistantListContext），不然列表会跟着滚到最底下，标题被顶走。
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { MOTION_DURATION, MOTION_EASING } from '../../theme/motion';

const EXPAND_MS = MOTION_DURATION.base;

/** 让消息列表这一刻起不再自动贴底（useStickyList 的 release） */
export const AssistantListContext = createContext<() => void>(() => undefined);

export function ExpandDown({ open, children }: { open: boolean; children: ReactNode }) {
  const releaseList = useContext(AssistantListContext);
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const [contentHeight, setContentHeight] = useState(0);
  const height = useSharedValue(0);

  useEffect(() => {
    if (!mounted || (open && contentHeight === 0)) return;
    if (open) releaseList();
    const target = open ? contentHeight : 0;
    height.set(
      withTiming(target, { duration: reduced ? 0 : EXPAND_MS, easing: MOTION_EASING.decelerate }, (finished) => {
        if (finished && target === 0) runOnJS(setMounted)(false);
      }),
    );
  }, [open, mounted, contentHeight, reduced, height, releaseList]);

  const style = useAnimatedStyle(() => ({ height: height.get() }));
  if (!mounted) return null;
  return (
    <Animated.View style={[styles.clip, style]}>
      {/* 绝对定位：不受外层高度限制，量到的是内容本来的高度 */}
      <View style={styles.content} onLayout={(e) => setContentHeight(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  content: { position: 'absolute', top: 0, left: 0, right: 0 },
});
