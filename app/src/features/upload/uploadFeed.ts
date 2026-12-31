/**
 * 网格上的上传状态（m3284 useUploadFeedState、m3270 useUploadFeedStatusText、m3269 useUploadPlaceholderVisibility、
 * m3308 getDisplayedProfileGridItems / isUploadPlaceholderItem、m3264 createUploadPlaceholderElement）。
 *
 * - 状态：这个目标（主页 / 某合集）里 queued / uploading / finalizing 算「上传中」，failed / paused / stopped 算「要处理」，
 *   最近完成那条建出的元素 id 记为 pendingCompletedElementId（本版：组取第一张，网格里折叠格子就是它）。
 * - 文案：上传中 `feed.uploadingCount`（+03 uploading，数字补两位）；要处理 `feed.uploadStateForElement`（状态取最近一条）。
 * - 显示：有上传中 / 要处理就显示；刚传完的还没出现在列表里时继续显示，最多等 10 秒（原 10000ms）。
 * - 放在网格第一格；刚传完的元素出现在列表里后顶替这一格（排到最前）。
 * - 本版 2026-12-03：后台发的链接帖子（upload/linkPublishQueue.ts）并进同一个占位格：进行中算上传中、失败算要处理，
 *   重试 / 删除两边一起做；取消只对媒体上传（链接请求发出去就收不回）。
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { FeedElement } from '@quirk/data';
import {
  cancelPendingMediaUploads,
  clearFailedMediaUploads,
  isActiveUploadStatus,
  isRetryableUploadStatus,
  retryFailedMediaUploads,
} from '../../upload/uploadQueue';
import { usePreparingUploads, useStoredUploads, type UploadScope, type UploadStatus } from '../../upload/uploadRecords';
import { clearFailedLinkPublishes, retryFailedLinkPublishes, useLinkPublishes } from '../../upload/linkPublishQueue';
import { createUploadPlaceholderElement, getDisplayedGridItems } from './uploadGridItems';

export { createUploadPlaceholderElement, getDisplayedGridItems, isUploadPlaceholderItem, UPLOAD_PLACEHOLDER_ID } from './uploadGridItems';

/** m3269：传完后等新元素出现在列表里最多多久 */
export const UPLOAD_PLACEHOLDER_HOLD_MS = 10_000;

export type UploadFeedState = {
  uploadingCount: number;
  actionRequiredUploadCount: number;
  latestActionRequiredUploadStatus: UploadStatus | null;
  pendingCompletedElementId: string | null;
  canCancelUploads: boolean;
  /** 本版：选图器已关、文件还没交回（upload/uploadRecords beginPreparingUploads），占位格先出来、不带数字 */
  preparing: boolean;
};

/** m3284 useUploadFeedState */
export function useUploadFeedState(scope: UploadScope): UploadFeedState {
  const records = useStoredUploads(scope);
  const preparing = usePreparingUploads(scope);
  const links = useLinkPublishes(scope);
  return useMemo(() => {
    let uploadingCount = 0;
    let actionRequiredUploadCount = 0;
    let latestActionRequired: { at: number; status: UploadStatus } | null = null;
    let latestCompleted: { at: number; elementId: string } | null = null;
    for (const r of records) {
      if (isActiveUploadStatus(r.status)) uploadingCount += 1;
      else if (isRetryableUploadStatus(r.status)) {
        actionRequiredUploadCount += 1;
        if (latestActionRequired == null || r.createdAt >= latestActionRequired.at) latestActionRequired = { at: r.createdAt, status: r.status };
      } else if (r.status === 'completed' && r.completedAt != null && r.finalizeCheckpoint && (r.groupKey == null || r.groupIndex === 0)) {
        if (latestCompleted == null || r.completedAt > latestCompleted.at)
          latestCompleted = { at: r.completedAt, elementId: r.finalizeCheckpoint.createdElementId };
      }
    }
    const mediaUploadingCount = uploadingCount;
    for (const l of links) {
      if (l.status === 'running') uploadingCount += 1;
      else if (l.status === 'failed') {
        actionRequiredUploadCount += 1;
        if (latestActionRequired == null || l.createdAt >= latestActionRequired.at) latestActionRequired = { at: l.createdAt, status: 'failed' };
      } else if (l.completedAt != null && l.elementId != null && (latestCompleted == null || l.completedAt > latestCompleted.at)) {
        latestCompleted = { at: l.completedAt, elementId: l.elementId };
      }
    }
    return {
      uploadingCount,
      actionRequiredUploadCount,
      latestActionRequiredUploadStatus: latestActionRequired?.status ?? null,
      pendingCompletedElementId: latestCompleted?.elementId ?? null,
      canCancelUploads: mediaUploadingCount > 0,
      preparing,
    };
  }, [records, preparing, links]);
}

/** m3270 useUploadFeedStatusText */
export function useUploadFeedStatusText(
  state: Pick<UploadFeedState, 'uploadingCount' | 'actionRequiredUploadCount' | 'latestActionRequiredUploadStatus'> & { preparing?: boolean },
) {
  const { t } = useTranslation();
  // 准备中还不知道几个：空字符串 = 只显示虚线框 + 转圈
  const uploadingText =
    state.uploadingCount > 0
      ? t('feed.uploadingCount', { count: state.uploadingCount, displayCount: String(state.uploadingCount).padStart(2, '0') })
      : state.preparing
        ? ''
        : null;
  let statusText: string | null = null;
  if (state.actionRequiredUploadCount > 0 && state.latestActionRequiredUploadStatus != null) {
    const key =
      state.latestActionRequiredUploadStatus === 'paused'
        ? 'feed.uploadState.paused'
        : state.latestActionRequiredUploadStatus === 'stopped'
          ? 'feed.uploadState.stopped'
          : 'feed.uploadState.failed';
    statusText = t('feed.uploadStateForElement', { state: t(key) });
  }
  return { uploadingText, statusText };
}

/** m3269 useUploadPlaceholderVisibility */
export function useUploadPlaceholderVisibility({
  elements,
  uploadingCount,
  actionRequiredUploadCount,
  pendingCompletedElementId,
  preparing = false,
}: {
  elements: readonly Pick<FeedElement, 'id'>[];
  uploadingCount: number;
  actionRequiredUploadCount: number;
  pendingCompletedElementId: string | null;
  preparing?: boolean;
}) {
  const [timedOutId, setTimedOutId] = useState<string | null>(null);
  const hasActiveUploads = preparing || uploadingCount > 0 || actionRequiredUploadCount > 0;
  const inList = pendingCompletedElementId != null && elements.some((e) => e.id === pendingCompletedElementId);
  useEffect(() => {
    if (hasActiveUploads || pendingCompletedElementId == null || inList || timedOutId === pendingCompletedElementId) return;
    const timer = setTimeout(() => setTimedOutId(pendingCompletedElementId), UPLOAD_PLACEHOLDER_HOLD_MS);
    return () => clearTimeout(timer);
  }, [hasActiveUploads, pendingCompletedElementId, inList, timedOutId]);
  const waitingForCompleted = !hasActiveUploads && pendingCompletedElementId != null && !inList && timedOutId !== pendingCompletedElementId;
  return { shouldShowUploadElement: hasActiveUploads || waitingForCompleted };
}

/**
 * 网格接入（m3306 ProfileElementGridList / m3264 合集页把上面几个拼起来）：scope 为空（别人的主页 / 不能传的合集）不显示。
 * 返回加了占位格的列表和占位格的属性（重试 / 删除 / 取消，原 handleRetryFailedUploads / handleDeleteFailedUploads / handleCancelUploads）。
 */
export function useUploadGrid(scope: UploadScope | null, baseItems: FeedElement[]) {
  const effectiveScope = scope ?? { userId: null, clusterId: null };
  const state = useUploadFeedState(effectiveScope);
  const { uploadingText, statusText } = useUploadFeedStatusText(state);
  const { shouldShowUploadElement } = useUploadPlaceholderVisibility({ elements: baseItems, ...state });
  const items = useMemo(
    () =>
      scope == null
        ? baseItems
        : getDisplayedGridItems({
            baseItems,
            placeholderReplacementElementId: state.pendingCompletedElementId,
            shouldShowUploadElement,
            placeholder: createUploadPlaceholderElement(),
          }),
    [scope, baseItems, state.pendingCompletedElementId, shouldShowUploadElement],
  );
  const tileProps = {
    uploadingText,
    statusText,
    onRetryFailed: () => {
      void retryFailedMediaUploads(effectiveScope);
      retryFailedLinkPublishes(effectiveScope);
    },
    onDeleteFailed: () => {
      void clearFailedMediaUploads(effectiveScope);
      clearFailedLinkPublishes(effectiveScope);
    },
    onCancelUploads: state.canCancelUploads ? () => void cancelPendingMediaUploads(effectiveScope) : undefined,
  };
  return { items, tileProps };
}
