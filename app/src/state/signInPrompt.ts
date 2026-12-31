/**
 * 【本版新增】登录弹层开着没有（2026-12-13 游客浏览，navigation/requireSignIn.ts）。
 * 游客做了要登录的事时弹层先弹出来，调用方随后的「操作失败」错误提示会被弹层挡住、也没意义，toastStore.showError 开着时不弹。
 * 弹出时（openSignIn）和弹层挂载时置真，弹层卸载时置假（navigation/OnboardingNavigator.tsx）
 */
let open = false;

export function setSignInPromptOpen(value: boolean) {
  open = value;
}

export function isSignInPromptOpen(): boolean {
  return open;
}
