/**
 * 【本版新增】元素互动面板（2026-11-27 用户要求：元素页底栏三点不再弹菜单，改成类似 X 点开评论后上滑的页面）。
 *
 * 面板：AppSheet detents [0.62, 1]（打开在六成高，可上拉到全屏）。11-27 用户要求：内容区（上传者 / 简介 / 图标排 / 评论）是一个整体
 *（scrollingExpandsSheet false）；1 ~ 4 是一整块内容，一起滚（拖内容只滚不展开），只有 5 输入栏往上拖才展开（顶部空白拖动区 2026-12-02 按用户要求去掉）：
 * 1. 头部：上传者头像 + 名字（PRO 徽章）+ @用户名（点了进主页），右边关注 / 已关注（看自己的元素不显示）
 * 2. 简介（元素 caption 全文，`<n>` 标签标记去掉）+「上传时间 · N 次查看」
 * 3. 一排操作图标（11-28 用户要求重排）：评论 / 转发 / 收藏 / 下载 / 画布 / 三点，前四个图标右边带数字（服务端 elementEngagement）。
 *    评论 = 聚焦底部输入栏。分享、收藏、下载也不关面板（2026-12-24 用户定：弹窗叠在面板上面，不先收起）；画布和进主页要离开这一页才关。
 *    三点的菜单叠在面板上面，面板不收（2026-12-24 用户定）：复制链接 / 不感兴趣 / 移除 / 举报原地做完，要离开这一页的（前往帖子、画布）才关面板。
 *    图标 20、无圆底、tertiary 灰（11-27 用户要求）；已收藏时收藏图标实心白色
 *    引用钮（2026-12-04 加）2026-12-05 随引用 / 发布页删了。
 * 4.「评论 N」+ 评论列表（新的在前、滚到底续页）；回复只有一层，折叠成「查看 N 条回复」；点心形点赞；长按删除 / 举报
 * 5. 底部固定输入栏（TrueSheet footer，原生随键盘上移）：回复某人时上面一条「回复 @xxx ×」
 * 4、5 在 CommentSheet.tsx（2026-12-22 拆开，信息流的评论弹窗也用它），这里只剩头部 1 ～ 3 和三点菜单。
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { repositories } from '@quirk/data';
import type { ProfileDetails } from '@quirk/data/models/profile';
import { useElementPost } from '@quirk/data/queries/useElementPost';
import { useSessionStore } from '@quirk/data/state/session';
import { Divider } from '../../../components/Divider';
import type { SheetPositionWorklet } from '../../../components/AppSheet';
import { Avatar } from '../../../components/Avatar';
import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { BookmarkIcon, DownloadIcon } from '../../../components/icons';
import { ChatTabIcon } from '../../../components/icons/AppIcons';
import { GridIcon, MoreIcon, ShareIcon } from '../../../components/icons/SvgIcons';
import { SheetMenuModal, type SheetMenuItem } from '../../../components/SheetMenu';
import { ensureSignedIn } from '../../../navigation/requireSignIn';
import { useToastStore } from '../../../state/toastStore';
import { ProUserBadge } from '../../shared/pro/ProBadge';
import { CommentSheet, type CommentSheetHeaderContext } from './CommentSheet';
import { formatCompactCount, formatUploadDate, plainCaption } from './commentFormat';
import { PostViews } from './PostViews';
import { PostText } from './PostText';

/** 操作排图标大小（原菜单是 24，11-27 用户要求缩小） */
const ACTION_ICON_SIZE = 20;
export type InteractionAction = SheetMenuItem;

/** 三点菜单里会离开这一页的：选了先关面板，关完再走 */
const LEAVING_KEYS = new Set(['post']);

/** 元素页给的菜单项里，这几个排在图标排上（其余进三点菜单） */
export const INTERACTION_BAR_KEYS = new Set(['share', 'download', 'canvas']);

/** 图标排：转发 / 收藏 / 下载（null = 文字元素没有媒体，不显示）/ 画布的动作，三点菜单的分组 */
export type InteractionBar = {
  saved: boolean;
  onShare: () => void;
  onSave: () => void;
  onDownload: (() => void) | null;
  onCanvas: (() => void) | null;
  more: InteractionAction[][];
};

export function ElementInteractionSheet({
  visible,
  onClose,
  elementId,
  commentElementId,
  ownerId,
  caption,
  bar,
  onOpenProfile,
  onSheetTop,
  dimmed,
  onDidDismiss,
}: {
  visible: boolean;
  onClose: () => void;
  elementId: string;
  /** 评论和计数记在哪个元素上：多图帖子是组里第一张 */
  commentElementId: string;
  /** 上传者；没有时不显示头部 */
  ownerId?: string | null;
  caption?: string;
  bar: InteractionBar;
  /** 打开某人主页（面板关完才调） */
  onOpenProfile: (userId: string) => void;
  /**
   * 面板顶边离屏幕顶的距离（dp，也就是面板上面还剩多少；滑入 / 滑出和拖动每帧都发，
   * realtime=false 时调用方自己补动画）：元素页拿它把后面的主内容区按比例缩小
   * （2026-12-03 用户要求，参考同类产品评论区展开的效果）。
   * **worklet，跑在 UI 线程**：面板展开那会儿 JS 线程在取评论 / 重渲染后面的页面，走 JS 的话动画会一卡一跳
   */
  onSheetTop?: SheetPositionWorklet;
  /** 同 CommentSheet */
  dimmed?: boolean;
  onDidDismiss?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const sessionUser = useSessionStore((s) => s.user);
  const isOwn = ownerId != null && ownerId === sessionUser?.id;

  // ---- 上传者资料 + 关注 ----
  const [owner, setOwner] = useState<ProfileDetails | null>(null);
  const [followed, setFollowed] = useState<boolean | null>(null);
  // 换了元素（视频页上下滑）再打开面板：上一个上传者的资料别先闪出来
  useEffect(() => {
    setOwner(null);
    setFollowed(null);
  }, [ownerId]);
  useEffect(() => {
    if (!visible || ownerId == null) return;
    let alive = true;
    repositories.profile
      .getProfile(ownerId)
      .then((p) => {
        if (!alive) return;
        setOwner(p);
        setFollowed(p.isFollowed);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [visible, ownerId]);
  const toggleFollow = () => {
    if (ownerId == null || followed == null) return;
    // 关注要登录（2026-12-13 游客浏览）；登录后不自动重做：关注状态按账号视角重新取（自己、已关注、拉黑关系都可能变了），由用户再点
    if (!ensureSignedIn()) return;
    const next = !followed;
    setFollowed(next);
    repositories.profile.setFollowing(ownerId, next).catch(() => {
      setFollowed(!next);
      useToastStore.getState().showError({ text: t(next ? 'toast.followFailed' : 'toast.unfollowFailed') });
    });
  };

  const post = useElementPost(elementId);

  const ownerName = owner?.name || owner?.username || '';
  const [moreOpen, setMoreOpen] = useState(false);
  const iconColor = theme.colors.textTertiary;
  const body = plainCaption(caption);

  const closeThenRef = useRef<CommentSheetHeaderContext['closeThen']>((fn) => fn());
  const moreGroups = bar.more.map((group) =>
    group.map((item) => (LEAVING_KEYS.has(item.key) ? { ...item, onPress: () => closeThenRef.current(item.onPress) } : item)),
  );

  const renderHeader = ({ data, focusInput, closeThen, avatarEpoch }: CommentSheetHeaderContext) => {
    closeThenRef.current = closeThen;
    const uploadDate = data.engagement.createdAt ? formatUploadDate(data.engagement.createdAt, i18n.language) : '';
    const meta = (
      <>
        {uploadDate ? `${uploadDate} · ` : ''}
        <PostViews count={data.engagement.viewCount} />
      </>
    );

    // ---- 图标排（11-28 用户要求）：评论 / 转发 / 收藏 / 下载 / 画布 / 三点，前四个带数字 ----
    const showCounts = !data.loading;
    const barButtons: { key: string; label: string; icon: ReactNode; count?: number; active?: boolean; onPress: (() => void) | null }[] = [
      {
        key: 'comment',
        label: t('comments.title'),
        // 评论：和底栏消息同一个气泡图标（2026-12-03 用户要求，原来是 lucide MessageCircle）
        icon: <ChatTabIcon size={ACTION_ICON_SIZE} color={iconColor} />,
        count: data.engagement.commentCount,
        // 不关面板，直接聚焦底部输入栏；游客先弹登录（2026-12-13 游客浏览，评论要登录）
        onPress: focusInput,
      },
      {
        key: 'share',
        label: t('element.shareVia'),
        icon: <ShareIcon size={ACTION_ICON_SIZE} color={iconColor} />,
        count: data.engagement.shareCount,
        onPress: bar.onShare,
      },
      {
        key: 'save',
        label: t('element.saveAction'),
        // 已收藏：实心、白色（primary）
        icon: (
          <BookmarkIcon size={ACTION_ICON_SIZE} color={bar.saved ? theme.colors.textPrimary : iconColor} fill={bar.saved ? theme.colors.textPrimary : 'none'} />
        ),
        count: data.engagement.saveCount,
        active: bar.saved,
        onPress: bar.onSave,
      },
      ...(bar.onDownload != null
        ? [
            {
              key: 'download',
              label: t('element.saveToCameraRoll'),
              icon: <DownloadIcon size={ACTION_ICON_SIZE} color={iconColor} />,
              count: data.engagement.downloadCount,
              onPress: bar.onDownload,
            },
          ]
        : []),
      { key: 'canvas', label: t('canvas.viewCanvas'), icon: <GridIcon size={ACTION_ICON_SIZE} color={iconColor} />, onPress: bar.onCanvas },
      // 三点：菜单叠在面板上面
      { key: 'more', label: t('a11y.more'), icon: <MoreIcon size={ACTION_ICON_SIZE} color={iconColor} />, onPress: () => setMoreOpen(true) },
    ];
    return (
      <View>
        {ownerId != null ? (
          <View style={styles.ownerRow}>
            <CustomPressable
              accessibilityRole="button"
              accessibilityLabel={ownerName}
              style={styles.ownerInfo}
              onPress={() => closeThen(() => onOpenProfile(ownerId))}
            >
              <Avatar key={avatarEpoch} source={owner?.avatar ?? null} size="small" seed={ownerId} />
              <View style={styles.ownerText}>
                <View style={styles.nameLine}>
                  <Text style={styles.ownerName} numberOfLines={1}>
                    {ownerName || ' '}
                  </Text>
                  {owner?.isPremium ? <ProUserBadge /> : null}
                </View>
                {owner?.username ? (
                  <Text style={styles.ownerHandle} numberOfLines={1}>
                    @{owner.username}
                  </Text>
                ) : null}
              </View>
            </CustomPressable>
            {!isOwn && followed != null ? (
              <Button
                size="small"
                fitContent
                variant={followed ? 'secondary' : 'primary'}
                text={followed ? t('common.following') : t('common.follow')}
                onPress={toggleFollow}
              />
            ) : null}
          </View>
        ) : null}
        {/* 发布页的标题 / 正文（2026-11-29）；有就不显示 AI 简介 */}
        {post && (post.title || post.body) ? (
          <View style={styles.postBlock}>
            <PostText post={post} onOpenProfile={(userId) => closeThen(() => onOpenProfile(userId))} />
          </View>
        ) : body ? (
          // 简介全文（和评论一起滚）
          <Text style={styles.caption}>{body}</Text>
        ) : null}
        {!data.loading ? <Text style={styles.meta}>{meta}</Text> : null}
        {/* 图标 + 数字（画布、三点不带数字），一排均分；图标颜色和日期那行一样（tertiary 灰），文字留给读屏 */}
        <View style={styles.actions}>
          {barButtons.map((b) => (
            <CustomPressable
              key={b.key}
              accessibilityRole="button"
              accessibilityLabel={b.count != null && showCounts ? `${b.label} ${b.count}` : b.label}
              accessibilityState={b.active != null ? { selected: b.active } : undefined}
              hitSlop={6}
              style={styles.action}
              onPress={() => b.onPress?.()}
            >
              {b.icon}
              {b.count != null ? (
                <Text style={[styles.actionCount, b.active ? styles.actionCountActive : null]} numberOfLines={1}>
                  {showCounts ? formatCompactCount(b.count, i18n.language) : ''}
                </Text>
              ) : null}
            </CustomPressable>
          ))}
        </View>
        <Divider style={styles.divider} />
      </View>
    );
  };

  return (
    <>
      <CommentSheet
        visible={visible}
        onClose={onClose}
        commentElementId={commentElementId}
        onOpenProfile={onOpenProfile}
        renderHeader={renderHeader}
        headerAvatar={owner?.avatar}
        onSheetTop={onSheetTop}
        saved={bar.saved}
        dimmed={dimmed}
        onDidDismiss={onDidDismiss}
      />
      {/* 三点菜单：菜单项是菜单关完才执行 */}
      <SheetMenuModal visible={moreOpen} onClose={() => setMoreOpen(false)} groups={moreGroups} awaitDismiss overlay />
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  ownerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing.md, gap: theme.spacing.sm },
  ownerInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  ownerText: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs, minWidth: 0 },
  ownerName: { ...theme.typography.bodyBold, color: theme.colors.textPrimary, flexShrink: 1 },
  ownerHandle: { ...theme.typography.body, color: theme.colors.textTertiary, marginTop: theme.spacing.xxxs },
  postBlock: { paddingHorizontal: theme.spacing.md, marginTop: theme.spacing.md },
  caption: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    paddingHorizontal: theme.spacing.md,
    marginTop: theme.spacing.md,
  },
  meta: { ...theme.typography.subtext1, color: theme.colors.textTertiary, paddingHorizontal: theme.spacing.md, marginTop: theme.spacing.sm },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xxs,
  },
  // 11-28：图标 + 数字横排；数字留最小宽度，数字变化时图标不跳
  action: { height: 40, minWidth: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xxs },
  actionCount: { ...theme.typography.subtext2, color: theme.colors.textTertiary, minWidth: 8 },
  actionCountActive: { color: theme.colors.textPrimary },
  divider: { marginTop: theme.spacing.sm },
}));
