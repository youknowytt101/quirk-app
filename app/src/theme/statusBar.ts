/**
 * 状态栏配色的唯一来源（2026-12-03 统一）。
 *
 * m1999：状态栏图标跟**应用当前主题**走，不跟系统外观。设置里强制 Light / Dark 时系统外观不变，
 * expo-status-bar 的 'auto' 去看的是系统外观，会和页面底色撞色（深色主题 + 系统浅色 → 白底上白图标）。
 *
 * 所以「跟随主题」一律取这个值，别在页面里写 style="auto"：
 * 之前社区页、主页大卡在顶栏出来后都写 'auto'，和 App.tsx 根上那一份对不上，切页时图标明暗会反一下。
 */
import { useUnistyles } from 'react-native-unistyles';

export type AppStatusBarStyle = 'light' | 'dark';

/** 应用主题对应的状态栏图标配色 */
export function useAppStatusBarStyle(): AppStatusBarStyle {
  const { rt } = useUnistyles();
  return rt.themeName === 'dark' ? 'light' : 'dark';
}
