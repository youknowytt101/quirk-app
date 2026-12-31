/**
 * 视频页（2026-12-24 用户要求照 X / 同类短视频产品）：一屏一个视频，上下滑换；第一个是点开的那个，往上滑是相似的视频（videoQueue）。
 * 点一下画面进 / 出沉浸模式（只剩视频），按住两侧 2 倍速、连点两侧快退 / 快进，往右滑返回；按住中间和右上角三点开同一个菜单（VideoMenu）。
 * 菜单和面板开着时视频都接着放。评论 /「谁收藏了」面板开着时：视频缩到面板上面，静音、暂停在面板上沿外面右侧（PanelControls），没有进度条，点画面收起面板。
 * 作者名、文案和进度条跟着各自的视频一起滑，底部操作栏固定。固定黑底（MediaScreen 套深色主题）。
 * 只有当前的和上下各一个挂播放器，滑过去时已经在缓冲。
 */
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, FlatList, Platform, Pressable, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { HlsVariant } from '@quirk/core/hlsVariants';
import type { FeedElement } from '@quirk/data';
import { darkTheme } from '@quirk/tokens/theme';
import { INTERACTION_SOURCE } from '@quirk/data/models/interactions';
import { fetchSimilarVideos } from '@quirk/data/queries/elementQueries';
import { fetchTimelineCard, requestTimelineCards } from '@quirk/data/queries/timelineCards';
import { useVideoVariants } from '@quirk/data/queries/useVideoVariants';
import { AppImage } from '../../../components/AppImage';
import { Button } from '../../../components/Button';
import { HeaderBackButton, HeaderIconButton } from '../../../components/HeaderIconButton';
import { MoreIcon } from '../../../components/icons/SvgIcons';
import type { VideoPlayer } from '../../../components/video/videoPlayer';
import { useElementViewerVideoStore } from '../../../state/elementViewerVideoStore';
import { useTabBarStore } from '../../../state/tabBarStore';
import { getBarBottom, glassFill, HEADER_CONTENT_HEIGHT, HEADER_HORIZONTAL_INSET, HEADER_ICON_SIZE, TAB_BAR_HEIGHT_DEFAULT } from '../../../theme/barConstants';
import { MOTION_DURATION, MOTION_EASING } from '../../../theme/motion';
import { revealBlurredContent } from '../../shared/tiles/revealContent';
import { tileThumbnailPlaceholder } from '../../shared/tiles/tileImage';
import { CONTENT_BLUR_RADIUS, useContentTreatment } from '../../shared/tiles/useContentTreatment';
import { ElementVideo, VIDEO_SCRUBBER_HIT_AREA, VideoScrubberBar } from '../ElementVideo';
import { usableSeedVideoUri } from '../seedVideoUri';
import type { ViewerNavigation } from '../useElementViewerMenu';
import { useSheetShrinkTransition } from '../useSheetShrinkTransition';
import { MediaCaption } from './MediaCaption';
import { PanelControls } from './PanelControls';
import { useMediaPost, type MediaOrigin } from './useMediaPost';
import { VideoMenu } from './VideoMenu';
import { createVideoQueue } from './videoQueue';

const PAGE_SIZE = 20;
/** 离末尾还剩这么多个时取下一批 */
const LOAD_AHEAD = 4;
/** 没取到（断网）过这么久再试 */
const RETRY_MS = 3000;
const CAPTION_MAX_HEIGHT_RATIO = 0.45;
/** 宽高比超过这个的视频给转横屏 */
const LANDSCAPE_MIN_ASPECT = 1.2;
/** 往右走这么多算右滑返回，先往左 / 竖着走这么多就让给别的手势 */
const SWIPE_ACTIVE_X = 24;
const SWIPE_FAIL = 16;
/** 拖过屏宽的这么多、或松手时这么快（dp/秒），就返回 */
const SWIPE_BACK_RATIO = 0.25;
const SWIPE_BACK_VELOCITY = 700;
/** 第三方组件不认 unistyles 的样式，用普通对象 */
const FILL = { flex: 1 } as const;
const NO_VARIANTS: HlsVariant[] = [];

/** 点开的那条帖子还有别的视频的，先排在它后面，再接相似的 */
async function fetchNextVideos(firstId: string, seedId: string, cursor: string | null) {
  if (seedId !== firstId || cursor != null) return fetchSimilarVideos(seedId, cursor, PAGE_SIZE);
  const [card, page] = await Promise.all([fetchTimelineCard(firstId), fetchSimilarVideos(seedId, cursor, PAGE_SIZE)]);
  return { ...page, items: [...(card?.groupMembers ?? []), ...page.items] };
}

type Props = { first: FeedElement; origin: MediaOrigin; navigation: ViewerNavigation };

export function VideoFeed({ first, origin, navigation }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [height, setHeight] = useState(window.height);
  const isFocused = useIsFocused();

  // ---- 往上滑的那串视频 ----
  const [videos, setVideos] = useState([first]);
  const [index, setIndex] = useState(0);
  const [loadMore] = useState(() => createVideoQueue(first, (seedId, cursor) => fetchNextVideos(first.id, seedId, cursor)));
  const nearEnd = index >= videos.length - LOAD_AHEAD;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!nearEnd) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    loadMore()
      .then((next) => {
        if (next == null || next.length === 0) return;
        requestTimelineCards(next.map((el) => el.id));
        setVideos((current) => [...current, ...next]);
      })
      .catch(() => {
        retry = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS);
      });
    return () => clearTimeout(retry);
  }, [nearEnd, index, attempt, loadMore]);

  const current = videos[index]!;
  // 往下滑出来的算「相似内容」来的，种子是点开的那个
  const currentOrigin: MediaOrigin = index === 0 ? origin : { interactionSource: INTERACTION_SOURCE.SimilarElements, contextId: first.id, fromPost: false };

  // ---- 沉浸模式、横屏、按住加速 ----
  const [immersive, setImmersive] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const canRotate = Platform.OS !== 'web' && current.aspectRatio > LANDSCAPE_MIN_ASPECT;
  const [boosting, setBoosting] = useState(false);
  const requestBarHide = useTabBarStore((s) => s.requestHide);
  const bareBar = immersive || landscape;
  useEffect(() => {
    if (bareBar && isFocused) return requestBarHide();
  }, [bareBar, isFocused, requestBarHide]);
  useEffect(() => {
    if (!landscape || !isFocused) return;
    navigation.setOptions?.({ orientation: 'landscape' });
    // 横屏时的返回键先转回竖屏
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setLandscape(false);
      return true;
    });
    return () => {
      back.remove();
      navigation.setOptions?.({ orientation: 'portrait' });
    };
  }, [landscape, isFocused, navigation]);
  const chromeStyle = useAnimatedStyle(() => ({ opacity: withTiming(immersive ? 0 : 1, { duration: MOTION_DURATION.fast }) }), [immersive]);

  const { onSheetTop, shrinkStyle, shrinkFadeStyle, onMediaRect, sheetTop } = useSheetShrinkTransition({
    topInset: insets.top,
    estimatedMediaRect: { top: 0, height },
    height,
  });
  const videoHeight = Math.min(height, window.width / current.aspectRatio);
  useEffect(() => onMediaRect((height - videoHeight) / 2, videoHeight), [onMediaRect, height, videoHeight]);

  const post = useMediaPost({ element: current, origin: currentOrigin, navigation, onSheetTop });
  const { panelOpen, panelShown, closePanel, optionsShown } = post;

  // 暂停钮只在评论面板上沿：面板一收就接着放
  const [paused, setPaused] = useState(false);
  if (paused && !panelOpen) setPaused(false);
  const onTapVideo = useCallback(() => {
    if (panelOpen) closePanel();
    else setImmersive((on) => !on);
  }, [panelOpen, closePanel]);

  // ---- 清晰度、自动前进 ----
  const autoAdvance = useElementViewerVideoStore((s) => s.autoAdvance);
  const detailsUri = typeof post.details?.video?.source === 'object' ? post.details.video.source.uri : null;
  const variants = useVideoVariants(detailsUri ?? current.videoUri ?? null, post.optionsOpen) ?? NO_VARIANTS;

  // ---- 右滑返回：整页跟着手指走，露出下面那一页 ----
  const dragX = useSharedValue(0);
  const width = window.width;
  const { goBack } = navigation;
  const swipeBack = Gesture.Pan()
    .enabled(!landscape && !panelOpen)
    .activeOffsetX(SWIPE_ACTIVE_X)
    .failOffsetX(-SWIPE_FAIL)
    .failOffsetY([-SWIPE_FAIL, SWIPE_FAIL])
    .onUpdate((e) => dragX.set(Math.max(0, e.translationX)))
    .onEnd((e, success) => {
      if (success && (dragX.get() > width * SWIPE_BACK_RATIO || e.velocityX > SWIPE_BACK_VELOCITY)) {
        dragX.set(
          withTiming(width, { duration: MOTION_DURATION.fast }, (done) => {
            if (done) runOnJS(goBack)();
          }),
        );
        return;
      }
      dragX.set(withTiming(0, { duration: MOTION_DURATION.base, easing: MOTION_EASING.decelerate }));
    });
  const dragStyle = useAnimatedStyle(() => ({ transform: [{ translateX: dragX.get() }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, dragX.get() / width) }), [width]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.y / height);
    if (next !== index && next >= 0 && next < videos.length) setIndex(next);
  };
  // 页面高度变了（转屏、网页地址栏收起）：对齐到当前这个
  const listRef = useRef<FlatList<FeedElement>>(null);
  const indexRef = useRef(index);
  indexRef.current = index;
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: indexRef.current * height, animated: false });
  }, [height]);
  // 放完接下一个（横屏和开着评论、菜单时不跳，原地循环）
  const advances = autoAdvance && !landscape && !panelShown && !optionsShown && index + 1 < videos.length;
  const advance = useCallback(() => listRef.current?.scrollToOffset({ offset: (indexRef.current + 1) * height, animated: true }), [height]);

  const barTop = getBarBottom(insets.bottom) + TAB_BAR_HEIGHT_DEFAULT;
  const scrubberBottom = landscape ? insets.bottom + theme.spacing.xs : barTop + theme.spacing.md - VIDEO_SCRUBBER_HIT_AREA / 2;
  const captionBottom = scrubberBottom + VIDEO_SCRUBBER_HIT_AREA + theme.spacing.xs;
  const page = theme.colors.mediaBackground;
  const latest = useRef(post);
  latest.current = post;
  const actions = useMemo(
    () => ({
      openProfile: (userId: string) => latest.current.openProfile(userId),
      openOptions: () => latest.current.openOptions(),
    }),
    [],
  );

  return (
    <View testID="screen.media" style={styles.screen} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {isFocused ? <StatusBar style="light" hidden={landscape} /> : null}
      <Animated.View pointerEvents="none" style={[styles.backdrop, backdropStyle]} />
      {/* 画面缩上去后两边的黑地也能点：收起评论 */}
      {panelOpen ? <Pressable accessibilityLabel={t('a11y.close')} style={styles.dismissArea} onPress={closePanel} /> : null}
      <Animated.View pointerEvents="box-none" style={[styles.content, dragStyle]}>
        <Animated.View pointerEvents="box-none" style={[styles.content, shrinkStyle]}>
          <GestureDetector gesture={swipeBack} touchAction="pan-y">
            <View style={styles.content} collapsable={false}>
              <FlatList
                ref={listRef}
                data={videos}
                keyExtractor={(item) => item.id}
                renderItem={({ item, index: at }) => (
                  <View style={{ height }}>
                    {Math.abs(at - index) <= 1 ? (
                      <VideoItem
                        element={item}
                        detailsUri={at === index ? detailsUri : null}
                        active={at === index}
                        onLongPress={panelOpen ? undefined : actions.openOptions}
                        onTap={onTapVideo}
                        onBoost={setBoosting}
                        sideGestures={!panelOpen}
                        paused={at === index && paused}
                        keepPlaying={panelShown || optionsShown}
                        onEnded={at === index && advances ? advance : undefined}
                      >
                        {(player) => (
                          <>
                            {landscape ? null : (
                              <Animated.View
                                pointerEvents={immersive || panelOpen ? 'none' : 'box-none'}
                                style={[styles.overlay, chromeStyle, shrinkFadeStyle]}
                              >
                                <View pointerEvents="none" style={[styles.bottomScrim, { height: height * 0.4 }]}>
                                  <LinearGradient colors={[glassFill(page, 0), glassFill(page, 0.7)]} style={FILL} />
                                </View>
                                <View style={[styles.caption, { bottom: captionBottom }]}>
                                  <MediaCaption elementId={item.id} maxHeight={height * CAPTION_MAX_HEIGHT_RATIO} onOpenProfile={actions.openProfile} />
                                </View>
                              </Animated.View>
                            )}
                            {player ? (
                              <Animated.View
                                pointerEvents={immersive || panelOpen ? 'none' : 'box-none'}
                                style={[
                                  styles.scrubber,
                                  { bottom: scrubberBottom, left: theme.spacing.md + insets.left, right: theme.spacing.md + insets.right },
                                  chromeStyle,
                                  shrinkFadeStyle,
                                ]}
                              >
                                <VideoScrubberBar player={player} storyboard={at === index ? post.details?.videoStoryboard : undefined} />
                              </Animated.View>
                            ) : null}
                          </>
                        )}
                      </VideoItem>
                    ) : null}
                  </View>
                )}
                extraData={`${index} ${height} ${immersive} ${landscape} ${detailsUri} ${paused} ${panelOpen} ${panelShown} ${optionsShown} ${advances}`}
                getItemLayout={(_data, at) => ({ length: height, offset: height * at, index: at })}
                scrollEnabled={!landscape && !panelOpen}
                pagingEnabled
                initialNumToRender={1}
                maxToRenderPerBatch={2}
                windowSize={3}
                onScroll={onScroll}
                scrollEventThrottle={16}
                showsVerticalScrollIndicator={false}
              />
            </View>
          </GestureDetector>
          <Animated.View
            pointerEvents={immersive || panelOpen ? 'none' : 'box-none'}
            style={[
              styles.header,
              { top: insets.top, paddingLeft: HEADER_HORIZONTAL_INSET + insets.left, paddingRight: HEADER_HORIZONTAL_INSET + insets.right },
              chromeStyle,
              shrinkFadeStyle,
            ]}
          >
            <HeaderBackButton color={darkTheme.colors.textPrimary} onPress={landscape ? () => setLandscape(false) : goBack} />
            <View style={styles.headerSpace} pointerEvents="none" />
            <HeaderIconButton
              testID="media.more"
              accessibilityLabel={t('a11y.more')}
              onPress={post.openOptions}
              Icon={<MoreIcon size={HEADER_ICON_SIZE} color={darkTheme.colors.textPrimary} />}
            />
          </Animated.View>
          {boosting ? (
            <View pointerEvents="none" style={[styles.boost, { top: insets.top }]}>
              <Text testID="video.boost" style={styles.boostText}>
                2x
              </Text>
            </View>
          ) : null}
        </Animated.View>
      </Animated.View>
      {panelShown && !landscape ? (
        <PanelControls sheetTop={sheetTop} screenHeight={height} paused={paused} onTogglePause={() => setPaused((on) => !on)} />
      ) : null}
      {post.sheets}
      <VideoMenu
        visible={post.optionsOpen}
        onClose={post.closeOptions}
        onDidDismiss={post.onOptionsDismissed}
        variants={variants}
        fullscreen={canRotate || landscape ? { on: landscape, toggle: () => setLandscape((on) => !on) } : null}
        onOpenPost={post.openPost}
        onDownload={() => post.download()}
        onNotInterested={post.notInterested}
        report={post.reportPage}
      />
    </View>
  );
}

function VideoItem({
  element,
  detailsUri,
  active,
  onLongPress,
  onTap,
  onBoost,
  sideGestures,
  paused,
  keepPlaying,
  onEnded,
  children,
}: {
  element: FeedElement;
  /** 列表给的地址没有或快过期时用详情里新签的 */
  detailsUri: string | null;
  active: boolean;
  onLongPress?: () => void;
  onTap: () => void;
  onBoost: (boosting: boolean) => void;
  sideGestures: boolean;
  paused: boolean;
  keepPlaying: boolean;
  onEnded?: () => void;
  /** 画面上的东西；player 是这一个视频的播放器（没在放时是 null） */
  children: (player: VideoPlayer | null) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const [player, setPlayer] = useState<VideoPlayer | null>(null);
  const blurred = useContentTreatment(element.id, element) === 'Blur';
  const [seedUri] = useState(() => usableSeedVideoUri(element.videoUri, Date.now()));
  const base = seedUri ?? detailsUri;
  const quality = useElementViewerVideoStore((s) => s.quality);
  const variants = useVideoVariants(base, quality !== 'auto');
  // 固定了清晰度：拿到各档地址再起播，免得先按自动起播再换源；放着的时候换档，取到前接着放原来的（换源才接得上进度）
  const played = useRef<string | null>(null);
  let uri = base;
  if (quality !== 'auto') {
    if (variants == null) uri = played.current;
    else if (variants.length > 1) uri = variants[quality === 'high' ? 0 : variants.length - 1]!.url;
  }
  played.current = uri;
  const thumbnail = tileThumbnailPlaceholder(element.id, element.image);
  return (
    <View style={styles.item}>
      {uri != null && !blurred ? (
        <ElementVideo
          elementId={element.id}
          source={{ uri }}
          poster={element.image}
          posterPlaceholder={thumbnail ?? undefined}
          active={active}
          onPlayer={setPlayer}
          onLongPress={onLongPress}
          onTap={onTap}
          sideGestures={sideGestures}
          onBoost={onBoost}
          paused={paused}
          keepPlaying={keepPlaying}
          onEnded={onEnded}
          style={styles.item}
        />
      ) : (
        // 没有播放器时点画面也要能收面板（没有别的地方接这一下）
        <Pressable style={styles.item} onPress={onTap}>
          <AppImage
            source={thumbnail ? { uri: thumbnail.uri } : element.image}
            cacheKey={thumbnail?.cacheKey}
            style={styles.item}
            contentFit="contain"
            transition={0}
            blurRadius={blurred ? CONTENT_BLUR_RADIUS : 0}
          />
        </Pressable>
      )}
      {children(uri != null && !blurred ? player : null)}
      {blurred ? (
        <View pointerEvents="box-none" style={styles.reveal}>
          <Button
            text={t('element.viewExplicitContent')}
            variant="secondary"
            textColor={darkTheme.colors.textPrimary}
            backgroundColor={darkTheme.colors.surfaceControl}
            size="small"
            fitContent
            onPress={() => void revealBlurredContent(element.id, element.nsfw)}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  screen: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: theme.colors.mediaBackground },
  // 几乎透明的底色：手势库把没底色的容器当透明
  dismissArea: { ...StyleSheet.absoluteFillObject, backgroundColor: glassFill(theme.colors.mediaBackground, 0.01) },
  // 评论面板展开时整块往顶边缩
  content: { flex: 1, transformOrigin: 'top center' },
  item: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject },
  bottomScrim: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  // 几乎透明的底色：手势库把没底色的容器当透明，点在字缝里会穿到下面变成暂停
  caption: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: theme.spacing.md,
    backgroundColor: glassFill(theme.colors.mediaBackground, 0.01),
  },
  header: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: HEADER_CONTENT_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  headerSpace: { flex: 1 },
  boost: { position: 'absolute', left: 0, right: 0, height: HEADER_CONTENT_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  boostText: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.onMedia,
    backgroundColor: theme.colors.mediaScrim,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xxs,
    borderRadius: theme.borderRadius.full,
    overflow: 'hidden',
  },
  scrubber: { position: 'absolute' },
  reveal: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
}));
