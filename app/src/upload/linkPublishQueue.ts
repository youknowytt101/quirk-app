/**
 * 本版 2026-12-03：发链接帖子（X 帖子导入）改成后台跑，用户要求「点发布直接收起，主页里先出虚线占位」。
 *
 * 服务端 createFromUrl 要取帖子、下原图 / 视频、NSFW 判定，几秒到几十秒；以前发布页一直转圈等它。
 * 现在发布页只把这一条排进来就收起，这里在后台调 createFromUrl：
 * - 进行中：和媒体上传一起算「上传中」，主页 / 合集网格第一格是同一个虚线占位格（features/upload/uploadFeed.ts 合并两边的状态）
 * - 成功：记下建出的元素 id（组的第一张），占位格等它出现在列表里再让位；同时 bump createdVersion 让自己主页刷新
 * - 失败：占位格变失败态，「重试」重新发、「删除」丢掉（同媒体上传，用户定）；同时弹错误提示
 * 只在内存里：App 被杀掉时请求已经发到服务端的照样会建成，失败的记录不保留。
 */
import { useMemo } from 'react';

import { repositories } from '@quirk/data';
import { toAppError } from '@quirk/data/appError';
import type { CreateTarget } from '@quirk/data/models/feed';
import type { PostPayload } from '@quirk/data/models/post';
import { createStore } from '@quirk/core/createStore';
import type { UploadScope } from './uploadRecords';

export type LinkPublishStatus = 'running' | 'failed' | 'completed';

export type LinkPublishRecord = {
  id: string;
  userId: string;
  /** 目标合集（发到主页为 null），和媒体上传的 scope 同一套 */
  clusterId: string | null;
  target: CreateTarget;
  url: string;
  post: PostPayload;
  /** App 抓的网页预览（链接卡片帖，2026-12-04）；X 链接为 null */
  preview: { title: string | null; imageUrl: string | null } | null;
  status: LinkPublishStatus;
  createdAt: number;
  completedAt: number | null;
  /** 建出来的元素（组的第一张） */
  elementId: string | null;
  /** 失败原因（服务端 detail，比如 X_POST_NO_MEDIA） */
  errorDetail: string | null;
};

type LinkPublishState = { records: LinkPublishRecord[] };

const EMPTY: LinkPublishRecord[] = [];

export const useLinkPublishStore = createStore<LinkPublishState>(() => ({ records: [] }));

type Hooks = {
  /** 建好了：调用方刷新自己主页（GlobalCreateFlow markCreated） */
  onCompleted?: () => void;
  /** 失败：调用方弹提示（errorDetail 是服务端 detail） */
  onFailed?: (errorDetail: string | null) => void;
};
/** 每条的回调（UI 层的提示、刷新不放在数据层；发布页这时已经收起，回调不能挂在组件上） */
const hooksById = new Map<string, Hooks>();

const patch = (id: string, change: Partial<LinkPublishRecord>) =>
  useLinkPublishStore.setState((s) => ({ records: s.records.map((r) => (r.id === id ? { ...r, ...change } : r)) }));

async function run(id: string) {
  const record = useLinkPublishStore.getState().records.find((r) => r.id === id);
  if (!record) return;
  try {
    const [created] = await repositories.element.create(record.target, [{ kind: 'url', url: record.url, post: record.post, preview: record.preview }]);
    patch(id, { status: 'completed', completedAt: Date.now(), elementId: created?.id ?? null });
    hooksById.get(id)?.onCompleted?.();
    hooksById.delete(id);
  } catch (e) {
    const errorDetail = toAppError(e).detail ?? null;
    patch(id, { status: 'failed', errorDetail });
    hooksById.get(id)?.onFailed?.(errorDetail);
  }
}

export function enqueueLinkPublish(
  input: { userId: string; clusterId: string | null; target: CreateTarget; url: string; post: PostPayload; preview?: LinkPublishRecord['preview'] },
  callbacks: Hooks = {},
) {
  const id = `link-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  hooksById.set(id, callbacks);
  const record: LinkPublishRecord = {
    ...input,
    preview: input.preview ?? null,
    id,
    status: 'running',
    createdAt: Date.now(),
    completedAt: null,
    elementId: null,
    errorDetail: null,
  };
  useLinkPublishStore.setState((s) => ({ records: [...s.records, record] }));
  void run(id);
}

const inScope = (r: LinkPublishRecord, scope: UploadScope) => r.userId === scope.userId && r.clusterId === (scope.clusterId ?? null);

/** 占位格「重试」：这个目标里失败的重新发 */
export function retryFailedLinkPublishes(scope: UploadScope) {
  const failed = useLinkPublishStore.getState().records.filter((r) => r.status === 'failed' && inScope(r, scope));
  for (const r of failed) {
    patch(r.id, { status: 'running', errorDetail: null, createdAt: Date.now() });
    void run(r.id);
  }
}

/** 占位格「删除」：这个目标里失败的丢掉 */
export function clearFailedLinkPublishes(scope: UploadScope) {
  const { records } = useLinkPublishStore.getState();
  for (const r of records) if (r.status === 'failed' && inScope(r, scope)) hooksById.delete(r.id);
  useLinkPublishStore.setState({ records: records.filter((r) => !(r.status === 'failed' && inScope(r, scope))) });
}

/** 这个目标（主页 / 某合集）里的记录 */
export function useLinkPublishes(scope: UploadScope): LinkPublishRecord[] {
  const records = useLinkPublishStore((s) => s.records);
  const { userId, clusterId } = scope;
  return useMemo(() => (userId ? records.filter((r) => inScope(r, { userId, clusterId })) : EMPTY), [records, userId, clusterId]);
}
