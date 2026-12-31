/**
 * 分页列表的 mergeData（m2615 createListMerger / createEmptyPagePreservingListMerger），
 * 给 useCursorPaginatedQuery（m2614）把下一页并进已累计的数据。
 */

type Connection = { items?: unknown[] | null; meta?: { nextPageCursor?: string | null } | null } & Record<string, unknown>;
type DataWith<K extends string> = { [P in K]?: Connection | null } & Record<string, unknown>;

/**
 * 原 createListMerger(key, itemsKey = 'items')：新一页没有 data[key] 就整个用新一页；
 * 否则 data[key] 取新一页的（meta 也是新一页的），itemsKey 列表 = 旧列表 + 新列表。
 */
export function createListMerger<TData>(key: string, itemsKey = 'items') {
  return (prev: TData, next: TData): TData => {
    const p = prev as unknown as DataWith<string>;
    const n = next as unknown as DataWith<string>;
    const nextConnection = n[key];
    if (!nextConnection) return next;
    const prevItems = (p[key]?.[itemsKey] as unknown[] | null | undefined) ?? [];
    const nextItems = (nextConnection[itemsKey] as unknown[] | null | undefined) ?? [];
    return { ...n, [key]: { ...nextConnection, [itemsKey]: [...prevItems, ...nextItems] } } as unknown as TData;
  };
}

/**
 * 原 createEmptyPagePreservingListMerger(key)（For You 用）：新一页是空页时保留旧数据，
 * 只在新一页带来不同的 nextPageCursor 时把旧数据的 meta.nextPageCursor 换成新的；非空页同 createListMerger(key)。
 */
export function createEmptyPagePreservingListMerger<TData>(key: string) {
  const listMerger = createListMerger<TData>(key);
  return (prev: TData, next: TData): TData => {
    const p = prev as unknown as DataWith<string>;
    const n = next as unknown as DataWith<string>;
    const nextConnection = n[key];
    const nextItems = nextConnection?.items ?? [];
    if (!(nextItems.length > 0)) {
      const prevConnection = p[key];
      const prevMeta = prevConnection?.meta;
      const nextCursor = nextConnection?.meta?.nextPageCursor;
      if (prevConnection && prevMeta != null && nextCursor != null && nextCursor !== prevMeta.nextPageCursor) {
        return { ...p, [key]: { ...prevConnection, meta: { ...prevMeta, nextPageCursor: nextCursor } } } as unknown as TData;
      }
      return prev;
    }
    return listMerger(prev, next);
  };
}
