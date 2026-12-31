/**
 * 【本版新增】聊天（参考版没有聊天，没有参考版模块可对照；docs/CHAT_PLAN.md C6）。
 * 服务端：server/src/graphql/chatSchema.ts（GraphQL）+ server/src/http/chatStream.ts（实时推送 /chat/stream）。
 * 一对一私信 + 群聊；消息只有文字和图片（一条最多一张）；撤回不限时；没有举报（用户 2026-11-23 定）。
 * C9（11-23 定）：引用回复、表情回应（固定 CHAT_REACTIONS）、@提及（群里）、编辑（自己的文字消息，不限时）、转发、消息搜索。
 */
import type { ImageSource } from './content';

/** 群人数上限（含创建者，用户 11-23 定；服务端 MAX_GROUP_MEMBERS） */
export const CHAT_MAX_GROUP_MEMBERS = 50;
/** 正文上限（trim 后，服务端 MAX_BODY_LENGTH） */
export const CHAT_MAX_BODY_LENGTH = 4000;
/** 正在输入：输入时最多每 3 秒发一次；对方 6 秒没再收到就当停了 */
export const CHAT_TYPING_THROTTLE_MS = 3000;
export const CHAT_TYPING_TTL_MS = 6000;
/** 会话列表 / 消息每页条数 */
export const CHAT_CONVERSATIONS_PAGE_SIZE = 20;
export const CHAT_MESSAGES_PAGE_SIZE = 30;
export const CHAT_SEARCH_PAGE_SIZE = 20;
/** 表情回应只有这几个（服务端 CHAT_REACTIONS 白名单，顺序就是长按菜单里的顺序） */
export const CHAT_REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍'] as const;
/** 跳到引用 / 搜索命中的原消息：没加载的往前翻页找，最多翻几页 */
export const CHAT_JUMP_MAX_PAGES = 10;

export type ChatUser = {
  id: string;
  username: string | null;
  name: string | null;
  avatar: ImageSource | null;
  /** Pro 有效（用户名后面画 PRO 徽章） */
  isPro: boolean;
};

export type ChatImage = { uri: string; width: number; height: number; blurhash: string | null };

/** 本地发送状态：sent = 服务端已存；sending / failed 是乐观消息（还没有服务端 id 和 seq） */
export type ChatMessageStatus = 'sent' | 'sending' | 'failed';

export type ChatMessage = {
  /** 服务端 id；乐观消息是 `local:<clientId>` */
  id: string;
  conversationId: string;
  /** 会话内单调递增；乐观消息为 0 */
  seq: number;
  senderId: string;
  /** 删号的人为 null */
  sender: ChatUser | null;
  /** 撤回的、纯图片的为空串 */
  body: string;
  image: ChatImage | null;
  clientId: string | null;
  createdAt: string;
  /** 非空 = 已撤回 */
  deletedAt: string | null;
  /** 非空 = 编辑过（气泡标「已编辑」） */
  editedAt: string | null;
  /** 引用的原消息（撤回的消息为 null） */
  replyTo: ChatReplyRef | null;
  /** 表情回应，按出现顺序 */
  reactions: ChatReaction[];
  /** 提及了谁（群里；正文里的「@昵称」按这些人的昵称高亮） */
  mentionUserIds: string[];
  /** 转发来的（不暴露来源会话） */
  forwarded: boolean;
  /** 转积分（2026-12-24，只在私信里）：发消息的人转给对方，整积分；不能撤回 / 转发 */
  transfer: { amount: number } | null;
  status: ChatMessageStatus;
  /** 乐观消息选的本地图片（发出去之前先显示它） */
  localImageUri?: string;
};

/** 引用的原消息：撤回了 deleted、excerpt 空；纯图片消息 isImage、excerpt 空 */
export type ChatReplyRef = { id: string; senderId: string; excerpt: string; isImage: boolean; isTransfer: boolean; deleted: boolean };

export type ChatReaction = { emoji: string; count: number; userIds: string[] };

/** 消息搜索的一条结果（消息 + 所在会话） */
export type ChatSearchHit = { message: ChatMessage; conversation: ChatConversation };

export type ChatRole = 'admin' | 'member';

export type ChatParticipant = {
  userId: string;
  /** 删号的人为 null */
  user: ChatUser | null;
  role: ChatRole;
  joinedAt: string;
  /** 读到哪条（seq，0 = 一条没读）；消息 seq ≤ 它就是这人读过 */
  lastReadSeq: number;
};

export type ChatConversation = {
  id: string;
  kind: 'direct' | 'group';
  /** 群名；私信为 null（界面用对方名字） */
  name: string | null;
  participants: ChatParticipant[];
  unreadCount: number;
  /** 0 = 还没有消息 */
  lastSeq: number;
  lastMessage: ChatMessage | null;
  lastActivityAt: string;
  /** 未读消息里有提及我的（会话行显示「[有人@你]」） */
  mentionedMe: boolean;
};

/** 实时事件（/chat/stream） */
export type ChatRealtimeEvent =
  | { type: 'message.created' | 'message.updated' | 'message.deleted'; conversationId: string; message: ChatMessage }
  /** 成员变动 / 改名：重拉这个会话 */
  | { type: 'conversation.changed'; conversationId: string }
  | { type: 'chat.read'; conversationId: string; userId: string; lastReadSeq: number }
  /** 正在输入（用户 11-23 定第一版要；在线状态不做） */
  | { type: 'chat.typing'; conversationId: string; userId: string }
  /** 拉黑 / 解除（userId 是对方）：刷新列表、开着的私信页关输入 */
  | { type: 'chat.blocked'; userId: string; blocked: boolean }
  /** 连接状态：每次 open 都要重拉会话列表和当前会话第一页（断线补漏只补一个会话） */
  | { type: 'connection'; state: 'open' | 'closed' };

/** 服务端错误 detail（server/src/modules/chat/service.ts CHAT_ERRORS），界面按它出文案 */
export type ChatErrorCode =
  | 'CHAT_BLOCKED'
  | 'CHAT_MEMBER_BLOCKED'
  | 'CHAT_GROUP_FULL'
  | 'CHAT_NOT_ADMIN'
  | 'CHAT_LAST_ADMIN'
  | 'CHAT_SEND_IN_PROGRESS'
  | 'BODY_TOO_LONG'
  | 'USER_NOT_FOUND'
  | 'CHAT_MESSAGE_DELETED'
  | 'CHAT_NOT_EDITABLE'
  | 'CHAT_BAD_REACTION'
  | 'NOT_FOUND';

export class ChatError extends Error {
  readonly code: ChatErrorCode | null;
  /** CHAT_MEMBER_BLOCKED：被拦下的人 */
  readonly userIds: string[];

  constructor(message: string, code: ChatErrorCode | null, userIds: string[] = []) {
    super(message);
    this.name = 'ChatError';
    this.code = code;
    this.userIds = userIds;
  }
}

/** 私信的对方 */
export function chatPeer(conversation: ChatConversation, myUserId: string): ChatParticipant | undefined {
  return conversation.kind === 'direct' ? conversation.participants.find((p) => p.userId !== myUserId) : undefined;
}
