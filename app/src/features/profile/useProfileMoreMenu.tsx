/**
 * 主页顶栏右边和资料区按钮的交互：分享面板、更多菜单（m3320 UserProfileMenusContent）、拉黑 / 举报二次确认、
 * 解除拉黑（m3335）、关注。2026-12-06 从 ProfileScreen 原样拆出来，逻辑没改。
 */
import { useIsSignedIn } from '@quirk/data/state/session';
import { ensureSignedIn, requireSignIn } from '../../navigation/requireSignIn';
import { StackActions, type NavigationProp } from '@react-navigation/native';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { useUnistyles } from 'react-native-unistyles';

import { FlagIcon } from '../../components/icons';
import { UnmuteIcon } from '../../components/icons/AppIcons';
import { BlockedUserIcon, GridIcon, LinkIcon, ShareIcon } from '../../components/icons/SvgIcons';
import type { SheetMenuItem } from '../../components/SheetMenu';
import { PROFILE_URL_BASE } from '@quirk/core/links';
import { repositories } from '@quirk/data';
import type { useProfile } from '@quirk/data/queries/useProfile';
import { useMuteState } from '@quirk/data/state/relationships';
import type { ProfileStackParamList } from '../../navigation/types';
import { useToastStore } from '../../state/toastStore';
import { copyLink } from '../../utils/copyLink';
import { muteAuthor } from '../shared/muteAuthor';

export function useProfileMoreMenu({
  profile,
  isMyProfile,
  navigation,
  followPending,
  setFollowPending,
  blockPending,
  setBlockPending,
}: {
  profile: ReturnType<typeof useProfile>['profile'];
  isMyProfile: boolean;
  navigation: NavigationProp<ProfileStackParamList>;
  followPending: boolean;
  setFollowPending: Dispatch<SetStateAction<boolean>>;
  blockPending: boolean;
  setBlockPending: Dispatch<SetStateAction<boolean>>;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const mute = useMuteState(profile?.id, profile?.mute);
  // 本版（2026-11-28 用户要求）：分享主页改成和合集 / 画布一样的四种卡片样式面板（参考版 m3327 只调系统分享）
  const [shareSheetVisible, setShareSheetVisible] = useState(false);
  /** 转发主页：2026-12-02 用户要求从顶栏左上角挪到资料区的按钮行（那一格原来是「编辑资料」），左上角换成三道杠 */
  const onSharePress = () => {
    if (profile) setShareSheetVisible(true);
  };
  const [moreMenuVisible, setMoreMenuVisible] = useState(false);
  const onRightPress = () => {
    if (isMyProfile) navigation.navigate('Settings' as never);
    else setMoreMenuVisible(true);
  };
  const profileLink = profile ? `${PROFILE_URL_BASE}${profile.username}` : '';
  const closeMoreMenu = () => setMoreMenuVisible(false);
  const isSignedIn = useIsSignedIn();
  /** 确认页。游客先去登录，登录后不自动接着做，由用户再点（同时间线菜单） */
  const confirmOf = (action: 'block' | 'report') =>
    isSignedIn && profile != null
      ? {
          person: { id: profile.id, avatar: profile.avatar },
          title: `${t(`profile.${action}`)} @${profile.username}`,
          description: t(`profile.${action}Description`),
          actionLabel: t(`profile.${action}`),
        }
      : undefined;
  const act = (action: 'block' | 'report') => () => {
    closeMoreMenu();
    if (isSignedIn) void onConfirmMenuAction(action);
    else requireSignIn();
  };
  // m3320 UserProfileMenusContent：复制链接 / 画布 / 分享；拉黑、举报（红色，二次确认）
  const moreMenuGroups: SheetMenuItem[][] = [
    [
      {
        key: 'copy',
        label: t('common.copyLink'),
        icon: <LinkIcon size={24} color={theme.colors.textPrimary} />,
        onPress: () => {
          closeMoreMenu();
          copyLink(profileLink).catch(() => {});
        },
      },
      {
        key: 'canvas',
        label: t('canvas.viewCanvas'),
        icon: <GridIcon size={24} color={theme.colors.textPrimary} />,
        // m3319 ProfileSearchHeader 没给 UserProfileMenus 传 onViewCanvas，参考版普通主页菜单其实不显示这一项；
        // 本版保留，接参考版的 user 来源（m2763 loadUserCanvasDataset：这个人的公开元素），不再落到 For You
        onPress: () => {
          closeMoreMenu();
          if (profile == null) return;
          navigation.dispatch(StackActions.push('InfiniteCanvas', { source: 'user', userId: profile.id, requestAt: Date.now() }));
        },
      },
      {
        key: 'share',
        label: t('profile.shareVia'),
        icon: <ShareIcon size={24} color={theme.colors.textPrimary} />,
        onPress: () => {
          closeMoreMenu();
          setShareSheetVisible(true);
        },
      },
    ],
    [
      // 隐藏 / 屏蔽过的（2026-12-23，时间线「…」弹窗里设）：信息流里看不到他了，从这里取消
      ...(profile == null || mute === 'NONE'
        ? []
        : [
            {
              key: 'unmute',
              label: t(mute === 'MUTED' ? 'postMenu.unmute' : 'postMenu.unhide'),
              icon: <UnmuteIcon size={24} color={theme.colors.textPrimary} />,
              onPress: () => {
                closeMoreMenu();
                void muteAuthor(profile.id, 'NONE');
              },
            },
          ]),
      // m3320 showBlockAction = !isBlockedByCurrentUser：已拉黑时只去掉 Block，Report 保留
      ...(profile?.isBlocked
        ? []
        : [
            {
              key: 'block',
              label: t('profile.block'),
              destructive: true,
              icon: <BlockedUserIcon size={24} color={theme.colors.danger} />,
              confirm: confirmOf('block'),
              onPress: act('block'),
            },
          ]),
      {
        key: 'report',
        label: t('profile.report'),
        icon: <FlagIcon size={24} color={theme.colors.textPrimary} />,
        confirm: confirmOf('report'),
        onPress: act('report'),
      },
    ],
  ];
  const onConfirmMenuAction = async (action: 'block' | 'report') => {
    if (!profile) return;
    if (action === 'block') {
      // m3335 t2：拉黑成功 toast 后留在对方主页，主页变拉黑态（Unblock 按钮、无标签栏和网格）
      setBlockPending(true);
      try {
        await repositories.profile.setBlocked(profile.id, true);
        useToastStore.getState().showSuccess({ text: t('toast.profileBlocked') });
      } catch {
        useToastStore.getState().showError({ text: t('toast.blockProfileFailed') });
      }
      setBlockPending(false);
    } else {
      // A-9（2026-11-18 用户同意改这里）：原先不管成败都提示「已举报」；失败改为提示错误
      try {
        await repositories.profile.reportUser(profile.id);
        useToastStore.getState().showSuccess({ text: t('toast.userReported') });
      } catch {
        useToastStore.getState().showError({ text: t('toast.reportUserFailed') });
      }
    }
  };
  // m3335 t3 unblockUser：不二次确认，直接解除；成功 / 失败各一条 toast
  const onUnblockPress = async () => {
    if (!profile || blockPending) return;
    setBlockPending(true);
    try {
      await repositories.profile.setBlocked(profile.id, false);
      useToastStore.getState().showSuccess({ text: t('toast.profileUnblocked') });
    } catch {
      useToastStore.getState().showError({ text: t('toast.unblockProfileFailed') });
    }
    setBlockPending(false);
  };
  const onFollowPress = async () => {
    if (profile?.isBlocked) {
      onUnblockPress();
      return;
    }
    if (!profile || followPending) return;
    // 关注要登录（2026-12-13 游客浏览）；登录后不自动重做：关注状态按账号视角重新取（自己、已关注、拉黑关系都可能变了），由用户再点
    if (!ensureSignedIn()) return;
    setFollowPending(true);
    const next = !profile.isFollowed;
    // 关注态与关注者数由缓存乐观更新（m1733 updateUserProfileFollowState），失败时乐观层撤销
    await repositories.profile.setFollowing(profile.id, next).catch(() => {});
    setFollowPending(false);
  };

  return {
    shareSheetVisible,
    setShareSheetVisible,
    onSharePress,
    moreMenuVisible,
    closeMoreMenu,
    moreMenuGroups,
    onFollowPress,
    onRightPress,
    profileLink,
  };
}
