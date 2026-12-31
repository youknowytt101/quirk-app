/**
 * 上传载荷 + 收尾（m1762 createPendingUploadPayload、m1759 finalizeWithRetries）。
 *
 * 载荷（m1762）：参考版向自己后端要 S3 POST 策略（BackgroundUploadGetS3PostPolicies），记下 uploadUrl / parameters / mediaKey；
 * 本版向自有后端 createUpload 登记（server/src/graphql/uploadSchema.ts），拿到 /uploads/:id 地址（POST multipart 收 file 字段）和 uploadId。
 *
 * 收尾（m1759）：文件传完 → 建元素（createElementForUpload）→ 记下 finalizeCheckpoint（重试不重复建）→
 * 连到另外选的合集 / 主页（connectUploadedElementToAdditionalDestinations）→ 等元素能读到（waitForElementToBeReady，
 * 参考版超时 60 秒、间隔 1 秒）。整个收尾最多试 3 次（原 finalizeWithRetries），两次之间等 1.2 秒。
 * 本版加的：组（groupKey）里的记录都传完后，由最后传完的那条一次 createFromImages 建整组，每条记下自己的元素 id。
 */
import { gql } from '@quirk/data/api/graphqlClient';
import {
  CreateElementFromImageDocument,
  CreateElementsFromImagesDocument,
  CreateUploadDocument,
  EditElementsConnectionsToClustersDocument,
  ElementDetailsByIdDocument,
  ElementGroupMembersDocument,
} from '@quirk/data/api/documents';
import { resolveMimeType } from './uploadValidation';
import { guessImageMime } from '@quirk/data/api/upload';
import { getStoredUploads, updateStoredUpload, type UploadRecord } from './uploadRecords';

/** m1759 常量 */
const FINALIZE_ATTEMPTS = 3;
const FINALIZE_RETRY_DELAY_MS = 1200;
const READY_TIMEOUT_MS = 60_000;
const READY_INTERVAL_MS = 1000;

export const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 原 pollUntil：check 为真就返回，超时抛错（文案同参考版 Timed out while waiting for <label>） */
export async function pollUntil(label: string, check: () => Promise<boolean>, timeoutMs = READY_TIMEOUT_MS, intervalMs = READY_INTERVAL_MS) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check().catch(() => false)) return;
    if (Date.now() >= deadline) throw new Error(`Timed out while waiting for ${label}`);
    await delay(intervalMs);
  }
}

type UploadTarget = { uploadId: string; uploadUrl: string; method: string; headers: { name: string; value: string }[] };

/** 原 createPendingUploadPayload：登记上传，拿地址；类型 / 大小优先用选图时给的，没有再读文件 */
export async function createPendingUploadPayload(record: UploadRecord): Promise<{ uploadUrl: string; mediaKey: string; mimeType: string }> {
  const video = record.media.kind === 'video';
  // 视频（2026-11-25 服务端支持）：类型按选图结果 / 扩展名认，认不出当 mp4（参考版只收 mp4，uploadValidation 已拦过）
  const mimeOf = (blobType?: string) =>
    video
      ? (resolveMimeType({ kind: 'video', mimeType: record.media.mimeType ?? blobType, fileName: record.media.fileName, uri: record.media.uri }) ?? 'video/mp4')
      : guessImageMime(record.media.uri, record.media.mimeType ?? blobType);
  let mimeType = record.media.mimeType || video ? mimeOf() : null;
  let size = record.media.fileSize ?? null;
  if (mimeType == null || size == null) {
    const blob = await (await fetch(record.media.uri)).blob();
    mimeType ??= mimeOf(blob.type);
    size ??= blob.size;
  }
  const { media } = await gql<{ media: { createUpload: UploadTarget } }>(CreateUploadDocument, {
    input: { purpose: 'ELEMENT', mime: mimeType, size },
  });
  return { uploadUrl: media.createUpload.uploadUrl, mediaKey: media.createUpload.uploadId, mimeType };
}

/** 视频转码最多等多久（服务端 worker 一次转一个，VPS 2 核；5 分钟以内的手机视频一般几分钟内） */
const VIDEO_READY_TIMEOUT_MS = 15 * 60_000;
const VIDEO_READY_INTERVAL_MS = 3000;

/**
 * 视频元素：服务端建好的是空元素，worker 转码截封面后 Video.url 才有值，等到那时再算完成（占位格一直转圈）。
 * 元素读不到了（转码失败，服务端软删除）直接报错，不干等；网络错误照常重试。借用已在持久化清单里的 ElementDetailsById。
 */
async function waitForVideoProcessed(elementId: string, userId: string) {
  const deadline = Date.now() + VIDEO_READY_TIMEOUT_MS;
  for (;;) {
    const data = await gql<{ elementView: { media?: { __typename: string; url?: string | null }[] | null } | null }>(ElementDetailsByIdDocument, {
      id: elementId,
      viewerId: userId,
    }).catch(() => undefined);
    if (data && data.elementView == null) throw new Error('Video processing failed');
    if (data?.elementView?.media?.some((m) => m.__typename === 'Video' && m.url)) return;
    if (Date.now() >= deadline) throw new Error('Timed out while waiting for video processing');
    await delay(VIDEO_READY_INTERVAL_MS);
  }
}

/** 原 waitForElementToBeReady：元素能读到（本版作者自己的元素建好就能读到，处理流水线只挡别人） */
async function waitForElementToBeReady(elementId: string, record?: UploadRecord) {
  if (record?.media.kind === 'video') return waitForVideoProcessed(elementId, record.userId);
  await pollUntil('element readiness', async () => {
    // 线上只放行持久化文档：借用元素页取组的 ElementGroupMembers（elementView 能读到即可）
    const data = await gql<{ elementView: { element: { id: string } } | null }>(ElementGroupMembersDocument, { id: elementId });
    return data.elementView != null;
  });
}

/** 原 connectUploadedElementToAdditionalDestinations */
async function connectToAdditionalDestinations(record: UploadRecord, elementIds: string[]) {
  if (record.clusterIdsToConnect.length === 0) return;
  await gql(EditElementsConnectionsToClustersDocument, {
    input: {
      userId: record.userId,
      elementIds,
      clusterIdsToConnect: record.clusterIdsToConnect,
      clusterIdsToDisconnect: [],
      userInteractionSource: 'UNSPECIFIED',
    },
  });
}

/** 原 createElementForUpload（单张） */
async function createElementForUpload(record: UploadRecord): Promise<string> {
  const r = await gql<{ element: { createFromImage: { id: string } } }>(CreateElementFromImageDocument, {
    input: { userId: record.userId, clusterId: record.clusterId, uploadId: record.mediaKey, post: record.post ?? null },
  });
  return r.element.createFromImage.id;
}

/** 本版：组里的记录（按组内顺序） */
export function groupRecords(groupKey: string): UploadRecord[] {
  return getStoredUploads()
    .filter((r) => r.groupKey === groupKey)
    .sort((a, b) => a.groupIndex - b.groupIndex);
}

/**
 * 本版：组建好了吗——组里每条都传完（finalizing 且有 mediaKey）或已经建过（有 checkpoint）才建；
 * 还有没传完的返回 'waiting'（等最后一条传完时再建），有要用户处理的（failed / paused / stopped）也等。
 */
async function createGroupElements(record: UploadRecord): Promise<'waiting' | string[]> {
  const members = groupRecords(record.groupKey!);
  if (members.length < record.groupSize) return 'waiting';
  if (members.every((m) => m.finalizeCheckpoint != null)) return members.map((m) => m.finalizeCheckpoint!.createdElementId);
  if (!members.every((m) => m.status === 'finalizing' && m.mediaKey != null)) return 'waiting';
  const r = await gql<{ element: { createFromImages: { id: string }[] } }>(CreateElementsFromImagesDocument, {
    input: { userId: record.userId, clusterId: record.clusterId, uploadIds: members.map((m) => m.mediaKey), post: members[0]?.post ?? null },
  });
  const ids = r.element.createFromImages.map((e) => e.id);
  members.forEach((m, i) => {
    if (ids[i]) updateStoredUpload(m.jobId, { finalizeCheckpoint: { createdElementId: ids[i]!, destinationClusterId: record.clusterId } });
  });
  return ids;
}

/** 正在建的组：同组别的记录等它建完再查一遍（不能直接放弃：它查的时候自己可能还没传完） */
const finalizingGroups = new Map<string, Promise<unknown>>();

/**
 * 原 finalizeWithRetries：返回这次完成的记录 jobId（组建好时是整组；组还在等返回空）。失败抛错，由队列记 failed。
 */
export async function finalizeWithRetries(jobId: string): Promise<string[]> {
  let lastError: unknown;
  for (let attempt = 0; attempt < FINALIZE_ATTEMPTS; attempt++) {
    try {
      return await finalizeOnce(jobId);
    } catch (e) {
      lastError = e;
      if (attempt < FINALIZE_ATTEMPTS - 1) await delay(FINALIZE_RETRY_DELAY_MS);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Failed to finalize upload');
}

async function finalizeOnce(jobId: string): Promise<string[]> {
  const record = getStoredUploads().find((r) => r.jobId === jobId);
  if (record == null || record.status === 'completed') return [];
  if (record.mediaKey == null) throw new Error('Failed to create element from upload');

  if (record.groupKey != null) {
    const groupKey = record.groupKey;
    const inflight = finalizingGroups.get(groupKey);
    if (inflight) {
      await inflight.catch(() => undefined);
      return finalizeOnce(jobId);
    }
    const run = (async () => {
      const ids = await createGroupElements(record);
      if (ids === 'waiting') return [];
      await connectToAdditionalDestinations(record, ids);
      await waitForElementToBeReady(ids[0]!);
      return groupRecords(groupKey).map((m) => m.jobId);
    })();
    finalizingGroups.set(groupKey, run);
    try {
      return await run;
    } finally {
      finalizingGroups.delete(groupKey);
    }
  }

  let elementId = record.finalizeCheckpoint?.createdElementId ?? null;
  if (elementId == null) {
    elementId = await createElementForUpload(record);
    updateStoredUpload(jobId, { finalizeCheckpoint: { createdElementId: elementId, destinationClusterId: record.clusterId } });
  }
  await connectToAdditionalDestinations(record, [elementId]);
  await waitForElementToBeReady(elementId, record);
  return [jobId];
}
