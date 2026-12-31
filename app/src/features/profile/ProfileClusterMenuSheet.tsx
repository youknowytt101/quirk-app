/**
 * 主页长按合集卡的菜单（m3028 ClusterMenuSheet / ClusterMenuSheetContent；入口 m3227 ProfileClusterCard.handleLongPress：
 * setSelectedCluster 后 safePresentSheet(CLUSTER_MENU, …, 'ProfileClusterCard')）。
 * 注意：features/cluster/ClusterMenuSheet.tsx 是合集页「更多」菜单（m3084 MoreMenu），和这里不是同一个。
 *
 * 版式（m3028 styles）：container 左右 20、底 20，平铺（不分组卡片），每项之间 SheetMenuSeparator（surfaceBorder）：
 * - header：横排、gap md、paddingBottom md；左边 48×48 封面（borderRadius.md、elevated 底、cover）；
 *   标题 largePlus primary，副标题 regular tertiary = cluster.elementCount（私密时再接「 · 」+ common.private）
 * - Pin / Unpin collection（PinIcon；m3035 useToggleClusterPinnedOnProfile，进行中 disabled）
 * - Collection details（cluster.clusterDetails，GearIcon）→ navigate(MAIN, { screen: EDIT_CLUSTER, params: { clusterId } })
 * - Invite collaborators：本版不做（协作者 2026-11-18 已删，2026-11-24 用户再次确认不用对齐）
 * - Delete collection（destructive）→ m3029 ClusterDeleteDialog → m3030 useDeleteCluster
 * 所有项 dismissOnPress false：先 safeDismissSheet(CLUSTER_MENU) 再执行。
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUnistyles } from 'react-native-unistyles';

import { SheetMenuModal, type SheetMenuItem } from '../../components/SheetMenu';
import { GearIcon, PinIcon, TrashIcon } from '../../components/icons/SvgIcons';
import { repositories, type ProfileCollection } from '@quirk/data';
import { useClusterStore } from '@quirk/data/state/clusterStore';
import { useToastStore } from '../../state/toastStore';

export function ProfileClusterMenuSheet({
  collection,
  onClose,
  onOpenDetails,
  onChanged,
}: {
  /** 长按的合集；null = 面板关着 */
  collection: ProfileCollection | null;
  onClose: () => void;
  /** 合集详情（编辑合集页） */
  onOpenDetails: (clusterId: string) => void;
  /** 置顶状态变了，主页合集列表后台重拉 */
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();

  // 面板收起动画期间 collection 已经是 null，内容沿用上一次的
  const [shown, setShown] = useState(collection);
  if (collection != null && collection !== shown) setShown(collection);

  // m3035 useToggleClusterPinnedOnProfile：成功 toast clusterPinned / clusterUnpinned，失败 updateClusterPinFailed
  const [pinPending, setPinPending] = useState(false);
  const pinnedOverride = useClusterStore((s) => (shown ? s.pinnedClusterOverrides[shown.id] : undefined));
  const isPinned = pinnedOverride ?? shown?.isPinned ?? false;
  const togglePinned = async (target: ProfileCollection, next: boolean) => {
    setPinPending(true);
    try {
      await repositories.cluster.setPinned(target.id, next);
      useClusterStore.getState().setPinnedClusterOverride(target.id, next);
      useToastStore.getState().showSuccess({ text: t(next ? 'toast.clusterPinned' : 'toast.clusterUnpinned') });
      onChanged();
    } catch {
      useToastStore.getState().showError({ text: t('toast.updateClusterPinFailed') });
    } finally {
      setPinPending(false);
    }
  };

  // 删除（m3029 + m3030 useDeleteCluster：成功 addDeletedClusterId → toast clusterDeleted）
  const deleteCluster = async (target: ProfileCollection) => {
    try {
      await repositories.cluster.deleteCluster(target.id);
    } catch {
      useToastStore.getState().showError({ text: t('toast.deleteClusterFailed') });
      return;
    }
    useClusterStore.getState().addDeletedClusterId(target.id);
    useToastStore.getState().showSuccess({ text: t('toast.clusterDeleted') });
  };
  const groups: SheetMenuItem[][] = shown
    ? [
        [
          {
            key: 'pin',
            label: isPinned ? t('cluster.unpinCluster') : t('cluster.pinCluster'),
            icon: <PinIcon size={24} color={theme.colors.textPrimary} />,
            onPress: () => {
              if (!pinPending) void togglePinned(shown, !isPinned);
            },
          },
          {
            key: 'details',
            label: t('cluster.clusterDetails'),
            icon: <GearIcon size={24} color={theme.colors.textPrimary} />,
            onPress: () => onOpenDetails(shown.id),
          },
        ],
        [
          {
            key: 'delete',
            label: t('cluster.deleteCluster'),
            icon: <TrashIcon size={24} color={theme.colors.danger} />,
            destructive: true,
            confirm: { title: shown.name, description: t('cluster.deleteClusterDescription', { count: shown.elementCount }), actionLabel: t('cluster.delete') },
            onPress: () => void deleteCluster(shown),
          },
        ],
      ]
    : [];

  return <SheetMenuModal visible={collection != null} onClose={onClose} title={shown?.name} groups={groups} awaitDismiss />;
}
