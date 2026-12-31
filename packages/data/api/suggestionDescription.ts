/**
 * 关注推荐行的说明文案（m3426 getSuggestionDescription，逐分支照字节码；纯函数，便于 node 单测）。
 * 参考版返回翻译后的字符串（t(key, params)）；本版返回 { key, params }，由页面翻译（ActivityItem.description 的约定）。
 *
 * 枚举值取自m1362 UserFollowSuggestionReason：AMBASSADOR_OF_TOPIC_YOU_SELECTED / FEATURED_PROFILE /
 * FOLLOWED_BY_SOMEONE_YOU_FOLLOW / OWNER_OF_CLUSTER_YOU_FOLLOW / PHONEBOOK_CONTACT / SAME_EMAIL_DOMAIN。
 */

export type SuggestionReasonDto = {
  reason?: string | null;
  mutualConnectionsCount?: number | null;
  exampleMutualUser?: { fullName?: string | null; username?: string | null } | null;
  mostPopularClusterName?: string | null;
};

export type SuggestionDescription = { key: string; params?: Record<string, string | number> };

export function getSuggestionDescription(s: SuggestionReasonDto): SuggestionDescription {
  const { reason, mutualConnectionsCount: mutual, exampleMutualUser: example, mostPopularClusterName: clusterName } = s;
  if (reason === 'PHONEBOOK_CONTACT') {
    // case 368：没有或不大于 0 → suggestionFromContacts；否则 suggestionFriendsOnQuirk({ count })
    if (!mutual || !(mutual > 0)) return { key: 'activity.suggestionFromContacts' };
    return { key: 'activity.suggestionFriendsOnQuirk', params: { count: mutual } };
  }
  if (reason === 'FOLLOWED_BY_SOMEONE_YOU_FOLLOW') {
    // case 204：有示例共同好友（fullName 或 username 非空）→ Followed by …；否则按共同关注数
    if (example?.fullName || example?.username) {
      const name = example.fullName ?? example.username ?? '';
      const others = (mutual ?? 0) - 1;
      if (!(0 < others)) return { key: 'activity.suggestionFollowedBy', params: { name } };
      return { key: 'activity.suggestionFollowedByAndOthers', params: { name, count: others } };
    }
    if (!mutual || !(mutual > 0)) return { key: 'activity.suggestionPeopleYouFollow' };
    return { key: 'activity.suggestionMutualConnections', params: { count: mutual } };
  }
  if (reason === 'OWNER_OF_CLUSTER_YOU_FOLLOW') {
    // case 168：没有合集名时退回 suggestionFeatured
    if (!clusterName) return { key: 'activity.suggestionFeatured' };
    return { key: 'activity.suggestionCreatorOfCluster', params: { clusterName } };
  }
  if (reason === 'FEATURED_PROFILE') return { key: 'activity.suggestionFeatured' };
  return { key: 'activity.suggestionForYou' };
}
