/**
 * 时间线里正在自动播放的视频（本版新增，参考版没有对应模块；2026-12-17 用户定：滑到就静音自动播，同 X）。
 * 每条列表（推荐 / 关注 / 各 #话题）一个槽位：列表按可见项算出「露出最多的那条视频」写进来，卡片只订阅自己是不是它，
 * 换播放对象时列表不用整体重渲染。同一时刻全屏最多一个播放器（只有当前那条挂播放器，其余画封面）。
 */
import { useSyncExternalStore } from 'react';

const active = new Map<string, string | null>();
const listeners = new Set<() => void>();

export function setTimelineActiveVideo(listKey: string, elementId: string | null) {
  if ((active.get(listKey) ?? null) === elementId) return;
  active.set(listKey, elementId);
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useIsTimelineActiveVideo(listKey: string, elementId: string): boolean {
  return useSyncExternalStore(subscribe, () => active.get(listKey) === elementId);
}
