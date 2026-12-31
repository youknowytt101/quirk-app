import * as WebBrowser from 'expo-web-browser';

/**
 * 对应m2236 `openInAppBrowser`：用 Custom Tabs 打开链接。
 * 参考版先用 getAndroidBrowserPackage 选浏览器包名；这里取系统默认，行为一致（在 Chrome 里打开）。
 */
export async function openInAppBrowser(url: string) {
  try {
    await WebBrowser.openBrowserAsync(url, {
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
    });
  } catch {
    // 没有可用浏览器时静默失败，和参考版一致
  }
}
