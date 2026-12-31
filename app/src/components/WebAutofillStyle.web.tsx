/**
 * 网页版：浏览器自动填充过的输入框保持 App 自己的样子（2026-12-12 用户：iPhone 网页版登录页账号 / 密码框被填成浅黄底黑字）。
 *
 * 浏览器给 :-webkit-autofill 的输入框套默认样式（Safari 浅黄底 #FAFFBD、Chrome 浅蓝底），背景色和文字色都带 !important，
 * 输入框的行内样式压不过。通行做法：background-clip: text 让背景只画在字形里（再被文字填色盖住，等于看不见），
 * -webkit-text-fill-color 把字改回主题主色（AuthInput 的 colors.textPrimary），光标色同。主题切换时跟着重写。
 * 外层圆角底色是 View 画的，不受影响。规则挂在 head 里（弹层的输入框挂在 body 下，也要管到）。
 */
import { useLayoutEffect } from 'react';
import { useUnistyles } from 'react-native-unistyles';

const STYLE_ID = 'quirk-autofill';

export function WebAutofillStyle() {
  const { theme } = useUnistyles();
  const color = theme.colors.textPrimary;
  useLayoutEffect(() => {
    let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (el == null) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      document.head.appendChild(el);
    }
    el.textContent = `
input:-webkit-autofill,
input:-webkit-autofill:hover,
input:-webkit-autofill:focus,
input:-webkit-autofill:active {
  -webkit-text-fill-color: ${color};
  caret-color: ${color};
  -webkit-background-clip: text;
  background-clip: text;
  transition: background-color 600000s 0s;
}`;
  }, [color]);
  return null;
}
