/**
 * 媒体上传队列（m1754）：选完图只把记录排进队列就返回（m3078 useCreateMediaFlow → enqueueMediaUploads），
 * 页面马上回到主页 / 合集，网格第一格显示虚线占位格（features/upload），实际上传在后台跑。
 *
 * - 同时最多 4 个上传任务（原 _closure0_slot7 = 4：availableSlots = 4 - 进行中的任务数），其余 queued 排队。
 * - 任务（backgroundUpload.ts，原生后台上传）传完 → finalizing → 收尾建元素（finalizeUpload.ts）→ completed；
 *   传失败 / 收尾失败 → failed；原生任务暂停 → paused、被停 → stopped。这三个在占位格上给「重试」「删除」。
 * - retryFailedMediaUploads：要处理的删掉旧记录、按原来的媒体和目标重新排（参考版同样是新建一条）。
 * - clearFailedMediaUploads：要处理的直接删。
 * - cancelPendingMediaUploads：排队 / 上传中 / 收尾中的停掉原生任务、删记录（占位格右上角 ✕）。
 * - reattachExistingMediaUploads（App 启动、登录后，m1753 useReattachMediaUploads）：清掉完成超过 10 分钟的，
 *   上传中的找回原生任务重挂回调（找不到当 stopped），收尾中的继续收尾，排队的开始传。
 * - 一个目标（主页 / 某合集）的上传全部跑完时提示「Elements uploaded」，点了跳到那个合集（m1785 showUploadSuccessToast）。
 * 本版加的：多选两张以上图片合成一组（uploadRecords groupKey，用户 2026-11-25 定），整组传完一起建。
 */
import i18n from '@quirk/i18n';
import { navigationRef } from '../navigation/deepLinking';
import { Routes } from '../navigation/routes';
import { useToastStore } from '../state/toastStore';
import { completeBackgroundUpload, createBackgroundUploadTask, getExistingBackgroundUploadTasks, type BackgroundUploadTask } from './backgroundUpload';
import { reportDeviceError } from '../observability/reportDeviceError';
import { convertHeicToJpeg } from './heicToJpeg';
import { needsJpegConversion } from './uploadValidation';
import { createPendingUploadPayload, finalizeWithRetries, groupRecords } from './finalizeUpload';
import {
  buildMediaQueueKey,
  getReservedQueueKeys,
  getStoredUpload,
  getStoredUploads,
  matchesUploadScope,
  pruneCompletedUploads,
  removeStoredUpload,
  storeUploadRecord,
  updateStoredUpload,
  type UploadMedia,
  type UploadRecord,
  type UploadScope,
  type UploadStatus,
} from './uploadRecords';
import type { PostPayload } from '@quirk/data/models/post';

/** 原 _closure0_slot7 */
export const MAX_ACTIVE_UPLOADS = 4;
/** 本版：一组最多几张（服务端 content/creating.ts GROUP_MAX） */
export const MAX_GROUP_SIZE = 20;

/** 原 isActiveUploadStatus */
export const isActiveUploadStatus = (s: UploadStatus) => s === 'queued' || s === 'uploading' || s === 'finalizing';
/** 原 isRetryableUploadStatus / m3284 isActionRequiredUploadStatus */
export const isRetryableUploadStatus = (s: UploadStatus) => s === 'failed' || s === 'paused' || s === 'stopped';

/** 进行中的任务（jobId → 任务） */
const activeTasks = new Map<string, BackgroundUploadTask>();
/** 每个目标这一轮完成了几个（跑完时提示用） */
const completedThisRun = new Map<string, number>();

const scopeKey = (r: { userId: string; clusterId: string | null }) => `${r.userId}:${r.clusterId ?? 'profile'}`;

// ---- 原 withEnqueueLock：入队 / 调度串行 ----
let lock: Promise<unknown> = Promise.resolve();
function withEnqueueLock<T>(run: () => Promise<T>): Promise<T> {
  const next = lock.then(run, run);
  lock = next.catch(() => undefined);
  return next;
}

let jobCounter = 0;
const newJobId = () => `media-upload-${Date.now()}-${(jobCounter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export type EnqueueMediaUploadsInput = {
  userId: string;
  /** null = 主页 */
  clusterId: string | null;
  media: UploadMedia[];
  clusterIdsToConnect?: string[];
  connectToProfile?: boolean;
  /** 本版 2026-11-29：发布页的帖子内容 */
  post?: PostPayload | null;
};

/** 原 enqueueMediaUploads：返回排进去的条数（同一目标同一文件已经在排的跳过） */
export function enqueueMediaUploads(input: EnqueueMediaUploadsInput): Promise<number> {
  return withEnqueueLock(async () => {
    const reserved = getReservedQueueKeys();
    const fresh = input.media.filter((m) => !reserved.has(buildMediaQueueKey(input.clusterId, m)));
    // 本版：图片两张以上合成一组（视频照参考版一个一个）
    const images = fresh.filter((m) => m.kind === 'image').slice(0, MAX_GROUP_SIZE);
    const groupKey = images.length >= 2 ? `group-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` : null;
    const now = Date.now();
    fresh.forEach((media, i) => {
      const groupIndex = groupKey && media.kind === 'image' ? images.indexOf(media) : -1;
      const record: UploadRecord = {
        jobId: newJobId(),
        createdAt: now + i,
        queueKey: buildMediaQueueKey(input.clusterId, media),
        userId: input.userId,
        clusterId: input.clusterId,
        clusterIdsToConnect: input.clusterIdsToConnect ?? [],
        connectToProfile: input.connectToProfile ?? false,
        media,
        uploadUrl: null,
        parameters: null,
        mimeType: null,
        mediaKey: null,
        finalizeCheckpoint: null,
        completedAt: null,
        status: 'queued',
        groupKey: groupIndex >= 0 ? groupKey : null,
        groupIndex: Math.max(groupIndex, 0),
        groupSize: groupIndex >= 0 ? images.length : 1,
        post: input.post ?? null,
      };
      storeUploadRecord(record);
    });
    void startQueuedUploads();
    return fresh.length;
  });
}

/** 原 startQueuedUploads / startNextPendingUploadIfPossible：有空位就按先后开始排队的 */
export function startQueuedUploads(): Promise<void> {
  return withEnqueueLock(async () => {
    const slots = MAX_ACTIVE_UPLOADS - activeTasks.size;
    if (slots <= 0) return;
    const queued = getStoredUploads()
      .filter((r) => r.status === 'queued')
      .slice(0, slots);
    for (const record of queued) {
      updateStoredUpload(record.jobId, { status: 'uploading', error: null });
      void startUploadTask(record);
    }
  });
}

/** 原 startUploadTask：HEIC 先转 JPEG（本版）→ 要地址（没有才要）→ 建原生任务 → 挂回调 → 开始 */
async function startUploadTask(queued: UploadRecord) {
  let record = queued;
  try {
    if (needsJpegConversion(record.media)) {
      const converted = updateStoredUpload(record.jobId, { media: await convertHeicToJpeg(record.media) });
      if (converted == null) return; // 期间被取消
      record = converted;
    }
    let { uploadUrl, mediaKey, mimeType } = record;
    if (uploadUrl == null || mediaKey == null) {
      ({ uploadUrl, mediaKey, mimeType } = await createPendingUploadPayload(record));
      if (updateStoredUpload(record.jobId, { uploadUrl, mediaKey, mimeType }) == null) return; // 期间被取消
    }
    const task = createBackgroundUploadTask({
      id: record.jobId,
      url: uploadUrl,
      source: record.media.uri,
      method: 'POST',
      fieldName: 'file',
      mimeType: mimeType ?? 'image/jpeg',
      fileName: record.media.fileName ?? undefined,
      metadata: { jobId: record.jobId },
    });
    attachTaskHandlers(task);
    task.start();
  } catch (e) {
    markFailed(record.jobId, e);
    // 没挂上任务就失败的（转码失败、登记被拒）没有完成回调，这里接着排下一个，不然后面排队的一直转圈
    void startQueuedUploads();
  }
}

/** 原 attachTaskHandlers */
function attachTaskHandlers(task: BackgroundUploadTask) {
  activeTasks.set(task.id, task);
  task
    .done(({ responseCode }) => {
      activeTasks.delete(task.id);
      completeBackgroundUpload(task.id);
      if (responseCode != null && (responseCode < 200 || responseCode >= 300)) markFailed(task.id, new Error(`HTTP ${responseCode}`));
      else if (updateStoredUpload(task.id, { status: 'finalizing' })) void finalizeUpload(task.id);
      void startQueuedUploads();
    })
    .error(({ error }) => {
      activeTasks.delete(task.id);
      completeBackgroundUpload(task.id);
      markFailed(task.id, new Error(error));
      void startQueuedUploads();
    });
}

function markFailed(jobId: string, e: unknown) {
  reportDeviceError(e, 'upload');
  updateStoredUpload(jobId, { status: 'failed', error: e instanceof Error ? e.message : String(e) });
}

/** 原 finalizeUpload：收尾成功 → completed；这个目标没有在跑的了就提示 */
async function finalizeUpload(jobId: string) {
  try {
    const done = await finalizeWithRetries(jobId);
    const now = Date.now();
    for (const id of done) {
      // 同组几条各自收尾都会返回整组：已经完成的不重复计数
      if (getStoredUpload(id)?.status === 'completed') continue;
      const r = updateStoredUpload(id, { status: 'completed', completedAt: now });
      if (r) completedThisRun.set(scopeKey(r), (completedThisRun.get(scopeKey(r)) ?? 0) + 1);
    }
    const record = getStoredUpload(jobId);
    if (record && done.length > 0) announceIfIdle(record);
  } catch (e) {
    markFailed(jobId, e);
  }
}

function announceIfIdle(record: UploadRecord) {
  const key = scopeKey(record);
  const stillRunning = getStoredUploads().some((r) => scopeKey(r) === key && isActiveUploadStatus(r.status));
  const count = completedThisRun.get(key) ?? 0;
  if (stillRunning || count === 0) return;
  completedThisRun.delete(key);
  showUploadSuccessToast({ count, clusterId: record.clusterId });
}

/** m1785 showUploadSuccessToast：toast.elementsUploaded，传到合集的点了跳到那个合集 */
export function showUploadSuccessToast({ count, clusterId }: { count: number; clusterId: string | null }) {
  const clusterTarget = clusterId;
  useToastStore.getState().showSuccess({
    text: i18n.t('toast.elementsUploaded', { count }),
    onPress: clusterTarget
      ? () => {
          if (navigationRef.isReady())
            (navigationRef.navigate as (route: string, params: object) => void)(Routes.USER_CLUSTER_ROOT, { clusterId: clusterTarget });
        }
      : undefined,
  });
}

/** 原 retryFailedMediaUploads：要处理的删掉旧记录、按原来的媒体 / 目标重新排（组信息保留，整组传完再建） */
export function retryFailedMediaUploads(scope: UploadScope): Promise<void> {
  return withEnqueueLock(async () => {
    const now = Date.now();
    getStoredUploads()
      .filter((r) => matchesUploadScope(r, scope) && isRetryableUploadStatus(r.status))
      .forEach((r, i) => {
        removeStoredUpload(r.jobId);
        storeUploadRecord({
          ...r,
          jobId: newJobId(),
          createdAt: now + i,
          status: 'queued',
          uploadUrl: null,
          parameters: null,
          mediaKey: null,
          mimeType: null,
          finalizeCheckpoint: null,
          completedAt: null,
          error: null,
        });
      });
  }).then(() => startQueuedUploads());
}

/** 原 clearFailedMediaUploads：删掉要处理的；组里剩下已传完的照剩下的张数建组 */
export function clearFailedMediaUploads(scope: UploadScope): Promise<void> {
  return withEnqueueLock(async () => {
    const removed = getStoredUploads().filter((r) => matchesUploadScope(r, scope) && isRetryableUploadStatus(r.status));
    for (const r of removed) removeStoredUpload(r.jobId);
    return shrinkGroups(removed);
  }).then((waiting) => {
    for (const jobId of waiting) void finalizeUpload(jobId);
  });
}

/** 本版：组里有记录被删后，剩下的重新编号、改组大小；返回可以接着收尾的 */
function shrinkGroups(removed: UploadRecord[]): string[] {
  const resume: string[] = [];
  for (const groupKey of new Set(removed.map((r) => r.groupKey).filter((g): g is string => g != null))) {
    const rest = groupRecords(groupKey);
    rest.forEach((r, i) => updateStoredUpload(r.jobId, { groupIndex: i, groupSize: rest.length, ...(rest.length < 2 ? { groupKey: null } : {}) }));
    const last = rest.find((r) => r.status === 'finalizing');
    if (last) resume.push(last.jobId);
  }
  return resume;
}

/** 原 cancelPendingMediaUploads：排队 / 上传中 / 收尾中的停掉原生任务、删记录 */
export function cancelPendingMediaUploads(scope: UploadScope): Promise<void> {
  return withEnqueueLock(async () => {
    const pending = getStoredUploads().filter((r) => matchesUploadScope(r, scope) && isActiveUploadStatus(r.status));
    if (pending.length === 0) return;
    const ids = new Set(pending.map((r) => r.jobId));
    const tasks = [...activeTasks.values(), ...(await getExistingBackgroundUploadTasks())].filter((t) => ids.has(t.id));
    await Promise.all(tasks.map((t) => t.stop().catch(() => undefined)));
    for (const r of pending) {
      activeTasks.delete(r.jobId);
      completeBackgroundUpload(r.jobId);
      removeStoredUpload(r.jobId);
    }
    completedThisRun.delete(scopeKey(pending[0]!));
  }).then(() => startQueuedUploads());
}

let reattachedFor: string | null = null;

/** 原 reattachExistingMediaUploads（m1753 useReattachMediaUploads：登录后、换账号后各一次） */
export function reattachExistingMediaUploads(userId: string): Promise<void> {
  if (reattachedFor === userId) return Promise.resolve();
  reattachedFor = userId;
  return withEnqueueLock(async () => {
    pruneCompletedUploads();
    const tasks = new Map((await getExistingBackgroundUploadTasks()).map((t) => [t.id, t]));
    const toFinalize: string[] = [];
    for (const r of getStoredUploads()) {
      if (r.status === 'uploading') {
        const task = tasks.get(r.jobId);
        if (task == null) updateStoredUpload(r.jobId, { status: 'stopped' });
        else if (task.state === 'DONE') {
          completeBackgroundUpload(r.jobId);
          updateStoredUpload(r.jobId, { status: 'finalizing' });
          toFinalize.push(r.jobId);
        } else if (task.state === 'FAILED') updateStoredUpload(r.jobId, { status: 'failed' });
        else if (task.state === 'STOPPED') updateStoredUpload(r.jobId, { status: 'stopped' });
        else if (task.state === 'PAUSED') updateStoredUpload(r.jobId, { status: 'paused' });
        else attachTaskHandlers(task);
      } else if (r.status === 'finalizing') {
        toFinalize.push(r.jobId);
      }
    }
    return toFinalize;
  }).then((toFinalize) => {
    for (const jobId of toFinalize) void finalizeUpload(jobId);
    return startQueuedUploads();
  });
}

/** 退出登录：下次登录重新对一遍 */
export function resetUploadReattach() {
  reattachedFor = null;
}
