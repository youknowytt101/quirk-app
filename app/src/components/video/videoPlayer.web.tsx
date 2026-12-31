/**
 * 播放器适配层的 web 实现（原生端见 videoPlayer.tsx；给 m2392 VideoElement 对应的 ElementVideo 用）：用 <video> 模拟 react-native-video v7 的
 * useVideoPlayer / useEvent / VideoView 中元素页用到的部分。
 *
 * - HLS（.m3u8，服务端加密分片 + /hls/<id>.key）：Safari 交给 <video>，放不出来再退回 hls.js；别的浏览器都用 hls.js；
 *   用 hls.js 时播放列表地址加 key=inline，密钥随播放列表下发（hlsInlineKey.ts）；
 *   hls.js 的致命错误按类型恢复（媒体错误 recoverMediaError、网络错误 startLoad），其余放弃
 * - 事件：onLoad { duration }、onProgress { currentTime }（250ms 一次，和库一致）、onReadyToDisplay
 * - hasAudio：hls.js 按解析出的首个分片里有没有音频轨（BUFFER_CODECS，服务端的播放列表不带 CODECS）；
 *   浏览器直接播时看它给的音轨信息，拿不到按有音轨算
 * - 自动播放策略：带声音的 play() 被浏览器拒绝（NotAllowedError）且仍想播放时退回静音播放；被 pause() 打断的 AbortError 不处理
 * - 生命周期：渲染期只建 <video>，effect 里才开始加载（attach），清理时 detach；StrictMode 先卸后装也能重新加载
 * - playInBackground / playWhenInactive：web 上标签页切走由浏览器管，这里只存值
 */
import { Asset } from 'expo-asset';
import type Hls from 'hls.js';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle, type ViewInstance } from 'react-native';

import { withInlineHlsKey } from './hlsInlineKey';

type EventMap = {
  onLoad: { duration: number };
  onProgress: { currentTime: number };
  onReadyToDisplay: undefined;
  onEnd: undefined;
};
type EventName = keyof EventMap;
type Listener<E extends EventName> = (payload: EventMap[E]) => void;

const PROGRESS_INTERVAL_MS = 250;

function isHlsUrl(uri: string) {
  return /\.m3u8(?:$|[?#])/i.test(uri);
}

/**
 * hls.js 按需加载（2026-12-12）：它有约 585KB，原来跟主包一起下，首屏要多等；只有非 Safari 浏览器播 HLS 时才用到，
 * 第一次要用时再 import（Metro 打成单独的块），之后共用同一个模块。
 */
let hlsModule: Promise<typeof Hls> | null = null;
const loadHls = () => (hlsModule ??= import('hls.js').then((m) => m.default));

/** 同 Hls.isSupported()（不用为了判断先加载 hls.js）：有 MediaSource（或 Safari 的 ManagedMediaSource）且支持 H.264 + AAC 的 MP4 */
function hlsSupported(): boolean {
  const g = globalThis as unknown as Record<string, { isTypeSupported?: (type: string) => boolean } | undefined>;
  const mediaSource = g.ManagedMediaSource ?? g.MediaSource ?? g.WebKitMediaSource;
  return typeof mediaSource?.isTypeSupported === 'function' && mediaSource.isTypeSupported('video/mp4; codecs="avc1.42E01E,mp4a.40.2"');
}

/** 苹果的浏览器内核（iPhone 上所有浏览器都是） */
const isSafari = () => navigator.vendor.includes('Apple');

/** 网速（bit/s），各播放器共用。还没量过时用浏览器估的（Chrome 有，最多报 10 Mbps），没有就按 6 Mbps */
let bandwidth = ((navigator as { connection?: { downlink?: number } }).connection?.downlink || 6) * 1_000_000;

export class VideoPlayer {
  readonly element: HTMLVideoElement;
  loop = false;
  playInBackground = false;
  playWhenInactive = false;
  hasAudio = true;
  private hls: Hls | null = null;
  private hlsHasAudio: boolean | null = null;
  private attached = false;
  /** 每次 attach / detach 加一：hls.js 异步加载回来时会话已变（中途 detach 过）就不再挂上 */
  private session = 0;
  private wantPlaying = false;
  private listeners = new Map<EventName, Set<(payload: never) => void>>();
  private progressTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly uri: string) {
    const video = document.createElement('video');
    video.playsInline = true;
    video.preload = 'auto';
    video.muted = true;
    this.element = video;

    video.addEventListener('loadedmetadata', () => {
      this.hasAudio = this.detectAudio();
      this.emit('onLoad', { duration: Number.isFinite(video.duration) ? video.duration : 0 });
    });
    video.addEventListener('loadeddata', () => this.emit('onReadyToDisplay', undefined));
    video.addEventListener('ended', () => {
      if (this.loop) {
        video.currentTime = 0;
        if (this.wantPlaying) this.startPlayback();
      } else this.emit('onEnd', undefined);
    });
  }

  /** 开始加载源（effect 里调用；可重复调用） */
  attach() {
    if (this.attached || !this.uri) return;
    this.attached = true;
    this.session++;
    const video = this.element;
    // Safari 用自带的（省电、不用下 hls.js）。新版 Chrome 也说能直接播 HLS，但它总从低清开始、换档容易卡住，所以别的浏览器都用 hls.js
    if (isHlsUrl(this.uri) && hlsSupported() && !isSafari()) {
      // hls.js 加载完、挂上 <video> 之后才开始播（attachHls 里）
      this.attachHls();
      return;
    }
    // 自带的放不出来或中途解码出错，退回 hls.js
    if (isHlsUrl(this.uri) && hlsSupported()) video.addEventListener('error', this.onNativeHlsError);
    video.src = this.uri;
    if (this.wantPlaying) this.startPlayback();
  }

  private readonly onNativeHlsError = () => {
    const video = this.element;
    video.removeEventListener('error', this.onNativeHlsError);
    const code = video.error?.code;
    if (!this.attached || this.hls || (code !== MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED && code !== MediaError.MEDIA_ERR_DECODE)) return;
    video.removeAttribute('src');
    this.attachHls();
  };

  /** 加载 hls.js 后挂上 <video>；加载期间 detach 过（会话变了）或已经挂上就什么都不做。挂上后还想播就开始播 */
  private attachHls() {
    const session = this.session;
    loadHls()
      .then((HlsClass) => {
        if (!this.attached || session !== this.session || this.hls) return;
        // 两档清晰度按网速换（服务端 videoStreams.ts）。缺省先下低清一段试网速，网好的人也先糊两秒；改成按上一个视频量到的网速直接选
        const hls = new HlsClass({ enableWorker: true, testBandwidth: false, abrEwmaDefaultEstimate: bandwidth });
        hls.on(HlsClass.Events.BUFFER_CODECS, (_event, data) => {
          this.hlsHasAudio = Boolean(data.audio || data.audiovideo);
          this.hasAudio = this.hlsHasAudio;
        });
        hls.on(HlsClass.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          if (data.type === HlsClass.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
          else if (data.type === HlsClass.ErrorTypes.NETWORK_ERROR) hls.startLoad();
          else this.detach();
        });
        // hls.js 能读 data: 密钥：本服务的播放列表让它把密钥直接写进来（hlsInlineKey.ts）；浏览器自带的 HLS 不加
        hls.loadSource(withInlineHlsKey(this.uri));
        hls.attachMedia(this.element);
        this.hls = hls;
        if (this.wantPlaying) this.startPlayback();
      })
      .catch((error: unknown) => console.error('hls.js 加载失败，视频放不了', error));
  }

  /** 停止并释放解码资源（effect 清理里调用）；之后再 attach 会重新加载 */
  detach() {
    if (!this.attached) return;
    this.attached = false;
    this.session++;
    this.element.removeEventListener('error', this.onNativeHlsError);
    this.stopProgress();
    this.element.pause();
    if (this.hls) bandwidth = this.hls.bandwidthEstimate || bandwidth;
    this.hls?.destroy();
    this.hls = null;
    this.hlsHasAudio = null;
    this.element.removeAttribute('src');
    this.element.load();
  }

  private detectAudio(): boolean {
    if (this.hls) return this.hlsHasAudio ?? this.hasAudio;
    const v = this.element as HTMLVideoElement & { audioTracks?: { length: number }; mozHasAudio?: boolean };
    // Safari 直接播 HLS 时 loadedmetadata 那一刻音轨列表可能还是空的（轨道随分片解析才补上），
    // 空列表当成没音轨会让点按一律提示「此视频无声音」：HLS 只信非空的结果，空的按有音轨算
    if (v.audioTracks) return v.audioTracks.length > 0 || isHlsUrl(this.uri);
    if (typeof v.mozHasAudio === 'boolean') return v.mozHasAudio;
    return true;
  }

  get muted() {
    return this.element.muted;
  }
  set muted(value: boolean) {
    this.element.muted = value;
    // iOS Safari 把正在静音播放的视频取消静音时可能顺手暂停它；还想播就补一次 play()（在点按手势里调用才放行）
    if (!value && this.wantPlaying && this.attached && this.element.paused) this.startPlayback();
  }
  /** 播放倍速（同原生 player.rate）。换源时浏览器会把 playbackRate 重置成 defaultPlaybackRate，两个一起设 */
  get rate() {
    return this.element.playbackRate;
  }
  set rate(value: number) {
    this.element.defaultPlaybackRate = value;
    this.element.playbackRate = value;
  }
  get isPlaying() {
    return !this.element.paused && !this.element.ended;
  }
  get currentTime() {
    return this.element.currentTime;
  }
  set currentTime(value: number) {
    this.element.currentTime = value;
  }
  get duration() {
    return Number.isFinite(this.element.duration) ? this.element.duration : 0;
  }

  play() {
    this.wantPlaying = true;
    if (this.attached) this.startPlayback();
  }

  pause() {
    this.wantPlaying = false;
    this.element.pause();
    this.stopProgress();
  }

  private startPlayback() {
    this.element.play().catch((error: unknown) => {
      // 只处理自动播放策略的拒绝：带声音不让播就静音播；被 pause() / 换源打断（AbortError）不管
      if ((error as { name?: string } | null)?.name !== 'NotAllowedError' || !this.wantPlaying || this.element.muted) return;
      this.element.muted = true;
      this.element.play().catch(() => {});
    });
    this.startProgress();
  }

  addListener<E extends EventName>(event: E, listener: Listener<E>) {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as (payload: never) => void);
    return () => {
      set.delete(listener as (payload: never) => void);
    };
  }

  private emit<E extends EventName>(event: E, payload: EventMap[E]) {
    this.listeners.get(event)?.forEach((listener) => (listener as Listener<E>)(payload));
  }

  private startProgress() {
    if (this.progressTimer) return;
    this.progressTimer = setInterval(() => {
      if (this.isPlaying) this.emit('onProgress', { currentTime: this.element.currentTime });
    }, PROGRESS_INTERVAL_MS);
  }

  private stopProgress() {
    if (this.progressTimer) clearInterval(this.progressTimer);
    this.progressTimer = null;
  }
}

function sourceUri(source: number | string) {
  return typeof source === 'number' ? Asset.fromModule(source).uri : source;
}

export function useVideoPlayer(source: number | string, setup?: (player: VideoPlayer) => void): VideoPlayer {
  const uri = sourceUri(source);
  const create = () => {
    const p = new VideoPlayer(uri);
    setup?.(p);
    return { uri, player: p };
  };
  const [state, setState] = useState(create);
  // 源变了：渲染期间换一个播放器（React 推荐的「按 props 重置 state」写法）；渲染期不联网，加载在下面的 effect 里
  let current = state;
  if (state.uri !== uri) {
    current = create();
    setState(current);
  }

  const { player } = current;
  useEffect(() => {
    player.attach();
    return () => player.detach();
  }, [player]);
  return player;
}

export function useEvent<E extends EventName>(player: VideoPlayer, event: E, listener: Listener<E>) {
  const ref = useRef(listener);
  ref.current = listener;
  useEffect(() => player.addListener(event, (payload) => ref.current(payload)), [player, event]);
}

type VideoViewProps = {
  player: VideoPlayer;
  style?: StyleProp<ViewStyle>;
  resizeMode?: 'contain' | 'cover' | 'stretch' | 'none';
  controls?: boolean;
  pictureInPicture?: boolean;
  autoEnterPictureInPicture?: boolean;
  surfaceType?: string;
};

const OBJECT_FIT: Record<NonNullable<VideoViewProps['resizeMode']>, CSSProperties['objectFit']> = {
  contain: 'contain',
  cover: 'cover',
  stretch: 'fill',
  none: 'none',
};

export function VideoView({ player, style, resizeMode = 'contain' }: VideoViewProps) {
  const host = useRef<ViewInstance>(null);

  useEffect(() => {
    const node = host.current as unknown as HTMLElement | null;
    if (!node) return undefined;
    const video = player.element;
    Object.assign(video.style, { width: '100%', height: '100%', objectFit: OBJECT_FIT[resizeMode], display: 'block', pointerEvents: 'none' });
    video.disablePictureInPicture = true;
    node.appendChild(video);
    return () => {
      if (video.parentNode === node) node.removeChild(video);
    };
  }, [player, resizeMode]);

  return <View ref={host} style={[styles.host, style]} />;
}

const styles = StyleSheet.create({ host: { overflow: 'hidden' } });
