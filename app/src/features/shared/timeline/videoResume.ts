/**
 * 时间线里正在播的视频点进视频页时接着放（2026-12-24 用户确认的优化）。同一时间只有一个在自动播放，记一条就够。
 */

/** 记下之后超过这么久就不算「刚从那里点进来」 */
const MAX_AGE_MS = 3000;
/** 刚开头不值得跳 */
const MIN_SECONDS = 1;

let last: { elementId: string; seconds: number; at: number } | null = null;

export function rememberVideoPosition(elementId: string, seconds: number) {
  last = { elementId, seconds, at: Date.now() };
}

export function videoResumePosition(elementId: string): number | null {
  if (last?.elementId !== elementId || Date.now() - last.at > MAX_AGE_MS || last.seconds < MIN_SECONDS) return null;
  return last.seconds;
}
