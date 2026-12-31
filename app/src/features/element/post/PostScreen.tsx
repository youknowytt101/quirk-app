/**
 * 帖子页（本版自有，2026-12-22 用户要求：详情页对照 X 分两层、按帖子类型排版），路由 ElementsViewer。
 * 点文字 / 链接 / 文章、图片页和视频页上的文案、通知和分享链接进这里；点图 / 视频进图片页 / 视频页（ElementMedia，../media/MediaScreen）。
 *
 * 一个骨架，从上到下：作者 + 关注 → 正文 → 内容 → 时间和查看数 → 互动按钮 → 分割线 → 排序行 → 分割线 → 评论或相似内容。
 * 排序行（CommentSortButton）选 最近 / 相关 / 喜欢次数 看评论（默认相关），选「相似内容」下面换成相似内容（2026-12-24 用户定：分开看）。
 * 相似内容用时间线那套卡片（useTimelineLayout），往下滚翻页。
 * 底部导航照常显示，上面浮着评论输入胶囊，点了展开、导航收起（PostComposer）。
 * 右上角：AI 按钮（毛玻璃面板，自动解析、接着问，PostAiSheet）和三点菜单（PostMenu，和时间线共用），2026-12-22 用户要求。
 * 只有「正文 + 内容」按类型换：
 * - 图 / 视频（带不带文字）：正文在上，媒体在下（PostMedia：单张、多张轮播、视频页内播放）
 * - 文字帖：左对齐整段显示、跟页面一起滚；短的放大一号
 * - 文章：封面在最上面，标题、分段、配图穿插（PostArticle；没有排版结构的旧文章按普通正文显示）
 * - 外链：标题 + 域名一行，有预览图的图在上面（PostLink）
 *
 * 数据：作者 / 正文 / 组里几张用时间线卡片那份（queries/timelineCards，从时间线进来已经在内存里），文章结构在 useElementPost，
 * 地址 / 收藏状态用元素详情；这些回来前先用来源页的格子画媒体。
 * 评论和计数是一条帖子一份：记在组里第一张上（信息流里代表这条帖子的也是它），从哪张点进来都一样。
 * 评论一页 20 条、点「查看更多」续页。
 */
import { useIsFocused } from '@react-navigation/native';
import type { FlashListRef } from '@shopify/flash-list';
import { BlurTargetView } from 'expo-blur';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, useWindowDimensions, View, type ViewInstance } from 'react-native';
import { runOnJS, useAnimatedReaction, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { repositories, type FeedElement } from '@quirk/data';
import type { ElementDetails } from '@quirk/data/models/element';
import { INTERACTION_SOURCE } from '@quirk/data/models/interactions';
import { markTimelineCardSaved, requestTimelineCards, useTimelineCard } from '@quirk/data/queries/timelineCards';
import { useElementPost } from '@quirk/data/queries/useElementPost';
import { useWithoutBlocked } from '@quirk/data/state/relationships';
import { useViewerId } from '@quirk/data/state/session';
import { CustomPressable } from '../../../components/CustomPressable';
import { Divider } from '../../../components/Divider';
import { EmptyState, LoadErrorState } from '../../../components/EmptyState';
import { HeaderIconButton } from '../../../components/HeaderIconButton';
import { CloseIcon } from '../../../components/icons/AppIcons';
import { QuirkMark } from '../../../components/icons/QuirkMark';
import { MoreIcon } from '../../../components/icons/SvgIcons';
import { getLinkCardUrl, getLinkTitle } from '../../../components/linkElementRules';
import { useMasonryListProps } from '../../../components/masonryDefaults';
import { ReanimatedFlashList } from '../../../components/ReanimatedFlashList';
import { ScreenHeader } from '../../../components/ScreenHeader';
import {
  elementViewerRouteName,
  elementViewerRouteParams,
  openElementViewer,
  useOpenElementViewer,
  type ElementViewerNavigateParams,
} from '../../../navigation/openElementViewer';
import type { ElementsViewerParams } from '../../../navigation/types';
import { drawableSeed, USER_INTERACTION_SOURCE_UNSPECIFIED, useElementViewerStore } from '../../../state/elementViewerStore';
import { useScrollToTopTarget } from '../../../state/scrollToTop';
import { HEADER_ICON_SIZE } from '../../../theme/barConstants';
import { feedElementFromDetails } from '../../canvas/canvasDatasets';
import { useTrackElementView } from '../../recommendation/useTrackElementView';
import { MoveToClusterSheet } from '../../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../../shared/moveToCluster/useElementMoveLongPress';
import { dismissTimelinePost } from '../../shared/timeline/dismissedPosts';
import type { NoteLink } from '../../shared/timeline/noteLinks';
import { openNoteLink } from '../../shared/timeline/openNoteLink';
import { PostMedia } from '../../shared/timeline/PostMedia';
import { setTimelineActiveVideo } from '../../shared/timeline/timelineActiveVideo';
import { openPostMenu } from '../../shared/timeline/postMenuStore';
import { TimelineSkeleton } from '../../timeline/TimelineSkeleton';
import { useTimelineLayout } from '../../timeline/useTimelineLayout';
import { CommentMenu } from '../comments/CommentMenu';
import { CommentSheetHost } from '../comments/CommentSheetHost';
import { CommentRow, commentRows } from '../comments/CommentRow';
import { formatUploadDate, plainCaption } from '../comments/commentFormat';
import { useCommentComposer } from '../comments/useCommentComposer';
import { CommentSortButton } from '../comments/CommentSortButton';
import { PostViews } from '../comments/PostViews';
import { useElementComments } from '../comments/useElementComments';
import { useElementViewerMenu, type ViewerNavigation } from '../useElementViewerMenu';
import { useSimilarList } from '../useSimilarList';
import { useViewerStack } from '../useViewerStack';
import { usableSeedVideoUri } from '../seedVideoUri';
import { TranslationLine, usePostTranslation } from '../../shared/timeline/PostTranslation';
import { PostAiSheet } from './PostAiSheet';
import { usePostAi } from './usePostAi';
import { ArticleCover, PostArticle } from './PostArticle';
import { composerReservedSpace, PostComposer } from './PostComposer';
import { PostActionBar, PostAuthor } from './PostHeader';
import { PostLink } from './PostLink';
import { PostMenuHost } from './PostMenu';
import { isShortText, PostText } from './PostText';
import { useCommentMe } from '../comments/useCommentMe';

/** 正文比这长、又还不知道是不是文章时先不画，免得画了纯文字又整块换成文章排版 */
const MAYBE_ARTICLE_LENGTH = 280;
/** BlurTargetView 是第三方组件，样式用普通对象（同看图页） */
const BLUR_TARGET_STYLE = { flex: 1 } as const;
/** 滚过这么多才重算一次媒体露出多少 */
const SCROLL_STEP = 16;
/** 媒体（比屏幕高时按屏幕算）露出这么多才自动播视频，同时间线的 60% */
const MEDIA_VISIBLE_RATIO = 0.6;
const similarKeyExtractor = (item: FeedElement) => item.id;
const NO_SIMILAR: FeedElement[] = [];

type Props = { route?: { params?: Partial<ElementsViewerParams> }; navigation: ViewerNavigation };

export function PostScreen({ route, navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const params = route?.params;
  const elementId = params?.elementId ?? '';
  const storeViewerId = params?.viewerId;
  // 只在进页时取一次：来源列表之后怎么变都不影响这一页
  const [origin] = useState(() => {
    const viewer = storeViewerId ? useElementViewerStore.getState().viewers[storeViewerId] : undefined;
    return {
      seed: drawableSeed(viewer?.element),
      source: viewer?.userInteractionSource ?? USER_INTERACTION_SOURCE_UNSPECIFIED,
      contextId: viewer?.interactionContextId ?? null,
      slateId: viewer?.element.slateId ?? null,
    };
  });
  const viewerId = useViewerId();
  const me = useCommentMe();

  // 失焦（进了看图页、别人主页）时不计停留
  useTrackElementView(isFocused ? elementId : null, origin.source, origin.slateId, origin.contextId, params?.alreadyOpened);
  useEffect(() => {
    if (!storeViewerId || !navigation.addListener) return;
    return navigation.addListener('beforeRemove', () => {
      useElementViewerStore.getState().removeViewer(storeViewerId);
    });
  }, [navigation, storeViewerId]);

  // ---- 数据 ----
  const [details, setDetails] = useState<ElementDetails | null>(null);
  const [saved, setSaved] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let active = true;
    setLoadError(false);
    requestTimelineCards([elementId]);
    repositories.element
      .getElement(elementId)
      .then((next) => {
        if (!active) return;
        setDetails(next);
        setSaved(next.saved);
      })
      .catch(() => {
        if (!active) return;
        // 换了账号重取失败：不留着上一个账号的
        setDetails(null);
        setLoadError(true);
      });
    return () => {
      active = false;
    };
    // 换了看的人（登录回来）收藏状态和卡片都要重取
  }, [elementId, reloadKey, viewerId]);
  // 卡片那批没取到的话，回到这一页时再要一次（有了就跳过）
  useEffect(() => {
    if (isFocused) requestTimelineCards([elementId]);
  }, [isFocused, elementId]);
  const card = useTimelineCard(elementId);
  const post = useElementPost(elementId);

  const element = useMemo<FeedElement | null>(() => {
    const fromDetails = details ? feedElementFromDetails(details) : null;
    const { seed } = origin;
    if (fromDetails == null) return seed ? { ...seed, videoUri: usableSeedVideoUri(seed.videoUri, Date.now()) ?? undefined } : null;
    const source = details?.video?.source;
    return {
      ...fromDetails,
      // 图沿用格子那份，详情回来不换图
      image: seed?.image ?? details?.images[details.mediaIndex ?? 0] ?? fromDetails.image,
      mediaCount: Math.max(fromDetails.mediaCount, seed?.mediaCount ?? 1),
      blurHash: seed?.blurHash,
      videoUri: typeof source === 'object' ? source.uri : undefined,
    };
  }, [details, origin]);
  const members = useMemo<FeedElement[]>(() => {
    if (card != null && card.groupMembers.length > 1) return card.groupMembers;
    if (element == null || element.text) return [];
    // 组里别的几张都看不到了（card 已经回来）：就当单张
    return [card != null ? { ...element, mediaCount: 1 } : element];
  }, [card, element]);

  const translation = usePostTranslation(card);
  const text = translation?.text ?? (element?.text?.kind === 'note' ? element.text.body : plainCaption(card?.text ?? undefined));
  const article = post?.article ?? null;
  const showText = article == null && text.length > 0 && (post !== undefined || text.length <= MAYBE_ARTICLE_LENGTH);
  const linkUrl = element ? getLinkCardUrl(element) : null;

  // ---- 评论 ----
  const commentElementId = details?.commentElementId ?? elementId;
  // 等详情回来（知道记在哪个元素上）再取
  const data = useElementComments(commentElementId, details != null, me);
  const composer = useCommentComposer(data);
  const { loading, error, comments, replies, loadingMore } = data;
  const rows = useMemo(() => commentRows({ loading, error, comments, replies, loadingMore }), [loading, error, comments, replies, loadingMore]);
  const engagement = data.engagementLoaded ? data.engagement : null;

  // ---- 动作 ----
  const moveLongPress = useElementMoveLongPress({
    onSaved: (savedId) => {
      if (savedId === elementId) setSaved(true);
    },
    notInterested: true,
  });
  const attribution = { source: origin.source, slateId: origin.slateId, contextId: origin.contextId };
  const { openProfile, interactionBar } = useElementViewerMenu({
    elementId,
    element: details,
    saved,
    setSaved,
    source: params?.source,
    viewerId,
    navigation,
    viewerSource: origin.source,
    viewerSlateId: origin.slateId,
    viewerContextId: origin.contextId,
    canvasSeed: () => element,
    openMoveSheet: () => moveLongPress.openMoveSheet(elementId, attribution),
    onDeleted: () => navigation.goBack(),
  });
  // 从自己的合集、主页点进来的才有
  const removeItem = interactionBar.more.flat().find((item) => item.key === 'remove' || item.key === 'delete');
  const removal = removeItem?.confirm ? { confirm: removeItem.confirm, onConfirm: removeItem.onPress } : null;

  const onOpenLink = useCallback(
    (link: NoteLink) => openNoteLink(link, openProfile),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openProfile 每次渲染新建，只读 navigation
    [navigation],
  );

  /** 进图片页 / 视频页，从点的那张开始 */
  const openMedia = (target: FeedElement) =>
    openElementViewer(
      { ...target, slateId: origin.slateId ?? undefined },
      (next) => navigation.push?.(elementViewerRouteName(next), { ...elementViewerRouteParams(next), alreadyOpened: true }),
      { userInteractionSource: origin.source, interactionContextId: origin.contextId, source: params?.source, media: true },
    );
  const mediaProps = {
    width,
    inset: theme.spacing.md,
    listKey: `post:${elementId}`,
    onOpen: openMedia,
    onLongPress: (target: FeedElement) => moveLongPress.onLongPressElement(target.id, attribution),
  };

  const { depth, closeAll } = useViewerStack();

  // ---- 滚动：视频离开屏幕就停；评论入口进来的滚到评论 ----
  const listRef = useRef<FlashListRef<FeedElement>>(null);
  useScrollToTopTarget(listRef);
  const [mediaVisible, setMediaVisible] = useState(false);
  // 媒体自己的位置和列表可见高度都量，正文多长都按媒体真露出来多少算（只看滚动量的话，长正文下面的视频没露面就播、滑到了反而停）
  const viewport = useRef({ y: 0, height: 0 });
  const mediaBox = useRef({ y: 0, height: 0 });
  const updateMediaVisible = () => {
    const { y, height } = viewport.current;
    const box = mediaBox.current;
    const shown = Math.min(box.y + box.height, y + height) - Math.max(box.y, y);
    setMediaVisible(shown > 0 && shown >= Math.min(box.height, height) * MEDIA_VISIBLE_RATIO);
  };
  const contentRef = useRef<ViewInstance>(null);
  const mediaRef = useRef<ViewInstance>(null);
  // content 在列表最顶上，相对它的 y 就是滚动坐标。跟着 content 的大小量，不用媒体自己的 onLayout：
  // 网页版 onLayout 只在大小变时来，正文晚到把媒体往下推时位置变了也不报
  const measureMedia = () => {
    if (contentRef.current == null) return;
    mediaRef.current?.measureLayout(contentRef.current, (_x, y, _width, height) => {
      mediaBox.current = { y, height };
      updateMediaVisible();
    });
  };
  const scrollY = useSharedValue(0);
  /** 评论从哪里开始（上半截的高）；量到之前是 null */
  const commentsTop = useRef<number | null>(null);
  // ---- AI ----
  const ai = usePostAi(commentElementId, elementId);
  const onScrolled = (y: number) => {
    viewport.current.y = y;
    updateMediaVisible();
  };
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.set(e.contentOffset.y);
    },
  });
  useAnimatedReaction(
    () => Math.round(scrollY.get() / SCROLL_STEP) * SCROLL_STEP,
    (y, prev) => {
      if (y !== prev) runOnJS(onScrolled)(y);
    },
  );
  const scrollToComments = () => {
    if (commentsTop.current != null) listRef.current?.scrollToOffset({ offset: commentsTop.current, animated: true });
  };
  const { listKey } = mediaProps;
  // 轮播的播放槽位认第一张（TimelineCarousel），停在哪张再由它自己挑
  const autoplayId = article == null ? (members[0]?.id ?? null) : null;
  useEffect(() => {
    setTimelineActiveVideo(listKey, mediaVisible ? autoplayId : null);
    return () => setTimelineActiveVideo(listKey, null);
  }, [listKey, mediaVisible, autoplayId]);
  const pendingCommentScroll = useRef(params?.openComments === true);
  useEffect(() => {
    if (loading || !pendingCommentScroll.current) return;
    pendingCommentScroll.current = false;
    // 等评论排好版，位置才准
    const timer = setTimeout(scrollToComments, 100);
    return () => clearTimeout(timer);
  }, [loading]);

  // ---- 相似内容（排序行选了才显示；请求照常先发，切过去不用等） ----
  const [showSimilar, setShowSimilar] = useState(false);
  const similar = useSimilarList({ elementId, isFocused });
  const related = useWithoutBlocked(similar.related);
  const { push } = navigation;
  const onOpenSimilar = useCallback((next: ElementViewerNavigateParams) => push?.(elementViewerRouteName(next), elementViewerRouteParams(next)), [push]);
  const { openById } = useOpenElementViewer({
    elements: related,
    userInteractionSource: INTERACTION_SOURCE.SimilarElements,
    interactionContextId: elementId,
    onNavigate: onOpenSimilar,
  });
  const similarMove = useElementMoveLongPress({
    attribution: { source: INTERACTION_SOURCE.SimilarElements, contextId: elementId, slateId: null },
    notInterested: dismissTimelinePost,
    onSaved: markTimelineCardSaved,
  });
  // 这条自己的视频还露着就让它播，下面的先不播（同时只有一个播放器）
  const ownVideoShown = mediaVisible && article == null && members.some((el) => el.isVideo === true);
  const timeline = useTimelineLayout({
    on: true,
    listKey: `similar:${elementId}`,
    items: related,
    pagerActive: isFocused && !ownVideoShown,
    openById,
    onLongPress: (el) => similarMove.onLongPressElement(el.id),
    onSave: (el) => similarMove.openMoveSheet(el.id),
    source: INTERACTION_SOURCE.SimilarElements,
  });
  const { withViewabilityPairs } = timeline;
  const viewabilityPairs = useMemo(() => withViewabilityPairs(similar.impressionPairs), [similar.impressionPairs, withViewabilityPairs]);
  const listProps = useMasonryListProps({ minimumDrawDistanceViewports: 0.5 });
  const blurTargetRef = useRef<ViewInstance>(null);

  if (loadError && details == null)
    return (
      <View style={styles.screen}>
        <ScreenHeader onBack={navigation.goBack} backLabel={t('common.back')} />
        <LoadErrorState onRetry={() => setReloadKey((k) => k + 1)} />
      </View>
    );

  const bottomSpace = composerReservedSpace(insets.bottom) + theme.spacing.md;

  /** 正文压成一段：评论框的「回复谁」、AI 面板的帖子卡片 */
  const excerpt = (article?.title ?? text).replace(/\s+/g, ' ').trim();
  const date = card ? formatUploadDate(card.createdAt, i18n.language) : '';

  const header = (
    <View>
      {/* 评论的位置 = 上半截的高：不量评论自己的 y，网页版 onLayout 只在大小变时来，上面长高把它推下去它不报 */}
      <View
        onLayout={(e) => {
          commentsTop.current = e.nativeEvent.layout.height;
        }}
      >
        <View ref={contentRef} style={styles.content} onLayout={measureMedia}>
          {article ? <ArticleCover article={article} members={members} {...mediaProps} /> : null}
          <PostAuthor card={card} onOpenProfile={openProfile} />
          {article ? (
            <PostArticle article={article} members={members} onOpenLink={onOpenLink} {...mediaProps} />
          ) : (
            <>
              {showText ? (
                <View style={styles.inset}>
                  {translation ? <TranslationLine translation={translation} /> : null}
                  <PostText text={text} mentions={post?.mentions} large={members.length === 0 && isShortText(text)} onOpenLink={onOpenLink} />
                </View>
              ) : null}
              {members.length > 0 ? (
                <View ref={mediaRef}>
                  <PostMedia elements={members} initialId={elementId} {...mediaProps} />
                </View>
              ) : null}
              {linkUrl ? <PostLink url={linkUrl} title={element ? getLinkTitle(element) : null} /> : null}
            </>
          )}
          <Text style={[styles.meta, styles.inset]} testID="post.meta">
            {date || ' '}
            {date && engagement ? ' · ' : null}
            {engagement ? <PostViews count={engagement.viewCount} /> : null}
          </Text>
        </View>
        <View style={styles.actionBar}>
          <PostActionBar
            bar={interactionBar}
            engagement={engagement}
            onComment={() => {
              setShowSimilar(false);
              composer.focus();
            }}
          />
        </View>
      </View>
      <Divider />
      <CommentSortButton
        sort={data.sort}
        onChange={(sort) => {
          setShowSimilar(false);
          data.setSort(sort);
        }}
        similar={{ selected: showSimilar, onSelect: () => setShowSimilar(true) }}
      />
      <Divider />
      {showSimilar ? (
        related.length === 0 && !similar.showLoading ? (
          <EmptyState inline title={t('element.noSimilarElements')} description={t('element.noSimilarElementsHint')} />
        ) : null
      ) : (
        <View style={styles.comments}>
          {rows.map((row) => (
            <CommentRow key={row.key} item={row} data={data} composer={composer} onOpenProfile={openProfile} />
          ))}
          {data.nextCursor != null && !loadingMore ? (
            <CustomPressable accessibilityRole="button" style={styles.more} onPress={data.loadMore}>
              <Text style={styles.moreText}>{t('comments.showMore')}</Text>
            </CustomPressable>
          ) : null}
        </View>
      )}
    </View>
  );

  return (
    <View testID="screen.element" style={styles.screen}>
      <ScreenHeader
        title={t('element.postTitle')}
        onBack={navigation.goBack}
        backLabel={t('common.back')}
        actions={
          <View style={styles.headerActions}>
            {/* 从图片页 / 视频页「前往帖子」进来的同一条不算一层 */}
            {depth > (params?.alreadyOpened ? 2 : 1) ? (
              <HeaderIconButton
                Icon={<CloseIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />}
                onPress={closeAll}
                accessibilityLabel={t('common.close', { defaultValue: 'Close' })}
              />
            ) : null}
            <HeaderIconButton
              testID="post.ai.open"
              Icon={<QuirkMark size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} outline strokeWidth={2} />}
              onPress={() => ai.open()}
              accessibilityLabel={t('postAnalysis.title')}
            />
            <HeaderIconButton
              testID="post.more"
              Icon={<MoreIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />}
              onPress={() => element && openPostMenu(element)}
              accessibilityLabel={t('a11y.more')}
            />
          </View>
        }
      />
      <View style={styles.flex}>
        <BlurTargetView ref={blurTargetRef} style={BLUR_TARGET_STYLE}>
          <View
            style={styles.list}
            onLayout={(e) => {
              viewport.current.height = e.nativeEvent.layout.height;
              updateMediaVisible();
            }}
          >
            <ReanimatedFlashList
              {...listProps}
              ref={listRef}
              data={showSimilar ? related : NO_SIMILAR}
              keyExtractor={similarKeyExtractor}
              renderItem={timeline.renderItem}
              viewabilityConfigCallbackPairs={viewabilityPairs}
              contentContainerStyle={{ paddingBottom: bottomSpace }}
              ListHeaderComponent={header}
              ListFooterComponent={showSimilar && similar.showLoading ? <TimelineSkeleton rows={2} /> : null}
              onEndReached={showSimilar ? similar.onEndReached : undefined}
              onEndReachedThreshold={1}
              onScroll={scrollHandler}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            />
          </View>
        </BlurTargetView>
        <PostComposer
          composer={composer}
          me={me}
          post={card ? { name: card.author.username ?? card.author.name ?? '', excerpt } : null}
          blurTarget={blurTargetRef}
          onSent={(isReply) => {
            setShowSimilar(false);
            // 新评论在列表最上面：回到评论开头看得到它；回复就在原地
            if (!isReply) scrollToComments();
          }}
        />
      </View>
      <CommentMenu data={data} composer={composer} />
      <PostMenuHost blurTarget={blurTargetRef} ownPost={{ elementId: element?.id ?? '', onAsk: ai.open, removal, attribution }} />
      <PostAiSheet
        visible={ai.visible}
        onClose={ai.close}
        elementId={commentElementId}
        lang={ai.lang}
        analysis={ai.analysis}
        blurTarget={blurTargetRef}
        me={me}
        post={{ author: card?.author ?? null, excerpt, element: members[0] ?? null }}
      />
      <CommentSheetHost />
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
      <MoveToClusterSheet {...similarMove.sheetProps} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  screen: { flex: 1, backgroundColor: theme.colors.surfacePage },
  flex: { flex: 1 },
  headerActions: { flexDirection: 'row' },
  content: { gap: theme.spacing.sm, paddingBottom: theme.spacing.sm },
  inset: { marginHorizontal: theme.spacing.md },
  meta: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  actionBar: { paddingBottom: theme.spacing.xxs },
  list: { flex: 1, backgroundColor: theme.colors.surfacePage },
  comments: { paddingVertical: theme.spacing.xs },
  more: { height: 44, justifyContent: 'center', paddingHorizontal: theme.spacing.md },
  moreText: { ...theme.typography.subtext1, color: theme.colors.textLink },
}));
