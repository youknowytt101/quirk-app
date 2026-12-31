/**
 * 帖子「…」菜单（本版新增，参考版没有对应模块；2026-12-18 用户要求，2026-12-23 用户重排成毛玻璃）。
 * 时间线卡片和帖子页右上角共用这一个（2026-12-24 用户定：功能一样，不分两套），只有离开场景没意义的几项按页面给。从上到下：
 * 1. 一排横滑胶囊：问 AI（弹 AI 面板、自动解析）/ 几个问题（弹面板直接答）/ 在 Quirk AI 中打开——切到 AI 页、开一个新对话，
 *    把这条帖子的图（多图帖子最多 4 张，同 AI 页一次能带的张数）和文案直接发过去。图由服务端按元素 id 取（assistant elementIds），
 *    App 不用下载再上传；发送中先显示 feed 里已有的图。带图的对话只给登录用户（同 AI 页附图），游客点了先登录
 * 2. 作者，右边箭头，点了在下面展开：关注 / 隐藏 30 天 / 屏蔽 / 拉黑。隐藏、屏蔽单向、对方不知道（服务端 modules/access/mutes.ts），能点提示撤销，
 *    从他的主页或搜索也能取消；拉黑要确认，成功后信息流立刻去掉这个人的帖子（state/relationships）。自己的帖子只显示作者、不能展开
 * 3. 对此帖子不感兴趣（时间线里立刻收成一行、可以撤销，dismissedPosts；帖子页提示收到）/ 举报帖子 /
 *    从自己的合集、主页点进帖子页时多一项移除或删除（removal）
 * 4. 更多：弹窗里换成「更多操作」页（2026-12-23 用户要求）——复制链接 / 查看画布 / 显示或隐藏互动按钮（所有卡片一起换，postActionsStyle；帖子页没有）/
 *    切换到瀑布流（只在首页有；切回来在 设置 → 首页样式）/ 删除帖子、删除账号（只有超级管理员看得到，要确认；帖子对所有人删掉，
 *    账号不能恢复；自己的账号不出「删除账号」）
 * 只有第一排是胶囊，其余一行一项、图标在左；作者那几项都写上 @用户名（2026-12-23 用户定，模板 components/GlassMenu）。操作都是弹窗收完再做；要确认的和举报不另弹一个，
 * 在同一个弹窗里换内容，左上角返回回到上一页（PostMenuPage）。
 * 毛玻璃要模糊页面内容，所以弹窗画在页面里：挂它的页面把内容包进 BlurTargetView，ref 传进来，自己放在外面（GlassSheet）。
 * 译文旁边齿轮的面板（TranslationSheetHost）也挂在这里：两个都是跟着单列列表走的。
 * 打开都调 openPostMenu（shared/timeline/postMenuStore）；首页、主页、搜索页、帖子页各挂一个 PostMenuHost，只有聚焦的那页弹。
 * 帖子页里点的可能是它自己（右上角），也可能是下面相似推荐里的卡片，后者和在时间线里一样。对它自己拉黑作者、删掉帖子或账号成功后退回上一页。
 */
import { StackActions, useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useRef, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { type ViewInstance } from 'react-native';

import i18next from '@quirk/i18n';
import { repositories, type FeedElement } from '@quirk/data';
import type { ImageSource } from '@quirk/data/models/content';
import type { TimelineCard } from '@quirk/data/models/timeline';
import { deletePostAsAdmin, deleteUserAsAdmin, useIsSuperAdmin } from '@quirk/data/queries/superAdminQueries';
import { getTimelineCard, useTimelineCard } from '@quirk/data/queries/timelineCards';
import type { AssistantImage } from '@quirk/data/queries/assistantQueries';
import { newAssistantChat, sendAssistantMessage, setAssistantSpace } from '@quirk/data/state/assistantStore';
import { useIsAuthorFollowed, useMuteState } from '@quirk/data/state/relationships';
import { currentViewerId, useIsSignedIn, useViewerId } from '@quirk/data/state/session';
import { ELEMENT_URL_BASE } from '@quirk/core/links';
import { FlagIcon, LayoutDashboardIcon, LayoutListIcon } from '../../../components/icons';
import { ClockIcon, MuteIcon, UnmuteIcon } from '../../../components/icons/AppIcons';
import { AddUserIcon, BlockedUserIcon, EyeOffIcon, GridIcon, LinkIcon, MoreIcon, TrashIcon, UserIcon } from '../../../components/icons/SvgIcons';
import { GlassMenu, GlassMenuDivider, GlassMenuPerson, GlassMenuRow } from '../../../components/GlassMenu';
import { GlassSheet } from '../../../components/GlassSheet';
import { GlassSheetPage } from '../../../components/GlassSheetPage';
import { ensureSignedIn, requireSignIn } from '../../../navigation/requireSignIn';
import { USER_INTERACTION_SOURCE_UNSPECIFIED, type UserInteractionSource } from '../../../state/elementViewerStore';
import { useToastStore } from '../../../state/toastStore';
import { copyLink } from '../../../utils/copyLink';
import { createCanvasEntryHandoff } from '../../canvas/canvasDatasets';
import { useCommentMe } from '../comments/useCommentMe';
import { PostAiSheet } from './PostAiSheet';
import { PostAskPills } from './PostAskPills';
import { usePostAi } from './usePostAi';
import { ReportSteps } from '../../shared/ReportSheet';
import { muteAuthor } from '../../shared/muteAuthor';
import { ProUserBadge } from '../../shared/pro/ProBadge';
import { usePostMenuStore, type PostMenuPage } from '../../shared/timeline/postMenuStore';
import { TranslationSheetHost } from '../../shared/timeline/PostTranslation';
import { dismissTimelinePost } from '../../shared/timeline/dismissedPosts';
import { togglePostActions, usePostActionsShown } from '../../shared/timeline/postActionsStyle';
import { MenuConfirm, type MenuConfirmContent } from '../../../components/MenuConfirm';

/** 一次最多带几张图（同服务端 ASSISTANT_IMAGES_MAX） */
const ANALYZE_IMAGES_MAX = 4;
/** 文案最多带这么长：采集的 X 长帖正文可到 25000 字，服务端一条消息最多 8000（ASSISTANT_TEXT_MAX，按 length 算），留出提示词的位置 */
const ANALYZE_CAPTION_MAX = 7500;

/** 超长文案截断，末尾不留半个代理对 */
function clipCaption(text: string): string {
  return text.length <= ANALYZE_CAPTION_MAX ? text : text.slice(0, ANALYZE_CAPTION_MAX).replace(/[\uD800-\uDBFF]$/, '') + '…';
}

/** 关注状态由仓库统一记（state/relationships），失败会自己放回去 */
async function setFollowing(userId: string, follow: boolean) {
  try {
    await repositories.profile.setFollowing(userId, follow);
    useToastStore.getState().showSuccess({ text: i18next.t(follow ? 'toast.followed' : 'toast.unfollowed') });
  } catch {
    useToastStore.getState().showError({ text: i18next.t(follow ? 'toast.followFailed' : 'toast.unfollowFailed') });
  }
}

/** 成功返回 true */
async function blockAuthor(userId: string): Promise<boolean> {
  try {
    await repositories.profile.setBlocked(userId, true);
    useToastStore.getState().showSuccess({ text: i18next.t('toast.profileBlocked') });
    return true;
  } catch {
    useToastStore.getState().showError({ text: i18next.t('toast.blockProfileFailed') });
    return false;
  }
}

/** 成功返回 true */
async function adminDelete(target: { kind: 'post'; elementId: string } | { kind: 'user'; userId: string }): Promise<boolean> {
  const post = target.kind === 'post';
  try {
    await (post ? deletePostAsAdmin(target.elementId) : deleteUserAsAdmin(target.userId));
    useToastStore.getState().showSuccess({ text: i18next.t(post ? 'toast.postDeleted' : 'toast.userDeleted') });
    return true;
  } catch {
    useToastStore.getState().showError({ text: i18next.t(post ? 'toast.deletePostFailed' : 'toast.deleteUserFailed') });
    return false;
  }
}

const handleOf = (author: TimelineCard['author']) => (author.username ? `@${author.username}` : author.name);

function uriOf(image: ImageSource): string | null {
  const one = Array.isArray(image) ? image[0] : image;
  return one != null && typeof one === 'object' && typeof one.uri === 'string' ? one.uri : null;
}

/** 发送中先显示的图（feed 里已有的地址；宽高按比例给个大概，只用来画小图） */
function previewOf(element: FeedElement): AssistantImage | null {
  const uri = uriOf(element.image);
  if (!uri) return null;
  const aspect = element.aspectRatio || 1;
  return { uri, width: 1000, height: Math.round(1000 / aspect) };
}

/** 帖子页才有的，只对这一页自己的帖子生效 */
type DetailProps = {
  elementId: string;
  /** 打开帖子页自己的 AI 面板；带问题就直接问 */
  onAsk: (question?: string) => void;
  /** 从自己的合集、主页点进来的：移除或删除这条 */
  removal: { confirm: MenuConfirmContent; onConfirm: () => void } | null;
  /** 从哪里点进来的，推荐的行为数据用 */
  attribution: { source: UserInteractionSource; slateId: string | null; contextId: string | null };
};

type HostProps = {
  /** 页面内容外面那层 BlurTargetView */
  blurTarget: RefObject<ViewInstance | null>;
  /** 首页传，「更多操作」里多一行「切换到瀑布流」 */
  onSwitchToMasonry?: () => void;
  /** 帖子页传 */
  ownPost?: DetailProps;
};

export function PostMenuHost({ blurTarget, onSwitchToMasonry, ownPost }: HostProps) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const target = usePostMenuStore((s) => (isFocused ? s.target : null));
  // 开着菜单时跳走了：清掉，回来不自己再弹
  useEffect(() => {
    if (isFocused) return () => usePostMenuStore.setState({ target: null });
  }, [isFocused]);
  // 面板收起的动画里还要画着上一次的菜单项（target 已经清掉）
  const shownRef = useRef<FeedElement | null>(null);
  if (target != null) shownRef.current = target;
  const shown = shownRef.current;
  const detail = ownPost != null && ownPost.elementId === shown?.id ? ownPost : undefined;
  const card = useTimelineCard(shown?.id ?? '');
  const page = usePostMenuStore((s) => s.page);
  const authorOpen = usePostMenuStore((s) => s.authorOpen);
  const cameBack = usePostMenuStore((s) => s.cameBack);
  const viewerId = useViewerId();
  const isSignedIn = useIsSignedIn();
  const followed = useIsAuthorFollowed(card);
  const mute = useMuteState(card?.author.id, card?.author.mute);
  const me = useCommentMe();
  const ai = usePostAi(shown?.id ?? '');
  const isSuperAdmin = useIsSuperAdmin(target != null);
  const close = () => usePostMenuStore.setState({ target: null });
  /** 选中的操作：弹窗收完再做 */
  const pending = useRef<(() => void) | null>(null);
  const run = (action: () => void) => {
    pending.current = action;
    close();
  };

  const back = () => usePostMenuStore.setState({ page: null, cameBack: true });
  const goMore = () => usePostMenuStore.setState({ page: { kind: 'more' } });
  /** 在弹窗里换页；游客先收起弹窗去登录，登录完回来直接开在那一页 */
  const openPage = (post: FeedElement, next: PostMenuPage) => {
    if (isSignedIn) return usePostMenuStore.setState({ page: next });
    run(() =>
      requireSignIn(() => {
        // 登录进来的可能就是作者本人
        if (next.kind === 'block' && currentViewerId() === next.author.id) return;
        usePostMenuStore.setState({ target: post, page: next });
      }),
    );
  };

  const ask = (question?: string) => (detail ? detail.onAsk(question) : ai.open(question));
  /** 帖子页：这条已经看不到了，退回上一页（等结果时已经走开的不动） */
  const leaveIfGone = (gone: boolean) => {
    if (gone && detail && navigation.isFocused()) navigation.goBack();
  };
  const copyPostLink = (post: FeedElement) => {
    copyLink(`${ELEMENT_URL_BASE}${post.id}`).catch(() => {});
    repositories.element
      .recordEvent({
        elementId: post.id,
        eventType: 'ELEMENT_LINK_COPIED',
        userInteractionSource: detail?.attribution.source ?? USER_INTERACTION_SOURCE_UNSPECIFIED,
        slateId: detail?.attribution.slateId ?? null,
        contextId: detail?.attribution.contextId ?? null,
      })
      .catch(() => {});
  };
  /** 以这条为种子打开画布（同 useElementViewerMenu 的画布项） */
  const openCanvas = (post: FeedElement) => {
    const handoffId = createCanvasEntryHandoff({ elements: [post], seedElement: post });
    const params = { source: 'element', elementId: post.id, handoffId, requestAt: Date.now() };
    navigation.dispatch(StackActions.push('InfiniteCanvas', params));
  };
  const notInterested = async (elementId: string) => {
    const ok = await dismissTimelinePost(elementId);
    // 时间线里那一行自己会收起来，帖子页没有，提示一下
    if (ok && detail) useToastStore.getState().showSuccess({ text: t('toast.feedbackReceived') });
  };

  const analyze = (element: FeedElement) => {
    requireSignIn(() => {
      const card = getTimelineCard(element.id);
      // 多图帖子：组里的几张（按组内顺序）；卡片数据还没到就只带这一张
      const members = card?.groupMembers.length ? card.groupMembers : [element];
      const picked = members.slice(0, ANALYZE_IMAGES_MAX);
      const note = element.text?.kind === 'note' ? element.text.body : null;
      const caption = note ?? card?.text?.trim();
      const text = caption
        ? `${t('assistant.analyzePostPrompt')}\n\n${t('assistant.analyzePostCaption', { text: clipCaption(caption) })}`
        : t('assistant.analyzePostPrompt');
      const navigate = navigation.navigate as (route: string, params?: object) => void;
      // 搜索页在主栈上，AI 页是标签页
      if (navigation.getState()?.routeNames.includes('MainTabs' as never)) navigate('MainTabs', { screen: 'Assistant' });
      else navigate('Assistant');
      setAssistantSpace('ask');
      newAssistantChat();
      if (note != null) return sendAssistantMessage(text);
      sendAssistantMessage(text, {
        elements: { ids: picked.map((el) => el.id), previews: picked.map(previewOf).filter((p): p is AssistantImage => p != null) },
      });
    });
  };

  const actionsShown = usePostActionsShown();
  const author = card != null && card.author.id !== viewerId ? card.author : null;
  // 登录后不自动重做：关注、隐藏的状态按账号重新取，由用户再点（同主页的关注按钮）
  const setMute = (userId: string, next: typeof mute) => {
    if (ensureSignedIn()) void muteAuthor(userId, next, mute);
  };
  const menuOf = (post: FeedElement) => (
    <GlassMenu fade={cameBack}>
      <PostAskPills onOpen={() => run(() => ask())} onAsk={(question) => run(() => ask(question))} onOpenInAi={() => run(() => analyze(post))} />
      {card != null ? (
        <GlassMenuPerson
          testID="post.menu.author"
          person={card.author}
          badge={card.author.isPro ? <ProUserBadge /> : null}
          open={authorOpen}
          onToggle={() => usePostMenuStore.setState({ authorOpen: !authorOpen })}
        >
          {author == null ? null : (
            <>
              <GlassMenuRow
                testID="post.menu.follow"
                Icon={followed ? UserIcon : AddUserIcon}
                label={t(followed ? 'postMenu.unfollowUser' : 'postMenu.followUser', { name: handleOf(author) })}
                onPress={() =>
                  run(() => {
                    if (ensureSignedIn()) void setFollowing(author.id, !followed);
                  })
                }
              />
              <GlassMenuRow
                testID="post.menu.hide"
                Icon={ClockIcon}
                label={t(mute === 'SNOOZED' ? 'postMenu.unhideUser' : 'postMenu.hide', { name: handleOf(author) })}
                onPress={() => run(() => setMute(author.id, mute === 'SNOOZED' ? 'NONE' : 'SNOOZED'))}
              />
              <GlassMenuRow
                testID="post.menu.mute"
                Icon={mute === 'MUTED' ? UnmuteIcon : MuteIcon}
                label={t(mute === 'MUTED' ? 'postMenu.unmuteUser' : 'postMenu.muteUser', { name: handleOf(author) })}
                onPress={() => run(() => setMute(author.id, mute === 'MUTED' ? 'NONE' : 'MUTED'))}
              />
              <GlassMenuRow
                destructive
                morph
                testID="post.menu.block"
                Icon={BlockedUserIcon}
                label={t('postMenu.blockUser', { name: handleOf(author) })}
                onPress={() => openPage(post, { kind: 'block', author })}
              />
            </>
          )}
        </GlassMenuPerson>
      ) : null}
      <GlassMenuRow
        testID="post.menu.notInterested"
        Icon={EyeOffIcon}
        label={t('postMenu.notInterested')}
        onPress={() => run(() => requireSignIn(() => void notInterested(post.id)))}
      />
      <GlassMenuRow morph testID="post.menu.report" Icon={FlagIcon} label={t('element.reportPost')} onPress={() => openPage(post, { kind: 'report' })} />
      {detail?.removal ? (
        <GlassMenuRow
          destructive
          morph
          testID="post.menu.remove"
          Icon={TrashIcon}
          label={detail.removal.confirm.actionLabel}
          onPress={() => usePostMenuStore.setState({ page: { kind: 'remove' } })}
        />
      ) : null}
      <GlassMenuRow morph testID="post.menu.more" Icon={MoreIcon} label={t('postMenu.more')} onPress={goMore} />
    </GlassMenu>
  );
  const excerpt = (card?.article?.title ?? (shown?.text?.kind === 'note' ? shown.text.body : card?.text) ?? '').replace(/\s+/g, ' ').trim();

  const pageOf = (post: FeedElement, shownPage: PostMenuPage) => {
    if (shownPage.kind === 'report')
      return (
        <ReportSteps
          target={{ kind: 'element', id: post.id }}
          onExit={back}
          onClose={close}
          onOpenContentFiltering={() => run(() => (navigation.navigate as (route: string) => void)('ContentFiltering'))}
        />
      );
    if (shownPage.kind === 'more')
      return (
        <GlassSheetPage onBack={back} title={t('postMenu.moreTitle')} flush testID="post.menu.morePage">
          <GlassMenuRow testID="post.menu.copy" Icon={LinkIcon} label={t('common.copyLink')} onPress={() => run(() => copyPostLink(post))} />
          <GlassMenuRow testID="post.menu.canvas" Icon={GridIcon} label={t('canvas.viewCanvas')} onPress={() => run(() => openCanvas(post))} />
          {detail ? null : (
            <GlassMenuRow
              testID="post.menu.toggleActions"
              Icon={LayoutListIcon}
              label={t(actionsShown ? 'home.hidePostActions' : 'home.showPostActions')}
              onPress={() => run(togglePostActions)}
            />
          )}
          {onSwitchToMasonry ? (
            <GlassMenuRow
              testID="post.menu.switchToMasonry"
              Icon={LayoutDashboardIcon}
              label={t('home.switchToMasonry')}
              onPress={() => run(onSwitchToMasonry)}
            />
          ) : null}
          {isSuperAdmin ? (
            <>
              <GlassMenuDivider />
              <GlassMenuRow
                destructive
                morph
                testID="post.menu.adminDeletePost"
                Icon={TrashIcon}
                label={t('element.deletePost')}
                onPress={() => openPage(post, { kind: 'deletePost', author: card?.author ?? null })}
              />
              {author != null ? (
                <GlassMenuRow
                  destructive
                  morph
                  testID="post.menu.adminDeleteUser"
                  Icon={TrashIcon}
                  label={t('postMenu.deleteUser', { name: handleOf(author) })}
                  onPress={() => openPage(post, { kind: 'deleteUser', author })}
                />
              ) : null}
            </>
          ) : null}
        </GlassSheetPage>
      );
    if (shownPage.kind === 'remove') {
      const removal = detail?.removal;
      return removal ? <MenuConfirm {...removal.confirm} onBack={back} onConfirm={() => run(removal.onConfirm)} /> : null;
    }
    const common = { person: shownPage.author };
    if (shownPage.kind === 'deletePost')
      return (
        <MenuConfirm
          {...common}
          onBack={goMore}
          title={t('element.deletePost')}
          description={t('element.deletePostDescription')}
          actionLabel={t('cluster.delete')}
          onConfirm={() => run(() => void adminDelete({ kind: 'post', elementId: post.id }).then(leaveIfGone))}
        />
      );
    const { author: person, kind } = shownPage;
    const isBlock = kind === 'block';
    return (
      <MenuConfirm
        {...common}
        onBack={isBlock ? back : goMore}
        title={t(isBlock ? 'postMenu.blockUser' : 'postMenu.deleteUser', { name: handleOf(person) })}
        description={t(isBlock ? 'profile.blockDescription' : 'profile.deleteUserDescription')}
        actionLabel={t(isBlock ? 'profile.block' : 'cluster.delete')}
        onConfirm={() => run(() => void (isBlock ? blockAuthor(person.id) : adminDelete({ kind: 'user', userId: person.id })).then(leaveIfGone))}
      />
    );
  };

  return (
    <>
      <TranslationSheetHost />
      <GlassSheet
        visible={target != null}
        onClose={close}
        onClosed={() => {
          const action = pending.current;
          pending.current = null;
          action?.();
        }}
        blurTarget={blurTarget}
        testID="post.menu"
      >
        {shown == null ? null : page != null ? pageOf(shown, page) : menuOf(shown)}
      </GlassSheet>
      {shown != null && detail == null ? (
        <PostAiSheet
          visible={ai.visible && isFocused}
          onClose={ai.close}
          elementId={shown.id}
          lang={ai.lang}
          analysis={ai.analysis}
          blurTarget={blurTarget}
          me={me}
          post={{ author: card?.author ?? null, excerpt, element: shown.text?.kind === 'note' ? null : shown }}
        />
      ) : null}
    </>
  );
}
