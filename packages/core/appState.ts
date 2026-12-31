/**
 * App 前后台状态（原生）：React Native 的 AppState。浏览器版见 appState.web.ts（页面可见性）。
 * 共享包只经这里判断前后台，不直接引 react-native。
 */
import { AppState } from 'react-native';

export type AppActivity = 'active' | 'background';

export function currentAppActivity(): AppActivity {
  return AppState.currentState === 'active' ? 'active' : 'background';
}

/** 前后台切换时回调；返回取消订阅 */
export function onAppActivityChange(listener: (state: AppActivity) => void): () => void {
  const sub = AppState.addEventListener('change', (s) => listener(s === 'active' ? 'active' : 'background'));
  return () => sub.remove();
}
