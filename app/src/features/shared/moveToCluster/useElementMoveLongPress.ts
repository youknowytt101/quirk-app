/**
 * 网格 / 画布长按存入合集（m2643 useElementMoveLongPress）。
 *
 * m2643：completeCoachmark('holdToSave') → setSelectedElementIds(new Set([id])) → safePresentSheet(SHEET_NAMES.MOVE)。
 * 参考版 MOVE 面板（m3094 useMoveElements）还有「存到主页」行、行内即时连接 / 取消、搜索、新建、子合集；
 * 本版和 For You（ForYouFeed.tsx handleItemLongPress）一样复用整理态的 MoveToClusterSheet，
 * 只列自己的合集，选中即存入并关面板（缺口见 KNOWN_ISSUES KI-32，归 6j）。
 *
 * 6f 抽出来给无限画布用（m2717 t11 也是调 m2643）；6j-1a 起 For You 也改用它，并加 Profile 行（存到主页，toast.savedToProfile）。
 *
 * 推荐归因（2026-11-25，docs/integration/RECOMMENDATION_V2_PLAN.md 第一批）：attribution 是调用页面的来源 / 上下文，
 * 长按 / 打开面板时可另给这一个元素的批次（For You slateId）等覆盖；存入时随 EditElementsConnectionsToClusters 上报。
 *
 * 收藏要登录（2026-12-13 游客浏览）：游客长按 / 点保存先弹登录，登录后接着打开面板（navigation/requireSignIn.ts）。
 *
 * 「不感兴趣」（本版 2026-12-15 用户要求）：notInterested 为真的页面（推荐类：首页、频道、关注、搜索、相似、画布、看图页）面板底部多一行，
 * 点了关面板、调 repositories.element.dislike，成功提示 toast.feedbackReceived、失败 errors.pleaseTryAgain（同看图页菜单 m2110）。
 * 传函数时交给它处理（首页时间线布局：帖子收成一行、可以撤销，shared/timeline/dismissedPosts，2026-12-21）。
 * 自己的主页 / 合集 / 全部元素 / 浏览历史不给。
 *
 * 2026-11-21 ~ 11-24 这里曾有 Pro 收藏门槛（打开面板前 ensureCanSave、失败时 handleProRequired），用户要求整套去掉，收费系统待重做。
 */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { repositories } from '@quirk/data';
import type { InteractionContext } from '@quirk/data/models/interactions';
import type { ProfileCollection } from '@quirk/data/models/profile';
import { completeCoachmark } from '../../../state/coachmarks';
import { useToastStore } from '../../../state/toastStore';
import { requireSignIn } from '../../../navigation/requireSignIn';

export function useElementMoveLongPress({
  onSaved,
  attribution,
  notInterested = false,
}: { onSaved?: (elementId: string) => void; attribution?: InteractionContext; notInterested?: boolean | ((elementId: string) => void) } = {}) {
  const { t } = useTranslation();
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [collections, setCollections] = useState<ProfileCollection[]>([]);
  const selectedElementId = useRef<string | null>(null);
  const selectedAttribution = useRef<InteractionContext | undefined>(undefined);

  /**
   * 打开 MOVE 面板，不完成长按引导。元素页底栏「保存」用它：m2108 ElementActionTabBarContent t7
   * = setPendingElementSaveContext → setSelectedElementIds(new Set([id])) → safePresentSheet(SHEET_NAMES.MOVE, …, 'ElementActionTabBar.save')，
   * 点保存不直接存，先选存到主页还是哪个合集。
   */
  const openMoveSheet = (elementId: string, override?: Partial<InteractionContext>) => {
    requireSignIn(() => {
      selectedElementId.current = elementId;
      selectedAttribution.current = attribution || override ? ({ ...attribution, ...override } as InteractionContext) : undefined;
      setMoveSheetOpen(true);
      repositories.profile
        .getCollections(null)
        .then(setCollections)
        .catch(() => {});
    });
  };

  const onLongPressElement = (elementId: string, override?: Partial<InteractionContext>) => {
    completeCoachmark('holdToSave');
    openMoveSheet(elementId, override);
  };

  const saveToCollection = async (collection: ProfileCollection) => {
    setMoveSheetOpen(false);
    const elementId = selectedElementId.current;
    if (elementId == null) return;
    selectedElementId.current = null;
    try {
      await repositories.cluster.connectElements(collection.id, [elementId], selectedAttribution.current);
    } catch {
      // 照 m3094 失败文案 toast.couldNotSave
      useToastStore.getState().showError({ text: t('toast.couldNotSave') });
      return;
    }
    onSaved?.(elementId);
    // m3094 dismissAndAnnounceSave：toast.savedToCluster（{{name}}）；参考版另带 common.view 跳转按钮，本版 toast 不支持
    useToastStore.getState().showSuccess({ text: t('toast.savedToCluster', { name: collection.name }) });
  };

  // m3094 handleProfileConnect → submitDraftToProfile；成功 toast.savedToProfile，失败 toast.couldNotSave
  const saveToProfile = async () => {
    setMoveSheetOpen(false);
    const elementId = selectedElementId.current;
    if (elementId == null) return;
    selectedElementId.current = null;
    try {
      await repositories.profile.saveElementsToProfile([elementId], selectedAttribution.current);
    } catch {
      useToastStore.getState().showError({ text: t('toast.couldNotSave') });
      return;
    }
    onSaved?.(elementId);
    useToastStore.getState().showSuccess({ text: t('toast.savedToProfile') });
  };

  // 同看图页菜单的「不感兴趣」（m2110 useDislikeElement，A-9 调接口、成功才提示）
  const dislike = () => {
    setMoveSheetOpen(false);
    const elementId = selectedElementId.current;
    if (elementId == null) return;
    selectedElementId.current = null;
    if (typeof notInterested === 'function') {
      notInterested(elementId);
      return;
    }
    repositories.element
      .dislike(elementId)
      .then(() => useToastStore.getState().showSuccess({ text: t('toast.feedbackReceived') }))
      .catch(() => useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') }));
  };

  return {
    openMoveSheet,
    onLongPressElement,
    sheetProps: {
      visible: moveSheetOpen,
      collections,
      onSelect: saveToCollection,
      onSelectProfile: saveToProfile,
      onNotInterested: notInterested ? dislike : undefined,
      onClose: () => setMoveSheetOpen(false),
    },
  };
}
