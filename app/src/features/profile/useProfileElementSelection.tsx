/**
 * 主页元素多选（m3314 选择控制器 + m2194 ProfileElementsActionTabBarContent + m3294 推栏）：选中、拖动排序、删除 / 从主页移除 / 移到合集，
 * 以及长按合集卡的菜单状态。2026-12-06 从 ProfileScreen 原样拆出来，逻辑没改。
 */
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { useUnistyles } from 'react-native-unistyles';

import { appAlert } from '../../components/AppAlert';
import { CheckIcon, MoveIcon, TrashIcon } from '../../components/icons/SvgIcons';
import { repositories, type FeedElement, type ProfileCollection } from '@quirk/data';
import type { ReorderMove } from '@quirk/data/repositories/ClusterRepository';
import { useTabBarStore } from '../../state/tabBarStore';
import { useToastStore } from '../../state/toastStore';
import { TAB_BAR_PROFILE_ELEMENTS_WIDTH } from '../../theme/barConstants';
import { WORKS_PAGE, isElementPage } from './useProfilePagerScroll';

export function useProfileElementSelection({
  isMyProfile,
  setWorks,
  setSaved,
  scrollY0,
  scrollY1,
  load,
  profileFocused,
  index,
  routeKey,
}: {
  isMyProfile: boolean;
  setWorks: Dispatch<SetStateAction<FeedElement[]>>;
  setSaved: Dispatch<SetStateAction<FeedElement[]>>;
  scrollY0: SharedValue<number>;
  scrollY1: SharedValue<number>;
  /** 排序失败后重拉 */
  load: () => Promise<void>;
  profileFocused: boolean;
  index: number;
  routeKey: string;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  // ---- 主页元素多选（profile-elements：m3314 选择控制器 + m2194 ProfileElementsActionTabBarContent + m3294 推栏）----
  // 只有自己的主页（isSelectionModeEnabled = isMyProfile）。长按元素进入并只选中它；多选中点按切换；
  // 在作品 / 收藏页且多选开着时动态栏换成 Move / Remove / Done（宽 TAB_BAR_PROFILE_ELEMENTS_WIDTH）；
  // Android 返回键 / Done / 离开本页清掉多选。多选态可长按拖动排序（m3305 → m3258，复用 OrganizeGrid）
  const [selectionActive, setSelectionActive] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectionMoveOpen, setSelectionMoveOpen] = useState(false);
  // 长按合集卡的菜单（m3227 handleLongPress → m3028 ClusterMenuSheet）
  const [menuCollection, setMenuCollection] = useState<ProfileCollection | null>(null);
  const clearSelection = useCallback(() => {
    setSelectionActive(false);
    setSelectedIds(new Set());
  }, []);
  const reorderChainRef = useRef<Promise<void>>(Promise.resolve());
  const selectionFor = (setList: (update: (current: FeedElement[]) => FeedElement[]) => void, scrollY: typeof scrollY0) =>
    isMyProfile
      ? {
          active: selectionActive,
          selectedIds,
          onStart: (el: FeedElement) => {
            setSelectedIds(new Set([el.id]));
            setSelectionActive(true);
          },
          onToggle: (id: string) =>
            setSelectedIds((current) => {
              const next = new Set(current);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            }),
          // m3258 onReorder → 主页公开元素合集 reorder；先本地换顺序，失败（m3305 onReorderError）toast errors.pleaseTryAgain 并重拉。
          // 每次拖动只提交被拖的那个，排队串行发（m3258 createReorderCommit / runPersistence）
          onReorder: (orderedIds: string[], move: ReorderMove) => {
            setList((current) => {
              const byId = new Map(current.map((e) => [e.id, e] as const));
              return orderedIds.map((id) => byId.get(id)).filter((e): e is FeedElement => e != null);
            });
            reorderChainRef.current = reorderChainRef.current
              .then(() => repositories.profile.reorderElements(orderedIds, move))
              .catch(() => {
                useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
                void load();
              });
          },
          scrollY,
        }
      : undefined;
  const worksSelection = selectionFor(setWorks, scrollY0);
  const savedSelection = selectionFor(setSaved, scrollY1);

  /**
   * 「帖子」页（自己发布的）多选删除（2026-12-03 用户要求）：真删元素，服务端那边最后一个元素没了帖子也跟着删，
   * 社区 / 搜索 / 推荐里一起消失。「收藏」页仍是下面的「从主页移除」
   */
  const deleteSelectedElements = () => {
    const ids = [...selectedIds];
    appAlert(t('cluster.deleteElementTitle'), t('cluster.deleteElementDescription'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('cluster.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await repositories.element.deleteElements(ids);
          } catch {
            useToastStore.getState().showError({ text: t('toast.deleteElementFailed') });
            return;
          }
          setSelectedIds(new Set());
          useToastStore.getState().showSuccess({ text: t('toast.elementDeleted') });
        },
      },
    ]);
  };

  // m2194 t6：Alert（common.remove / profile.removeElementsDescription）→ 断开主页 → toast，选中集清空（多选保持）
  const removeSelectedFromProfile = () => {
    const ids = [...selectedIds];
    appAlert(t('common.remove'), t('profile.removeElementsDescription', { count: ids.length }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.remove'),
        style: 'destructive',
        onPress: async () => {
          try {
            await repositories.profile.removeElementsFromProfile(ids);
          } catch {
            useToastStore.getState().showError({ text: t('toast.removeProfileElementsFailed') });
            return;
          }
          // S4 子批 17：移除经 urql，m1732 直接从缓存里的主页元素列表去掉并减元素数，不再重拉
          setSelectedIds(new Set());
          useToastStore.getState().showSuccess({ text: t('toast.elementsRemovedFromProfile') });
        },
      },
    ]);
  };

  // m2194 t4：setMoveSheetActionMode('move') 开 MOVE 面板——连到目标合集并断开主页；toast.movedToCluster。
  // 移完后多选是否保持待确认（KQ-33），这里同合集整理态：清空选中、保持多选
  const moveSelectedToCluster = async (collection: ProfileCollection) => {
    setSelectionMoveOpen(false);
    const ids = [...selectedIds];
    try {
      await repositories.cluster.connectElements(collection.id, ids);
      await repositories.profile.removeElementsFromProfile(ids);
    } catch {
      useToastStore.getState().showError({ text: t('toast.couldNotSave') });
      return;
    }
    // 连目标合集（m1729 改合集元素数 / 封面）+ 断开主页（m1732 去掉主页元素），不再重拉
    setSelectedIds(new Set());
    useToastStore.getState().showSuccess({ text: t('toast.movedToCluster') });
  };

  const setClusterActions = useTabBarStore((st) => st.setClusterActions);
  const releaseBar = useTabBarStore((st) => st.releaseBar);
  const selectionBarOwner = `${routeKey}:profile-elements`;
  useEffect(() => {
    if (!profileFocused || !selectionActive || !isElementPage(index)) {
      releaseBar(selectionBarOwner);
      return;
    }
    const iconColor = theme.colors.textPrimary;
    const nothingSelected = selectedIds.size === 0;
    setClusterActions(
      [
        {
          key: 'move',
          label: t('common.move'),
          icon: <MoveIcon size={24} color={iconColor} />,
          disabled: nothingSelected,
          onPress: () => setSelectionMoveOpen(true),
        },
        {
          key: 'remove',
          // 帖子页（自己发布的）= 删除，收藏页 = 从主页移除（2026-12-03 用户要求）
          label: index === WORKS_PAGE ? t('cluster.delete') : t('common.remove'),
          icon: <TrashIcon size={24} color={iconColor} />,
          disabled: nothingSelected,
          onPress: index === WORKS_PAGE ? deleteSelectedElements : removeSelectedFromProfile,
        },
        {
          key: 'done',
          label: t('common.done'),
          icon: <CheckIcon size={24} color={iconColor} />,
          onPress: clearSelection,
        },
      ],
      { width: TAB_BAR_PROFILE_ELEMENTS_WIDTH, variant: 'organize' },
      selectionBarOwner,
    );
    // removeSelectedFromProfile / deleteSelectedElements 每次渲染新建，依赖 selectedIds 已覆盖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileFocused, selectionActive, index, selectedIds, theme, t]);
  useEffect(() => () => releaseBar(selectionBarOwner), [releaseBar, selectionBarOwner]);

  // 离开本页清掉多选（m3294 失焦 clearProfileElementSelection）
  useEffect(() => {
    if (!profileFocused) clearSelection();
  }, [profileFocused, clearSelection]);

  // m3294：多选开着时 Android 返回键先清多选
  useFocusEffect(
    useCallback(() => {
      if (!selectionActive) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        clearSelection();
        return true;
      });
      return () => sub.remove();
    }, [selectionActive, clearSelection]),
  );

  return {
    selectionMoveOpen,
    setSelectionMoveOpen,
    menuCollection,
    setMenuCollection,
    clearSelection,
    worksSelection,
    savedSelection,
    moveSelectedToCluster,
  };
}
