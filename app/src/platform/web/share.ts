/**
 * react-native-web 的 Share 替身（metro.config.js 在 web 构建里替换 RNW 内部的 exports/Share；Share.share 都经过它）。
 *
 * RNW 自带的两处和安卓对不上：
 * - 用户在系统分享面板里点取消，navigator.share 以 AbortError 拒绝，RNW 原样往外抛，各处的 catch 就弹「分享失败」。
 *   安卓取消分享不算失败：这里改成正常返回 dismissedAction（同 RN iOS 的取消）
 * - 浏览器没有 Web Share（桌面 Firefox、部分桌面 Chrome）时直接报错，按钮点了只弹「分享失败」。
 *   这里退成复制到剪贴板并提示，分享的内容还能粘贴出去
 * 其余照 RNW：title / message / url 原样交给 navigator.share。
 */
type ShareContent = { title?: string; message?: string; url?: string };
type ShareResult = { action: string; activityType?: string | null };

const SHARED_ACTION = 'sharedAction';
const DISMISSED_ACTION = 'dismissedAction';

const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

/** 没有 Web Share：复制到剪贴板 + 提示。提示要用的模块调用时才取（本文件替换的是 react-native 内部模块，顶层引应用模块会循环依赖） */
async function copyInstead(content: ShareContent): Promise<ShareResult> {
  const text = [content.message, content.url].filter((part): part is string => !!part).join('\n');
  await navigator.clipboard.writeText(text);
  /* eslint-disable @typescript-eslint/no-require-imports */
  const i18n = require('@quirk/i18n').default as { t: (key: string) => string };
  const { useToastStore } = require('../../state/toastStore') as typeof import('../../state/toastStore');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const onlyLink = /^https?:\/\/\S+$/.test(text);
  useToastStore.getState().showSuccess({ text: i18n.t(onlyLink ? 'toast.linkCopied' : 'toast.shareTextCopied') });
  return { action: SHARED_ACTION };
}

export default class Share {
  static share(content: ShareContent, options: Record<string, unknown> = {}): Promise<ShareResult> {
    void options;
    if (content == null || (typeof content.url !== 'string' && typeof content.message !== 'string')) {
      return Promise.reject(new Error('At least one of URL and message is required'));
    }
    if (typeof navigator === 'undefined') return Promise.reject(new Error('Share is not supported'));
    if (typeof navigator.share !== 'function') return copyInstead(content);
    return navigator.share({ title: content.title, text: content.message, url: content.url }).then(
      (): ShareResult => ({ action: SHARED_ACTION }),
      (error: unknown): ShareResult => {
        if (isAbort(error)) return { action: DISMISSED_ACTION };
        throw error;
      },
    );
  }

  static get sharedAction() {
    return SHARED_ACTION;
  }

  static get dismissedAction() {
    return DISMISSED_ACTION;
  }
}
