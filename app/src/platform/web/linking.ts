/**
 * react-native-web 的 Linking 替身（metro.config.js 在 web 构建里替换 RNW 内部的 exports/Linking；本文件自己引 RNW 自带的那个时不替换）。
 *
 * RNW 的 openURL 除了 tel: 一律 window.open(url, '_blank')。http(s) 网址开新标签页没问题，但 sms: / mailto: / weixin:// 这类
 * 交给系统 App 的地址也开新窗口：iPhone 上留下一个空白标签页，主屏幕（PWA）模式里还常被当成弹窗拦掉，
 * 分享面板的「短信」「微信」点了没反应（安卓原生是直接拉起对应 App）。这里非 http(s) 的地址改成当前页跳转（同 RNW 对 tel: 的做法），
 * 浏览器把它交给系统 App、页面本身不动。其余方法照用 RNW 自带的。
 */
// RNW 自带的 Linking（metro 对本文件不做替换）。模块名写全到 index.js，原因同 scrollView.tsx（metro 按目录 + 模块名缓存解析）
// eslint-disable-next-line @typescript-eslint/no-require-imports
const RNWLinking = require('react-native-web/dist/exports/Linking/index.js').default as {
  openURL: (url: string, target?: string) => Promise<void>;
  _dispatchEvent: (event: string, ...data: unknown[]) => void;
};

const openWithRNW = RNWLinking.openURL.bind(RNWLinking);

RNWLinking.openURL = function openURL(url: string, target?: string) {
  if (typeof window === 'undefined' || /^https?:/i.test(url)) {
    // 照原样转：RNW 按参数个数判断要不要缺省 '_blank'
    return arguments.length > 1 ? openWithRNW(url, target) : openWithRNW(url);
  }
  try {
    window.location.href = url;
    RNWLinking._dispatchEvent('onOpen', url);
    return Promise.resolve();
  } catch (error) {
    return Promise.reject(error);
  }
};

export default RNWLinking;
