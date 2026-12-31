/**
 * 上传前的媒体校验（m1771 validateMediaDraftForUpload / buildSkippedUploadsMessage）。
 *
 * 参考版模块常量：
 * - 允许的类型：图片 image/jpeg、png、gif、webp、heic；视频 video/mp4（本版加 video/quicktime：iPhone 拍的是 .mov，服务端 processVideo 收）；
 *   application/octet-stream、binary/octet-stream 视为未知，按扩展名（mimeType → fileName → uploadUri → previewUri 依次取）
 *   映射 { gif, heic, jpeg, jpg → image/jpeg, mp4, png, webp }
 * - 大小上限：图片 50 MB（52428800；本版 20 MB，服务端 processImage MAX_UPLOAD_BYTES 只收这么大，单测核对两边一致）、视频 100 MB（104857600）；头像等小图场景 5 MB（5242880，本版的新建元素用不到）
 * - 视频最长 3 分钟（180000 ms）；本版 2026-12-15 用户定改成 5 分钟（服务端 processVideo MAX_UPLOADED_VIDEO_DURATION_MS 同值）
 * - 错误文案：errors.unsupportedFileFormat、errors.fileTooLarge { maxSizeMb }、errors.videoDurationUnknown、
 *   errors.videoTooLong { maxDurationMin }、errors.fileNotAccessible
 * - buildSkippedUploadsMessage(messages)：空 → null；全是同一条且是「视频过长 / 时长未知」→ 那一条（本版：全是文件太大的也直接说明）；否则 toast.filesSkippedGeneric { count }
 * 本版：检查顺序按模块里的分支顺序（类型 → 大小 → 视频时长），没有 uri 时 fileNotAccessible。
 */

export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif']);
export const ALLOWED_VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/quicktime']);
const UNKNOWN_MIME_TYPES = new Set(['application/octet-stream', 'binary/octet-stream']);
const EXTENSION_MIME_TYPES: Record<string, string> = {
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  mov: 'video/quicktime',
  mp4: 'video/mp4',
  png: 'image/png',
  webp: 'image/webp',
};
export const MAX_IMAGE_SIZE_MB = 20;
export const MAX_VIDEO_SIZE_MB = 100;
export const MAX_VIDEO_DURATION_MIN = 5;
const MAX_VIDEO_DURATION_MS = MAX_VIDEO_DURATION_MIN * 60 * 1000;
const MB = 1024 * 1024;

export type MediaDraft = {
  kind: 'image' | 'video';
  uri?: string | null;
  mimeType?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  durationMs?: number | null;
};

export type UploadValidationError =
  | { key: 'errors.unsupportedFileFormat' }
  | { key: 'errors.fileTooLarge'; maxSizeMb: number }
  | { key: 'errors.videoDurationUnknown' }
  | { key: 'errors.videoTooLong'; maxDurationMin: number }
  | { key: 'errors.fileNotAccessible' };

/** 原 extractFileExtension：去掉 ?query / #hash 后取最后一个 . 之后的部分，小写 */
export function extractFileExtension(value: string | null | undefined): string | null {
  if (!value) return null;
  const clean = value.split(/[?#]/)[0];
  const m = /\.([a-z0-9]+)$/i.exec(clean);
  return m ? m[1].toLowerCase() : null;
}

/** 原 normalizeMimeType + resolveMimeType */
export function resolveMimeType(draft: MediaDraft): string | null {
  const raw = draft.mimeType?.trim().toLowerCase().split(';')[0] ?? null;
  if (raw && !UNKNOWN_MIME_TYPES.has(raw)) return raw;
  for (const source of [draft.fileName, draft.uri]) {
    const ext = extractFileExtension(source);
    if (ext && EXTENSION_MIME_TYPES[ext]) return EXTENSION_MIME_TYPES[ext];
  }
  return null;
}

/** 服务端解不了的图片格式，上传前要先转成 JPEG（heicToJpeg.ts） */
export function needsJpegConversion(draft: MediaDraft): boolean {
  if (draft.kind !== 'image') return false;
  const mime = resolveMimeType(draft);
  return mime === 'image/heic' || mime === 'image/heif';
}

export function validateMediaDraftForUpload(draft: MediaDraft): UploadValidationError | null {
  if (!draft.uri) return { key: 'errors.fileNotAccessible' };
  const mime = resolveMimeType(draft);
  const allowed = draft.kind === 'video' ? ALLOWED_VIDEO_MIME_TYPES : ALLOWED_IMAGE_MIME_TYPES;
  if (mime == null || !allowed.has(mime)) return { key: 'errors.unsupportedFileFormat' };
  const maxSizeMb = draft.kind === 'video' ? MAX_VIDEO_SIZE_MB : MAX_IMAGE_SIZE_MB;
  if (draft.fileSize != null && draft.fileSize > maxSizeMb * MB) return { key: 'errors.fileTooLarge', maxSizeMb };
  if (draft.kind === 'video') {
    if (draft.durationMs == null || !Number.isFinite(draft.durationMs)) return { key: 'errors.videoDurationUnknown' };
    if (draft.durationMs > MAX_VIDEO_DURATION_MS) return { key: 'errors.videoTooLong', maxDurationMin: MAX_VIDEO_DURATION_MIN };
  }
  return null;
}

/** 原 buildSkippedUploadsMessage；translate 传 i18n 的 t */
export function buildSkippedUploadsMessage(
  errors: UploadValidationError[],
  translate: (key: string, options?: Record<string, unknown>) => string,
): string | null {
  if (errors.length === 0) return null;
  const messages = errors.map((e) => translate(e.key, e));
  const first = messages[0];
  const allSame = messages.every((m) => m === first);
  const specific = new Set([translate('errors.videoTooLong', { maxDurationMin: MAX_VIDEO_DURATION_MIN }), translate('errors.videoDurationUnknown')]);
  for (const e of errors) if (e.key === 'errors.fileTooLarge') specific.add(translate(e.key, e));
  if (allSame && specific.has(first)) return first;
  return translate('toast.filesSkippedGeneric', { count: errors.length });
}
