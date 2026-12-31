/**
 * 帖子页、图片页、视频页共用的「更多」菜单和互动按钮（m2109 菜单 + m2111 删除 / 移除）。
 * 返回菜单开关、分享、进主页，以及给互动面板的 interactionBar（转发 / 收藏 / 下载 / 画布 + 三点菜单分组）。
 */
import type { SheetMenuItem } from '../../components/SheetMenu';
import { pushProfile } from '../../navigation/pushProfile';
import { requireSignIn } from '../../navigation/requireSignIn';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { DownloadIcon, FlagIcon } from '../../components/icons';
import { ChatTabIcon } from '../../components/icons/AppIcons';
import { EyeOffIcon, GridIcon, LinkIcon, ShareIcon, TrashIcon } from '../../components/icons/SvgIcons';
import { ELEMENT_URL_BASE } from '@quirk/core/links';
import { videoFileUrl } from '@quirk/core/hlsVariants';
import { repositories, type FeedElement } from '@quirk/data';
import type { ElementDetails, ElementViewerSource } from '@quirk/data/models/element';
import type { UserInteractionSource } from '../../state/elementViewerStore';
import { useToastStore } from '../../state/toastStore';
import { copyLink } from '../../utils/copyLink';
import { saveToCameraRoll } from '../../utils/saveToCameraRoll';
import { createCanvasEntryHandoff } from '../canvas/canvasDatasets';
import { INTERACTION_BAR_KEYS } from './comments/ElementInteractionSheet';
import { reportPage } from '../shared/ReportSheet';

export type ViewerNavigation = {
  goBack: () => void;
  canGoBack?: () => boolean;
  push?: (route: string, params?: object) => void;
  navigate: (route: string, params?: object) => void;
  addListener?: (event: 'beforeRemove', callback: () => void) => () => void;
  pop?: (count?: number) => void;
  /** 视频页转横屏用 */
  setOptions?: (options: { orientation: 'portrait' | 'landscape' }) => void;
};

type MenuAction = SheetMenuItem;

type Args = {
  elementId: string;
  element: ElementDetails | null;
  saved: boolean;
  setSaved: (saved: boolean) => void;
  /** 从哪里打开（原 ELEMENTS_VIEWER 参数 source），决定「删除 / 移除」 */
  source: ElementViewerSource | undefined;
  viewerId: string | null;
  navigation: ViewerNavigation;
  viewerSource: UserInteractionSource;
  viewerSlateId: string | null;
  viewerContextId: string | null;
  /** 画布种子：来源页带的格子优先，没有就用详情（页面里算，需要 viewer store） */
  canvasSeed: () => FeedElement | null;
  /** 收藏：打开 MOVE 面板 */
  openMoveSheet: () => void;
  /** 帖子真删掉之后 */
  onDeleted: () => void;
  /** 图片页 / 视频页：进这条的帖子页；帖子页自己不给 */
  onOpenPost?: () => void;
};

export function useElementViewerMenu({
  elementId,
  element,
  saved,
  setSaved,
  source,
  viewerId,
  navigation,
  viewerSource,
  viewerSlateId,
  viewerContextId,
  canvasSeed,
  openMoveSheet,
  onDeleted,
  onOpenPost,
}: Args) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();

  // ---- 更多菜单（m2109）----
  const [menuOpen, setMenuOpen] = useState(false);
  // 参考版站点/e/<id>；改名 Quirk 后指向 uniiapp.com（config/links）
  const elementLink = `${ELEMENT_URL_BASE}${elementId}`;
  // m2109：菜单项都是 dismissOnPress false，动作里先 await safeDismissSheetRef 再执行；
  // 由 SheetMenuModal awaitDismiss 统一处理（面板关完才调下面的 onPress），这里只管关菜单 + 动作
  // 离开当前页的动作（画布、进帖子页）连评论面板一起关；其余原地做、面板留着（分享、下载、复制链接、不感兴趣、移除、举报）
  const runAfterMenuClose = (action: () => void) => {
    setMenuOpen(false);
    action();
  };
  const shareElement = () => {
    Share.share({ message: elementLink }).catch(() => {});
    // 11-28：互动面板的转发数（服务端 kind = 'shared'，不进推荐）。安卓分不出用户有没有真发出去，按点了分享算
    repositories.element
      .recordEvent({ elementId, eventType: 'ELEMENT_SHARED', userInteractionSource: viewerSource, slateId: viewerSlateId, contextId: viewerContextId })
      .catch(() => {});
  };
  const menuIconColor = theme.colors.textPrimary;

  // m2109 + m3082 / m3083 的「添加 / 编辑来源」：2026-11-23 用户要求前端不再展示来源链接（只留在后台），菜单项和编辑面板去掉。
  // 是不是自己的元素（以前给「上传者主页」项用）现在由互动面板自己按 ownerId 判断

  // ---- 删除 / 移除（m2111 useElementViewerRemoveAction）----
  // 条件：isSaved && source 存在 && 已登录；all-elements 叫 Delete，其余叫 Remove。
  // 2026-12-03 用户要求：自己主页上自己发布的内容也叫「删除」，并且真删——
  // 只从主页断开的话元素还在，发到社区的帖子在社区里仍然看得到
  const isOwnContent = element?.ownerId != null && element.ownerId === viewerId;
  const isDelete = source != null && (source.kind === 'all-elements' || (source.kind === 'profile' && isOwnContent));
  const removeAction = saved && source != null && viewerId != null ? { label: isDelete ? t('cluster.delete') : t('common.remove') } : null;
  const runRemove = async () => {
    if (source == null) return;
    const toast = useToastStore.getState();
    if (isDelete) {
      // DeleteElements：失败 toast.deleteElementFailed；成功 toast.elementDeleted，能返回就返回
      try {
        await repositories.element.deleteElement(elementId);
      } catch {
        toast.showError({ text: t('toast.deleteElementFailed') });
        return;
      }
      toast.showSuccess({ text: t('toast.elementDeleted') });
      setMenuOpen(false);
      onDeleted();
      return;
    }
    // profile：从自己的公开元素合集断开；collection：从来源合集断开（EditElementsConnectionsToClusters disconnect）。
    // 成功后参考版把元素页里这个元素的 isConnectedByUser 置 false（保存按钮回到未保存），不返回
    const isProfile = source.kind === 'profile';
    try {
      if (isProfile) await repositories.profile.removeElementsFromProfile([elementId]);
      else await repositories.cluster.removeElements(source.collectionId, [elementId]);
    } catch {
      toast.showError({ text: t(isProfile ? 'toast.removeProfileElementsFailed' : 'toast.removeElementsFailed') });
      return;
    }
    setSaved(false);
    toast.showSuccess({ text: t(isProfile ? 'toast.elementsRemovedFromProfile' : 'toast.elementsRemoved') });
  };
  // m2111 t6：确认（2026-12-23 起在菜单弹层里换页，不另弹对话框）
  const removeConfirm =
    source == null || removeAction == null
      ? undefined
      : {
          title: isDelete ? t('cluster.deleteElementTitle') : removeAction.label,
          description: isDelete
            ? t('cluster.deleteElementDescription')
            : source.kind === 'profile'
              ? t('profile.removeElementsDescription', { count: 1 })
              : t('cluster.removeElementsDescription', { count: 1 }),
          actionLabel: removeAction.label,
        };

  const openProfile = (userId: string) => pushProfile(navigation, userId);

  /**
   * m2109「Save to camera roll」：存到系统相册（expo-media-library）+ 推荐行为数据（原 buildElementDownloadedEventInput）。
   * target：画面上正在看的那个元素（图片页翻到的那张）；不给就是这条。视频存整段 mp4（2026-12-24 修：原来只存到封面）。
   * 按元素 id 找是组里第几张；详情还没回来用画面上的兜底。文字元素没有媒体
   */
  const saveElementMedia = (target: FeedElement | null = canvasSeed()) => {
    const id = target?.id ?? elementId;
    const own = id === elementId ? element : null;
    const isVideo = target?.isVideo ?? own?.isVideo === true;
    const video = isVideo ? ((typeof own?.video?.source === 'object' ? own.video.source.uri : null) ?? target?.videoUri) : null;
    const images = element?.text ? null : element?.images;
    const index = element?.mediaElementIds?.indexOf(id) ?? -1;
    const image = images?.[index >= 0 ? index : (element?.mediaIndex ?? 0)] ?? target?.image;
    const media = video != null ? { uri: videoFileUrl(video) } : isVideo ? null : image;
    saveToCameraRoll(media, t).catch(() => {});
    if (media == null) return;
    repositories.element
      .recordEvent({
        elementId,
        eventType: 'ELEMENT_DOWNLOADED',
        userInteractionSource: viewerSource,
        slateId: viewerSlateId,
        contextId: viewerContextId,
      })
      .catch(() => {});
  };

  // 2026-11-27：菜单换成互动面板（ElementInteractionSheet）后，原来第一项「上传者主页」去掉——面板头部点上传者头像 / 名字进主页。
  // 11-28 用户要求：面板图标排改成「评论 / 转发 / 收藏 / 下载 / 画布 / 三点」，转发 / 下载 / 画布从下面取（BAR_KEYS），
  // 其余（复制链接 / 不感兴趣 / 移除 / 删除 / 举报）收进三点菜单，分组不变
  const menuGroups: MenuAction[][] = [
    [
      ...(onOpenPost != null
        ? [
            {
              key: 'post',
              label: t('element.viewPost'),
              icon: <ChatTabIcon size={24} color={menuIconColor} />,
              onPress: () => runAfterMenuClose(onOpenPost),
            },
          ]
        : []),
      {
        key: 'copy',
        label: t('common.copyLink'),
        icon: <LinkIcon size={24} color={menuIconColor} />,
        onPress: () => {
          copyLink(elementLink).catch(() => {});
          // 原 buildElementLinkCopiedEventInput：推荐行为数据
          repositories.element
            .recordEvent({
              elementId,
              eventType: 'ELEMENT_LINK_COPIED',
              userInteractionSource: viewerSource,
              slateId: viewerSlateId,
              contextId: viewerContextId,
            })
            .catch(() => {});
        },
      },
      { key: 'share', label: t('element.shareVia'), icon: <ShareIcon size={24} color={menuIconColor} />, onPress: shareElement },
      ...(element != null && !element.text
        ? [
            {
              key: 'download',
              label: t('element.saveToCameraRoll'),
              icon: <DownloadIcon size={24} color={menuIconColor} />,
              onPress: () => saveElementMedia(),
            },
          ]
        : []),
      {
        key: 'canvas',
        label: t('canvas.viewCanvas'),
        icon: <GridIcon size={24} color={menuIconColor} />,
        // m2109 t14：元素是可渲染的元素才响应 → createCanvasEntryHandoff({ elements: [元素], seedElement: 元素, interactionSource: SimilarElements })
        // → 关菜单 → pushInfiniteCanvasOntoActiveStack({ source: 'element', elementId, handoffId })（StackActions.push，参数带 requestAt）。
        // 画布以这个元素为种子发散（canvasDatasets buildElementCanvasDataset）
        onPress: () => {
          const seed = canvasSeed();
          if (seed == null) return;
          const handoffId = createCanvasEntryHandoff({ elements: [seed], seedElement: seed });
          const params = { source: 'element', elementId: seed.id, handoffId, requestAt: Date.now() };
          runAfterMenuClose(() => (navigation.push ?? navigation.navigate)('InfiniteCanvas', params));
        },
      },
    ],
    [
      {
        key: 'notInterested',
        label: t('common.notInterested'),
        icon: <EyeOffIcon size={24} color={menuIconColor} />,
        // m2110 useDislikeElement：提交反馈后提示 toast.feedbackReceived。
        // A-9（2026-11-18 用户同意改这里）：原先不调接口直接提示成功；改为调 repositories.element.dislike，成功才提示，失败提示重试
        // 游客先登录（2026-12-13 游客浏览），登录后接着提交
        onPress: () => {
          requireSignIn(() => {
            repositories.element
              .dislike(elementId)
              .then(() => useToastStore.getState().showSuccess({ text: t('toast.feedbackReceived') }))
              .catch(() => useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') }));
          });
        },
      },
      // m2109：removeAction 存在且不是 all-elements 时，和 Not interested 同组，普通 TrashIcon
      ...(removeAction != null && source?.kind !== 'all-elements'
        ? [
            {
              key: 'remove',
              label: removeAction.label,
              icon: <TrashIcon size={24} color={menuIconColor} />,
              confirm: removeConfirm,
              onPress: () => void runRemove(),
            },
          ]
        : []),
    ],
    // m2109：all-elements 来源时单独一组、variant destructive（alert 色 TrashIcon）
    ...(removeAction != null && source?.kind === 'all-elements'
      ? [
          [
            {
              key: 'delete',
              label: removeAction.label,
              icon: <TrashIcon size={24} color={theme.colors.danger} />,
              destructive: true,
              confirm: removeConfirm,
              onPress: () => void runRemove(),
            },
          ],
        ]
      : []),
    [
      {
        key: 'report',
        label: t('profile.report'),
        icon: <FlagIcon size={24} color={menuIconColor} />,
        // m2166 ReportSheet 的几步，在菜单里换页；游客先登录（2026-12-13 游客浏览）
        onPress: () => undefined,
        page: reportPage({ kind: 'element', id: elementId }, () => {
          setMenuOpen(false);
          navigation.navigate('ContentFiltering');
        }),
      },
    ],
  ];

  const menuItems = menuGroups.flat();
  const barItem = (key: string) => menuItems.find((a) => a.key === key)?.onPress ?? null;
  const interactionBar = {
    saved,
    onShare: shareElement,
    // 同底栏「收藏」：打开 MOVE 面板选存到主页或合集（已保存时也一样打开）
    onSave: openMoveSheet,
    onDownload: barItem('download'),
    onCanvas: barItem('canvas'),
    more: menuGroups.map((g) => g.filter((a) => !INTERACTION_BAR_KEYS.has(a.key))).filter((g) => g.length > 0),
  };

  return { menuOpen, setMenuOpen, shareElement, openProfile, interactionBar, saveElementMedia, press: barItem };
}
