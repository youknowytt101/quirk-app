/**
 * 元素组（2026-11-25，参考版 schema ElementTile.group { id members primaryElementId }，参考版客户端还没用；api/documents/own.ts ElementGroupMembers）：
 * 一条推文 / 一次多选上传的几张，每张是独立元素。元素页按组左右滑，从当前这张开始。
 * 纯函数，不引原生模块（scripts/test/elementGroup.test.mjs 直接测）。
 */
import type { ElementDetails } from '../models/element';

type GroupMemberDto = { id: string; media?: { url?: string | null } | null };

export type ElementGroupMembersData = {
  elementView: {
    element: {
      id: string;
      group?: { id: string; primaryElementId: string; members: GroupMemberDto[] } | null;
    };
  } | null;
};

/** 组里只有它自己一张看得见、它不在成员里、或者是文字元素时不改；视频元素只记评论归哪个元素 */
export function applyElementGroup(details: ElementDetails, data: ElementGroupMembersData | null): ElementDetails {
  const group = data?.elementView?.element.group;
  if (group == null || details.text != null) return details;
  const head = group.members.length > 1 ? group.members[0]!.id : undefined;
  if (details.video != null) return head ? { ...details, commentElementId: head } : details;
  const members = group.members.filter((m): m is GroupMemberDto & { media: { url: string } } => !!m.media?.url);
  const index = members.findIndex((m) => m.id === details.id);
  if (members.length < 2 || index < 0) return details;
  return {
    ...details,
    images: members.map((m) => ({ uri: m.media.url })),
    mediaElementIds: members.map((m) => m.id),
    mediaIndex: index,
    commentElementId: head,
  };
}
