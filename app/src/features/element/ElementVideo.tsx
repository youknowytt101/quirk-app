/**
 * 元素页视频（m2392 VideoElement / ManagedVideoElement）。S5 / F17：底层换成参考版同款 react-native-video v7
 * （7.0.0-beta.8 + `patches/react-native-video+7.0.0-beta.8.patch` 补上参考版私有的 player.hasAudio）。
 * 播放器初始化照参考版 _temp4：loop true、muted true、playInBackground false、playWhenInactive false；
 * VideoView 照 m2392：controls false、pictureInPicture false、autoEnterPictureInPicture false、surfaceType 'texture'，元素页 resizeMode 'contain'。播放条件照m2392 VideoPlayerSurface：页面 focus && 没有打开的面板（m2162 openSheetCount）
 * && 当前元素（active，原 useIsActiveViewerElement）。
 * 首帧出来前盖视频缩略图（m2375 传 videoThumbnailUrl），避免黑屏。
 *
 * 手势和声音（本版 2026-12-12 用户定，和参考版不同：参考版点按切静音、长按暂停、静音起播）：
 * - 静音是全局 store（初值 false 有声起播，不持久化）；不是当前元素时强制静音（effectiveMuted = !active || storeMuted）
 * - 点按视频（Tap maxDuration 300 / maxDistance 12）：暂停 / 继续播放，闪 Pause / Play 图标；不是当前元素不响应。
 *   用户暂停只管这一次停留：离开当前元素就清掉，回来照常播放。
 * - 长按视频（2026-12-15 用户要求，LongPress，和点按互斥）：交给视频页 onLongPress 开视频菜单
 * - 倍速：全局 store 的 rate（视频菜单里选），加载时和每次变了都设到播放器上
 * - 右上角静音按钮 2026-12-15 用户要求去掉（曾有：点它切静音、没音轨提示「This video has no audio」）。
 *   网页上带声音的自动播放被浏览器拒绝时播放器会自己退回静音，没了按钮就点一下画面取消静音（这一下不暂停），见 handleTap
 * - 2026-12-24 用户定：暂停时正中一直显示播放图标（原来闪 800ms 就没了，停着和播着看不出区别）；
 *   按住左右两侧 2 倍速、松手恢复，按住中间开菜单；
 *   连点左侧后退、连点右侧快进，每多点一下多跳 10 秒（两侧手势只有视频页开，sideGestures；两侧的单击因此等一小会儿才生效）
 *   从时间线点进来接着刚才的位置放（shared/timeline/videoResume）
 * - 同日再定：视频页点一下是进 / 出沉浸模式（onTap），暂停按钮在评论面板上沿（paused），开着评论面板继续放（keepPlaying）；
 *   换清晰度（换源）接着原位置放；开了「自动前进」放完报 onEnded，否则循环
 * - 进度条（m2406 VideoScrubber，KQ-36）：2026-12-15 用户要求（同类短视频产品排版）挪出视频画面，画在底部操作栏胶囊上方、
 *   左右留边；2026-12-24 起每个视频一条、跟着自己的视频上下滑（用户要求；VideoScrubberBar 导出给视频页，播放器经 onPlayer 报上去）。参考版命中区 119 骑在视频底边，
 *   本版贴着胶囊，命中区改 VIDEO_SCRUBBER_HIT_AREA 28；视频底部也不再给进度条让出点按翻页区。
 *   轨道高 TRACK_HEIGHT 2，颜色跟主题 primary（底 30%、已播实色；2026-12-16 前写死白色，元素页改成跟主题后浅色底上看不见）；timeUpdate 时 progress 按两次时间差 withTiming linear；
 *   按下：轨道 200ms 变高 TRACK_HEIGHT_EXPANDED 4、时间标签出现在线上方，不跳（2026-12-15 用户要求：参考版按下就跳到按的位置）；
 *   拖动：从按下时的播放进度起，按手指横向位移跟着走并 seek（相对拖动，不是指哪跳哪）；
 *   松手：轨道和标签在 SCRUB_HIDE_MS 1000 后 200ms 收起（标签下移 2）。参考版按下时底部的加深渐变没有了（不在视频上了）
 *   缩略图（2026-12-18 用户要求）：有拼图（服务端 Video.storyboard，元素页详情给）时，拖动中进度条上方居中显示所在位置那一帧，
 *   松手才 seek（拖动中视频不跟着跳，看缩略图定位，同类视频产品的做法）；还没有拼图的视频照旧拖动中实时 seek、只显示时间
 * 没做：音量键取消静音（m2407 useAndroidVolumeUnmute，依赖原生 AudioManager m2408，要新原生依赖）。
 *
 * 2026-12-24 起用在视频页（media/VideoFeed）和图片页里混着的视频（media/PhotoPage），上面说的「元素页」指它们。
 */
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fixedColors } from '@quirk/tokens/tokens';
import { useEvent, useVideoPlayer, VideoView, type VideoPlayer } from '../../components/video/videoPlayer';
import { Image } from 'expo-image';
import { StyleSheet as RNStyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  cancelAnimation,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { darkTheme } from '@quirk/tokens/theme';

import type { ImageSource } from '@quirk/data/models/content';
import type { VideoStoryboard } from '@quirk/data/models/element';
import { PlayIcon } from '../../components/icons/AppIcons';
import { useElementViewerVideoStore } from '../../state/elementViewerVideoStore';
import { useSheetStore } from '../../state/sheetStore';
import { glassFill } from '../../theme/barConstants';
import { MOTION_DURATION, MOTION_EASING } from '../../theme/motion';
import { videoResumePosition } from '../shared/timeline/videoResume';

/** 算作「两侧」的宽度（占画面宽的比例，左右各这么多）、按住时的倍速 */
const SIDE_RATIO = 0.3;
const HOLD_SPEED = 2;
/** 两下之间不超过这么久算连点；每次跳的秒数；跳完提示停多久 */
const MULTI_TAP_MS = 300;
const SEEK_SECONDS = 10;
const SEEK_MARK_MS = 600;
/** 按住加速时手指可以挪动这么多（按久了会漂） */
const LONG_PRESS_MAX_DISTANCE = 24;
const TAP_MAX_DURATION_MS = 300;
const LONG_PRESS_MS = 500;
/** 暂停时正中的播放图标 */
const PAUSED_ICON_SIZE = 24;
/** m2406 slot41 / slot42 / slot14 */
const TRACK_HEIGHT = 2;
const TRACK_HEIGHT_EXPANDED = 4;
const SCRUB_HIDE_MS = 1000;
/** 拖动时的缩略图：长边（dp），和进度条命中区上沿的距离（时间标签在中间），淡出时长 */
const STORYBOARD_PREVIEW_EDGE = 160;
const STORYBOARD_PREVIEW_GAP = 24;
const STORYBOARD_PREVIEW_FADE_MS = MOTION_DURATION.fast;
/** 松手 seek 后最多等多久认播放器报的进度（见 VideoScrubberBar pendingSeek） */
const SEEK_SETTLE_MS = 1000;
/** 进度条命中区高（线在正中）：参考版 slot43 是 119（骑在视频底边），本版贴着底部胶囊放，太高会盖住画面下沿的点按 */
export const VIDEO_SCRUBBER_HIT_AREA = 28;

/** m2406 formatTime worklet */
function formatTime(seconds: number) {
  'worklet';
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * 只在静音状态真的变了时才设 player.muted（本版 2026-12-12 修「所有视频都没声音」）。
 * react-native-video v7 Android 的 muted 设置器：设 true 时先把当前音量存成 userVolume，设 false 时恢复 userVolume。
 * 已经静音再设一次 true，存下的就是 0，之后取消静音音量还是 0。本组件 effect 和 onLoadStart 时的 setup 都会设，
 * 原生播放器先于 effect 建好时会连设两次 true，第二次就把 userVolume 写成 0，这个视频之后点了也没声音。
 */
function applyMuted(player: VideoPlayer, muted: boolean) {
  if (player.muted !== muted) player.muted = muted;
}

/** 两个视频源是不是同一个视频：随包资源比资源号，远程地址比去掉查询参数（签名、过期时间）后的部分 */
function isSameVideo(a: Props['source'], b: Props['source']): boolean {
  if (typeof a === 'number' || typeof b === 'number') return a === b;
  return a.uri.split('?')[0] === b.uri.split('?')[0];
}

type Props = {
  /** 视频地址：远程 { uri } 或随包资源号 */
  source: number | { uri: string };
  poster: ImageSource;
  active: boolean;
  style: StyleProp<ViewStyle>;
  /** 按它接着时间线上刚放到的位置放 */
  elementId?: string;
  /** 本版 2026-12-11：封面出来前垫的图（元素页传网格缩略图，和预览阶段画的同一张） */
  posterPlaceholder?: { uri: string; cacheKey: string };
  /** 播放器建好 / 换了报给页面画进度条（见文件头），卸载时报 null（播放器随之释放）；要传稳定的函数 */
  onPlayer?: (player: VideoPlayer | null) => void;
  /** 本版 2026-12-15：长按视频（视频页开菜单）；不是当前元素不响应 */
  onLongPress?: () => void;
  /** 给了就由它处理点按（进 / 出沉浸模式、叫回界面、关评论面板），不暂停 */
  onTap?: () => void;
  /** 页面要它停着 */
  paused?: boolean;
  /** 开着面板也继续放 */
  keepPlaying?: boolean;
  /** 给了就不循环，放完报一次 */
  onEnded?: () => void;
  /** 两侧手势：按住 2 倍速（开始 / 结束时报给页面画提示）、连点快退快进 */
  sideGestures?: boolean;
  onBoost?: (boosting: boolean) => void;
};

export function ElementVideo({
  source,
  poster,
  active,
  style,
  elementId,
  posterPlaceholder,
  onPlayer,
  onLongPress,
  onTap,
  paused = false,
  keepPlaying = false,
  onEnded,
  sideGestures = false,
  onBoost,
}: Props) {
  // 本版 2026-12-15：元素页先用格子里的地址起播（seedVideoUri），详情回来给的是同一个视频重新签的地址（只有查询参数不同）。
  // 这种情况沿用在播的地址，不重建播放器：播放列表和密钥起播时已经取过，之后的分片是公开地址，不再用到签名
  const [playingSource, setPlayingSource] = useState(source);
  // 放到哪了；换源（换清晰度）后从这里接着放。第一次的值是时间线上刚放到的位置
  const position = useRef(0);
  const [resumeAt] = useState(() => (elementId == null ? null : videoResumePosition(elementId)));
  const seekOnLoad = useRef(resumeAt);
  const [firstFrame, setFirstFrame] = useState(false);
  if (playingSource !== source && !isSameVideo(playingSource, source)) {
    seekOnLoad.current = position.current;
    setPlayingSource(source);
    // 新播放器出画面前盖着封面，不黑一下
    setFirstFrame(false);
  }
  const storeMuted = useElementViewerVideoStore((s) => s.muted);
  const rate = useElementViewerVideoStore((s) => s.rate);
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const effectiveMuted = !active ? true : storeMuted;
  // setup 在 onLoadStart 时才跑（库换掉临时播放器之后），比下面的 effect 晚；本版 2026-12-12 起按当时的静音状态设，
  // 不再固定设 true：否则加载完成前取消的静音（或上一个视频取消后全局是不静音）会被它盖掉，effect 不会再跑，要点两下才出声
  const effectiveMutedRef = useRef(effectiveMuted);
  effectiveMutedRef.current = effectiveMuted;
  const loops = onEnded == null;
  const loopsRef = useRef(loops);
  loopsRef.current = loops;
  const player = useVideoPlayer(typeof playingSource === 'number' ? playingSource : playingSource.uri, (p) => {
    p.loop = loopsRef.current;
    applyMuted(p, effectiveMutedRef.current);
    p.rate = rateRef.current;
    p.playInBackground = false;
    p.playWhenInactive = false;
  });

  useEffect(() => {
    applyMuted(player, effectiveMuted);
  }, [effectiveMuted, player]);
  useEffect(() => {
    player.loop = loops;
  }, [loops, player]);
  // 倍速变了就设（rate 为 0 会暂停，这里只会是面板里那几档）
  useEffect(() => {
    if (player.rate !== rate) player.rate = rate;
  }, [player, rate]);

  // m2392 VideoPlayerSurface：播放 = useIsFocused() && openSheetCount == 0 && 当前元素。
  // 参考版没有「滚过媒体区就暂停」（S0 实测：滚到相似网格仍在播放，KI-57）；打开任何面板都暂停。
  // 本版 2026-12-12：再加上「用户没点暂停」。记的是暂停时的视频源：换了源自然失效；离开当前元素就清掉（渲染期按 props 重置 state）
  const isFocused = useIsFocused();
  const sheetOpen = useSheetStore((s) => s.openSheetCount > 0);
  const sourceKey = typeof playingSource === 'number' ? playingSource : playingSource.uri;
  const [pausedSource, setPausedSource] = useState<string | number | null>(null);
  if (!active && pausedSource !== null) setPausedSource(null);
  const userPaused = active && pausedSource === sourceKey;
  const shouldPlay = isFocused && (!sheetOpen || keepPlaying) && active && !userPaused && !paused;

  useEffect(() => {
    if (shouldPlay) player.play();
    else player.pause();
  }, [shouldPlay, player]);

  // 进后台 / 回前台：库自己处理（playInBackground / playWhenInactive false → 自动暂停、不释放解码器，回来续播，S0 实测），不用补

  useEffect(() => {
    onPlayer?.(player);
    return () => onPlayer?.(null);
  }, [onPlayer, player]);

  // m2392 t9：onReadyToDisplay 后撤掉封面
  useEvent(player, 'onReadyToDisplay', () => setFirstFrame(true));

  useEvent(player, 'onLoad', ({ duration }) => {
    const at = seekOnLoad.current;
    seekOnLoad.current = null;
    // 快放完的从头来
    if (at != null && at > 0 && at < duration - 1) player.currentTime = at;
  });
  useEvent(player, 'onProgress', ({ currentTime }) => {
    position.current = currentTime;
  });
  useEvent(player, 'onEnd', () => {
    // 不循环时放完会停在末尾，安卓上再 play 也不动：倒回开头，滑回来接着能放
    if (!loopsRef.current) player.currentTime = 0;
    if (active) onEnded?.();
  });

  // 本版 2026-12-12 用户定：点按视频 = 暂停 / 继续（参考版 m2392 t15 是切静音）。在点按回调里直接调 play / pause，
  // 不只等 effect：iOS Safari 只认用户手势里发起的有声播放。
  // 2026-12-15 静音按钮去掉后：web 上带声音的 play() 被自动播放策略拒绝时播放器自己退回静音（store 仍是不静音），
  // 这时点一下只取消静音、不暂停（在手势里设，Safari 才认）；原生上播放器和 store 一致，不会走到这里
  const widthRef = useRef(0);
  const sideOf = useCallback((x: number) => {
    const width = widthRef.current;
    return x < width * SIDE_RATIO ? -1 : x > width * (1 - SIDE_RATIO) ? 1 : 0;
  }, []);

  const singleTap = () => {
    if (onTap) {
      onTap();
      return;
    }
    if (userPaused) {
      setPausedSource(null);
      player.play();
    } else {
      setPausedSource(sourceKey);
      player.pause();
    }
  };
  const singleTapRef = useRef(singleTap);
  singleTapRef.current = singleTap;

  // ---- 两侧连点快退 / 快进 ----
  const [seekMark, setSeekMark] = useState<{ side: -1 | 1; total: number } | null>(null);
  useEffect(() => {
    if (seekMark == null) return;
    const timer = setTimeout(() => setSeekMark(null), SEEK_MARK_MS);
    return () => clearTimeout(timer);
  }, [seekMark]);
  /** 上一下点在哪侧；target 是连点中要跳到的位置（播放器的 currentTime 刚设完读到的还是旧值） */
  const lastTap = useRef<{ side: -1 | 1; at: number; total: number; target: number } | null>(null);
  const pendingTap = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!active) clearTimeout(pendingTap.current);
    return () => clearTimeout(pendingTap.current);
  }, [active]);

  const handleTap = useCallback(
    (x: number) => {
      if (!active) return;
      if (player.muted && !storeMuted) {
        applyMuted(player, false);
        return;
      }
      const side = sideGestures ? sideOf(x) : 0;
      if (side === 0) {
        singleTapRef.current();
        return;
      }
      const now = Date.now();
      const prev = lastTap.current;
      if (prev != null && prev.side === side && now - prev.at < MULTI_TAP_MS) {
        clearTimeout(pendingTap.current);
        const end = player.duration > 0 ? player.duration - 0.1 : Number.MAX_VALUE;
        const from = prev.total > 0 ? prev.target : player.currentTime;
        const target = Math.min(end, Math.max(0, from + side * SEEK_SECONDS));
        const total = prev.total + SEEK_SECONDS;
        player.currentTime = target;
        lastTap.current = { side, at: now, total, target };
        setSeekMark({ side, total });
        return;
      }
      lastTap.current = { side, at: now, total: 0, target: 0 };
      pendingTap.current = setTimeout(() => singleTapRef.current(), MULTI_TAP_MS);
    },
    [active, player, sideGestures, sideOf, storeMuted],
  );

  // 按住两侧加速：只改播放器，不改选好的倍速
  const boosting = useRef(false);
  const handleLongPress = useCallback(
    (x: number) => {
      if (!active) return;
      if (sideGestures && sideOf(x) !== 0 && !userPaused) {
        boosting.current = true;
        player.rate = HOLD_SPEED;
        onBoost?.(true);
        return;
      }
      onLongPress?.();
    },
    [active, sideGestures, sideOf, userPaused, player, onBoost, onLongPress],
  );
  const endBoost = useCallback(() => {
    if (!boosting.current) return;
    boosting.current = false;
    player.rate = rateRef.current;
    onBoost?.(false);
  }, [player, onBoost]);
  // 滑走时手势被取消不一定报结束
  useEffect(() => {
    if (!active) endBoost();
  }, [active, endBoost]);

  const tap = Gesture.Tap()
    .maxDuration(TAP_MAX_DURATION_MS)
    .maxDistance(12)
    .onEnd((e, success) => {
      if (success) runOnJS(handleTap)(e.x);
    });
  const longPress = Gesture.LongPress()
    .minDuration(LONG_PRESS_MS)
    .maxDistance(LONG_PRESS_MAX_DISTANCE)
    .onStart((e) => {
      runOnJS(handleLongPress)(e.x);
    })
    .onFinalize(() => {
      runOnJS(endBoost)();
    });
  // 长按先认：按住到时长就是长按，点按（≤ 300ms）不会等到它
  const gesture = Gesture.Exclusive(longPress, tap);

  return (
    <GestureDetector
      gesture={gesture}
      // 网页版：点按不拦滑动，横竖滑动交给浏览器；manipulation 和 html 上的 pan-x pan-y 取交集
      touchAction="manipulation"
    >
      <View style={style} onLayout={(e) => (widthRef.current = e.nativeEvent.layout.width)}>
        <VideoView
          player={player}
          style={RNStyleSheet.absoluteFill}
          resizeMode="contain"
          controls={false}
          pictureInPicture={false}
          autoEnterPictureInPicture={false}
          surfaceType="texture"
        />
        {firstFrame ? null : (
          <Image source={poster} placeholder={posterPlaceholder} placeholderContentFit="contain" style={RNStyleSheet.absoluteFill} contentFit="contain" />
        )}
        {userPaused || (active && paused) ? <PausedMark /> : null}
        {active && seekMark ? <SeekMark side={seekMark.side} total={seekMark.total} /> : null}
      </View>
    </GestureDetector>
  );
}

/** 连点跳了几秒：标在点的那一侧 */
function SeekMark({ side, total }: { side: -1 | 1; total: number }) {
  return (
    <View testID="video.seek" style={[styles.seekMark, side < 0 ? styles.seekLeft : styles.seekRight]} pointerEvents="none">
      <Text style={styles.seekText}>{`${side < 0 ? '−' : '+'}${total}s`}</Text>
    </View>
  );
}

/**
 * m2406 VideoScrubber 的底部进度条部分。本版由视频页画在底部胶囊上方，每个视频一条（见文件头）：
 * 组件本身高 VIDEO_SCRUBBER_HIT_AREA、线在正中，按下时时间标签画在它上方；换清晰度（换播放器）不重挂，进度接着走
 */
export function VideoScrubberBar({ player, storyboard }: { player: VideoPlayer; storyboard?: VideoStoryboard }) {
  const progress = useSharedValue(0);
  const durationSV = useSharedValue(0);
  const lastTime = useSharedValue(0);
  const trackWidth = useSharedValue(0);
  const trackHeight = useSharedValue(TRACK_HEIGHT);
  const labelsOpacity = useSharedValue(0);
  const labelsTranslateY = useSharedValue(2);
  const displayedTime = useSharedValue(0);
  const isScrubbing = useSharedValue(false);
  /** 按下时的播放进度（拖动从它起算） */
  const startRatio = useSharedValue(0);
  const [duration, setDuration] = useState(0);
  const [currentText, setCurrentText] = useState('0:00');
  // 有拼图：拖动中只更新缩略图、松手才 seek；没有：拖动中实时 seek（见文件头）
  const seekOnRelease = storyboard != null;
  const previewOpacity = useSharedValue(0);
  /** 这次按下拖动过（松手时才 seek 的情况下，只按不拖不 seek） */
  const dragged = useSharedValue(false);

  useEvent(player, 'onLoad', ({ duration: d }) => {
    const value = Number.isFinite(d) ? d : 0;
    durationSV.set(value);
    setDuration(value);
  });
  // 原 t1 onProgress（库固定 250ms 一次）：没在拖时，按两次 currentTime 的差值 linear 走到新进度；循环回到开头直接跳
  // 松手 seek 之后、播放器真的跳到之前（最多 SEEK_SETTLE_MS），onProgress 可能还报旧时间：先不认，免得条回跳一下再跳过去
  const pendingSeek = useRef<{ target: number; until: number } | null>(null);
  useEvent(player, 'onProgress', ({ currentTime }) => {
    if (isScrubbing.get()) return;
    const pending = pendingSeek.current;
    if (pending != null) {
      if (Math.abs(currentTime - pending.target) > 1 && Date.now() < pending.until) return;
      pendingSeek.current = null;
    }
    let dur = durationSV.get();
    if (dur <= 0 && player.duration > 0) {
      dur = player.duration;
      durationSV.set(dur);
      setDuration(dur);
    }
    const ratio = dur > 0 ? currentTime / dur : 0;
    const ms = Math.max(0, Math.min(1000, Math.round(Math.max(0, currentTime - lastTime.get()) * 1000)));
    if (ratio < progress.get()) progress.set(ratio);
    else progress.set(withTiming(ratio, { duration: ms, easing: MOTION_EASING.linear }));
    lastTime.set(currentTime);
  });

  const seekTo = useCallback(
    (seconds: number) => {
      player.currentTime = seconds;
    },
    [player],
  );
  const onScrubBegin = useCallback(() => isScrubbing.set(true), [isScrubbing]);
  const onScrubEnd = useCallback(
    (seekSeconds: number | null) => {
      if (seekSeconds != null) {
        player.currentTime = seekSeconds;
        pendingSeek.current = { target: seekSeconds, until: Date.now() + SEEK_SETTLE_MS };
      }
      isScrubbing.set(false);
      // seek 是异步的，这时 player.currentTime 可能还是旧值：按目标时间算下一次 onProgress 的补间
      lastTime.set(seekSeconds ?? player.currentTime);
    },
    [isScrubbing, lastTime, player],
  );

  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin(() => {
      // 原 VideoScrubberTsx10：参考版按下就 seek 到按的位置；本版按下不跳，记下当前进度（见文件头）
      dragged.set(false);
      const w = trackWidth.get();
      const dur = durationSV.get();
      if (w <= 0 || dur <= 0) return;
      cancelAnimation(progress);
      startRatio.set(progress.get());
      cancelAnimation(labelsOpacity);
      cancelAnimation(labelsTranslateY);
      trackHeight.set(withTiming(TRACK_HEIGHT_EXPANDED, { duration: MOTION_DURATION.base }));
      labelsOpacity.set(1);
      labelsTranslateY.set(0);
      displayedTime.set(startRatio.get() * dur);
      if (seekOnRelease) {
        cancelAnimation(previewOpacity);
        previewOpacity.set(1);
      }
      runOnJS(onScrubBegin)();
    })
    .onUpdate((e) => {
      // 原 VideoScrubberTsx9：本版按手指横向位移从按下时的进度起算
      const w = trackWidth.get();
      const dur = durationSV.get();
      if (w <= 0 || dur <= 0) return;
      const ratio = Math.max(0, Math.min(1, startRatio.get() + e.translationX / w));
      progress.set(ratio);
      displayedTime.set(ratio * dur);
      dragged.set(true);
      if (!seekOnRelease) runOnJS(seekTo)(ratio * dur);
    })
    .onFinalize(() => {
      // 原 VideoScrubberTsx8
      previewOpacity.set(withTiming(0, { duration: STORYBOARD_PREVIEW_FADE_MS }));
      trackHeight.set(withDelay(SCRUB_HIDE_MS, withTiming(TRACK_HEIGHT, { duration: MOTION_DURATION.base })));
      labelsOpacity.set(withDelay(SCRUB_HIDE_MS, withTiming(0, { duration: MOTION_DURATION.base })));
      labelsTranslateY.set(withDelay(SCRUB_HIDE_MS, withTiming(2, { duration: MOTION_DURATION.base })));
      runOnJS(onScrubEnd)(seekOnRelease && dragged.get() ? displayedTime.get() : null);
    });

  // 原 VideoScrubberTsx15 / Tsx16：当前时间文字跟 displayedTime 走
  useAnimatedReaction(
    () => formatTime(displayedTime.get()),
    (text, previous) => {
      if (text !== previous) runOnJS(setCurrentText)(text);
    },
  );

  const trackStyle = useAnimatedStyle(() => {
    const height = trackHeight.get();
    return { height, top: (VIDEO_SCRUBBER_HIT_AREA - height) / 2 };
  });
  const fillStyle = useAnimatedStyle(() => {
    const height = trackHeight.get();
    return { width: progress.get() * trackWidth.get(), height, top: (VIDEO_SCRUBBER_HIT_AREA - height) / 2 };
  });
  const labelsStyle = useAnimatedStyle(() => ({
    opacity: labelsOpacity.get(),
    transform: [{ translateY: labelsTranslateY.get() }],
  }));

  return (
    <View pointerEvents="box-none" style={styles.bottomBar}>
      {storyboard ? <StoryboardPreview storyboard={storyboard} time={displayedTime} opacity={previewOpacity} /> : null}
      <Animated.View pointerEvents="none" style={[styles.labelsRow, labelsStyle]}>
        <Text style={styles.timeText}>{currentText}</Text>
        <Text style={styles.timeText}>{formatTime(duration)}</Text>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <View style={styles.trackContainer} onLayout={(e) => trackWidth.set(e.nativeEvent.layout.width)}>
          <Animated.View style={[styles.track, trackStyle]} />
          <Animated.View style={[styles.trackFill, fillStyle]} />
        </View>
      </GestureDetector>
    </View>
  );
}

/**
 * 拖进度条时上方居中的缩略图（本版 2026-12-18）：显示拼图里离当前拖到的时间最近的那一帧。
 * 整张拼图按显示尺寸放大 / 缩小后放进只露一格的框里，按帧号平移（UI 线程算，拖动不经 JS）。
 * 不拖时透明但一直挂着：元素页一打开就开始下载拼图，按下时已经在了
 */
function StoryboardPreview({ storyboard, time, opacity }: { storyboard: VideoStoryboard; time: SharedValue<number>; opacity: SharedValue<number> }) {
  const { columns, rows, frameWidth, frameHeight, count, interval } = storyboard;
  const scale = STORYBOARD_PREVIEW_EDGE / Math.max(frameWidth, frameHeight);
  const width = Math.round(frameWidth * scale);
  const height = Math.round(frameHeight * scale);
  const containerStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const sheetStyle = useAnimatedStyle(() => {
    const index = Math.max(0, Math.min(count - 1, Math.round(time.get() / interval)));
    return { transform: [{ translateX: -(index % columns) * width }, { translateY: -Math.floor(index / columns) * height }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.previewDock, containerStyle]}>
      <View style={[styles.previewFrame, { width, height }]}>
        <Animated.View style={[{ width: columns * width, height: rows * height }, sheetStyle]}>
          <Image source={{ uri: storyboard.url }} style={RNStyleSheet.absoluteFill} contentFit="fill" transition={0} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/** 停着的标记：正中的播放图标，继续播放就撤 */
function PausedMark() {
  return (
    <Animated.View
      testID="video.paused"
      entering={FadeIn.duration(MOTION_DURATION.fast)}
      exiting={FadeOut.duration(MOTION_DURATION.fast)}
      style={styles.pausedContainer}
      pointerEvents="none"
    >
      <View style={styles.pausedPill}>
        <PlayIcon size={PAUSED_ICON_SIZE} color={fixedColors.onMedia} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  // m2406 bottomBar / labelsRow / timeText / trackContainer / track / trackFill（本版放在元素页底部胶囊上方，见文件头）
  bottomBar: { height: VIDEO_SCRUBBER_HIT_AREA },
  // 时间标签在线上方
  labelsRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: VIDEO_SCRUBBER_HIT_AREA - theme.spacing.xxs,
    zIndex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    // 和线的两端对齐（元素页给整条留了左右边距）
  },
  timeText: { ...theme.typography.subtext2, color: darkTheme.colors.textPrimary },
  // 缩略图：整条进度条（元素页左右留边对称）正中，时间标签上方
  previewDock: { position: 'absolute', left: 0, right: 0, bottom: VIDEO_SCRUBBER_HIT_AREA + STORYBOARD_PREVIEW_GAP, alignItems: 'center' },
  previewFrame: {
    overflow: 'hidden',
    borderRadius: theme.borderRadius.md,
    borderWidth: 2,
    borderColor: darkTheme.colors.onMedia,
    backgroundColor: darkTheme.colors.mediaBackground,
  },
  trackContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: VIDEO_SCRUBBER_HIT_AREA,
    justifyContent: 'center',
  },
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: '100%',
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT_EXPANDED / 2,
    backgroundColor: glassFill(darkTheme.colors.actionPrimary, 0.3),
  },
  // 两端圆头（线不再贯穿整屏，露出端头）
  trackFill: { position: 'absolute', left: 0, height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT_EXPANDED / 2, backgroundColor: darkTheme.colors.actionPrimary },
  seekMark: { position: 'absolute', top: 0, bottom: 0, width: '30%', alignItems: 'center', justifyContent: 'center' },
  seekLeft: { left: 0 },
  seekRight: { right: 0 },
  seekText: {
    ...darkTheme.typography.bodyMedium,
    color: fixedColors.onMedia,
    backgroundColor: darkTheme.colors.mediaScrim,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xxs,
    borderRadius: theme.borderRadius.full,
    overflow: 'hidden',
  },
  pausedContainer: { ...RNStyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center' },
  pausedPill: {
    width: 64,
    height: 64,
    borderRadius: theme.borderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: darkTheme.colors.mediaScrim,
  },
}));
