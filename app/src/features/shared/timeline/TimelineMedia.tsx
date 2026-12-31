/**
 * 时间线卡片的媒体区（本版新增，参考版没有对应模块；2026-12-17，照 X 首页）：圆角 16、无描边（2026-12-21 用户要求去掉原来的细描边）。
 * - 单张图片：按原比例整张显示，不裁（2026-12-18 用户定：特别长的内容整体缩小，不裁掉）。
 *   比 TIMELINE_MIN_ASPECT 还高的竖图：高度限在 宽 / TIMELINE_MIN_ASPECT，宽度按原比例变窄（靠左）；
 *   比 TIMELINE_MAX_ASPECT 还扁的横图：占满宽度，高度按原比例变矮
 * - 视频的容器按视频原比例（用户要求：和原尺寸一致），比 VIDEO_MIN_ASPECT（9:16）还高的同竖图：限高、宽度按原比例变窄
 * - 图和视频一律铺满容器，不留黑边、不留底色（2026-12-22 用户反馈 1:2 的竖视频两边露黑边；原来容器夹在 9:16、里面完整显示）。
 *   容器本来就按内容的比例定，只有轮播里被宽度上下限限住的才会裁
 * - 多张（一条帖子的几张图 / 几个视频，组里的元素）：横滑轮播（用户定，同 X 2026-04 起的样子，原来的 2 / 3 / 4 宫格作废）。
 *   一排圆角卡片同高，各按自己的比例定宽，最宽 CAROUSEL_ITEM_MAX 倍内容宽（更扁的横图铺满、裁左右），
 *   最窄 CAROUSEL_ITEM_MIN_ASPECT 倍行高（更长的竖图铺满、裁上下），右边露出下一张的边；按张吸附。
 *   左右贯穿整屏（用户要求：滑动时左边不被正文那一栏截掉）：轮播铺满屏宽，左边留出头像那一栏（insetLeft）让第一张和正文对齐，
 *   往左滑时从头像下面一直滑到屏幕左边；每张吸附时左边对齐正文那一栏
 *   高度只看 feed 已有的这一张（第一张）的比例，组成员晚到也不跳高度：先只有这一张，成员到了接在后面
 * - 视频：单张视频滑到成为列表里的当前视频（timelineActiveVideo）就循环自动播（用户定，同 X）；
 *   右下角声音开关（2026-12-18 用户要求）常驻在视频卡片上，封面和首帧等待期间也能切换。开着时滑到的视频有声起播，关着静音起播，选择存本地（state/timelineVideoSoundStore）。
 *   网页上浏览器不让有声自动播放时播放器自己退回静音，按钮按播放器实际状态显示，点一下就出声；
 *   多张的帖子拿到槽位后，轮播停在哪张、那张是视频就播哪张。首帧出来前盖封面；
 *   不是当前的、页面没聚焦、被模糊的都不挂播放器，显示封面 + 播放角标。点视频和点图一样进元素页（那里有声音、进度条、能翻组里的几张）
 * - 内容过滤为模糊的：图模糊 + 正中「查看露骨内容」胶囊（同瀑布流格子，shared/tiles/revealContent）
 * 2026-12-22 从 features/home/timeline 挪来：帖子页（features/element/post）用同一套媒体，轮播可以从中间某张开始（initialIndex）。
 * 首页分页器是原生 ViewPager2（components/HorizontalPager），里面的横向滚动先认领横滑，轮播滑到头才翻频道。
 */
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, Platform, StyleSheet as RNStyleSheet, View, type ScrollViewInstance } from 'react-native';
// 手势库的 ScrollView：横滑一开始就取消外层卡片（手势库 Pressable）的点按 / 长按；RN 自带的不会，横滑停顿一下就触发了长按开收藏面板
import { ScrollView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedScrollHandler, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { borderRadius } from '@quirk/tokens/tokens';
import type { FeedElement } from '@quirk/data';
import type { TimelineCard } from '@quirk/data/models/timeline';
import { getTimelineCard } from '@quirk/data/queries/timelineCards';
import { getScaledImageUrl, thumbnailTierFor } from '@quirk/core/imageUrl';
import { getBlurhashColorStyle } from '@quirk/core/blurhashColor';
import { AppImage } from '../../../components/AppImage';
import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { PlayIcon, StackIcon, VideoSoundIcon } from '../../../components/icons/AppIcons';
import { useEvent, useVideoPlayer, VideoView, type VideoPlayer } from '../../../components/video/videoPlayer';
import { useSheetStore } from '../../../state/sheetStore';
import { bindTimelineVideoSound, reportTimelineSoundBlocked, useTimelineVideoSoundStore } from '../../../state/timelineVideoSoundStore';
import { isTileMounted, markTileMounted } from '../tiles/tileLoadEvents';
import { revealBlurredContent } from '../tiles/revealContent';
import { CONTENT_BLUR_RADIUS, useContentTreatment } from '../tiles/useContentTreatment';
import { ARTICLE_COVER_ASPECT, linkImageBox } from './cardLayout';
import { useIsTimelineActiveVideo } from './timelineActiveVideo';
import { rememberVideoPosition } from './videoResume';

/** 单张最扁 / 最高的比例（宽 / 高）：单张图片超出范围时整张缩小（限高 / 占满宽），轮播的行高也按这个范围算 */
export const TIMELINE_MIN_ASPECT = 3 / 4;
export const TIMELINE_MAX_ASPECT = 2;
/** 单张视频最高占到 9:16 的高度（再高的限在这个高度、按原比例变窄） */
const VIDEO_MIN_ASPECT = 9 / 16;
export const TIMELINE_MEDIA_RADIUS = borderRadius.md;
/** 轮播一张最宽占内容宽的多少（留出下一张的边） */
const CAROUSEL_ITEM_MAX = 0.85;
/** 轮播高度范围（内容宽的倍数） */
// 最矮 = 最扁的比例（TIMELINE_MAX_ASPECT）放在最宽一张里的高度：第一张横图（如 16:9）正好铺满，不留上下边（2026-12-18 用户反馈，原 0.6 会留灰边）
const CAROUSEL_MIN_HEIGHT = CAROUSEL_ITEM_MAX / TIMELINE_MAX_ASPECT;
const CAROUSEL_MAX_HEIGHT = 1.1;
const CAROUSEL_GAP = 6;

const AnimatedScrollView = Animated.createAnimatedComponent(ScrollView);

const clampAspect = (aspect: number) => Math.min(TIMELINE_MAX_ASPECT, Math.max(TIMELINE_MIN_ASPECT, aspect || 1));
/** 轮播行高用的比例：图片夹在 3:4 ～ 2:1，视频按原比例（只限 9:16 ～ 2:1） */
const boxAspect = (el: FeedElement) =>
  el.isVideo ? Math.min(TIMELINE_MAX_ASPECT, Math.max(VIDEO_MIN_ASPECT, el.aspectRatio || 1)) : clampAspect(el.aspectRatio);

/** 轮播里一张最窄占行高的多少（再高的竖图铺满这个宽、裁上下） */
const CAROUSEL_ITEM_MIN_ASPECT = 0.3;

/** 单张的框（宽、高）：按原比例整张放下，太高的限高变窄，太扁的占满宽变矮 */
function singleBox(element: FeedElement, width: number): { width: number; height: number } {
  const aspect = element.aspectRatio || 1;
  const minAspect = element.isVideo ? VIDEO_MIN_ASPECT : TIMELINE_MIN_ASPECT;
  if (aspect < minAspect) {
    const height = width / minAspect;
    return { width: height * aspect, height };
  }
  return { width, height: width / aspect };
}

/** 媒体区高度（只看 feed 已有的字段，卡片数据晚到不改高度） */
export function timelineMediaHeight(element: FeedElement, width: number): number {
  if (element.mediaCount > 1) {
    const h = (width * CAROUSEL_ITEM_MAX) / boxAspect(element);
    return Math.min(width * CAROUSEL_MAX_HEIGHT, Math.max(width * CAROUSEL_MIN_HEIGHT, h));
  }
  return singleBox(element, width).height;
}

/** 轮播里一张的宽（width 内容宽，height 行高） */
const carouselItemWidth = (el: FeedElement, width: number, height: number) =>
  Math.min(width * CAROUSEL_ITEM_MAX, height * Math.max(CAROUSEL_ITEM_MIN_ASPECT, el.aspectRatio || 1));

/** 按显示宽取缩略图档（400 / 600 / 900，同网格的 CDN 档位，不另造 URL）；缓存键带档位，和网格的 `:thumb` 分开 */
function cellSource(element: FeedElement, displayWidth: number) {
  const tier = thumbnailTierFor(PixelRatio.getPixelSizeForLayoutSize(displayWidth));
  const image = element.image;
  const uri = image != null && typeof image === 'object' && 'uri' in image ? image.uri : undefined;
  if (typeof uri === 'string' && /^https?:\/\//.test(uri)) {
    return { source: { uri: getScaledImageUrl(uri, tier) }, cacheKey: `${element.id}:tl${tier}` };
  }
  return { source: image, cacheKey: undefined };
}

/** 图要放大到盖住框（轮播、链接 / 文章卡片可能裁）：按放大后的宽取图 */
const coverSourceWidth = (el: FeedElement, width: number, height: number) => Math.max(width, height * (el.aspectRatio || 1));

/** 文章卡片的封面：设了封面的用封面，没设用这一张；纯文字文章没有。不是文章返回 null */
export function articleCover(element: FeedElement, card: TimelineCard | null | undefined): FeedElement | null {
  if (card?.article == null || element.text) return null;
  const { coverElementId } = card.article;
  return card.groupMembers.find((el) => el.id === coverElementId) ?? element;
}

/** 预取时按多宽取图（和各种卡片显示的一致） */
function prefetchWidth(element: FeedElement, width: number): number {
  if (element.link) {
    const box = linkImageBox(element.aspectRatio, width);
    return coverSourceWidth(element, box.width, box.height);
  }
  const height = timelineMediaHeight(element, width);
  const boxWidth = element.mediaCount > 1 ? carouselItemWidth(element, width, height) : singleBox(element, width).width;
  return coverSourceWidth(element, boxWidth, height);
}

/** 随滚动预取的图（和卡片显示用同一个 URL、同一个缓存键）：单张按框宽，多张取第一张，链接 / 文章取卡片上那张；文字帖、没有图地址的、正挂着的不取 */
export function timelinePrefetchGetter(element: FeedElement, width: number): { uri: string; cacheKey: string } | null {
  if (element.text || isTileMounted(element.id)) return null;
  const cover = articleCover(element, getTimelineCard(element.id));
  const { source, cacheKey } = cover
    ? cellSource(cover, coverSourceWidth(cover, width, width / ARTICLE_COVER_ASPECT))
    : cellSource(element, prefetchWidth(element, width));
  if (cacheKey == null || source == null || typeof source !== 'object' || !('uri' in source) || typeof source.uri !== 'string') return null;
  return { uri: source.uri, cacheKey };
}

type Props = {
  element: FeedElement;
  /** 正文那一栏的宽（单张的宽；轮播每张的宽、高按它算） */
  width: number;
  /** 哪条列表（自动播放槽位） */
  listKey: string;
  /** 所在列表是首页当前页 */
  pagerActive: boolean;
};

/** 单张（mediaCount ≤ 1）：放在正文那一栏里 */
export function TimelineMedia({ element, width, listKey, pagerActive }: Props) {
  const box = singleBox(element, width);
  const slotActive = useIsTimelineActiveVideo(listKey, element.id) && pagerActive;
  return (
    <View style={[styles.frame, box]}>
      <MediaCell element={element} width={box.width} height={box.height} active={slotActive} />
    </View>
  );
}

type CarouselProps = Props & {
  /** 组里的几张（卡片数据到了才有，按组内顺序、含这一张）；空 = 还没到，先只放这一张 */
  groupMembers: FeedElement[];
  /** 屏幕（列表）宽：轮播铺满它 */
  fullWidth: number;
  /** 左边留出的头像那一栏（第一张和正文左对齐）、右边留白 */
  insetLeft: number;
  insetRight: number;
  /** 横滑位置（UI 线程写；卡片拿它让头像缩小让路，TimelinePost） */
  scrollX: SharedValue<number>;
  /** 按在哪一张上（点开全屏看图时从那张开始） */
  onTouchMember?: (element: FeedElement) => void;
  /** 一开始停在第几张（只在挂载时看） */
  initialIndex?: number;
  /** 停在第几张变了 */
  onIndexChange?: (index: number) => void;
};

/** 多张：横滑轮播，铺满屏宽（卡片在名字 / 文案下面单独放一行，和单张同样的间距） */
export function TimelineCarousel({
  element,
  groupMembers,
  width,
  fullWidth,
  insetLeft,
  insetRight,
  scrollX,
  listKey,
  pagerActive,
  onTouchMember,
  initialIndex = 0,
  onIndexChange,
}: CarouselProps) {
  const height = timelineMediaHeight(element, width);
  // 自动播放槽位按卡片（这一张的 id）给；轮播里再按停在哪张决定播谁
  const slotActive = useIsTimelineActiveVideo(listKey, element.id) && pagerActive;
  const items = useMemo(() => (groupMembers.length > 1 ? groupMembers : [element]), [groupMembers, element]);
  // 宽度和吸附位置缓存起来：滚动处理（UI 线程）按它们重新注册，每次渲染都新建数组会白白重注册
  const { widths, maxOffset, offsets } = useMemo(() => {
    // 图片按原比例定宽；太宽的限在 CAROUSEL_ITEM_MAX（铺满裁左右）、太窄的不窄于 CAROUSEL_ITEM_MIN_ASPECT（铺满裁上下）
    const ws = items.map((el) => carouselItemWidth(el, width, height));
    const contentWidth = insetLeft + ws.reduce((sum, w) => sum + w, 0) + CAROUSEL_GAP * (ws.length - 1) + insetRight;
    const max = Math.max(0, contentWidth - fullWidth);
    // 每张的吸附位置：左边对齐正文那一栏（内容左边有 insetLeft，偏移 = 前面几张的宽 + 间距）；最后几张对不齐的统一停在最右
    const snaps: number[] = [];
    ws.reduce((x, w) => {
      snaps.push(Math.min(x, max));
      return x + w + CAROUSEL_GAP;
    }, 0);
    return { widths: ws, maxOffset: max, offsets: snaps };
  }, [items, width, height, insetLeft, insetRight, fullWidth]);
  const [index, setIndexState] = useState(initialIndex);
  const indexValue = useSharedValue(initialIndex);
  // 滚动处理（worklet）捕获它，引用要稳定，回调经 ref 取最新的
  const onIndexChangeRef = useRef(onIndexChange);
  onIndexChangeRef.current = onIndexChange;
  const setIndex = useCallback((next: number) => {
    setIndexState(next);
    onIndexChangeRef.current?.(next);
  }, []);
  // 从中间某张开始：容器和内容都量好了才滚得过去，只滚一次
  const scrollRef = useRef<ScrollViewInstance>(null);
  const measured = useRef({ frame: false, content: false, placed: initialIndex === 0 });
  const place = (part: 'frame' | 'content') => {
    const state = measured.current;
    state[part] = true;
    if (state.placed || !state.frame || !state.content || scrollRef.current == null) return;
    state.placed = true;
    scrollRef.current.scrollTo({ x: offsets[initialIndex] ?? 0, y: 0, animated: false });
  };
  const lastIndex = items.length - 1;
  const onScroll = useAnimatedScrollHandler(
    (e) => {
      const x = e.contentOffset.x;
      scrollX.set(x);
      // 最后几张的吸附位置相同：正停在当前这张的位置上就不换（从倒数第二张开始时不会被算成最后一张）
      if (Math.abs((offsets[indexValue.get()] ?? 0) - x) < 1) return;
      let nearest = 0;
      for (let i = 1; i < offsets.length; i++) {
        if (Math.abs(offsets[i]! - x) < Math.abs(offsets[nearest]! - x)) nearest = i;
      }
      // 滑到最右时停在最后一张（最后几张的吸附位置相同）
      if (x >= maxOffset - 1) nearest = lastIndex;
      if (nearest !== indexValue.get()) {
        indexValue.set(nearest);
        runOnJS(setIndex)(nearest);
      }
    },
    [offsets, maxOffset, lastIndex],
  );

  return (
    <AnimatedScrollView
      ref={scrollRef as never}
      onLayout={() => place('frame')}
      onContentSizeChange={() => place('content')}
      horizontal
      style={{ width: fullWidth, height }}
      showsHorizontalScrollIndicator={false}
      snapToOffsets={offsets}
      decelerationRate="fast"
      disableIntervalMomentum
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={[styles.carouselContent, { paddingLeft: insetLeft, paddingRight: insetRight }]}
    >
      {items.map((el, i) => (
        <View
          key={el.id}
          style={[styles.frame, { width: widths[i], height }]}
          onTouchStart={() => onTouchMember?.(el)}
          // 网页版用鼠标点没有触摸事件
          {...(Platform.OS === 'web' ? ({ onMouseDown: () => onTouchMember?.(el) } as object) : null)}
        >
          <MediaCell element={el} width={widths[i]!} height={height} active={slotActive && i === index} />
          {/* 组成员还没到（或取不到）：轮播里只有这一张，右上角放多图角标告诉用户有好几张，点进元素页能翻 */}
          {items.length === 1 && !el.isVideo ? (
            <View style={styles.badge} pointerEvents="none">
              <StackIcon />
            </View>
          ) : null}
        </View>
      ))}
    </AnimatedScrollView>
  );
}

type CellProps = {
  element: FeedElement;
  width: number;
  height: number;
  /** 拿到了自动播放（是视频才播） */ active: boolean;
  /** 不出声音开关（链接 / 文章卡片） */ hideSound?: boolean;
};

export function MediaCell({ element, width, height, active, hideSound = false }: CellProps) {
  const { t } = useTranslation();
  // 随滚动预取跳过正挂着的（timelinePrefetchGetter）
  useLayoutEffect(() => markTileMounted(element.id), [element.id]);
  const treatment = useContentTreatment(element.id, element);
  const blurred = treatment === 'Blur';
  const { source, cacheKey } = cellSource(element, coverSourceWidth(element, width, height));
  const isFocused = useIsFocused();
  const sheetOpen = useSheetStore((s) => s.openSheetCount > 0);
  const playing = active && element.isVideo === true && element.videoUri != null && !blurred && isFocused && !sheetOpen;

  return (
    <View style={[styles.cell, { width, height }, getBlurhashColorStyle(element.blurHash)]}>
      <View style={RNStyleSheet.absoluteFill} pointerEvents="none">
        <AppImage
          source={source}
          cacheKey={cacheKey}
          style={RNStyleSheet.absoluteFill}
          contentFit="cover"
          transition={0}
          blurRadius={blurred ? CONTENT_BLUR_RADIUS : 0}
          priority="high"
          // 同瀑布流格子（MasonryTile）
          cachePolicy="memory-disk"
        />
        {playing ? <AutoplayVideo key={element.videoUri} elementId={element.id} uri={element.videoUri!} /> : null}
      </View>
      {element.isVideo && !playing ? (
        <View testID="timeline.videoCover" style={styles.badge} pointerEvents="none">
          <PlayIcon />
        </View>
      ) : null}
      {element.isVideo && !blurred && !hideSound ? <VideoSoundButton /> : null}
      {blurred ? (
        <View style={styles.blurOverlay} pointerEvents="box-none">
          <Button
            text={t('element.viewExplicitContent')}
            variant="secondary"
            size="small"
            fitContent
            onPress={() => void revealBlurredContent(element.id, element.nsfw)}
          />
        </View>
      ) : null}
    </View>
  );
}

/** 和播放器分开挂载，单张、轮播都不随自动播放切换或首帧透明度隐藏。 */
function VideoSoundButton() {
  const { t } = useTranslation();
  const muted = useTimelineVideoSoundStore((s) => !s.soundOn || s.blocked);
  const toggleSound = useTimelineVideoSoundStore((s) => s.toggleSound);
  return (
    <CustomPressable
      testID="timeline.videoSound"
      style={styles.soundButton}
      hitSlop={12}
      onPress={toggleSound}
      accessibilityRole="button"
      accessibilityLabel={muted ? t('element.unmuteVideo') : t('element.muteVideo')}
    >
      <VideoSoundIcon muted={muted} />
    </CustomPressable>
  );
}

/**
 * 当前视频才挂：循环，按声音开关有声 / 静音起播；首帧出来前透明（下面的封面露着）。
 *
 * 按钮画什么：原生上播放器的静音完全跟着开关走，按钮只看开关（store），不读 player.muted。
 * react-native-video v7 Android 的 muted 设置器是投递到主线程异步执行的，读取器却是同步读当时的音量：
 * 刚设完马上读拿到的是旧值。原来按钮跟着 player.muted 画（effect 里读一次、onProgress 每 250ms 对一次），
 * 设完立刻读到旧值画回去、下一拍又读到新值画过来，按钮就一闪一闪。
 * 网页上读写都是同步的，只多一种情况要认：浏览器不让有声自动播放时播放器自己退回静音（store 仍是开着），这时画成静音（blocked）。
 *
 * 设静音只按「上次设过的值」去重，不读 player.muted 判断（同样是读到旧值的问题）：已经静音再设一次 true，
 * Android 会把存下的音量写成 0，之后取消静音也没声音（同元素页 ElementVideo applyMuted 的说明）
 */
function AutoplayVideo({ elementId, uri }: { elementId: string; uri: string }) {
  const [ready, setReady] = useState(false);
  // 上次设给播放器的静音值；null = 还没设过（第一次按播放器当前值判断，新建的播放器不静音）
  const appliedMuted = useRef<boolean | null>(null);
  const setPlayerMuted = useCallback((p: VideoPlayer, muted: boolean) => {
    // 网页自动播放被拦后，实际静音值可能和上次设置不同，允许点按重试。
    if (Platform.OS === 'web') {
      if (p.muted !== muted) p.muted = muted;
      return;
    }
    if (appliedMuted.current === muted) return;
    const first = appliedMuted.current === null;
    appliedMuted.current = muted;
    if (!first || p.muted !== muted) p.muted = muted;
  }, []);
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    // setup 在 onLoadStart 时才跑，按那时的开关设（读 store 当前值，不用闭包里可能过时的）
    setPlayerMuted(p, !useTimelineVideoSoundStore.getState().soundOn);
    p.playInBackground = false;
    p.playWhenInactive = false;
    p.play();
  });
  const applyMuted = useCallback((muted: boolean) => setPlayerMuted(player, muted), [player, setPlayerMuted]);
  useLayoutEffect(() => bindTimelineVideoSound(applyMuted), [applyMuted]);
  useEvent(player, 'onProgress', ({ currentTime }) => {
    rememberVideoPosition(elementId, currentTime);
    if (Platform.OS === 'web' && player.muted) reportTimelineSoundBlocked(applyMuted);
  });
  useEvent(player, 'onReadyToDisplay', () => setReady(true));
  return (
    <View testID="timeline.videoPlayer" style={[RNStyleSheet.absoluteFill, { opacity: ready ? 1 : 0 }]} pointerEvents="none">
      <VideoView
        player={player}
        style={RNStyleSheet.absoluteFill}
        resizeMode="cover"
        controls={false}
        pictureInPicture={false}
        autoEnterPictureInPicture={false}
        surfaceType="texture"
      />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  frame: {
    borderRadius: TIMELINE_MEDIA_RADIUS,
    overflow: 'hidden',
    backgroundColor: theme.colors.surfaceCard,
  },
  carouselContent: { gap: CAROUSEL_GAP },
  cell: { overflow: 'hidden', backgroundColor: theme.colors.surfaceCard },
  badge: { position: 'absolute', top: 12, right: 12 },
  // 按钮只负责定位和点击，圆底和喇叭都由 VideoSoundIcon 绘制。
  // 网页：<video> 播放时由浏览器单独合成成一层，叠在圆角裁切容器里时会盖住后画的按钮，要等滚动重绘才露出来；
  // 给按钮也单独提成合成层（will-change），保证一直画在视频上面。
  soundButton: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    zIndex: 1,
    width: 26,
    height: 26,
    ...(Platform.OS === 'web' ? ({ willChange: 'transform' } as object) : null),
  },
  blurOverlay: { ...RNStyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
}));
