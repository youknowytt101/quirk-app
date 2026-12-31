/**
 * 合集页整理态（设计参考 29：元素右上角出拖动把手，动态栏换成 Move / Remove / Done）+ 长按格子（m3264 t11，6j-2）。
 * 2026-12-06 从 UserClusterScreen 原样拆出来，逻辑没改；动态栏怎么摆仍在页面上（和普通态、相似页一起）。
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSharedValue } from 'react-native-reanimated';

import { appAlert } from '../../components/AppAlert';
import { repositories } from '@quirk/data';
import type { FeedElement } from '@quirk/data/models/feed';
import type { InteractionContext } from '@quirk/data/models/interactions';
import type { ProfileCollection } from '@quirk/data/models/profile';
import type { useCluster } from '@quirk/data/queries/useCluster';
import { useTabBarStore } from '../../state/tabBarStore';
import { useToastStore } from '../../state/toastStore';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';

export function useClusterOrganize({
  cluster,
  clusterId,
  clusterInteraction,
  reload,
}: {
  cluster: ReturnType<typeof useCluster>['cluster'];
  clusterId: string;
  clusterInteraction: InteractionContext;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  // ---- 整理态（设计参考 29：合集页上元素右上角出现拖动把手，动态栏换成 Move / Remove / Done）----
  const [organizing, setOrganizing] = useState(false);
  // 普通网格的滚动量 / 列表：整理态从这个位置开始，退出时普通网格滚到整理态停的位置
  const gridScrollY = useSharedValue(0);
  const gridListRef = useRef<{ scrollToOffset: (p: { offset: number; animated?: boolean }) => void } | null>(null);
  const wasOrganizingRef = useRef(false);
  useEffect(() => {
    if (wasOrganizingRef.current && !organizing) gridListRef.current?.scrollToOffset({ offset: gridScrollY.get(), animated: false });
    wasOrganizingRef.current = organizing;
  }, [organizing, gridScrollY]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [otherCollections, setOtherCollections] = useState<ProfileCollection[]>([]);

  // ---- 长按格子（m3264 t11，6j-2）：能整理的合集（canOrganizeElements）→ m2193 startElementSelection
  // （选中集设成只有这个元素），本版对应为进整理态并预选它（是否与参考版选择态完全一致待确认，KQ-32）；
  // 别人的合集 → m2643 useElementMoveLongPress 存入面板。合集内搜索（m3281 onItemLongPress）一律存入面板 ----
  const moveLongPress = useElementMoveLongPress({ attribution: clusterInteraction });
  const onGridLongPress = (el: FeedElement) => {
    if (cluster?.canEdit) {
      setSelectedIds(new Set([el.id]));
      setOrganizing(true);
      return;
    }
    // 折叠成一格的组（mediaCount > 1）整组收
    moveLongPress.onLongPressElement(el.id, el.mediaCount > 1 ? { includeGroup: true } : undefined);
  };

  useEffect(() => {
    if (!organizing) return;
    repositories.profile
      .getCollections(null)
      .then((cols) => setOtherCollections(cols.filter((c) => c.id !== clusterId)))
      .catch(() => {});
  }, [organizing, clusterId]);

  const toggleSelected = (id: string) =>
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const finishOrganizing = () => {
    setOrganizing(false);
    setSelectedIds(new Set());
  };

  const removeSelected = () => {
    const ids = [...selectedIds];
    appAlert(t('cluster.remove'), t('cluster.removeElementsDescription', { count: ids.length }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.remove'),
        style: 'destructive',
        onPress: async () => {
          try {
            await repositories.cluster.removeElements(clusterId, ids);
            setSelectedIds(new Set());
            await reload();
            // m2190 整理态 Remove：结果走栏内消息（m1746 showSuccess / showError → m2189），不是顶部 AppToast（6h-2）
            useTabBarStore.getState().showBarMessage({ type: 'success', text: t('toast.elementsRemoved') });
          } catch {
            useTabBarStore.getState().showBarMessage({ type: 'error', text: t('toast.removeElementsFailed') });
          }
        },
      },
    ]);
  };

  const moveSelected = async (target: ProfileCollection) => {
    setMoveSheetOpen(false);
    try {
      await repositories.cluster.moveElements(clusterId, target.id, [...selectedIds]);
    } catch {
      useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
      return;
    }
    setSelectedIds(new Set());
    await reload().catch(() => undefined);
    useToastStore.getState().showSuccess({ text: t('toast.movedToCluster') });
  };

  return {
    organizing,
    setOrganizing,
    gridScrollY,
    gridListRef,
    selectedIds,
    setSelectedIds,
    moveSheetOpen,
    setMoveSheetOpen,
    otherCollections,
    moveLongPress,
    onGridLongPress,
    toggleSelected,
    finishOrganizing,
    removeSelected,
    moveSelected,
  };
}
