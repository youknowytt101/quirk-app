/**
 * 【本版新增，2026-12-21】AI 页消息列表的滚动规则。列表原来是倒置的（位置从底部算），一条消息变高时上面被顶上去，
 * 「已深度思考」展开就成了往上长；改成正常方向，内容变高一律往下长，代价是「贴底」要自己管：
 *
 * - stick（贴底）：在底部时内容变高（出字、来源卡、新消息）、可见高度变小（键盘弹出、输入框变高）都自动跟到底；
 *   用户往上滑、或展开思考过程就松开，滑回底部再贴上
 * - 打开历史对话：先透明，滚到底了再淡入，不闪一下开头
 * - 切到另一页的对话（listKey 变）：同打开历史对话，停在最底下再淡入
 * - 滑到开头附近加载更早的消息，插在前面后看着的内容不动：原生用 maintainVisibleContentPosition，
 *   网页没有这个能力，按内容高度差自己补（同时关掉浏览器自带的滚动锚定，免得补两次）
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, type FlatList } from 'react-native';
import {
  runOnJS,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { MOTION_DURATION } from '../../theme/motion';

/** 离底部这么近就算在底部（贴底） */
const STICK_DISTANCE = 24;
/** 离底部多远才出「回到底部」 */
const AWAY_DISTANCE = 120;
/** 高度变了以后连着跟几帧（见 followBottom） */
const FOLLOW_FRAMES = 4;
/** 离开头多近就加载更早的 */
const LOAD_OLDER_DISTANCE = 400;
/** 打开历史对话：等这么久让列表排好、滚到底，再淡入 */
const SETTLE_MS = 80;
const SETTLE_FADE_MS = MOTION_DURATION.fast;

export function useStickyList({
  opening,
  listKey,
  firstKey,
  onNearStart,
}: {
  opening: boolean;
  listKey: string;
  firstKey: string | undefined;
  onNearStart: () => void;
}) {
  const listRef = useAnimatedRef<FlatList>();
  const y = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const viewHeight = useSharedValue(0);
  const stick = useSharedValue(true);
  /** 上一次滚动事件里的内容 / 可见高度：和这次不一样说明位置变化是高度变了引起的 */
  const scrolledSize = useSharedValue({ content: 0, view: 0 });
  /** 同一份高度的 JS 侧副本：共享值在 JS 线程写完马上读，读到的可能还是旧值，算底部位置会差一截 */
  const size = useRef({ content: 0, view: 0 });
  const opacity = useSharedValue(1);

  const scrollToBottom = useCallback(() => {
    stick.set(true);
    listRef.current?.scrollToOffset({ offset: Math.max(0, size.current.content - size.current.view), animated: true });
  }, [listRef, stick]);
  /**
   * 内容 / 可见高度变了以后跟到底。高度变化的事件在排版提交时就发出来，这时原生那边还没换上新高度，
   * 马上滚会被旧的范围截住、差一截：接下来 FOLLOW_FRAMES 帧每帧再滚一次；中途用户往上滑了就停
   */
  const follow = useRef<{ frames: number; raf: number | null }>({ frames: 0, raf: null });
  const followBottom = useCallback(() => {
    const f = follow.current;
    f.frames = FOLLOW_FRAMES;
    if (f.raf != null) return;
    const step = () => {
      f.raf = null;
      if (!stick.get()) return;
      listRef.current?.scrollToOffset({ offset: Math.max(0, size.current.content - size.current.view), animated: false });
      f.frames -= 1;
      if (f.frames > 0) f.raf = requestAnimationFrame(step);
    };
    f.raf = requestAnimationFrame(step);
  }, [listRef, stick]);
  useEffect(() => {
    const f = follow.current;
    return () => {
      if (f.raf != null) cancelAnimationFrame(f.raf);
      f.raf = null;
    };
  }, []);
  const release = useCallback(() => stick.set(false), [stick]);

  const onScroll = useAnimatedScrollHandler((e) => {
    const next = e.contentOffset.y;
    const max = e.contentSize.height - e.layoutMeasurement.height;
    // 内容变矮、可见高度变大（收起键盘）时系统会把位置往回收，不算用户往上滑
    const before = scrolledSize.get();
    const pulledBack = e.contentSize.height < before.content - 1 || e.layoutMeasurement.height > before.view + 1;
    scrolledSize.set({ content: e.contentSize.height, view: e.layoutMeasurement.height });
    if (max - next < STICK_DISTANCE) stick.set(true);
    else if (next < y.get() - 1 && !pulledBack) {
      stick.set(false);
      if (next < LOAD_OLDER_DISTANCE) runOnJS(onNearStart)();
    }
    y.set(next);
  });

  /** 网页：上一次的第一条消息，用来认「前面插了更早的」 */
  const shownFirst = useRef(firstKey);
  const onContentSizeChange = useCallback(
    (_: number, h: number) => {
      const grown = h - size.current.content;
      size.current.content = h;
      contentHeight.set(h);
      const prepended = shownFirst.current !== undefined && shownFirst.current !== firstKey;
      shownFirst.current = firstKey;
      if (stick.get()) followBottom();
      else if (Platform.OS === 'web' && prepended && grown > 0) listRef.current?.scrollToOffset({ offset: y.get() + grown, animated: false });
    },
    [contentHeight, stick, followBottom, listRef, y, firstKey],
  );
  const onLayout = useCallback(
    (e: { nativeEvent: { layout: { height: number } } }) => {
      size.current.view = e.nativeEvent.layout.height;
      viewHeight.set(e.nativeEvent.layout.height);
      if (stick.get()) followBottom();
    },
    [viewHeight, stick, followBottom],
  );

  const shownList = useRef(listKey);
  useLayoutEffect(() => {
    if (opening || shownList.current !== listKey) {
      shownList.current = listKey;
      stick.set(true);
      y.set(0);
      scrolledSize.set({ content: 0, view: 0 });
      opacity.set(0);
    }
    if (!opening) opacity.set(withDelay(SETTLE_MS, withTiming(1, { duration: SETTLE_FADE_MS })));
  }, [opening, listKey, opacity, stick, y, scrolledSize]);
  const listStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  const [away, setAway] = useState(false);
  useAnimatedReaction(
    () => contentHeight.get() - viewHeight.get() - y.get() > AWAY_DISTANCE && !stick.get(),
    (next, before) => {
      if (next !== before) runOnJS(setAway)(next);
    },
  );

  return { listRef, onScroll, onContentSizeChange, onLayout, listStyle, away, scrollToBottom, release };
}
