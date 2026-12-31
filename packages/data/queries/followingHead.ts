/** 关注流最前面几条的 id 和作者头像（本版新增，2026-12-21）：只用来判断有没有新帖，不进列表。 */
import { FollowingTimelineHeadDocument } from '../api/documents';
import { gql } from '../api/graphqlClient';
import { imageFromUrl } from '../api/mappers';
import type { ImageSource } from '../models/content';

/** 比列表第一页（24）少，列表已有的帖子不会因为错位被当成新的 */
const HEAD_SIZE = 10;

export type FollowingHeadPost = { id: string; author: { id: string; avatar: ImageSource | null } };

type Data = { followingTimeline: { items: { element: { id: string; owner: { id: string; avatarUrl: string | null } } }[] } };

export async function fetchFollowingHead(userId: string): Promise<FollowingHeadPost[]> {
  const data = await gql<Data>(FollowingTimelineHeadDocument, { userId, meta: { pageSize: HEAD_SIZE } });
  return data.followingTimeline.items.map(({ element }) => ({
    id: element.id,
    author: { id: element.owner.id, avatar: imageFromUrl(element.owner.avatarUrl) },
  }));
}
