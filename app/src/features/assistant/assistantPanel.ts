/** AI 侧边栏点开的「今日额度」面板（2026-12-22）：侧边栏在页面外面（HomeDrawerLayout），面板画在 AI 页里，开没开放这里 */
import { createStore } from '@quirk/core/createStore';

export const useAssistantPanelStore = createStore<{ usageOpen: boolean }>(() => ({ usageOpen: false }));

export const openAssistantUsage = () => useAssistantPanelStore.setState({ usageOpen: true });
export const closeAssistantUsage = () => useAssistantPanelStore.setState({ usageOpen: false });
