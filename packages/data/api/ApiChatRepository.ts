/**
 * 【本版新增】聊天 API 实现（参考版没有聊天；docs/CHAT_PLAN.md C6）。GraphQL 见 documents/own.ts 的 Chat* Document，实时见 chatRealtime.ts。
 * 服务端错误的 detail（CHAT_BLOCKED 等）换成 ChatError，界面按 code 出文案。
 */
import {
  CHAT_CONVERSATIONS_PAGE_SIZE,
  CHAT_MESSAGES_PAGE_SIZE,
  CHAT_SEARCH_PAGE_SIZE,
  ChatError,
  type ChatErrorCode,
  type ChatRealtimeEvent,
  type ChatRole,
} from '../models/chat';
import type { ChatRepository, SendChatMessageInput } from '../repositories/ChatRepository';
import { ApiError } from './apiError';
import { mapChatConversation, mapChatMessage, type ChatConversationDto, type ChatMessageDto } from './chatMappers';
import { ChatRealtime } from './chatRealtime';
import { gql } from './graphqlClient';
import {
  AddChatReactionDocument,
  AddGroupChatMembersDocument,
  CreateGroupChatDocument,
  EditChatMessageDocument,
  ForwardChatMessageDocument,
  GetChatConversationDocument,
  GetChatConversationsDocument,
  GetChatMessagesDocument,
  GetChatUnreadTotalDocument,
  LeaveGroupChatDocument,
  ClearChatConversationDocument,
  MarkChatReadDocument,
  RemoveChatReactionDocument,
  RemoveGroupChatMemberDocument,
  RenameGroupChatDocument,
  RetractChatMessageDocument,
  SearchChatMessagesDocument,
  SendChatMessageDocument,
  SendCreditTransferDocument,
  SendChatTypingDocument,
  SetGroupChatMemberRoleDocument,
  StartDirectChatDocument,
} from './documents';
import { uploadImage } from './upload';

const KNOWN_CODES = new Set<string>([
  'CHAT_BLOCKED',
  'CHAT_MEMBER_BLOCKED',
  'CHAT_GROUP_FULL',
  'CHAT_NOT_ADMIN',
  'CHAT_LAST_ADMIN',
  'CHAT_SEND_IN_PROGRESS',
  'BODY_TOO_LONG',
  'USER_NOT_FOUND',
  'CHAT_MESSAGE_DELETED',
  'CHAT_NOT_EDITABLE',
  'CHAT_BAD_REACTION',
]);

/** GraphQL 业务错误 → ChatError；网络 / 登录类原样抛 */
export function toChatError(e: unknown): unknown {
  if (!(e instanceof ApiError) || e.kind !== 'graphql') return e;
  const ext = e.graphQLErrors[0]?.extensions ?? {};
  const detail = typeof ext.detail === 'string' ? ext.detail : null;
  const code: ChatErrorCode | null = detail && KNOWN_CODES.has(detail) ? (detail as ChatErrorCode) : ext.code === 'NOT_FOUND' ? 'NOT_FOUND' : null;
  const userIds = Array.isArray(ext.userIds) ? ext.userIds.filter((x): x is string => typeof x === 'string') : [];
  return new ChatError(e.message, code, userIds);
}

async function call<T>(document: string, variables?: Record<string, unknown>): Promise<T> {
  try {
    return await gql<T>(document, variables);
  } catch (e) {
    throw toChatError(e);
  }
}

type ConvPage = { items: ChatConversationDto[]; nextCursor: string | null };
type MsgPage = { items: ChatMessageDto[]; nextCursor: string | null };

export class ApiChatRepository implements ChatRepository {
  private realtime = new ChatRealtime();

  async getConversations(cursor: string | null) {
    const data = await call<{ chatConversations: ConvPage }>(GetChatConversationsDocument, { first: CHAT_CONVERSATIONS_PAGE_SIZE, after: cursor });
    return { items: data.chatConversations.items.map(mapChatConversation), nextCursor: data.chatConversations.nextCursor };
  }

  async getConversation(conversationId: string) {
    const data = await call<{ chatConversation: ChatConversationDto }>(GetChatConversationDocument, { id: conversationId });
    return mapChatConversation(data.chatConversation);
  }

  async getMessages(conversationId: string, cursor: string | null) {
    const data = await call<{ chatMessages: MsgPage }>(GetChatMessagesDocument, { conversationId, first: CHAT_MESSAGES_PAGE_SIZE, before: cursor });
    return { items: data.chatMessages.items.map(mapChatMessage), nextCursor: data.chatMessages.nextCursor };
  }

  async getUnreadTotal() {
    return (await call<{ chatUnreadTotal: number }>(GetChatUnreadTotalDocument)).chatUnreadTotal;
  }

  async startDirect(userId: string) {
    return mapChatConversation((await call<{ startDirectChat: ChatConversationDto }>(StartDirectChatDocument, { userId })).startDirectChat);
  }

  async createGroup(name: string | null, userIds: string[]) {
    return mapChatConversation((await call<{ createGroupChat: ChatConversationDto }>(CreateGroupChatDocument, { name, userIds })).createGroupChat);
  }

  async renameGroup(conversationId: string, name: string | null) {
    return mapChatConversation((await call<{ renameGroupChat: ChatConversationDto }>(RenameGroupChatDocument, { conversationId, name })).renameGroupChat);
  }

  async addMembers(conversationId: string, userIds: string[]) {
    return mapChatConversation(
      (await call<{ addGroupChatMembers: ChatConversationDto }>(AddGroupChatMembersDocument, { conversationId, userIds })).addGroupChatMembers,
    );
  }

  async removeMember(conversationId: string, userId: string) {
    return mapChatConversation(
      (await call<{ removeGroupChatMember: ChatConversationDto }>(RemoveGroupChatMemberDocument, { conversationId, userId })).removeGroupChatMember,
    );
  }

  async leaveGroup(conversationId: string) {
    await call(LeaveGroupChatDocument, { conversationId });
  }

  async setMemberRole(conversationId: string, userId: string, role: ChatRole) {
    return mapChatConversation(
      (
        await call<{ setGroupChatMemberRole: ChatConversationDto }>(SetGroupChatMemberRoleDocument, {
          conversationId,
          userId,
          role: role === 'admin' ? 'ADMIN' : 'MEMBER',
        })
      ).setGroupChatMemberRole,
    );
  }

  async sendMessage(input: SendChatMessageInput) {
    const imageUploadId = input.imageUri ? await uploadImage(input.imageUri, 'CHAT') : null;
    const data = await call<{ sendChatMessage: ChatMessageDto }>(SendChatMessageDocument, {
      conversationId: input.conversationId,
      body: input.body,
      clientId: input.clientId,
      imageUploadId,
      replyToMessageId: input.replyToMessageId ?? null,
      mentionUserIds: input.mentionUserIds?.length ? input.mentionUserIds : null,
    });
    return mapChatMessage(data.sendChatMessage);
  }

  async sendTransfer(conversationId: string, amount: number, clientId: string) {
    // 不走 call：错误是积分的（creditErrorOf），不是 ChatError
    const data = await gql<{ sendCreditTransfer: ChatMessageDto }>(SendCreditTransferDocument, { conversationId, amount, clientId });
    return mapChatMessage(data.sendCreditTransfer);
  }

  async editMessage(messageId: string, body: string, mentionUserIds?: string[] | null) {
    const data = await call<{ editChatMessage: ChatMessageDto }>(EditChatMessageDocument, { messageId, body, mentionUserIds: mentionUserIds ?? null });
    return mapChatMessage(data.editChatMessage);
  }

  async setReaction(messageId: string, emoji: string, on: boolean) {
    if (on) return mapChatMessage((await call<{ addChatReaction: ChatMessageDto }>(AddChatReactionDocument, { messageId, emoji })).addChatReaction);
    return mapChatMessage((await call<{ removeChatReaction: ChatMessageDto }>(RemoveChatReactionDocument, { messageId, emoji })).removeChatReaction);
  }

  async forwardMessage(messageId: string, toConversationId: string) {
    return mapChatMessage((await call<{ forwardChatMessage: ChatMessageDto }>(ForwardChatMessageDocument, { messageId, toConversationId })).forwardChatMessage);
  }

  async searchMessages(query: string, cursor: string | null) {
    const data = await call<{ searchChatMessages: { items: { message: ChatMessageDto; conversation: ChatConversationDto }[]; nextCursor: string | null } }>(
      SearchChatMessagesDocument,
      { query, first: CHAT_SEARCH_PAGE_SIZE, after: cursor },
    );
    return {
      items: data.searchChatMessages.items.map((h) => ({ message: mapChatMessage(h.message), conversation: mapChatConversation(h.conversation) })),
      nextCursor: data.searchChatMessages.nextCursor,
    };
  }

  async markRead(conversationId: string, messageId: string) {
    return mapChatConversation((await call<{ markChatRead: ChatConversationDto }>(MarkChatReadDocument, { conversationId, messageId })).markChatRead);
  }

  async clearConversation(conversationId: string) {
    await call(ClearChatConversationDocument, { conversationId });
  }

  async retractMessage(messageId: string) {
    return mapChatMessage((await call<{ retractChatMessage: ChatMessageDto }>(RetractChatMessageDocument, { messageId })).retractChatMessage);
  }

  async sendTyping(conversationId: string) {
    await call(SendChatTypingDocument, { conversationId });
  }

  subscribe(listener: (event: ChatRealtimeEvent) => void) {
    return this.realtime.subscribe(listener);
  }

  reconnect() {
    this.realtime.reconnect();
  }
}
