/**
 * 当前用户的内容过滤设置（m1742 useContentFilterStore）。设置页改完写这里，
 * 网格 / 元素页按它决定模糊或隐藏。
 *
 * 真相在服务端（me.contentFilteringSettings，写回走 m2959 UpdateContentFilteringSettings）。
 * m1742 有 hydrateContentFilterProfile / hasHydrated：登录后从服务端资料水合一次，不靠进设置页才拉。
 * 本版之前漏了这一步，只有打开内容过滤页才拉服务端值，冷启 / 热更新重载后一直是默认档（Blur），
 * 用户看到的就是「设了不保存、又回到模糊」（2026-12-09 用户报）。现在：
 * - 进主栈时 hydrateContentFiltering 拉一次（features/settings/contentFilteringSync.ts）
 * - 本机存一份最后确认的快照（实例 `content-filter`，本版自取名），冷启先用它，
 *   不再在水合完成前把已设成 Show 的内容闪成模糊；服务端值回来后覆盖
 * - 登出 reset：快照和本次会话揭开过的元素一起清，下一个账号不继承
 */
import { DEFAULT_CONTENT_FILTERING, type ContentFilterLevel, type ContentFilteringSettings } from '../models/contentFiltering';
import { createStore } from '@quirk/core/createStore';
import { getStorage, readJson, writeJson } from '@quirk/core/storage';

type State = {
  settings: ContentFilteringSettings;
  /** 本次会话里点「View explicit content」揭开过的元素 */
  revealed: Set<string>;
  /** 每次本地改设置加一；水合请求回来时变了就说明用户在路上改过，丢弃拉回来的值（m2959 hasUserChanged） */
  version: number;
  /** 本地改（设置页点选、保存失败回退）：只改 store，version 加一 */
  setSettings: (settings: ContentFilteringSettings) => void;
  /** 服务端拉回来的值（水合）：写 store 并更新本机快照，不动 version */
  applyServerSettings: (settings: ContentFilteringSettings) => void;
  /** 服务端确认保存成功的值：只更新本机快照（store 里可能已经是更新的待存值，不能回写） */
  saveSnapshot: (settings: ContentFilteringSettings) => void;
  reveal: (elementId: string) => void;
  reset: () => void;
};

const storage = getStorage('content-filter');
const KEY_SETTINGS = 'settings';

const LEVELS: ContentFilterLevel[] = ['Show', 'Blur', 'Hide'];
const isLevel = (v: unknown): v is ContentFilterLevel => LEVELS.includes(v as ContentFilterLevel);

function readSnapshot(): ContentFilteringSettings | undefined {
  const s = readJson<Partial<ContentFilteringSettings>>(storage, KEY_SETTINGS);
  if (s == null || !isLevel(s.aiGenerated) || !isLevel(s.suggestive) || !isLevel(s.explicit)) return undefined;
  return { aiGenerated: s.aiGenerated, suggestive: s.suggestive, explicit: s.explicit };
}

export const useContentFilterStore = createStore<State>((api) => ({
  settings: readSnapshot() ?? DEFAULT_CONTENT_FILTERING,
  revealed: new Set(),
  version: 0,
  setSettings: (settings) => api.setState((s) => ({ settings, version: s.version + 1 })),
  applyServerSettings: (settings) => {
    writeJson(storage, KEY_SETTINGS, settings);
    api.setState({ settings });
  },
  saveSnapshot: (settings) => writeJson(storage, KEY_SETTINGS, settings),
  reveal: (elementId) => api.setState((s) => ({ revealed: new Set(s.revealed).add(elementId) })),
  reset: () => {
    storage.remove(KEY_SETTINGS);
    api.setState((s) => ({ settings: DEFAULT_CONTENT_FILTERING, revealed: new Set(), version: s.version + 1 }));
  },
}));
