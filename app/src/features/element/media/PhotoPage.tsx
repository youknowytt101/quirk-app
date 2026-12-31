/**
 * 图片页（2026-12-24 用户要求照 X）：单独一页，画面只有这条帖子自己的图，手势见 usePhotoGestures。
 * 固定黑底（MediaScreen 套深色主题）。点一下收起界面和底栏，再点回来；放大时也收起。
 * 右上角三点：前往帖子 / 举报帖子；长按：保存到相册。评论面板开着时点画面收起面板。
 * 页面是透明弹层（MainNavigator presentation transparentModal），往外拖时背景变淡，露出下面原来那一页。
 * 浮在画面上的：返回键、作者名和文案（MediaCaption）、多图的缩略图条；底部操作栏同视频页（useMediaPost）。
 * 一条帖子里图和视频混着的，翻到视频那张原地播放。
 */
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, useWindowDimensions, View, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { gridThumbnailSource } from '@quirk/core/imageUrl';
import type { FeedElement } from '@quirk/data';
import { darkTheme } from '@quirk/tokens/theme';
import { useTimelineCard } from '@quirk/data/queries/timelineCards';
import { AppImage } from '../../../components/AppImage';
import { Button } from '../../../components/Button';
import { HeaderBackButton, HeaderIconButton } from '../../../components/HeaderIconButton';
import { DownloadIcon, FlagIcon } from '../../../components/icons';
import { ChatTabIcon } from '../../../components/icons/AppIcons';
import { MoreIcon } from '../../../components/icons/SvgIcons';
import { SHEET_MENU_ICON_SIZE, SheetMenuModal } from '../../../components/SheetMenu';
import { useTabBarStore } from '../../../state/tabBarStore';
import { getBarBottom, glassFill, HEADER_CONTENT_HEIGHT, HEADER_HORIZONTAL_INSET, HEADER_ICON_SIZE, TAB_BAR_HEIGHT_DEFAULT } from '../../../theme/barConstants';
import { MOTION_DURATION } from '../../../theme/motion';
import { revealBlurredContent } from '../../shared/tiles/revealContent';
import { tileThumbCacheKey, tileThumbnailPlaceholder } from '../../shared/tiles/tileImage';
import { CONTENT_BLUR_RADIUS, useContentTreatment } from '../../shared/tiles/useContentTreatment';
import { ElementVideo } from '../ElementVideo';
import { MEDIA_THUMBNAIL_STRIP_HEIGHT, MediaThumbnailStrip } from '../MediaThumbnailStrip';
import type { ViewerNavigation } from '../useElementViewerMenu';
import { useSheetShrinkTransition } from '../useSheetShrinkTransition';
import { MediaCaption } from './MediaCaption';
import { useMediaPost, type MediaOrigin } from './useMediaPost';
import { usePhotoGestures } from './usePhotoGestures';

/** 文案展开后最多占屏幕高的这么多 */
const CAPTION_MAX_HEIGHT_RATIO = 0.45;
/** 渐变铺满外层：第三方组件不认 unistyles 的样式，用普通对象 */
const FILL = { flex: 1 } as const;
const NO_MEMBERS: FeedElement[] = [];

type Props = { first: FeedElement; origin: MediaOrigin; navigation: ViewerNavigation };

/** 按原比例完整放进屏幕 */
function fit(width: number, height: number, aspectRatio: number) {
  return height * aspectRatio <= width ? { width: height * aspectRatio, height } : { width, height: width / aspectRatio };
}

export function PhotoPage({ first, origin, navigation }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { width } = window;
  // 页面实际多高（量出来之前按窗口）
  const [height, setHeight] = useState(window.height);
  const isFocused = useIsFocused();
  const { goBack } = navigation;

  // 这条帖子的几张；卡片没到之前先画点开的那张
  const members = useTimelineCard(first.id)?.groupMembers ?? NO_MEMBERS;
  const found = members.findIndex((el) => el.id === first.id);
  const photos = found >= 0 ? members : [first];
  const anchor = Math.max(0, found);
  const [shownId, setShownId] = useState(first.id);
  const page = Math.max(
    0,
    photos.findIndex((el) => el.id === shownId),
  );
  const shown = photos[page]!;

  const { onSheetTop, shrinkStyle, shrinkFadeStyle, onMediaRect } = useSheetShrinkTransition({
    topInset: insets.top,
    estimatedMediaRect: { top: 0, height },
    height,
  });
  const { height: shownHeight } = fit(width, height, shown.aspectRatio);
  useEffect(() => onMediaRect((height - shownHeight) / 2, shownHeight), [onMediaRect, height, shownHeight]);

  // ---- 只看图：点一下收起界面，放大时也收起 ----
  const [chromeHidden, setChromeHidden] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const bare = chromeHidden || zoomed;
  const requestBarHide = useTabBarStore((s) => s.requestHide);
  useEffect(() => {
    if (bare && isFocused) return requestBarHide();
  }, [bare, isFocused, requestBarHide]);
  const bareStyle = useAnimatedStyle(() => ({ opacity: withTiming(bare ? 0 : 1, { duration: MOTION_DURATION.fast }) }), [bare]);

  const post = useMediaPost({ element: first, origin, navigation, onSheetTop });
  const { panelOpen, panelShown, closePanel } = post;
  const [moreOpen, setMoreOpen] = useState(false);
  const shownBlurred = useContentTreatment(shown.id, shown) === 'Blur';
  const { gesture, x, dragX, dragY, scale, tx, ty, dismissal, progress, goToPage } = usePhotoGestures({
    width,
    height,
    frames: photos.map((photo, index) => ({ ...fit(width, height, photo.aspectRatio), zoomable: !photo.isVideo && !(index === page && shownBlurred) })),
    anchor,
    locked: panelOpen,
    onPageChange: (next) => setShownId(photos[next]?.id ?? first.id),
    onDismiss: useCallback(() => goBack(), [goBack]),
    onTap: useCallback(() => {
      if (panelOpen) closePanel();
      else setChromeHidden((hidden) => !hidden);
    }, [panelOpen, closePanel]),
    onLongPress: post.openOptions,
    onZoomChange: setZoomed,
  });
  const zoomStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: 1 - dismissal.get() }));
  const chromeStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - dismissal.get() * 4) }));
  const trackStyle = useAnimatedStyle(() => ({
    opacity: dismissal.get() >= 1 ? 0 : 1,
    transform: [{ translateX: x.get() + dragX.get() }, { translateY: dragY.get() }],
  }));

  const blurTargetRef = useRef<ViewInstance>(null);
  const barTop = getBarBottom(insets.bottom) + TAB_BAR_HEIGHT_DEFAULT + theme.spacing.sm;
  const page0 = theme.colors.mediaBackground;

  return (
    <View testID="screen.media" style={styles.screen} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {isFocused ? <StatusBar style="light" /> : null}
      <Animated.View pointerEvents="none" style={[styles.backdrop, backdropStyle]} />
      {/* 画面缩上去后两边的黑地也能点：收起评论 */}
      {panelOpen ? <Pressable accessibilityLabel={t('a11y.close')} style={styles.dismissArea} onPress={closePanel} /> : null}
      <Animated.View pointerEvents="box-none" style={[styles.content, shrinkStyle]}>
        <GestureDetector gesture={gesture} touchAction="none">
          <View style={styles.viewport} collapsable={false}>
            <Animated.View style={[styles.track, trackStyle]}>
              {photos.map((photo, index) => (
                <PhotoFrame key={photo.id} shown={index === page} dismissal={dismissal} style={[styles.page, { width, left: (index - anchor) * width }]}>
                  {Math.abs(index - page) <= 1 ? (
                    <Animated.View style={[styles.zoom, index === page ? zoomStyle : null]}>
                      <PhotoItem
                        element={photo}
                        active={index === page}
                        // 放大后按原尺寸解码，不然是糊的
                        sharp={index === page && zoomed}
                        size={fit(width, height, photo.aspectRatio)}
                        onTap={panelOpen ? closePanel : chromeHidden ? () => setChromeHidden(false) : undefined}
                        keepPlaying={panelShown || post.optionsShown}
                        onLongPress={panelOpen ? undefined : post.openOptions}
                      />
                    </Animated.View>
                  ) : null}
                </PhotoFrame>
              ))}
            </Animated.View>
          </View>
        </GestureDetector>
        <Animated.View pointerEvents={bare || panelOpen ? 'none' : 'box-none'} style={[styles.chrome, chromeStyle]}>
          <Animated.View pointerEvents="box-none" style={[styles.chrome, shrinkFadeStyle]}>
            <Animated.View pointerEvents="box-none" style={[styles.chrome, bareStyle]}>
              <View pointerEvents="none" style={[styles.topScrim, { height: insets.top + HEADER_CONTENT_HEIGHT + theme.spacing.lg }]}>
                <LinearGradient colors={[glassFill(page0, 0.45), glassFill(page0, 0)]} style={FILL} />
              </View>
              <View pointerEvents="none" style={[styles.bottomScrim, { height: height * 0.4 }]}>
                <LinearGradient colors={[glassFill(page0, 0), glassFill(page0, 0.7)]} style={FILL} />
              </View>
              <View pointerEvents="box-none" style={[styles.header, { top: insets.top }]}>
                <HeaderBackButton color={darkTheme.colors.textPrimary} onPress={goBack} />
                <HeaderIconButton
                  testID="media.more"
                  accessibilityLabel={t('a11y.more')}
                  onPress={() => setMoreOpen(true)}
                  Icon={<MoreIcon size={HEADER_ICON_SIZE} color={darkTheme.colors.textPrimary} />}
                />
              </View>
              <View style={[styles.caption, { bottom: photos.length > 1 ? barTop + MEDIA_THUMBNAIL_STRIP_HEIGHT : barTop }]}>
                <MediaCaption elementId={first.id} maxHeight={height * CAPTION_MAX_HEIGHT_RATIO} onOpenProfile={post.openProfile} />
              </View>
              {photos.length > 1 ? (
                <View pointerEvents="box-none" style={[styles.strip, { bottom: barTop }]}>
                  <MediaThumbnailStrip
                    // 组里其他几张晚到时按新的张数重挂
                    key={photos.length}
                    thumbnails={photos.map((photo) => ({ source: gridThumbnailSource(photo.image), cacheKey: tileThumbCacheKey(photo.id) }))}
                    page={page}
                    progress={progress}
                    enabled={isFocused}
                    blurred={false}
                    glass={false}
                    blurTarget={blurTargetRef}
                    onRequestPage={goToPage}
                  />
                </View>
              ) : null}
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
      {post.sheets}
      <SheetMenuModal
        visible={moreOpen && isFocused}
        onClose={() => setMoreOpen(false)}
        awaitDismiss
        groups={[
          [
            {
              key: 'post',
              label: t('element.viewPost'),
              icon: <ChatTabIcon size={SHEET_MENU_ICON_SIZE} color={theme.colors.textPrimary} />,
              onPress: post.openPost,
            },
            {
              key: 'report',
              label: t('element.reportPost'),
              icon: <FlagIcon size={SHEET_MENU_ICON_SIZE} color={theme.colors.textPrimary} />,
              onPress: () => undefined,
              page: post.reportPage,
            },
          ],
        ]}
      />
      <SheetMenuModal
        visible={post.optionsOpen}
        onClose={post.closeOptions}
        onDidDismiss={post.onOptionsDismissed}
        awaitDismiss
        groups={[
          [
            {
              key: 'download',
              label: shown.isVideo ? t('element.downloadVideo') : t('element.saveToCameraRoll'),
              icon: <DownloadIcon size={SHEET_MENU_ICON_SIZE} color={theme.colors.textPrimary} />,
              onPress: () => post.download(shown),
            },
          ],
        ]}
      />
    </View>
  );
}

/** 往外拖着返回时只剩正在看的这张跟着手指走，旁边几张不露出来 */
function PhotoFrame({
  shown,
  dismissal,
  style,
  children,
}: {
  shown: boolean;
  dismissal: SharedValue<number>;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const visibility = useAnimatedStyle(() => ({ opacity: !shown && dismissal.get() > 0 ? 0 : 1 }));
  return <Animated.View style={[style, visibility]}>{children}</Animated.View>;
}

function PhotoItem({
  element,
  active,
  sharp,
  size,
  onTap,
  keepPlaying,
  onLongPress,
}: {
  element: FeedElement;
  active: boolean;
  sharp: boolean;
  size: { width: number; height: number };
  /** 界面收起着时点视频是把界面叫回来，评论开着时是收起评论 */
  onTap?: () => void;
  keepPlaying: boolean;
  onLongPress?: () => void;
}) {
  const { t } = useTranslation();
  const blurred = useContentTreatment(element.id, element) === 'Blur';
  const thumbnail = tileThumbnailPlaceholder(element.id, element.image);
  const blurRadius = blurred ? CONTENT_BLUR_RADIUS : 0;
  if (element.isVideo && element.videoUri != null && !blurred)
    return (
      <ElementVideo
        source={{ uri: element.videoUri }}
        poster={element.image}
        posterPlaceholder={thumbnail ?? undefined}
        active={active}
        onTap={onTap}
        keepPlaying={keepPlaying}
        onLongPress={onLongPress}
        style={size}
      />
    );
  return (
    <>
      {/* 底层是网格里刚显示过的缩略图，原图解码出来直接盖上，不闪 */}
      <View style={size}>
        {thumbnail ? (
          <AppImage
            source={{ uri: thumbnail.uri }}
            cacheKey={thumbnail.cacheKey}
            style={StyleSheet.absoluteFillObject}
            contentFit="cover"
            transition={0}
            blurRadius={blurRadius}
          />
        ) : null}
        <AppImage
          source={element.image}
          cacheKey={`${element.id}:0`}
          style={StyleSheet.absoluteFillObject}
          contentFit="cover"
          transition={0}
          blurRadius={blurRadius}
          allowDownscaling={!sharp}
        />
      </View>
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
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  screen: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: theme.colors.mediaBackground },
  // 几乎透明的底色：手势库把没底色的容器当透明
  dismissArea: { ...StyleSheet.absoluteFillObject, backgroundColor: glassFill(theme.colors.mediaBackground, 0.01) },
  // 评论面板展开时整块往顶边缩
  content: { flex: 1, transformOrigin: 'top center' },
  viewport: { flex: 1, overflow: 'hidden' },
  track: { flex: 1 },
  page: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  zoom: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  chrome: { ...StyleSheet.absoluteFillObject },
  topScrim: { position: 'absolute', top: 0, left: 0, right: 0 },
  bottomScrim: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  header: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: HEADER_CONTENT_HEIGHT,
    paddingHorizontal: HEADER_HORIZONTAL_INSET,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  // 几乎透明的底色：手势库把没底色的容器当透明，点在字缝里会穿到下面变成「返回」
  caption: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    backgroundColor: glassFill(theme.colors.mediaBackground, 0.01),
  },
  strip: { position: 'absolute', left: 0, right: 0 },
  reveal: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
}));
