/**
 * 时间线布局的一条（本版新增，参考版没有对应模块；2026-12-17 用户要求做两种首页结构；卡片用户选「照 X 左头像版」）：
 * 左边头像，右边一列：名字（Pro 徽章）、@用户名、发布时间（满 7 天显示日期），最右边「…」 / 媒体文案 / 单张媒体（TimelineMedia）；
 * 文案和纯文字帖的正文都用 TimelineNote：超过 CAPTION_LINES（图文）/ NOTE_LINES（纯文字）行，在行尾原地展开（2026-12-21 起两种一致）。
 * 关注流里因为关注的人收藏才出现的（element.savedBy），名字上面多一行「某某收藏了」，点了进那个人的主页（2026-12-21 用户定）。
 * 点了「不感兴趣」的收成一行，可以撤销（dismissedPosts，2026-12-21）。
 * 多张的轮播（TimelineCarousel）在这一行下面单独铺满屏宽（左右贯穿）。
 * 头像绝对定位、不占行高（用户要求：名字行到图的间距单张 / 多张一致，多张以前排在头像下面，空得多）；
 * 轮播往左滑、第一张快碰到头像时，头像以左上角为原点缩小到轮播上沿以上（AVATAR_YIELD_DISTANCE 内平滑过渡），滑回来恢复。
 * 发布时间和「…」（开帖子菜单，element/post/PostMenu）都在名字行，照 X（2026-12-23 用户定，两种样式一样）。
 * 底部的评论 / 收藏 / 分享（PostActions）由用户在菜单里选显示不显示，默认不显示、整行都没有（2026-12-21 用户定）。
 * 长按整条和瀑布流格子一样开收藏面板（带「不感兴趣」）。
 * 拖动不算点按 / 长按（DRAG_SLOP）：卡片很大，手指拖了一段仍在卡片里，手势库的 Pressable 不会取消，
 * 推荐页（最右一页）上横滑没人接、轮播横滑停顿一下都会误开收藏面板 / 进元素页。
 *
 * 外语文案直接显示译文，文案上面一行「译自英语 · 显示原文」（2026-12-22 用户要求，PostTranslation）；译文晚到时先显示原文。
 *
 * 链接画成链接卡片（LinkCard），纯文字帖正文里带网址的也是；文章画成文章卡片（ArticleCard），不铺全文和配图（2026-12-22 用户要求）。
 *
 * 数据：图 / 比例 / 视频地址是 feed 已有的（FeedElement），作者 / 时间 / 文案 / 计数 / 组里其他几张由列表成批补
 * （@quirk/data/queries/timelineCards）。补到之前名字行画占位条、头像画空圆，高度不变（文案到了才会多出几行）。
 * 点哪里（2026-12-22 用户定）：头像 / 名字进主页；正文里的网址 / #话题 / @用户名各自打开（noteLinks）；「…」开菜单；
 * 没展开的长文第一次点原地展开，全文都露出来以后（短的、已展开的）再点进帖子页；图 / 视频直接全屏看图，点轮播里的第几张就从那张开始；链接卡片在应用内浏览器打开；其余地方进帖子页。
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet as RNStyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { FeedElement } from '@quirk/data';
import { useTimelineCard } from '@quirk/data/queries/timelineCards';
import { Avatar } from '../../components/Avatar';
import { CustomPressable } from '../../components/CustomPressable';
import { BookmarkIcon } from '../../components/icons';
import { getLinkCardUrl } from '../../components/linkElementRules';
import { MoreIcon } from '../../components/icons/SvgIcons';
import { ProUserBadge } from '../shared/pro/ProBadge';
import { restoreTimelinePost, useIsTimelinePostDismissed } from '../shared/timeline/dismissedPosts';
import { CAPTION_LINES, NOTE_LINES } from './notePreview';
import { withoutTrailingUrl } from '../shared/timeline/cardLayout';
import { LinkCard } from '../shared/timeline/LinkCard';
import { TimelineCarousel, TimelineMedia } from '../shared/timeline/TimelineMedia';
import { ArticleCard } from './ArticleCard';
import { PostActions } from './PostActions';
import { usePostActionsShown } from '../shared/timeline/postActionsStyle';
import { usePostTime } from './postTime';
import type { NoteLink } from '../shared/timeline/noteLinks';
import { TranslationLine, usePostTranslation } from '../shared/timeline/PostTranslation';
import { TimelineNote } from './TimelineNote';

export const TIMELINE_AVATAR = 40;
/** 网页版：手指抬起后这么久（毫秒）内的 mousedown 是浏览器补发的 */
const SYNTHETIC_MOUSE_MS = 800;
/** 「某某收藏了」那一行的高 */
const SAVED_BY_HEIGHT = 20;
const SAVED_BY_ICON = 16;
/** 名字行「…」的图标尺寸 */
const MORE_ICON = 20;
/** 手指挪开超过这么多（dp）就不算点按 / 长按（同安卓的触摸阈值量级） */
const DRAG_SLOP = 10;
/** 头像缩小后底边和轮播上沿之间留的空 */
const AVATAR_YIELD_GAP = 4;
/** 头像最小缩到多大（倍数） */
const AVATAR_MIN_SCALE = 0.4;

export type TimelinePostActions = {
  /** 进帖子页 */
  onOpen: (element: FeedElement) => void;
  /** 全屏看图；member：点的是组里的哪一张 */
  onOpenMedia: (element: FeedElement, member: FeedElement) => void;
  /** 直接弹评论面板 */
  onComment: (element: FeedElement) => void;
  onLongPress: (element: FeedElement) => void;
  onOpenProfile: (userId: string) => void;
  /** 点了正文里的网址 / #话题 / @用户名 */
  onOpenLink: (link: NoteLink) => void;
  /** 开收藏面板选存到哪 */
  onSave: (element: FeedElement) => void;
  onShare: (element: FeedElement) => void;
  /** 开「…」菜单 */
  onOpenMenu: (element: FeedElement) => void;
};

/** 正文那一栏的宽：左边是 头像 + 间距，两边各留 spacing.md */
export const timelineContentWidth = (width: number, spacing: { sm: number; md: number }) => width - spacing.md - TIMELINE_AVATAR - spacing.sm - spacing.md;

type Props = TimelinePostActions & {
  element: FeedElement;
  expandedNotes: Set<string>;
  /** 屏幕（列表）宽 */
  width: number;
  listKey: string;
  pagerActive: boolean;
};

export function TimelinePost(props: Props) {
  const dismissed = useIsTimelinePostDismissed(props.element.id);
  return dismissed ? <DismissedPost onUndo={() => restoreTimelinePost(props.element.id)} /> : <Post {...props} />;
}

/** 点了「不感兴趣」：收成一行，可以撤销 */
function DismissedPost({ onUndo }: { onUndo: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.dismissed} testID="timeline.dismissed">
      <Text style={styles.dismissedText} numberOfLines={2}>
        {t('home.postHidden')}
      </Text>
      <CustomPressable testID="timeline.undoDismiss" accessibilityRole="button" hitSlop={12} onPress={onUndo}>
        <Text style={styles.dismissedUndo}>{t('assistant.action.undo')}</Text>
      </CustomPressable>
    </View>
  );
}

function Post({
  element,
  expandedNotes,
  width,
  listKey,
  pagerActive,
  onOpen,
  onOpenMedia,
  onLongPress,
  onOpenProfile,
  onOpenLink,
  onComment,
  onSave,
  onShare,
  onOpenMenu,
}: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const card = useTimelineCard(element.id);
  const actionsShown = usePostActionsShown();
  const contentLeft = theme.spacing.md + TIMELINE_AVATAR + theme.spacing.sm;
  const contentWidth = timelineContentWidth(width, theme.spacing);
  const note = element.text?.kind === 'note' ? element.text.body : null;
  const article = card?.article ?? null;
  const linkUrl = getLinkCardUrl(element);
  const isCarousel = note == null && article == null && element.mediaCount > 1;
  // 轮播横滑位置；头像让路：轮播上沿（名字 / 文案那块的高 + 间距）比头像底边高时，头像缩到上沿以上
  const carouselX = useSharedValue(0);
  // 列表回收卡片换了帖子：轮播按 id 重建、回到第一张，但挂载时不发滚动事件，这里把头像的缩放也归位
  useEffect(() => {
    carouselX.set(0);
  }, [carouselX, element.id]);
  const [textBlockHeight, setTextBlockHeight] = useState(0);
  const yieldScale = isCarousel ? Math.max(AVATAR_MIN_SCALE, Math.min(1, (textBlockHeight + theme.spacing.xs - AVATAR_YIELD_GAP) / TIMELINE_AVATAR)) : 1;
  // 第一张左边缘从正文那一栏滑到头像右边（spacing.sm）时开始碰到头像，再多滑一点缩完
  const yieldDistance = theme.spacing.sm + 16;
  const avatarStyle = useAnimatedStyle(() => {
    const s = interpolate(carouselX.get(), [0, yieldDistance], [1, yieldScale], Extrapolation.CLAMP);
    const shift = (-TIMELINE_AVATAR * (1 - s)) / 2;
    return { transform: [{ translateX: shift }, { translateY: shift }, { scale: s }] };
  });
  const postedAt = usePostTime(card?.createdAt);
  const translation = usePostTranslation(card);
  const caption = translation?.text ?? note ?? card?.text;
  const body = article != null ? null : linkUrl != null && caption ? withoutTrailingUrl(caption, linkUrl) : caption;
  const savedBy = element.savedBy;
  const authorId = card?.author.id;
  const openProfile = authorId != null ? () => onOpenProfile(authorId) : undefined;
  // 这次按下以来手指挪过没有（卡片内容上的原生触摸事件，不经手势库，横滑轮播时也收得到）
  // action：按在正文、图 / 视频上时要做的事（里层的 onTouchStart 先于这里触发，先记在 pendingAction，这里接过来），整条点按时执行；null = 进帖子页
  const touch = useRef<{ x: number; y: number; dragged: boolean; action: (() => void) | null }>({ x: 0, y: 0, dragged: false, action: null });
  const pendingAction = useRef<(() => void) | null>(null);
  const touchEndedAt = useRef(0);
  /** 行内能点的文字（「显示更多」、链接）：网页版由文字自己执行，整条让开 */
  const markInline = (action: () => void) => {
    pendingAction.current = Platform.OS === 'web' ? () => {} : action;
  };
  /** 正文、图 / 视频：更里层的行内文字已经记了就不盖掉 */
  const markArea = (action: () => void) => {
    pendingAction.current ??= action;
  };
  const markLink = () => {
    if (linkUrl != null && /^https?:\/\//i.test(linkUrl)) markArea(() => onOpenLink({ kind: 'url', url: linkUrl }));
  };
  const markMedia = (member: FeedElement) => markArea(() => onOpenMedia(element, member));
  const takeAction = () => {
    const action = pendingAction.current;
    pendingAction.current = null;
    return action;
  };
  const onTouchStart = (e: GestureResponderEvent) => {
    touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, dragged: false, action: takeAction() };
  };
  // 网页版用鼠标点没有触摸事件，按在哪里另从 mousedown 记
  const cardMouse =
    Platform.OS === 'web'
      ? ({
          onMouseDown: () => {
            touch.current.action = takeAction();
            // 手指点按后浏览器会补发一次 mousedown，那次不能清掉这一下的拖动 / 长按标记；真鼠标按下才清
            if (Date.now() - touchEndedAt.current > SYNTHETIC_MOUSE_MS) touch.current.dragged = false;
          },
        } as object)
      : null;
  const onTouchMove = (e: GestureResponderEvent) => {
    const t0 = touch.current;
    if (!t0.dragged && Math.hypot(e.nativeEvent.pageX - t0.x, e.nativeEvent.pageY - t0.y) > DRAG_SLOP) t0.dragged = true;
  };

  return (
    <CustomPressable
      testID="timeline.post"
      // 纯文字帖整条不报按钮（读屏逐段念正文，「显示更多」是单独的按钮）；媒体帖和网页版保留 Pressable 默认的 button 角色。
      // 网页版手势库只把带 role 的元素当按钮，传 accessibilityRole={undefined} 会把默认 role 覆盖掉，卡片点不开。
      {...(note != null && Platform.OS !== 'web' ? { accessibilityRole: 'none' as const, accessible: false } : {})}
      targetScale={1}
      haptics={false}
      onPress={() => {
        if (touch.current.dragged) return;
        if (touch.current.action != null) touch.current.action();
        else onOpen(element);
      }}
      onLongPress={() => {
        if (!touch.current.dragged) onLongPress(element);
      }}
      delayLongPress={280}
    >
      <View
        style={[styles.container, actionsShown ? null : styles.noActions]}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={() => {
          touchEndedAt.current = Date.now();
        }}
        {...cardMouse}
      >
        {savedBy ? (
          <View style={[styles.savedBy, { paddingLeft: contentLeft }]}>
            <View style={styles.savedByIcon} pointerEvents="none">
              <BookmarkIcon size={SAVED_BY_ICON} color={theme.colors.textTertiary} fill={theme.colors.textTertiary} />
            </View>
            <CustomPressable
              testID="timeline.savedBy"
              accessibilityRole="link"
              haptics={false}
              onPress={() => onOpenProfile(savedBy.id)}
              style={styles.savedByName}
            >
              <Text style={styles.savedByText} numberOfLines={1}>
                {t('home.savedByUser', { name: savedBy.name })}
              </Text>
            </CustomPressable>
          </View>
        ) : null}
        <View style={[styles.top, { paddingLeft: contentLeft }]}>
          <View style={styles.body} onLayout={(e) => setTextBlockHeight(e.nativeEvent.layout.height)}>
            <View style={styles.header}>
              {card === undefined ? (
                <View style={styles.namePlaceholder} />
              ) : card != null ? (
                <>
                  <Text style={styles.name} numberOfLines={1} onPress={openProfile} suppressHighlighting>
                    {card.author.name}
                  </Text>
                  {card.author.isPro ? <ProUserBadge /> : null}
                  {card.author.username ? (
                    <Text style={styles.meta} numberOfLines={1}>
                      @{card.author.username}
                    </Text>
                  ) : null}
                  {postedAt != null ? (
                    <Text style={[styles.meta, styles.headerTime]} numberOfLines={1} testID="timeline.time">
                      · {postedAt}
                    </Text>
                  ) : null}
                </>
              ) : null}
              <CustomPressable
                testID="timeline.more"
                accessibilityRole="button"
                accessibilityLabel={t('element.postMoreActions')}
                style={styles.more}
                // 下面紧挨正文第一行，少占一点
                hitSlop={{ top: 12, bottom: 8, left: 12, right: 16 }}
                haptics={false}
                onPress={() => onOpenMenu(element)}
                // 长按「…」不往外传成整条的长按（开收藏面板）
                onLongPress={() => onOpenMenu(element)}
              >
                <MoreIcon size={MORE_ICON} color={theme.colors.textTertiary} />
              </CustomPressable>
            </View>
            {translation && body ? <TranslationLine translation={translation} /> : null}
            {body ? (
              <TimelineNote
                key={element.id}
                id={element.id}
                body={body}
                lines={note != null ? NOTE_LINES : CAPTION_LINES}
                expandedNotes={expandedNotes}
                mentions={card?.mentions}
                onOpenLink={onOpenLink}
                onTouchAction={markInline}
                onTouchBody={markArea}
              />
            ) : null}
            {card != null && article != null ? (
              <View style={styles.media}>
                <ArticleCard element={element} card={card} article={article} width={contentWidth} />
              </View>
            ) : linkUrl != null ? (
              <View style={styles.media} onTouchStart={markLink} {...(Platform.OS === 'web' ? ({ onMouseDown: markLink } as object) : null)}>
                <LinkCard key={element.id} element={element} url={linkUrl} width={contentWidth} />
              </View>
            ) : note != null || isCarousel ? null : (
              <View
                style={[styles.media, styles.single]}
                onTouchStart={() => markMedia(element)}
                {...(Platform.OS === 'web' ? ({ onMouseDown: () => markMedia(element) } as object) : null)}
              >
                <TimelineMedia element={element} width={contentWidth} listKey={listKey} pagerActive={pagerActive} />
              </View>
            )}
          </View>
        </View>
        {/* 多张：轮播单独一行铺满屏宽（左右贯穿，往左滑能滑到头像那一栏下面） */}
        {isCarousel ? (
          <View style={styles.media}>
            <TimelineCarousel
              onTouchMember={markMedia}
              // 列表回收卡片时换了帖子就重建：不然横滑位置 / 停在第几张会带到别的帖子上
              key={element.id}
              element={element}
              groupMembers={card?.groupMembers ?? []}
              scrollX={carouselX}
              width={contentWidth}
              fullWidth={width}
              insetLeft={contentLeft}
              insetRight={theme.spacing.md}
              listKey={listKey}
              pagerActive={pagerActive}
            />
          </View>
        ) : null}
        {actionsShown ? (
          <View style={[styles.footer, { paddingLeft: contentLeft }]}>
            <PostActions card={card} onComment={() => onComment(element)} onSave={() => onSave(element)} onShare={() => onShare(element)} />
          </View>
        ) : null}
        {/* 头像最后画（盖在轮播上面，点它进主页）；不占行高 */}
        <Animated.View style={[styles.avatar, savedBy ? styles.avatarBelowSavedBy : null, avatarStyle]}>
          <CustomPressable
            accessibilityRole="button"
            accessibilityLabel={card?.author.name}
            disabled={openProfile == null}
            onPress={openProfile}
            haptics={false}
          >
            {card != null ? <Avatar source={card.author.avatar} size="small" seed={card.author.id} /> : <View style={styles.avatarPlaceholder} />}
          </CustomPressable>
        </Animated.View>
      </View>
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    paddingTop: theme.spacing.sm,
    borderBottomWidth: RNStyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  // 没有互动按钮那一行时，媒体到分割线留的空
  noActions: { paddingBottom: theme.spacing.sm },
  // 头像那一栏的宽由 paddingLeft（contentLeft）留出来，头像本身绝对定位
  top: { paddingRight: theme.spacing.md },
  avatar: { position: 'absolute', left: theme.spacing.md, top: theme.spacing.sm },
  avatarBelowSavedBy: { top: theme.spacing.sm + SAVED_BY_HEIGHT },
  savedBy: { height: SAVED_BY_HEIGHT, flexDirection: 'row', paddingRight: theme.spacing.md },
  // 图标靠头像那一栏的右边，文字和名字左对齐
  savedByIcon: { position: 'absolute', left: theme.spacing.md + TIMELINE_AVATAR - SAVED_BY_ICON, top: 1 },
  savedByName: { flexShrink: 1 },
  savedByText: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  dismissed: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    borderBottomWidth: RNStyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  dismissedText: { ...theme.typography.subtext1, color: theme.colors.textTertiary, flex: 1 },
  dismissedUndo: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  avatarPlaceholder: { width: TIMELINE_AVATAR, height: TIMELINE_AVATAR, borderRadius: TIMELINE_AVATAR / 2, backgroundColor: theme.colors.surfaceCard },
  body: { flex: 1, minWidth: 0 },
  header: { height: 20, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  namePlaceholder: { width: 120, height: 12, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.surfaceCard },
  name: { ...theme.typography.bodyBold, color: theme.colors.textPrimary, flexShrink: 1 },
  meta: { ...theme.typography.body, color: theme.colors.textTertiary, flexShrink: 2 },
  media: { marginTop: theme.spacing.xs },
  // 长图比正文那一栏窄：只有图本身算点图，旁边空白进帖子页
  single: { alignSelf: 'flex-start' },
  footer: { height: 40, flexDirection: 'row', alignItems: 'center', paddingRight: theme.spacing.md },
  // 名字和 @用户名 太长时它们先缩，时间保持完整
  headerTime: { flexShrink: 0 },
  // 名字行最右边，数据还没到时也在那里
  more: { marginLeft: 'auto', paddingLeft: theme.spacing.xs },
}));
