/**
 * 视频页往上滑的那串视频：从点开的视频出发取相似的视频；这个种子的取完了，换成最后一个视频接着取，一直能往下刷。
 * 出现过的不再出；换了种子也没有新的就到底。纯逻辑，网络请求由外面给，方便单测。
 */
import type { FeedElement } from '@quirk/data';

type Page = { items: FeedElement[]; nextCursor: string | null };
type FetchPage = (seedId: string, cursor: string | null) => Promise<Page>;

export function createVideoQueue(first: FeedElement, fetchPage: FetchPage) {
  const seen = new Set([first.id]);
  const usedSeeds = new Set([first.id]);
  let lastId = first.id;
  let next: { seedId: string; cursor: string | null } | null = { seedId: first.id, cursor: null };
  let pending: Promise<FeedElement[]> | null = null;

  async function run(): Promise<FeedElement[]> {
    // 整页都是看过的就接着要下一处；每个种子只用一次，一定会停
    while (next != null) {
      const { seedId, cursor }: { seedId: string; cursor: string | null } = next;
      const page = await fetchPage(seedId, cursor);
      const fresh = page.items.filter((item) => item.isVideo === true && !seen.has(item.id));
      for (const item of fresh) {
        seen.add(item.id);
        lastId = item.id;
      }
      if (page.nextCursor != null) next = { seedId, cursor: page.nextCursor };
      else if (usedSeeds.has(lastId)) next = null;
      else {
        usedSeeds.add(lastId);
        next = { seedId: lastId, cursor: null };
      }
      if (fresh.length > 0) return fresh;
    }
    return [];
  }

  /** 再取一批新的；正在取时返回同一次的结果 null（不重复追加）。失败抛出，下次调用从同一处重来 */
  return async function more(): Promise<FeedElement[] | null> {
    if (pending != null) return null;
    pending = run();
    try {
      return await pending;
    } finally {
      pending = null;
    }
  };
}
