/**
 * 图片页 / 视频页：评论 /「谁收藏了」面板展开时主内容区跟着缩小的转场（2026-12-03 用户要求；12-24 起两个面板一样）。
 * 页面把 onSheetTop 交给互动面板、onMediaRect 交给大图量位置，shrinkStyle 套在整个内容区，shrinkFadeStyle 套在要淡出的页头 / 头像行 / 简介上。
 */
import { useCallback } from 'react';
import { Extrapolation, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

import { type SheetPositionWorklet } from '../../components/AppSheet';
import { SHEET_HALF } from '../../theme/sheetHeights';
import { MOTION_DURATION } from '../../theme/motion';

/** 评论面板展开时主内容区最多缩到这么小（面板拖到全屏时后面已经看不见了，留一点避免 scale 0） */
const MIN_SHRINK_SCALE = 0.05;
/** sheetTop 的初值：没有面板（面板没报过位置） */
const NO_SHEET = Number.MAX_SAFE_INTEGER;
/** 缩小后大图离面板上沿 / 状态栏各留这么多（2026-12-24 从 12 收到 4：图和视频尽量大） */
const SHRINK_MARGIN = 4;
/** 转场进度走到这里时页头 / 头像行 / 简介已经完全淡出 */
const SHRINK_FADE_END = 0.35;
/** 面板位置不是实时上报时（配置变化等），自己补的缩放动画时长 */
const SHEET_SHRINK_DURATION_MS = MOTION_DURATION.base;

type Args = {
  /** 状态栏高（缩小后大图落在「状态栏下面到面板上沿」这一条里） */
  topInset: number;
  /** 量到大图位置之前先按这个估（本版 2026-12-14 全屏展示起由页面直接给：整块第一屏） */
  estimatedMediaRect: { top: number; height: number };
  /** 屏幕高 */
  height: number;
};

export function useSheetShrinkTransition({ topInset, estimatedMediaRect, height }: Args) {
  /**
   * 评论面板展开时主内容区缩小（2026-12-03 用户要求，同类产品评论区展开就是这个效果）。整条链路：
   * 1. 面板每帧把自己顶边离屏幕顶的距离报上来（AppSheet onPositionChange → ElementInteractionSheet onSheetTop），
   *    也就是面板上面还剩多少地方；滑入 / 滑出 / 手指拖动都是这一条通路，所以缩放跟手。
   *    realtime 为假的那种（配置变化等）自己补 200ms 动画。
   * 2. 大图那一格把自己在屏幕上的位置量出来（mediaRect，measureInWindow，只在没缩的时候记）。
   *    第一屏里除了大图还有上下撑开的空白、连接头像行、简介、20% 的下留白，所以不能按整块算，
   *    不然缩完大图下面会空一截（2026-12-03 用户反馈）。
   * 3. 面板从屏幕底边走到停靠位置（SHEET_HALF）的整段路上，大图匀速从原位挪到「状态栏下面到面板上沿」那一格
   *    （2026-12-24 用户要求：面板还没碰到大图时它就跟着上移，速度前后一致；原来碰到了才开始动，像顿一下）。
   *    顶边、底边各自线性插值：底边和面板的间距也是线性的、两头都不小于 0，所以不会被面板盖住；
   *    铺满屏幕的竖视频则一开始就贴着面板走。停靠后再往上拉到全屏，顶边不动、底边贴着面板继续缩。收起时倒着走。
   * 4. 页头（返回键）、连接头像行、大图下面的简介按同一个进度淡出（前 SHRINK_FADE_END 段走完），面板里已经有同样的内容。
   */
  const sheetTop = useSharedValue(NO_SHEET);
  /** 面板每帧报位置：worklet，整条通路（事件 → 共享值 → 缩放 / 淡出）都在 UI 线程，JS 线程忙也不卡 */
  const onSheetTop = useCallback<SheetPositionWorklet>(
    (payload) => {
      'worklet';
      if (payload.realtime) sheetTop.set(payload.position);
      else sheetTop.set(withTiming(payload.position, { duration: SHEET_SHRINK_DURATION_MS }));
    },
    [sheetTop],
  );
  /** 当前大图在屏幕上的位置（没缩时量的）；量到之前按页面给的估 */
  const mediaRect = useSharedValue(estimatedMediaRect);
  /** 面板打开停靠时顶边的位置（转场走完的地方） */
  const sheetOpenTop = height * (1 - SHEET_HALF);
  /** 转场：progress 0 = 面板没出来，1 = 面板到了打开停靠位置；scale / translateY 作用在整个内容区 */
  const shrink = useDerivedValue(() => {
    const left = sheetTop.get();
    const { top: mediaTop, height: mediaH } = mediaRect.get();
    const travel = height - sheetOpenTop;
    if (mediaH <= 0 || travel <= 0 || left >= height) return { progress: 0, scale: 1, translateY: 0 };
    const progress = Math.min(1, (height - left) / travel);
    // 停靠时大图那一格：放得下就不缩，只是挪上去
    const endTop = topInset + SHRINK_MARGIN;
    const endScale = Math.max(MIN_SHRINK_SCALE, Math.min(1, (sheetOpenTop - SHRINK_MARGIN - endTop) / mediaH));
    const top = mediaTop + (endTop - mediaTop) * progress;
    let bottom = mediaTop + mediaH + (endTop + mediaH * endScale - mediaTop - mediaH) * progress;
    // 拉得比停靠位置更高：底边跟着面板
    if (left < sheetOpenTop) bottom = Math.min(bottom, left - SHRINK_MARGIN);
    const scale = Math.max(MIN_SHRINK_SCALE, Math.min(1, (bottom - top) / mediaH));
    // 缩放轴在顶边中点：缩完大图顶边在 mediaTop * scale，挪到 top
    return { progress, scale, translateY: top - mediaTop * scale };
  }, [height, sheetOpenTop, topInset]);
  const shrinkStyle = useAnimatedStyle(() => {
    const { scale, translateY } = shrink.get();
    return { transform: [{ translateY }, { scale }] };
  });
  /** 转场时淡出的那些（页头、连接头像行、简介） */
  const shrinkFadeStyle = useAnimatedStyle(() => ({ opacity: interpolate(shrink.get().progress, [0, SHRINK_FADE_END], [1, 0], Extrapolation.CLAMP) }));
  const onMediaRect = useCallback(
    (top: number, h: number) => {
      // 转场开始后量到的是缩过的位置，不要
      if (h <= 0 || shrink.get().progress > 0) return;
      mediaRect.set({ top, height: h });
    },
    [mediaRect, shrink],
  );

  return { onSheetTop, shrinkStyle, shrinkFadeStyle, onMediaRect, sheetTop };
}
