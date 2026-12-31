/**
 * 上传记录（m1738）：每个要上传的文件一条记录，存 MMKV（实例 `media-upload-queue`，键 `pending-upload:<jobId>`），
 * App 被杀、重启后队列还在（原 reattachExistingMediaUploads 靠它和原生任务对上）。
 *
 * 参考版字段照抄（normalizeUploadRecord）：createdAt / queueKey / userId / clusterId / clusterIdsToConnect / connectToProfile /
 * media / uploadUrl / parameters / mimeType / mediaKey / finalizeCheckpoint / completedAt / jobId / status。
 * - 状态：queued → uploading → finalizing → completed；出错 failed，原生任务暂停 paused、被停 stopped（这三个要用户处理）。
 * - 完成的记录留 10 分钟（原 600000ms，pruneCompletedUploads），给占位格交接和列表刷新用。
 * - mediaKey：参考版是 S3 对象键；本版是自有后端的 uploadId（createUpload 拿到，建元素时带上）。
 *
 * 本版加的（2026-11-25 元素组，用户定多选两张以上默认合成一组）：groupKey / groupIndex / groupSize，
 * 同一组的记录都传完再一起建组（finalizeUpload.ts）。
 */
import { useMemo, useSyncExternalStore } from 'react';

import { getStorage } from '@quirk/core/storage';
import type { PostPayload } from '@quirk/data/models/post';

export type UploadStatus = 'queued' | 'uploading' | 'finalizing' | 'paused' | 'stopped' | 'failed' | 'completed';

export type UploadMedia = {
  /** 选图时的资产 id（没有时用 uri） */
  id: string;
  kind: 'image' | 'video';
  uri: string;
  width: number;
  height: number;
  mimeType?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  durationMs?: number | null;
};

/** 收尾进度（原 persistFinalizeCheckpoint）：元素建好后记下，重试时不重复建 */
export type FinalizeCheckpoint = { createdElementId: string; destinationClusterId: string | null };

export type UploadRecord = {
  jobId: string;
  createdAt: number;
  /** 同一目标同一文件只排一次（原 buildMediaQueueKey） */
  queueKey: string;
  userId: string;
  /** 传到哪个合集；null = 主页（原 'profile'） */
  clusterId: string | null;
  clusterIdsToConnect: string[];
  connectToProfile: boolean;
  media: UploadMedia;
  uploadUrl: string | null;
  parameters: Record<string, string> | null;
  mimeType: string | null;
  mediaKey: string | null;
  finalizeCheckpoint: FinalizeCheckpoint | null;
  completedAt: number | null;
  status: UploadStatus;
  /** 本版：组（同一次多选上传），单张为 null */
  groupKey: string | null;
  groupIndex: number;
  groupSize: number;
  /** 本版：最近一次失败原因（只记日志 / 排查用，界面不显示） */
  error?: string | null;
  /** 本版 2026-11-29：发布页的标题 / 正文 / 可见范围 / 频道（组里每条都存同一份，建组时用第一条的） */
  post?: PostPayload | null;
};

export type UploadScope = { userId: string | null | undefined; clusterId: string | null | undefined };

const STORAGE_ID = 'media-upload-queue';
const RECORD_PREFIX = 'pending-upload:';
/** 原 _closure0_slot6：完成的记录留多久 */
export const COMPLETED_UPLOAD_RETENTION_MS = 600_000;

const STATUSES: UploadStatus[] = ['queued', 'uploading', 'finalizing', 'paused', 'stopped', 'failed', 'completed'];

const storage = () => getStorage(STORAGE_ID);

/** 原 uploadRecordKey */
export const uploadRecordKey = (jobId: string) => `${RECORD_PREFIX}${jobId}`;

/** 原 buildMediaQueueKey：目标 + 文件身份（资产 id / 上传地址 / 文件名尺寸 / id） */
export function buildMediaQueueKey(clusterId: string | null, media: UploadMedia): string {
  const scope = clusterId ?? 'profile';
  if (media.fileName) {
    return `${scope}:${media.kind}:file:${media.fileName}:${media.width ?? 0}:${media.height ?? 0}:${media.durationMs ?? 0}:${media.mimeType ?? 'unknown'}`;
  }
  return `${scope}:${media.kind}:id:${media.id}`;
}

/** 原 getCreatedAtFromJobId：jobId 形如 media-upload-<毫秒>-… */
function createdAtFromJobId(jobId: string): number {
  const m = /^media-upload-(\d+)-/.exec(jobId);
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) ? n : Date.now();
}

/** 原 normalizeUploadRecord：缺字段补默认值；没有 jobId / media 的当坏记录 */
export function normalizeUploadRecord(raw: unknown): UploadRecord | null {
  if (raw == null || typeof raw !== 'object') return null;
  const r = raw as Partial<UploadRecord>;
  if (typeof r.jobId !== 'string' || r.media == null) return null;
  let status: UploadStatus;
  if (r.status && STATUSES.includes(r.status)) status = r.status;
  else status = r.completedAt ? 'completed' : r.finalizeCheckpoint ? 'finalizing' : 'queued';
  const clusterId = r.clusterId ?? null;
  return {
    jobId: r.jobId,
    createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : createdAtFromJobId(r.jobId),
    queueKey: typeof r.queueKey === 'string' ? r.queueKey : buildMediaQueueKey(clusterId, r.media),
    userId: r.userId ?? '',
    clusterId,
    clusterIdsToConnect: r.clusterIdsToConnect ?? [],
    connectToProfile: r.connectToProfile ?? false,
    media: r.media,
    uploadUrl: r.uploadUrl ?? null,
    parameters: r.parameters ?? null,
    mimeType: r.mimeType ?? null,
    mediaKey: r.mediaKey ?? null,
    finalizeCheckpoint: r.finalizeCheckpoint ?? null,
    completedAt: r.completedAt ?? null,
    status,
    groupKey: r.groupKey ?? null,
    groupIndex: r.groupIndex ?? 0,
    groupSize: r.groupSize ?? 1,
    error: r.error ?? null,
    // 发布页的帖子内容（标题 / 正文 / 可见范围）：2026-11-30 之前这里漏了，读回记录时被丢掉，相册发图的帖子从没挂上
    post: r.post ?? null,
  };
}

// ---- 订阅（原 subscribeToStoredUploads / useStoredUploads）----

const listeners = new Set<() => void>();
let version = 0;
let cache: { version: number; records: UploadRecord[] } | null = null;

function notify() {
  version += 1;
  cache = null;
  for (const l of listeners) l();
}

export function subscribeToStoredUploads(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 原 readStoredUploadRecord：读不出来的坏记录删掉（原 removeCorruptUploadRecord） */
function readRecord(key: string): UploadRecord | null {
  const text = storage().getString(key);
  if (text == null) return null;
  try {
    const record = normalizeUploadRecord(JSON.parse(text));
    if (record) return record;
  } catch {
    // 坏 JSON 同样删掉
  }
  storage().remove(key);
  return null;
}

export function getStoredUpload(jobId: string): UploadRecord | null {
  return readRecord(uploadRecordKey(jobId));
}

/** 全部记录，先建的在前 */
export function getStoredUploads(): UploadRecord[] {
  if (cache && cache.version === version) return cache.records;
  const records = storage()
    .getAllKeys()
    .filter((k) => k.startsWith(RECORD_PREFIX))
    .map(readRecord)
    .filter((r): r is UploadRecord => r != null)
    .sort((a, b) => a.createdAt - b.createdAt || a.groupIndex - b.groupIndex);
  cache = { version, records };
  return records;
}

export function storeUploadRecord(record: UploadRecord) {
  storage().set(uploadRecordKey(record.jobId), JSON.stringify(record));
  notify();
}

/** 原 updateStoredUpload：记录已经没了（被取消 / 清掉）返回 null，不复活 */
export function updateStoredUpload(jobId: string, patch: Partial<UploadRecord>): UploadRecord | null {
  const current = getStoredUpload(jobId);
  if (current == null) return null;
  const next = { ...current, ...patch, jobId };
  storeUploadRecord(next);
  return next;
}

export function removeStoredUpload(jobId: string) {
  storage().remove(uploadRecordKey(jobId));
  notify();
}

export function clearAllStoredUploads() {
  for (const k of storage().getAllKeys()) if (k.startsWith(RECORD_PREFIX)) storage().remove(k);
  notify();
}

/** 原 pruneCompletedUploads：完成超过 10 分钟的删掉 */
export function pruneCompletedUploads(now = Date.now()) {
  let removed = false;
  for (const r of getStoredUploads()) {
    if (r.status === 'completed' && r.completedAt != null && now - r.completedAt > COMPLETED_UPLOAD_RETENTION_MS) {
      storage().remove(uploadRecordKey(r.jobId));
      removed = true;
    }
  }
  if (removed) notify();
}

/** 已经在排的 queueKey（原 getReservedQueueKeys：同一目标同一文件不重复排） */
export function getReservedQueueKeys(): Set<string> {
  return new Set(
    getStoredUploads()
      .filter((r) => r.status !== 'completed')
      .map((r) => r.queueKey),
  );
}

/** 原 matchesUploadScope：同一用户、同一目标（clusterId 为空 = 主页） */
export function matchesUploadScope(record: UploadRecord, scope: UploadScope): boolean {
  if (!scope.userId || !record.userId || record.userId !== scope.userId) return false;
  return (record.clusterId ?? null) === (scope.clusterId ?? null);
}

/** 原 useStoredUploads：这个范围里的记录，变了就重渲染 */
export function useStoredUploads(scope: UploadScope): UploadRecord[] {
  const v = useSyncExternalStore(subscribeToStoredUploads, () => version);
  return useMemo(
    () => getStoredUploads().filter((r) => matchesUploadScope(r, scope)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version 变了就重取
    [v, scope.userId, scope.clusterId],
  );
}

// ---- 本版：选图器已关、文件还没交回（准备中）----
// 安卓 expo-image-picker 选完要把每个文件复制进缓存目录才把结果交回 JS（MediaHandler.copyFile），
// 大视频 / 多张图要几秒到几十秒。这段时间先让占位格出来（只在内存里，不存 MMKV）。

const preparing = new Map<string, number>();
const preparingKey = (scope: UploadScope) => `${scope.userId ?? ''}:${scope.clusterId ?? 'profile'}`;

/** 开始准备；返回结束函数（重复调用只结束一次） */
export function beginPreparingUploads(scope: UploadScope): () => void {
  const key = preparingKey(scope);
  preparing.set(key, (preparing.get(key) ?? 0) + 1);
  notify();
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    const n = (preparing.get(key) ?? 1) - 1;
    if (n > 0) preparing.set(key, n);
    else preparing.delete(key);
    notify();
  };
}

/** 这个范围有没有正在准备的 */
export function usePreparingUploads(scope: UploadScope): boolean {
  useSyncExternalStore(subscribeToStoredUploads, () => version);
  return scope.userId ? preparing.has(preparingKey(scope)) : false;
}

/** 原 useLatestCompletedUpload：这个范围里最近完成的一条（列表据此刷新） */
export function useLatestCompletedUpload(scope: UploadScope): UploadRecord | null {
  const records = useStoredUploads(scope);
  return useMemo(() => {
    let latest: UploadRecord | null = null;
    for (const r of records) if (r.status === 'completed' && (latest == null || (r.completedAt ?? 0) > (latest.completedAt ?? 0))) latest = r;
    return latest;
  }, [records]);
}
