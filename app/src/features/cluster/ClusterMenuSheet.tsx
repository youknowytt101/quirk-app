/**
 * 合集页「更多」菜单（m3028 ClusterMenuSheet / ClusterMenuSheetContent）。
 * 对照设计参考：分组卡片菜单（通用 SheetMenu），三组：
 * - Copy link（LinkIcon）、Share collection（ShareIcon）、View canvas（GridIcon）
 * - Organize（OrganizeIcon）、Pin / Unpin collection（PinIcon）、Edit collection（PencilIcon）
 * - Delete collection（TrashIcon，alert 色）
 * 别人的合集只有第一组（参考版按 canEdit 过滤）。删除走系统确认框（参考版是 ClusterDeleteDialog，文案相同）。
 *
 * 按身份分组（m3084 MoreMenuGroups，menuAccess 来自 getClusterAccessRole）：
 * - owner：通用组 + ownerActions + deleteActions。子合集（cluster.parentCluster 非空）的 ownerActions 末尾多一项
 *   「Remove from {{parentName}}」（key remove-from-parent，GridIcon，→ m3085 DetachClusterFromParent）
 * - 其他人：通用组 + nonCollaboratorActions（举报合集，本版未做）
 * 本版去掉协作者（2026-11-18 用户要求）：参考版 ownerActions 里的 Invite collaborators 和协作者组的 Leave collection 删除。
 */
import { useTranslation } from 'react-i18next';
import { useUnistyles } from 'react-native-unistyles';

import { SheetMenuModal, type SheetMenuItem } from '../../components/SheetMenu';
import { GridIcon, LinkIcon, OrganizeIcon, PencilIcon, PinIcon, ShareIcon, TrashIcon } from '../../components/icons/SvgIcons';
import type { ClusterDetails } from '@quirk/data/models/cluster';

export function ClusterMenuSheet({
  visible,
  cluster,
  onClose,
  onCopyLink,
  onShare,
  onViewCanvas,
  onOrganize,
  onTogglePinned,
  onEdit,
  onDelete,
  onRemoveFromParent,
}: {
  visible: boolean;
  cluster: ClusterDetails;
  onClose: () => void;
  onCopyLink: () => void;
  onShare: () => void;
  onViewCanvas: () => void;
  onOrganize: () => void;
  onTogglePinned: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRemoveFromParent: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const c = theme.colors.textPrimary;

  // m3091 getClusterAccessRole：作者 owner / 协作者 / 其他人；本版没有协作者，能编辑的就是作者
  const role: 'owner' | 'nonCollaborator' = cluster.canEdit ? 'owner' : 'nonCollaborator';

  const shareGroup: SheetMenuItem[] = [
    { key: 'copy', label: t('common.copyLink'), icon: <LinkIcon size={24} color={c} />, onPress: onCopyLink },
    { key: 'share', label: t('cluster.shareCluster'), icon: <ShareIcon size={24} color={c} />, onPress: onShare },
    { key: 'canvas', label: t('canvas.viewCanvas'), icon: <GridIcon size={24} color={c} />, onPress: onViewCanvas },
  ];
  const editGroup: SheetMenuItem[] =
    role === 'owner'
      ? [
          { key: 'organize', label: t('cluster.organize'), icon: <OrganizeIcon size={24} color={c} />, onPress: onOrganize },
          {
            key: 'pin',
            label: cluster.isPinned ? t('cluster.unpinCluster') : t('cluster.pinCluster'),
            icon: <PinIcon size={24} color={c} />,
            onPress: onTogglePinned,
          },
          { key: 'edit', label: t('cluster.editCollection'), icon: <PencilIcon size={24} color={c} />, onPress: onEdit },
          ...(cluster.parentCluster != null
            ? [
                {
                  key: 'remove-from-parent',
                  label: t('cluster.removeFromParent', { parentName: cluster.parentCluster.name }),
                  icon: <GridIcon size={24} color={c} />,
                  onPress: onRemoveFromParent,
                },
              ]
            : []),
        ]
      : [];
  const deleteGroup: SheetMenuItem[] =
    role === 'owner'
      ? [
          {
            key: 'delete',
            label: t('cluster.deleteCluster'),
            icon: <TrashIcon size={24} color={theme.colors.danger} />,
            destructive: true,
            confirm: {
              title: cluster.name,
              description: t('cluster.deleteClusterDescription', { count: cluster.elementCount }),
              actionLabel: t('cluster.delete'),
            },
            onPress: onDelete,
          },
        ]
      : [];

  // m3084 MoreMenu / m3028 ClusterMenuSheet：所有项 dismissOnPress false，先 await safeDismissSheet 再执行
  return <SheetMenuModal awaitDismiss visible={visible} onClose={onClose} groups={[shareGroup, editGroup, deleteGroup]} />;
}
