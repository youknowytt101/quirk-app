/**
 * openInAppBrowser 的 web 实现（原生版见 openInAppBrowser.ts，m2236 用 Custom Tabs）：浏览器里开新标签页。
 * 2026-12-19 加：以前 web 走 expo-web-browser 的 web 实现，它用 window.open 开 500×650 的无工具栏小弹窗（游廊的网页游戏没法玩），
 * 也没带 noopener，站外页面能经 window.opener 回访本站窗口。
 * 要在点击的同一轮事件里同步调 window.open，不然会被弹窗拦截：调用方别在它前面 await。
 */
export async function openInAppBrowser(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}
