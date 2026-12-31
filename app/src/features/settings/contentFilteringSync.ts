/**
 * 内容过滤设置从服务端水合（m1742 hydrateContentFilterProfile）。
 *
 * 进主栈时调一次（navigation/MainNavigator），内容过滤页进页面也调（m2959 进页面拉一次）。
 * 同时只发一个请求；请求在路上时用户改过档位（store.version 变了）就丢弃拉回来的值，
 * 否则会把刚点的档位盖回去（m2959 hasUserChanged）。登出 / 换账号后回来的结果也丢弃。
 */
import { repositories } from '@quirk/data';
import type { ContentFilteringSettings } from '@quirk/data/models/contentFiltering';
import { useContentFilterStore } from '@quirk/data/state/contentFilterStore';
import { useSessionStore } from '@quirk/data/state/session';

let inFlight: Promise<ContentFilteringSettings | null> | null = null;

/** 返回采用了的服务端值；被丢弃 / 失败返回 null */
export function hydrateContentFiltering(): Promise<ContentFilteringSettings | null> {
  if (inFlight) return inFlight;
  const userId = useSessionStore.getState().user?.id;
  if (userId == null) return Promise.resolve(null);
  const version = useContentFilterStore.getState().version;
  const promise = repositories.account
    .getContentFiltering()
    .then((settings) => {
      if (useSessionStore.getState().user?.id !== userId) return null;
      if (useContentFilterStore.getState().version !== version) return null;
      useContentFilterStore.getState().applyServerSettings(settings);
      return settings;
    })
    .catch(() => null)
    .finally(() => {
      if (inFlight === promise) inFlight = null;
    });
  inFlight = promise;
  return promise;
}
