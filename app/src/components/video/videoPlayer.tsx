/**
 * 播放器适配层：原生端就是 react-native-video v7。web 端见 videoPlayer.web.tsx（<video> + hls.js），
 * 只实现元素页视频（features/element/ElementVideo.tsx）用到的那部分接口，页面代码两端共用。
 * useVideoPlayer 包一层：本服务的 HLS 播放列表地址加 key=inline，密钥随播放列表下发（hlsInlineKey.ts）
 */
import { useVideoPlayer as useLibraryVideoPlayer } from 'react-native-video';

import { withInlineHlsKey } from './hlsInlineKey';

export { useEvent, VideoView, type VideoPlayer } from 'react-native-video';

export function useVideoPlayer(...[source, setup]: Parameters<typeof useLibraryVideoPlayer>): ReturnType<typeof useLibraryVideoPlayer> {
  return useLibraryVideoPlayer(typeof source === 'string' ? withInlineHlsKey(source) : source, setup);
}
