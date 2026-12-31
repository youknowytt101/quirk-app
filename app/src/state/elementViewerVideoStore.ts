/**
 * 视频页的播放设置（m2438 useElementViewerVideoStore）。
 * 静音、倍速、质量全局生效、不持久化（冷启回到有声 / 1x / 自动）；「自动前进」记在手机上（2026-12-24 用户定，默认关 = 循环放当前这个）。
 */
import { createStore } from '@quirk/core/createStore';
import { getStorage } from '@quirk/core/storage';

/** 视频页菜单里能选的倍速 */
export const VIDEO_PLAYBACK_RATES = [0.5, 1, 1.25, 1.5, 2] as const;

/** 有两档清晰度时（server videoStreams.ts）：播放器按网速换，或者固定高 / 低一档 */
export type VideoQuality = 'auto' | 'high' | 'low';

const storage = getStorage('preferences');
const AUTO_ADVANCE_KEY = 'videoAutoAdvance';

type ElementViewerVideoState = {
  muted: boolean;
  setMuted: (muted: boolean) => void;
  rate: number;
  setRate: (rate: number) => void;
  quality: VideoQuality;
  setQuality: (quality: VideoQuality) => void;
  autoAdvance: boolean;
  setAutoAdvance: (on: boolean) => void;
};

export const useElementViewerVideoStore = createStore<ElementViewerVideoState>((api) => ({
  muted: false,
  setMuted: (muted) => api.setState({ muted }),
  rate: 1,
  setRate: (rate) => api.setState({ rate }),
  quality: 'auto',
  setQuality: (quality) => api.setState({ quality }),
  autoAdvance: storage.getBoolean(AUTO_ADVANCE_KEY) === true,
  setAutoAdvance: (autoAdvance) => {
    storage.set(AUTO_ADVANCE_KEY, autoAdvance);
    api.setState({ autoAdvance });
  },
}));
