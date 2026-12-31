/**
 * react-native-web 的 BackHandler 替身（metro.config.js 在 web 构建里替换 RNW 内部的 exports/BackHandler；
 * RNW 自带的只是空壳，addEventListener 还会报错）。
 *
 * 网页版把浏览器的「返回」（手机浏览器的返回键 / 返回手势、桌面的后退按钮）当成安卓返回键：
 * - 和安卓一样，按注册的倒序把 'hardwareBackPress' 交给各监听，谁返回 true 就算处理掉（抽屉、多选、弹层……）；
 * - 都没处理就交给默认处理（src/navigation/webBack.web.ts 设成「导航能退就退一页」）；
 * - 默认处理也退不了（在首页）就放行，浏览器退出网站。
 *
 * 接住浏览器返回的办法：页面历史里垫一条本站的占位记录（pushState）。用户按返回 → 退到下面那条、触发 popstate →
 * 这里按上面的顺序处理；处理掉了就再垫一条，等下一次返回。只有退无可退时不再垫，并替用户再退一步离开。
 *
 * iOS（iPhone / iPad）上浏览器返回多半是边缘右滑，系统已经放过一遍滑走动画，这里退页时不再放 JS 版导航栈的动画
 *（stackAnimationGate.ts）。别的平台的返回键 / 返回手势没有页面动画，照常放。
 */
import { runWithoutStackAnimation } from './stackAnimationGate';

type Handler = () => boolean | null | undefined;

const listeners: Handler[] = [];
/** 优先于普通监听的（打开着的面板：安卓上面板在原生层就先拦住返回键，页面后注册的监听也抢不到） */
const priorityListeners: Handler[] = [];
let defaultHandler: (() => boolean) | null = null;
let installed = false;
/** 已替用户再退一步、等着离开本站 */
let leaving = false;
/** 本站这条记录前面有没有记录（install 时量，见 measurePreviousEntry） */
let hasPreviousEntry = false;

const ARMED_STATE = { quirkBack: 'armed' };

function canUseDOM() {
  return typeof window !== 'undefined' && typeof window.history !== 'undefined';
}

function isArmed() {
  return (window.history.state as { quirkBack?: string } | null)?.quirkBack === 'armed';
}

/**
 * 当前页面的地址（navigation/webNavigationState.web.ts 每次导航后设置）。垫占位记录时用它：
 * 返回被面板 / 抽屉接住时导航状态不变、不会再改地址，不指定的话新垫的记录沿用下面那条（载入时）的地址，
 * 地址栏退回载入地址，刷新后对不上存的导航状态、整栈恢复不了（2026-12-12 审查）
 */
let pageUrl: string | null = null;

export function setWebPageUrl(url: string) {
  pageUrl = url;
}

function arm() {
  if (!isArmed()) window.history.pushState(ARMED_STATE, '', pageUrl ?? undefined);
}

/** 一次「返回」：返回 true 表示站内处理掉了 */
function dispatchBack(): boolean {
  for (let i = priorityListeners.length - 1; i >= 0; i -= 1) {
    if (priorityListeners[i]?.()) return true;
  }
  for (let i = listeners.length - 1; i >= 0; i -= 1) {
    if (listeners[i]?.()) return true;
  }
  return defaultHandler?.() ?? false;
}

/** iPhone / iPod / iPad（iPadOS 的 Safari 报成 Mac，用触点数区分） */
function isAppleTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iP(hone|od|ad)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

function onPopState() {
  if (leaving) {
    // 替用户退的那一步落在本文档的另一条记录上（没离开本站）：照常接着用
    leaving = false;
    arm();
    return;
  }
  if (isAppleTouchDevice() ? runWithoutStackAnimation(dispatchBack) : dispatchBack()) {
    arm();
    return;
  }
  // 站内没有可退的：放行，再退一步离开本站。本页前面没有记录（这个标签页第一次打开就是本站，例如点分享链接）时
  // 浏览器退不了，就不退、重新垫上占位，之后的返回照样走 App
  if (!hasPreviousEntry) {
    arm();
    return;
  }
  leaving = true;
  window.history.back();
}

/**
 * 本站这条记录前面还有没有记录（垫占位之前量）。新打开的页面后面没有记录，history.length 就是「前面的记录数 + 1」；
 * 有 Navigation API 时再排除「刷新后后面还留着同源记录」的情况（entries() 只含同源记录，currentEntry.index 是本条在其中的位置）。
 * 刷新后后面还留着跨站记录、且本条恰好是第一条时会判成「有」，那次返回浏览器原地不动，App 不再接返回直到刷新（极少见）。
 */
function measurePreviousEntry(): boolean {
  const nav = (window as { navigation?: { currentEntry?: { index: number } | null; entries?: () => unknown[] } }).navigation;
  if (nav?.currentEntry != null && typeof nav.entries === 'function') {
    if (nav.currentEntry.index > 0) return true;
    const sameOriginAfter = nav.entries().length - 1 - nav.currentEntry.index;
    return window.history.length - sameOriginAfter > 1;
  }
  return window.history.length > 1;
}

function install() {
  if (installed || !canUseDOM()) return;
  installed = true;
  hasPreviousEntry = measurePreviousEntry();
  window.addEventListener('popstate', onPopState);
  arm();
}

const BackHandler = {
  exitApp() {
    if (canUseDOM()) window.history.back();
  },
  addEventListener(eventName: string, handler: Handler) {
    if (eventName === 'hardwareBackPress') {
      install();
      listeners.push(handler);
    }
    return {
      remove: () => {
        const i = listeners.lastIndexOf(handler);
        if (i >= 0) listeners.splice(i, 1);
      },
    };
  },
  removeEventListener(_eventName: string, handler: Handler) {
    const i = listeners.lastIndexOf(handler);
    if (i >= 0) listeners.splice(i, 1);
  },
};

/** 优先监听（AppSheet.web 用）：先于 'hardwareBackPress' 普通监听收到返回；返回 true = 处理掉了 */
export function addPriorityBackListener(handler: Handler): () => void {
  install();
  priorityListeners.push(handler);
  return () => {
    const i = priorityListeners.lastIndexOf(handler);
    if (i >= 0) priorityListeners.splice(i, 1);
  };
}

/** 默认的返回处理（没有监听处理时调用；返回 true = 处理掉了）。web 端导航就绪时设置（navigation/webBack.web.ts） */
export function setWebDefaultBackHandler(handler: (() => boolean) | null) {
  defaultHandler = handler;
  if (handler) install();
}

export default BackHandler;
