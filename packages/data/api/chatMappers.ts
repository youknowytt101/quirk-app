/**
 * 【本版新增】聊天 DTO → 模型（docs/CHAT_PLAN.md C6）。GraphQL（documents/own.ts 的 Chat*Fields）和实时流（chatRealtime.ts）共用：
 * 服务端两边推的是同一个形状（server/src/modules/chat/payload.ts），只是流里的发送者用 name、GraphQL 用 fullName。
 */
import type { ChatConversation, ChatMessage, ChatParticipant, ChatUser } from '../models/chat';
import { imageFromUrl } from './mappers';

export type ChatUserDto = {
  id: string;
  username?: string | null;
  fullName?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  isPremium?: boolean | null;
};

export type ChatMessageDto = {
  id: string;
  conversationId: string;
  seq: number;
  senderId: string;
  sender?: ChatUserDto | null;
  body: string;
  images?: { url: string; width: number; height: number; blurhash?: string | null }[] | null;
  clientId?: string | null;
  createdAt: string;
  deletedAt?: string | null;
  editedAt?: string | null;
  replyTo?: { id: string; senderId: string; excerpt: string; isImage: boolean; isTransfer?: boolean; deleted: boolean } | null;
  reactions?: { emoji: string; count: number; userIds: string[] }[] | null;
  mentionUserIds?: string[] | null;
  forwarded?: boolean | null;
  transfer?: { amount: number } | null;
};

export type ChatParticipantDto = { userId: string; role: 'ADMIN' | 'MEMBER'; joinedAt: string; lastReadSeq: number; user?: ChatUserDto | null };

export type ChatConversationDto = {
  id: string;
  kind: 'DIRECT' | 'GROUP';
  name?: string | null;
  unreadCount: number;
  lastSeq: number;
  lastActivityAt: string;
  participants: ChatParticipantDto[];
  lastMessage?: ChatMessageDto | null;
  mentionedMe?: boolean | null;
};

export function mapChatUser(u: ChatUserDto | null | undefined): ChatUser | null {
  if (!u) return null;
  return { id: u.id, username: u.username ?? null, name: u.fullName ?? u.name ?? null, avatar: imageFromUrl(u.avatarUrl), isPro: u.isPremium === true };
}

export function mapChatMessage(m: ChatMessageDto): ChatMessage {
  const img = m.images?.[0];
  return {
    id: m.id,
    conversationId: m.conversationId,
    seq: Number(m.seq),
    senderId: m.senderId,
    sender: mapChatUser(m.sender),
    body: m.body ?? '',
    image: img ? { uri: img.url, width: img.width, height: img.height, blurhash: img.blurhash ?? null } : null,
    clientId: m.clientId ?? null,
    createdAt: m.createdAt,
    deletedAt: m.deletedAt ?? null,
    editedAt: m.editedAt ?? null,
    replyTo: m.replyTo ? { ...m.replyTo, isTransfer: m.replyTo.isTransfer === true } : null,
    reactions: (m.reactions ?? []).map((r) => ({ emoji: r.emoji, count: Number(r.count) || 0, userIds: [...r.userIds] })),
    mentionUserIds: [...(m.mentionUserIds ?? [])],
    forwarded: m.forwarded === true,
    transfer: m.transfer ? { amount: m.transfer.amount } : null,
    status: 'sent',
  };
}

const mapParticipant = (p: ChatParticipantDto): ChatParticipant => ({
  userId: p.userId,
  user: mapChatUser(p.user),
  role: p.role === 'ADMIN' ? 'admin' : 'member',
  joinedAt: p.joinedAt,
  lastReadSeq: Number(p.lastReadSeq) || 0,
});

export function mapChatConversation(c: ChatConversationDto): ChatConversation {
  return {
    id: c.id,
    kind: c.kind === 'GROUP' ? 'group' : 'direct',
    name: c.name ?? null,
    participants: c.participants.map(mapParticipant),
    unreadCount: c.unreadCount,
    lastSeq: Number(c.lastSeq) || 0,
    lastMessage: c.lastMessage ? mapChatMessage(c.lastMessage) : null,
    lastActivityAt: c.lastActivityAt,
    mentionedMe: c.mentionedMe === true,
  };
}
