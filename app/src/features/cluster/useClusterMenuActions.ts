/**
 * 合集页「更多」菜单（m3028 ClusterMenuSheet）里的动作：分享、复制链接、置顶、删除（m3029 / m3030）、移出父合集（m3085）。
 * 2026-12-06 从 UserClusterScreen 原样拆出来，逻辑没改；菜单开关状态仍在页面上。
 */
import { useState, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';

import { PROFILE_URL_BASE } from '@quirk/core/links';
import { repositories } from '@quirk/data';
import type { useCluster } from '@quirk/data/queries/useCluster';
import { useClusterStore } from '@quirk/data/state/clusterStore';
import { useToastStore } from '../../state/toastStore';
import { copyLink } from '../../utils/copyLink';

export function useClusterMenuActions({
  cluster,
  clusterId,
  setMenuOpen,
  reload,
  goBack,
  parentClusterNameParam,
}: {
  cluster: ReturnType<typeof useCluster>['cluster'];
  clusterId: string;
  setMenuOpen: Dispatch<SetStateAction<boolean>>;
  reload: () => Promise<void>;
  goBack: () => void;
  /** 路由参数里的父合集名（页头面包屑） */
  parentClusterNameParam: string | undefined;
}) {
  const { t } = useTranslation();
  // 参考版站点/<用户名>/<合集 id>；改名 Quirk 后指向 uniiapp.com（config/links）
  const clusterLink = `${PROFILE_URL_BASE}${cluster?.ownerUsername ?? ''}/${clusterId}`;
  // 分享 → 自家分享面板（m3122 ShareClusterScreen），面板里再选复制 / 短信 / 系统分享
  const [shareOpen, setShareOpen] = useState(false);
  const shareCluster = () => {
    setMenuOpen(false);
    setShareOpen(true);
  };
  const copyClusterLink = () => {
    setMenuOpen(false);
    copyLink(clusterLink).catch(() => {});
  };
  const togglePinned = async () => {
    if (!cluster) return;
    setMenuOpen(false);
    const next = !cluster.isPinned;
    try {
      await repositories.cluster.setPinned(clusterId, next);
      // m3084 pinnedClusterOverrides：ClusterDetails 不带置顶状态，切换成功后记一笔
      useClusterStore.getState().setPinnedClusterOverride(clusterId, next);
      // m3035：成功提示 clusterPinned / clusterUnpinned，失败 updateClusterPinFailed
      useToastStore.getState().showSuccess({ text: t(next ? 'toast.clusterPinned' : 'toast.clusterUnpinned') });
    } catch {
      useToastStore.getState().showError({ text: t('toast.updateClusterPinFailed') });
    }
    await reload();
  };
  // 删除合集（6k）：m3028 先关菜单面板再开 m3029 ClusterDeleteDialog（自家 Dialog，不是系统 Alert）
  const deleteCluster = async () => {
    setMenuOpen(false);
    try {
      await repositories.cluster.deleteCluster(clusterId);
    } catch {
      useToastStore.getState().showError({ text: t('toast.deleteClusterFailed') });
      return;
    }
    // m3030 useDeleteCluster 成功分支：先 addDeletedClusterId（m3101 主页合集列表据此滤掉），再 toast
    useClusterStore.getState().addDeletedClusterId(clusterId);
    useToastStore.getState().showSuccess({ text: t('toast.clusterDeleted') });
    goBack();
  };

  // 移出父合集（m3085 useDetachClusterFromParent）：不弹确认；成功把缓存里的 parentCluster 置空（页头面包屑消失），
  // 不弹 toast；失败 toast errors.pleaseTryAgain
  const [detachedFromParent, setDetachedFromParent] = useState(false);
  const removeFromParent = async () => {
    setMenuOpen(false);
    try {
      await repositories.cluster.detachFromParent(clusterId);
    } catch {
      useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
      return;
    }
    setDetachedFromParent(true);
    await reload();
  };
  const parentClusterName = detachedFromParent ? undefined : parentClusterNameParam;

  return {
    clusterLink,
    shareOpen,
    setShareOpen,
    shareCluster,
    copyClusterLink,
    togglePinned,
    deleteCluster,
    removeFromParent,
    parentClusterName,
  };
}
