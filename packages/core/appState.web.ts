/**
 * App 前后台状态（浏览器）：页面可见性。接口同 appState.ts。
 */
export type AppActivity = 'active' | 'background';

export function currentAppActivity(): AppActivity {
  return typeof document === 'undefined' || document.visibilityState === 'visible' ? 'active' : 'background';
}

/** 前后台切换时回调；返回取消订阅 */
export function onAppActivityChange(listener: (state: AppActivity) => void): () => void {
  if (typeof document === 'undefined') return () => undefined;
  const handler = () => listener(currentAppActivity());
  document.addEventListener('visibilitychange', handler);
  return () => document.removeEventListener('visibilitychange', handler);
}
