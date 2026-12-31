/** 主页背景图（2026-12-22）：传裁好的图换上，null = 去掉。返回的资料实体由 urql 写回缓存，主页和编辑资料页跟着变 */
import { EditProfileBannerDocument } from '../api/documents';
import { requireUserId } from '../api/mappers';
import { uploadImage } from '../api/upload';
import { mutateOnce } from '../urql/mutation';

export async function saveProfileBanner(imageUri: string | null): Promise<void> {
  const uploadId = imageUri == null ? undefined : await uploadImage(imageUri, 'BANNER');
  await mutateOnce(EditProfileBannerDocument, { input: { userId: requireUserId(), uploadId } });
}
