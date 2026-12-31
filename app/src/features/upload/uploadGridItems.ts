/**
 * 上传占位格在网格里的位置（m3308 UPLOAD_PLACEHOLDER_TYPENAME / isUploadPlaceholderItem / getDisplayedProfileGridItems、
 * m3264 createUploadPlaceholderElement / getClusterGridElements）。纯函数，单测直接测（scripts/test/uploadQueue.test.mjs）。
 */
import type { FeedElement } from '@quirk/data';
/** m3308 'profile-upload-feed-state-element' / m3264 createUploadPlaceholderElement */
export const UPLOAD_PLACEHOLDER_ID = 'profile-upload-feed-state-element';

export const createUploadPlaceholderElement = (): FeedElement => ({
  id: UPLOAD_PLACEHOLDER_ID,
  image: { uri: '' },
  aspectRatio: 1,
  mediaCount: 1,
  uploadPlaceholder: true,
});

/** m3308 isUploadPlaceholderItem */
export const isUploadPlaceholderItem = (item: Pick<FeedElement, 'uploadPlaceholder'>) => item.uploadPlaceholder === true;

/** m3308 getDisplayedProfileGridItems（合集 m3264 getClusterGridElements 同理）：占位格放第一格；刚传完的元素出现后顶替它 */
export function getDisplayedGridItems<T extends Pick<FeedElement, 'id'>>({
  baseItems,
  placeholderReplacementElementId,
  shouldShowUploadElement,
  placeholder,
}: {
  baseItems: T[];
  placeholderReplacementElementId: string | null;
  shouldShowUploadElement: boolean;
  placeholder: T;
}): T[] {
  if (placeholderReplacementElementId != null) {
    const replacement = baseItems.find((item) => item.id === placeholderReplacementElementId);
    if (replacement) return [replacement, ...baseItems.filter((item) => item !== replacement)];
  }
  return shouldShowUploadElement ? [placeholder, ...baseItems] : baseItems;
}
