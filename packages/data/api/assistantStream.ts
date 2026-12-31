/**
 * 【本版新增，2026-12-17】AI 助手一轮对话的流式客户端（服务端 server/src/http/assistantStream.ts，方案 docs/ASSISTANT_PLAN.md）。
 * 连接、身份、重试、断线判断在 eventStream.ts。
 *
 * - 事件：start → reasoning* → delta* → done（生图：start → image → done）；开始前被拒只有一个 fail { code, detail?, field? }。
 *   登录用户的对话中间可能有 action { id, name, status }（AI 起草了一张操作卡片 / 当场做完了一个操作，docs/ASSISTANT_PLAN.md 第 9 节）。
 *   联网时中间可能有 activity { kind }（正在搜 / 读网页）和 sources { sources }（目前全部来源）；请求里固定带 webSearch: true 表示认来源标记。
 * - 请求：mode chat（images = 附图的上传 id，识图）/ image（生图；images 一张 = 改图）；reuseImagesFrom = 重试时沿用那条用户消息的图。
 * - stop()：关掉连接，服务端收到断开就中止厂商请求、把已收到的部分存成 stopped。
 */
import type { AssistantSource } from '../queries/assistantQueries';
import { startEventStream, type StreamFailure } from './eventStream';

/** 胶囊 / 卡片进来的模式（同服务端 ASSISTANT_INTENTS） */
export type AssistantIntent = 'collect' | 'lookup' | 'delete_posts' | 'delete_account' | 'post' | 'article' | 'collection' | 'link';
/** AI 页的哪一页（同服务端 ASSISTANT_SPACES）：提问 / 发帖 / 私密 / 超管 */
export type AssistantSpace = 'ask' | 'post' | 'private' | 'admin';

export type AssistantStartEvent = { conversationId: string; title: string; userMessageId: string; messageId: string; userSeq: number; seq: number };
export type AssistantDoneEvent = { messageId: string; status: 'done' | 'stopped' | 'failed'; errorCode: string | null };
export type AssistantImageEvent = { images: { url: string; width: number; height: number }[] };
export type AssistantActionEvent = { id: string; name: string; status: string };

export type AssistantStreamInput = {
  conversationId: string | null;
  text: string;
  thinking: boolean;
  /** auto / fast / deep；null = 不发（接口不支持深度思考） */
  reasoning?: 'auto' | 'fast' | 'deep' | null;
  /** 选的模型；null = 默认 */
  model?: string | null;
  mode?: 'chat' | 'image';
  /** 附图的上传 id（purpose ASSISTANT） */
  images?: string[];
  reuseImagesFrom?: string | null;
  /** 带站内元素的图（首页帖子菜单「AI 分析」，2026-12-18）；服务端按能不能看判、复制一份 */
  elementIds?: string[];
  /** 帖子页 AI 面板接着问：新对话开头先放这条帖子和它的解析（2026-12-22）；接着聊的不带 */
  post?: { elementId: string; lang: string } | null;
  /** 从胶囊 / 卡片进来 */
  intent?: AssistantIntent | null;
  /** 新对话归哪一页；接着聊的服务端不看 */
  space: AssistantSpace;
};
export type AssistantFailure = StreamFailure;

export type AssistantStreamHandlers = {
  onStart: (e: AssistantStartEvent) => void;
  onReasoning: (text: string) => void;
  onDelta: (text: string) => void;
  onImage: (e: AssistantImageEvent) => void;
  onAction: (e: AssistantActionEvent) => void;
  onActivity: (kind: 'search' | 'read') => void;
  onSources: (sources: AssistantSource[]) => void;
  onDone: (e: AssistantDoneEvent) => void;
  onFail: (e: AssistantFailure) => void;
};

const EVENTS = ['start', 'reasoning', 'delta', 'image', 'action', 'activity', 'sources', 'done'] as const;

/** 发一轮；返回 stop()（停止 = 断开连接） */
export function startAssistantStream(input: AssistantStreamInput, handlers: AssistantStreamHandlers): { stop: () => void } {
  return startEventStream({
    path: '/assistant/stream',
    body: {
      conversationId: input.conversationId,
      text: input.text,
      thinking: input.thinking,
      reasoning: input.reasoning ?? null,
      model: input.model ?? null,
      mode: input.mode ?? 'chat',
      images: input.images ?? [],
      reuseImagesFrom: input.reuseImagesFrom ?? null,
      // 只在有时才带：老服务端不认这个字段
      ...(input.elementIds && input.elementIds.length > 0 ? { elementIds: input.elementIds } : null),
      ...(input.post ? { post: input.post } : null),
      intent: input.intent ?? null,
      space: input.space,
      webSearch: true,
    },
    events: EVENTS,
    doneEvent: 'done',
    onEvent: (name, data) => {
      if (name === 'start') handlers.onStart(data as AssistantStartEvent);
      else if (name === 'reasoning') handlers.onReasoning(String(data.text ?? ''));
      else if (name === 'delta') handlers.onDelta(String(data.text ?? ''));
      else if (name === 'image') handlers.onImage(data as unknown as AssistantImageEvent);
      else if (name === 'action') handlers.onAction(data as AssistantActionEvent);
      else if (name === 'activity') handlers.onActivity(data.kind === 'read' ? 'read' : 'search');
      else if (name === 'sources') handlers.onSources(Array.isArray(data.sources) ? (data.sources as AssistantSource[]) : []);
      else handlers.onDone(data as AssistantDoneEvent);
    },
    onFail: handlers.onFail,
  });
}
