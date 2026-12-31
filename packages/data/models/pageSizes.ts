/**
 * 分页页大小（m617 常量）。其余领域的页大小（m1724 / m2441 / m3350 / m3185）随各自领域迁到 urql 时补进来，
 * 见 docs/archive/CONTENT_LIFECYCLE_IMPLEMENTATION_PLAN.md F5。
 */

/** m617 FOR_YOU_FEED_INITIAL_PAGE_SIZE：For You 第一页 */
export const FOR_YOU_FEED_INITIAL_PAGE_SIZE = 24;
/** m617 FOR_YOU_FEED_PAGE_SIZE：For You 之后每页 */
export const FOR_YOU_FEED_PAGE_SIZE = 40;
/** 关注流第一页（2026-12-21 起一条一格，和推荐一样；参考版 m617 按「某人收了一批」分组，是 8） */
export const FOLLOWING_FEED_INITIAL_PAGE_SIZE = 24;
/** 关注流之后每页（参考版 12 组） */
export const FOLLOWING_FEED_PAGE_SIZE = 40;

/** m1724 CLUSTER_ELEMENT_PAGE_SIZE：合集元素 / 合集内搜索 */
export const CLUSTER_ELEMENT_PAGE_SIZE = 40;
/** m2441 SIMILAR_PAGE_SIZE */
export const SIMILAR_PAGE_SIZE = 24;
/** m2720 CANVAS_PAGE_SIZE */
export const CANVAS_PAGE_SIZE = 120;
/** m3185 最近浏览：第一页 5、之后 15 */
export const RECENTLY_VIEWED_FIRST_PAGE_SIZE = 5;
export const RECENTLY_VIEWED_REMAINING_PAGE_SIZE = 15;
/** m3350 VERIFIED_PROFILE_ELEMENT_PAGE_SIZE */
export const VERIFIED_PROFILE_ELEMENT_PAGE_SIZE = 35;
