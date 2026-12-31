/**
 * 下拉刷新的转圈只在用户拉的那次显示（本版自有）：搜完回到默认页会重新挂载，后台顺带重查（cache-and-network），那次不转圈。
 */
import { useCallback, useEffect, useState } from 'react';

export function usePullRefresh(fetching: boolean, refresh: () => void) {
  const [pulled, setPulled] = useState(false);
  useEffect(() => {
    if (!fetching) setPulled(false);
  }, [fetching]);
  const onRefresh = useCallback(() => {
    setPulled(true);
    refresh();
  }, [refresh]);
  return { isRefreshing: pulled && fetching, onRefresh };
}
