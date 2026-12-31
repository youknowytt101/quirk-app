/**
 * 【本版新增】P5 上传（自有后端，server/src/graphql/uploadSchema.ts）：
 * 1. 读本地文件（相册 / 裁剪结果的 file:// 或 content:// 地址）拿到大小和类型；
 * 2. CreateUpload 登记，拿到 PUT 地址（开发环境是后端自己的 /uploads/:id，生产是对象存储预签名地址）；
 * 3. PUT 原文件；返回 uploadId，调用方再带它调 CreateElementFromImage / EditProfilePhoto / EditCluster（coverUploadId）。
 * 参考版是 S3 POST 策略（BackgroundUploadGetS3PostPolicies / GetSignedUrl）+ 后台上传，本版不走参考版 S3。
 * 服务端按文件头重新识别并规范化，这里声明的类型只用于提前拒绝。
 */
import { ApiError } from './apiError';
import { gql } from './graphqlClient';
import { CreateUploadDocument } from './documents';

/** ASSISTANT：AI 助手识图 / 改图的原图（POST /assistant/stream 的 images） */
export type UploadPurpose = 'ELEMENT' | 'AVATAR' | 'BANNER' | 'COVER' | 'CHAT' | 'COMMENT' | 'ASSISTANT' | 'GAME_PACKAGE';

type UploadTarget = { uploadId: string; uploadUrl: string; method: string; headers: { name: string; value: string }[] };

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  gif: 'image/gif',
};

/** blob 没给类型时按扩展名猜，猜不到当 JPEG（相册导出的多数是 JPEG，服务端会按文件头再认） */
export function guessImageMime(uri: string, blobType: string | undefined): string {
  if (blobType && blobType.startsWith('image/')) return blobType.toLowerCase();
  const ext = uri.split('?')[0]!.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXT[ext] ?? 'image/jpeg';
}

export async function uploadImage(uri: string, purpose: UploadPurpose): Promise<string> {
  let blob: Blob;
  try {
    blob = await (await fetch(uri)).blob();
  } catch (e) {
    throw new ApiError(`读不到本地文件：${String(e)}`, 'network');
  }
  const mime = guessImageMime(uri, blob.type);
  const { media } = await gql<{ media: { createUpload: UploadTarget } }>(CreateUploadDocument, {
    input: { purpose, mime, size: blob.size },
  });
  const target = media.createUpload;
  let res: Response;
  try {
    res = await fetch(target.uploadUrl, {
      method: target.method,
      headers: Object.fromEntries(target.headers.map((h) => [h.name, h.value])),
      body: blob,
    });
  } catch (e) {
    throw new ApiError(`上传失败：${String(e)}`, 'network');
  }
  if (!res.ok) throw new ApiError(`上传失败（HTTP ${res.status}）`, 'http', res.status);
  return target.uploadId;
}

/**
 * 游戏包（2026-12-19，docs/GAME_PUBLISHING.md 8.1）：zip 或单个 index.html，最大 100 MB；服务端按文件头再认。
 * uri：网页版文件选择器的 object URL，或 App 选文件拷到缓存目录的 file://（同 uploadImage 先读成 Blob）
 */
export async function uploadGamePackage(uri: string, fileName: string): Promise<string> {
  let file: Blob;
  try {
    file = await (await fetch(uri)).blob();
  } catch (e) {
    throw new ApiError(`读不到本地文件：${String(e)}`, 'network');
  }
  const mime = /\.html?$/i.test(fileName) || file.type === 'text/html' ? 'text/html' : 'application/zip';
  const { media } = await gql<{ media: { createUpload: UploadTarget } }>(CreateUploadDocument, {
    input: { purpose: 'GAME_PACKAGE', mime, size: file.size },
  });
  const target = media.createUpload;
  let res: Response;
  try {
    res = await fetch(target.uploadUrl, {
      method: target.method,
      headers: Object.fromEntries(target.headers.map((h) => [h.name, h.value])),
      body: file,
    });
  } catch (e) {
    throw new ApiError(`上传失败：${String(e)}`, 'network');
  }
  if (!res.ok) throw new ApiError(`上传失败（HTTP ${res.status}）`, 'http', res.status);
  return target.uploadId;
}
