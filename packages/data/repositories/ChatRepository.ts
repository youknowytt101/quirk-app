/**
 * 【本版新增】聊天仓储（参考版没有聊天；docs/CHAT_PLAN.md C6）。api 实现走 GraphQL + /chat/stream。
 * 失败抛 ChatError（code 是服务端 detail），网络类错误照旧抛 ApiError。
 */
import type { ChatConversation, ChatMessage, ChatRealtimeEvent, ChatRole, ChatSearchHit } from '../models/chat';
import type { Page } from '../models/feed';

export type SendChatMessageInput = {
  conversationId: string;
  /** 可空（只发图） */
  body: string;
  /** 前端生成；乐观显示对账、服务端去重（同一个重发返回原消息） */
  clientId: string;
  /** 本地图片（相册选的 file:// / content://）；仓储负责上传 */
  imageUri?: string | null;
  /** 引用回复：同会话里的一条消息 */
  replyToMessageId?: string | null;
  /** @提及（群里）：正文里的「@昵称」由输入框写好 */
  mentionUserIds?: string[] | null;
};

export interface ChatRepository {
  /** 我的会话，按最近活动倒序；服务端过滤了拉黑的私信和空私信，一页可能不满，按 nextCursor 继续拉 */
  getConversations(cursor: string | null): Promise<Page<ChatConversation>>;
  getConversation(conversationId: string): Promise<ChatConversation>;
  /** 消息，新到旧；cursor 是上一页的 nextCursor */
  getMessages(conversationId: string, cursor: string | null): Promise<Page<ChatMessage>>;
  /** 底栏角标 */
  getUnreadTotal(): Promise<number>;

  /** 找或建私信 */
  startDirect(userId: string): Promise<ChatConversation>;
  createGroup(name: string | null, userIds: string[]): Promise<ChatConversation>;
  renameGroup(conversationId: string, name: string | null): Promise<ChatConversation>;
  addMembers(conversationId: string, userIds: string[]): Promise<ChatConversation>;
  removeMember(conversationId: string, userId: string): Promise<ChatConversation>;
  leaveGroup(conversationId: string): Promise<void>;
  setMemberRole(conversationId: string, userId: string, role: ChatRole): Promise<ChatConversation>;

  sendMessage(input: SendChatMessageInput): Promise<ChatMessage>;
  /** 私信里转积分（整积分）；clientId 重发返回原消息、不再扣。失败抛 ApiError（detail 见 creditErrorOf） */
  sendTransfer(conversationId: string, amount: number, clientId: string): Promise<ChatMessage>;
  /** 标已读到 messageId（只进不退）；返回更新后的会话（unreadCount） */
  markRead(conversationId: string, messageId: string): Promise<ChatConversation>;
  /** 删除聊天（只对自己清空、标已读；对方再发消息会话回来，只有新消息） */
  clearConversation(conversationId: string): Promise<void>;
  /** 撤回自己的消息 */
  retractMessage(messageId: string): Promise<ChatMessage>;
  /** 正在输入（其他成员实时收到；节流在 chatStore） */
  sendTyping(conversationId: string): Promise<void>;

  // ---- C9 ----
  /** 编辑自己的文字消息；mentionUserIds 不传保留原来的 */
  editMessage(messageId: string, body: string, mentionUserIds?: string[] | null): Promise<ChatMessage>;
  /** 加 / 撤表情回应（只认 CHAT_REACTIONS） */
  setReaction(messageId: string, emoji: string, on: boolean): Promise<ChatMessage>;
  /** 转发一条到别的会话 */
  forwardMessage(messageId: string, toConversationId: string): Promise<ChatMessage>;
  /** 搜消息（子串、新到旧）；cursor 是上一页的 nextCursor */
  searchMessages(query: string, cursor: string | null): Promise<Page<ChatSearchHit>>;

  /**
   * 实时事件。第一个订阅者连上、最后一个退订时断开（/chat/stream）。
   * 断线自动重连（随机退避）；每次重新连上发 { type: 'connection', state: 'open' }，订阅方据此重拉。
   */
  subscribe(listener: (event: ChatRealtimeEvent) => void): () => void;
  /** App 回前台 / 令牌刷新后调：断开重连（安卓切后台会杀长连接） */
  reconnect(): void;
}
