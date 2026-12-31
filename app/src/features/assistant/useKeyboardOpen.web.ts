/**
 * 【本版新增，2026-12-17 用户反馈】网页版的「软键盘开着没有」：react-native-web 的 Keyboard 不发事件，以前网页版 AI 页
 * 点输入框后底栏一直留着（键盘把页面顶上去，底栏夹在输入框和键盘之间没藏起来）。
 * 判定：焦点在输入框里，且可见视口（visualViewport）比没弹键盘时的 App 外框 #root 矮出 KEYBOARD_MIN_PX——手机浏览器弹软键盘时
 * 可见视口变矮、#root 一般不变（public/index.html 外框按 100% / 100lvh 排，platform/web/dimensions.ts 同一个来源）。
 * 桌面浏览器点输入框没有软键盘，视口不变，底栏照常显示。
 */
import { useEffect, useState } from 'react';

/** 视口比外框矮这么多才算弹了键盘（地址栏伸缩只有几十 px） */
const KEYBOARD_MIN_PX = 120;

const isEditable = (el: Element | null) =>
  el instanceof HTMLElement && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'checkbox') || el.isContentEditable);

/**
 * 外框没弹键盘时的高度：取同一宽度下见过的最大值。老的安卓 Chrome（interactive-widget=resizes-content）弹键盘时
 * 连 #root 一起变矮，拿当时的 #root 比就比不出来；转屏（宽度变了）重新记
 */
let baseline = { width: 0, height: 0 };

function measure(): boolean {
  const vv = window.visualViewport;
  const root = document.getElementById('root');
  if (!vv || !root) return false;
  const rect = root.getBoundingClientRect();
  if (Math.round(rect.width) !== baseline.width) baseline = { width: Math.round(rect.width), height: 0 };
  baseline.height = Math.max(baseline.height, rect.height);
  if (!isEditable(document.activeElement)) return false;
  // 放大时 vv.height 按 CSS 像素变小：乘回缩放比（同 platform/web/dimensions.ts），缩放不算键盘
  return baseline.height - vv.height * vv.scale >= KEYBOARD_MIN_PX;
}

export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    // 键盘弹出动画中视口分几次变小：每次 resize 都量；焦点进出时也量（失焦后键盘收起前视口还矮，按失焦算关）
    const update = () => setOpen(measure());
    // focusout 时 activeElement 还没换好：下一拍再量
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(update, 0);
    };
    vv?.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', later);
    // focusin 时键盘还没弹出来：视口晚一点才变，resize 会再触发一次
    update();
    return () => {
      clearTimeout(timer);
      vv?.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', later);
    };
  }, []);
  return open;
}
