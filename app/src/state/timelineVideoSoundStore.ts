/**
 * 首页时间线自动播放视频的声音开关（本版 2026-12-18 用户要求，参考版没有对应模块）：
 * 视频右下角的按钮切；开着时滑到的视频有声起播，关着时静音起播。默认关（同 X 首页静音自动播）。
 * 存在 `preferences` 实例（同 state/preferences.ts），冷启后保持上次的选择。和元素页的静音（elementViewerVideoStore）互不影响。
 */
import { createStore } from '@quirk/core/createStore';
import { getStorage } from '@quirk/core/storage';

const storage = getStorage('preferences');
const KEY = 'timelineVideoSound';

type TimelineVideoSoundState = {
  soundOn: boolean;
  /** 浏览器拒绝有声自动播放时临时静音，不覆盖用户偏好。 */
  blocked: boolean;
  toggleSound: () => void;
};

type ApplyMuted = (muted: boolean) => void;
let activePlayer: ApplyMuted | null = null;

export const useTimelineVideoSoundStore = createStore<TimelineVideoSoundState>((api) => ({
  soundOn: storage.getBoolean(KEY) === true,
  blocked: false,
  toggleSound: () => {
    const state = api.getState();
    const soundOn = !state.soundOn || state.blocked;
    // 网页取消静音必须在点按手势中同步执行。还没轮到播放时，只记住选择。
    activePlayer?.(!soundOn);
    storage.set(KEY, soundOn);
    api.setState({ soundOn, blocked: false });
  },
}));

/** 所有视频共用一个声音开关。换片时，旧播放器的进度回调和卸载不能影响新播放器。 */
export function bindTimelineVideoSound(applyMuted: ApplyMuted) {
  activePlayer = applyMuted;
  useTimelineVideoSoundStore.setState({ blocked: false });
  applyMuted(!useTimelineVideoSoundStore.getState().soundOn);
  return () => {
    if (activePlayer !== applyMuted) return;
    activePlayer = null;
    useTimelineVideoSoundStore.setState({ blocked: false });
  };
}

export function reportTimelineSoundBlocked(applyMuted: ApplyMuted) {
  const { soundOn, blocked } = useTimelineVideoSoundStore.getState();
  if (activePlayer === applyMuted && soundOn && !blocked) useTimelineVideoSoundStore.setState({ blocked: true });
}
