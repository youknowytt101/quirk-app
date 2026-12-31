/**
 * 【本版新增，2026-12-17】AI 助手的读写（服务端 server/src/graphql/assistantSchema.ts，方案 docs/ASSISTANT_PLAN.md）：
 * 额度现状、历史对话列表（游标分页）、一页消息、改名 / 删除。一轮对话本身走流式接口（api/assistantStream.ts），状态在 state/assistantStore.ts。
 * 自带接口设置的读写也在这里（设置页用）。
 * AI 操作（2026-12-17，docs/ASSISTANT_PLAN.md 第 9 节）：消息上的操作卡片、确认 / 拒绝 / 撤销、权限设置。
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  AssistantActionDocument,
  AssistantConversationsDocument,
  AssistantMessagesDocument,
  AssistantModelsDocument,
  AssistantPermissionsDocument,
  AssistantProviderDocument,
  AssistantStatusDocument,
  DeleteAllAssistantConversationsDocument,
  DeleteAssistantConversationDocument,
  RateAssistantMessageDocument,
  ReportAssistantMessageDocument,
  ReportPostAnalysisDocument,
  DecideAssistantActionDocument,
  RemoveAssistantProviderDocument,
  RenameAssistantConversationDocument,
  SaveAssistantProviderDocument,
  SetAssistantPermissionDocument,
  TestAssistantProviderDocument,
  UndoAssistantActionDocument,
} from '../api/documents';
import type { AssistantSpace } from '../api/assistantStream';
import { gql } from '../api/graphqlClient';

export type AssistantStatus = {
  available: boolean;
  source: 'PLATFORM' | 'OWN' | null;
  isGuest: boolean;
  thinkingSupported: boolean;
  /** 只能用快速模式（用平台接口的游客和免费用户） */
  fastOnly: boolean;
  /** 每天上限；null = 不限 */
  chatLimit: number | null;
  chatUsed: number;
  /** 能生成 / 编辑图片（游客为 false：要先登录） */
  imageAvailable: boolean;
  imageLimit: number | null;
  imageUsed: number;
  resetsAt: string;
  ownProviderSupported: boolean;
  ownProviderBroken: boolean;
};

export type AssistantMessageStatus = 'sending' | 'streaming' | 'done' | 'stopped' | 'failed';

/** 消息里的一张图：服务端签名地址，或刚选的本地图（乐观插入时，uri 是本地文件） */
export type AssistantImage = { uri: string; width: number; height: number };

/** 回答引用的网页；n 是正文里 [n] 的编号（服务端 modules/assistant/webSearch.ts） */
export type AssistantSource = { n: number; url: string; title: string; site: string };

export type AssistantMessage = {
  /** 列表里认行用：本地发送时定下，换成服务端 id 后不变；从服务端加载的就是 id */
  key: string;
  id: string;
  /** 服务端的序号；本地乐观插入、还没收到 start 时为 null */
  seq: number | null;
  role: 'user' | 'assistant';
  /** text = 对话（含识图）；image = 生图 / 改图的一轮 */
  kind: 'text' | 'image';
  content: string;
  /** 用户消息的附图 / 助手消息生成的图 */
  images: AssistantImage[];
  reasoning: string;
  status: AssistantMessageStatus;
  errorCode: string | null;
  /** 用户对这条回答的评价（2026-12-18）：1 赞、-1 踩；没评 / 本地还没收到的为空 */
  rating?: 1 | -1 | null;
  /** 联网回答的来源 */
  sources: AssistantSource[];
  /** 正在搜 / 正在读网页（只在流式回答中，下一段字到了就清掉） */
  activity?: 'search' | 'read' | null;
  /** 这一轮 AI 做的操作（操作卡片） */
  actions: AssistantAction[];
};

export type AssistantActionStatus = 'pending' | 'running' | 'done' | 'failed' | 'denied' | 'undoing' | 'undone';

/** 操作卡片上的一个元素（合集操作涉及的）；url 为 null = 没权限看原图 */
export type AssistantActionElement = { id: string; url: string | null; width: number; height: number; blurHash: string | null; nsfw: string | null };

/**
 * AI 做的一个操作（服务端 modules/assistant/actions.ts）。name：create_post / create_collection / add_to_collection / open_page。
 * args / result 是动作自己的字段（服务端 assistantSchema.ts AssistantAction 的说明）
 */
export type AssistantAction = {
  id: string;
  name: string;
  group: string;
  status: AssistantActionStatus;
  errorCode: string | null;
  args: Record<string, unknown>;
  result: Record<string, unknown> | null;
  canUndo: boolean;
  images: AssistantImage[];
  elements: AssistantActionElement[];
};

type ActionDto = {
  id: string;
  name: string;
  group: string;
  status: string;
  errorCode: string | null;
  args: string;
  result: string | null;
  canUndo: boolean;
  images: { url: string; width: number; height: number }[];
  elements: {
    id: string;
    media?: { url: string | null; width: number | null; height: number | null; blurHash: string | null; notSafeForWorkStatus: string | null } | null;
  }[];
};

const ACTION_STATUSES: AssistantActionStatus[] = ['pending', 'running', 'done', 'failed', 'denied', 'undoing', 'undone'];

const parseJson = (raw: string | null): Record<string, unknown> | null => {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

export const toAction = (a: ActionDto): AssistantAction => ({
  id: a.id,
  name: a.name,
  group: a.group,
  status: ACTION_STATUSES.find((s) => s === a.status.toLowerCase()) ?? 'done',
  errorCode: a.errorCode,
  args: parseJson(a.args) ?? {},
  result: parseJson(a.result),
  canUndo: a.canUndo,
  images: a.images.map((i) => ({ uri: i.url, width: i.width, height: i.height })),
  elements: a.elements.map((e) => ({
    id: e.id,
    url: e.media?.url ?? null,
    width: e.media?.width ?? 1,
    height: e.media?.height ?? 1,
    blurHash: e.media?.blurHash ?? null,
    nsfw: e.media?.notSafeForWorkStatus ?? null,
  })),
});

export type AssistantConversation = { id: string; title: string; updatedAt: string; space: AssistantSpace };
type ConversationDto = Omit<AssistantConversation, 'space'> & { space: string };

const SPACES: AssistantSpace[] = ['ask', 'post', 'private', 'admin'];
const toConversation = (c: ConversationDto): AssistantConversation => ({ ...c, space: SPACES.find((s) => s === c.space.toLowerCase()) ?? 'ask' });

type MessageDto = {
  id: string;
  seq: number;
  role: string;
  kind: string;
  content: string;
  reasoning: string;
  status: string;
  errorCode: string | null;
  rating?: number | null;
  sources?: AssistantSource[];
  images: { url: string; width: number; height: number }[];
  actions?: ActionDto[];
};

const STATUSES: AssistantMessageStatus[] = ['done', 'stopped', 'failed'];

const toMessage = (m: MessageDto): AssistantMessage => ({
  key: m.id,
  id: m.id,
  seq: m.seq,
  role: m.role === 'ASSISTANT' ? 'assistant' : 'user',
  kind: m.kind === 'IMAGE' ? 'image' : 'text',
  content: m.content,
  images: m.images.map((i) => ({ uri: i.url, width: i.width, height: i.height })),
  reasoning: m.reasoning,
  // 从服务端读回来的不会是这个客户端正在收的回答：还停在 streaming 的（服务重启、别的设备在收）按 stopped 显示；不认识的按 done
  status: m.status === 'STREAMING' ? 'stopped' : (STATUSES.find((s) => s === m.status.toLowerCase()) ?? 'done'),
  errorCode: m.errorCode,
  rating: m.rating === 1 || m.rating === -1 ? m.rating : null,
  sources: m.sources ?? [],
  actions: (m.actions ?? []).map(toAction),
});

export async function fetchAssistantStatus(): Promise<AssistantStatus> {
  const data = await gql<{ assistantStatus: AssistantStatus }>(AssistantStatusDocument);
  return data.assistantStatus;
}

/** AI 页能选的模型（proOnly = 只有 Pro 能用；rate = 积分倍率，自带接口不扣积分为 0） */
export type AssistantModel = { id: string; isDefault: boolean; proOnly: boolean; rate: number };

export async function fetchAssistantModels(): Promise<AssistantModel[]> {
  const data = await gql<{ assistantModels: AssistantModel[] }>(AssistantModelsDocument);
  return data.assistantModels;
}

export async function fetchAssistantMessages(conversationId: string, beforeSeq?: number | null) {
  const data = await gql<{
    assistantMessages: { conversation: ConversationDto; items: MessageDto[]; hasMore: boolean };
  }>(AssistantMessagesDocument, { conversationId, beforeSeq: beforeSeq ?? null, limit: 30 });
  const page = data.assistantMessages;
  return { conversation: toConversation(page.conversation), items: page.items.map(toMessage), hasMore: page.hasMore };
}

/** 评价一条回答：1 赞、-1 踩、0 取消 */
export async function rateAssistantMessage(id: string, rating: 1 | -1 | 0): Promise<void> {
  await gql(RateAssistantMessageDocument, { id, rating });
}

/** 举报 AI 回答的理由（同服务端 modules/assistant/answerReports.ts）；other 要写说明 */
export const ANSWER_REPORT_REASONS = ['offensive', 'nudity', 'violence', 'false', 'other'] as const;
export type AnswerReportReason = (typeof ANSWER_REPORT_REASONS)[number];

/** 举报对话里的一条回答；游客也能用 */
export async function reportAssistantAnswer(id: string, reason: AnswerReportReason, comment?: string): Promise<void> {
  await gql(ReportAssistantMessageDocument, { id, reason, comment: comment ?? null });
}

/** 举报帖子页的 AI 解析（要登录） */
export async function reportPostAnalysis(elementId: string, lang: string, reason: AnswerReportReason, comment?: string): Promise<void> {
  await gql(ReportPostAnalysisDocument, { elementId, lang, reason, comment: comment ?? null });
}

export async function deleteAssistantConversation(id: string): Promise<void> {
  await gql(DeleteAssistantConversationDocument, { id });
}

export async function deleteAllAssistantConversations(): Promise<void> {
  await gql(DeleteAllAssistantConversationsDocument, {});
}

export async function renameAssistantConversation(id: string, title: string): Promise<AssistantConversation> {
  const data = await gql<{ assistant: { renameConversation: ConversationDto } }>(RenameAssistantConversationDocument, { id, title });
  return toConversation(data.assistant.renameConversation);
}

/** 历史对话列表：打开时拉第一页，到底翻页；删除先从列表拿掉，失败重拉 */
export function useAssistantConversations(enabled: boolean) {
  const [items, setItems] = useState<AssistantConversation[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const loading = useRef(false);

  const load = useCallback(async (after: string | null) => {
    if (loading.current) return;
    loading.current = true;
    try {
      const data = await gql<{ assistantConversations: { items: ConversationDto[]; nextCursor: string | null } }>(AssistantConversationsDocument, {
        cursor: after,
        limit: 20,
      });
      const page = data.assistantConversations;
      const next = page.items.map(toConversation);
      setItems((prev) => (after ? [...(prev ?? []), ...next] : next));
      setCursor(page.nextCursor);
      setError(false);
    } catch {
      setError(true);
      setItems((prev) => prev ?? []);
    } finally {
      loading.current = false;
    }
  }, []);

  useEffect(() => {
    if (enabled) void load(null);
  }, [enabled, load]);

  const loadMore = useCallback(() => {
    if (cursor) void load(cursor);
  }, [cursor, load]);

  // 先从列表拿掉；失败就从第一页重拉（不整表还原：期间翻过的页、别的删除会被冲掉）
  const remove = useCallback(
    async (id: string) => {
      setItems((prev) => prev?.filter((c) => c.id !== id) ?? prev);
      try {
        await deleteAssistantConversation(id);
      } catch (e) {
        void load(null);
        throw e;
      }
    },
    [load],
  );

  const removeAll = useCallback(async () => {
    setItems([]);
    setCursor(null);
    try {
      await deleteAllAssistantConversations();
    } catch (e) {
      void load(null);
      throw e;
    }
  }, [load]);

  return { items, error, hasMore: cursor != null, loadMore, refresh: () => load(null), remove, removeAll };
}

// ---- 自带接口（设置页） ----

export type AssistantProviderSettings = {
  enabled: boolean;
  baseUrl: string;
  dialect: 'OPENAI' | 'DEEPSEEK';
  chatModel: string;
  visionModel: string | null;
  /** 生图 / 改图模型；空 = 生图用平台的 */
  imageModel: string | null;
  apiKeyHint: string;
};

export type AssistantProviderInput = Omit<AssistantProviderSettings, 'apiKeyHint'> & { apiKey: string | null };

export async function fetchAssistantProvider(): Promise<AssistantProviderSettings | null> {
  const data = await gql<{ assistantProvider: AssistantProviderSettings | null }>(AssistantProviderDocument);
  return data.assistantProvider;
}

export async function saveAssistantProvider(input: AssistantProviderInput): Promise<AssistantProviderSettings> {
  const data = await gql<{ assistant: { saveProvider: AssistantProviderSettings } }>(SaveAssistantProviderDocument, { input });
  return data.assistant.saveProvider;
}

export async function removeAssistantProvider(): Promise<void> {
  await gql(RemoveAssistantProviderDocument, {});
}

/** 测试连接；通了返回 null，否则返回失败代码 */
export async function testAssistantProvider(input: { baseUrl: string; apiKey: string | null }): Promise<string | null> {
  const data = await gql<{ assistant: { testProvider: { ok: boolean; errorCode: string | null } } }>(TestAssistantProviderDocument, { input });
  return data.assistant.testProvider.ok ? null : (data.assistant.testProvider.errorCode ?? 'UPSTREAM_ERROR');
}

// ---- AI 操作（docs/ASSISTANT_PLAN.md 第 9 节） ----

export async function fetchAssistantAction(id: string): Promise<AssistantAction> {
  const data = await gql<{ assistantAction: ActionDto }>(AssistantActionDocument, { id });
  return toAction(data.assistantAction);
}

/** 卡片上点 允许 / 始终允许 / 拒绝；edits 是卡片上改过的参数（字段按动作） */
export async function decideAssistantAction(
  id: string,
  decision: 'ALLOW' | 'ALWAYS' | 'DENY',
  edits?: Record<string, unknown> | null,
): Promise<AssistantAction> {
  const data = await gql<{ assistant: { decideAction: ActionDto } }>(DecideAssistantActionDocument, {
    id,
    decision,
    edits: edits && Object.keys(edits).length > 0 ? JSON.stringify(edits) : null,
  });
  return toAction(data.assistant.decideAction);
}

export async function undoAssistantAction(id: string): Promise<AssistantAction> {
  const data = await gql<{ assistant: { undoAction: ActionDto } }>(UndoAssistantActionDocument, { id });
  return toAction(data.assistant.undoAction);
}

export type AssistantPermissionGroup = 'READ' | 'POST' | 'COLLECTION' | 'LINK';
export type AssistantPermissionMode = 'ASK' | 'ALLOW' | 'DENY';
export type AssistantPermission = { group: AssistantPermissionGroup; mode: AssistantPermissionMode; modes: AssistantPermissionMode[] };

export async function fetchAssistantPermissions(): Promise<AssistantPermission[]> {
  const data = await gql<{ assistantPermissions: AssistantPermission[] }>(AssistantPermissionsDocument);
  return data.assistantPermissions;
}

export async function setAssistantPermission(group: AssistantPermissionGroup, mode: AssistantPermissionMode): Promise<AssistantPermission> {
  const data = await gql<{ assistant: { setPermission: AssistantPermission } }>(SetAssistantPermissionDocument, { group, mode });
  return data.assistant.setPermission;
}
