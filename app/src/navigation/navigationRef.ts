/**
 * 【本版新增】根导航的 ref（m2219 useDeepLinking 原来在 deepLinking.ts 里建；2026-12-13 单独成文件：
 * 登录门卫 requireSignIn.ts 和深链 deepLinking.ts 互相要用，ref 放在任一边都会循环引用）。
 * 别处照旧从 ./deepLinking 引（那边转出）
 */
import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef<ReactNavigation.RootParamList>();
