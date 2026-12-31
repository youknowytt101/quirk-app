/**
 * 根导航（m1999 RootNavigator）：参考版未登录挂 Onboarding、登录后挂 Main。
 * 本版 2026-12-13 起没登录也进 Main（游客浏览，data/api/guestSession.ts）：Onboarding（登录 / 注册）只在没登录时挂着，
 * 当弹层从下往上盖在 Main 上，碰到要登录的操作时打开（navigation/requireSignIn.ts）。登录成功后路由随之卸掉，弹层自动收起，
 * 回到原来的页面（不重建 Main：游客正在看的那一页还在，刚才被拦的操作接着做）。
 * 登出时 signOutCount 加一，Main 换 navigationKey 整个重建（回首页，上一个账号的页面状态不留）。
 * ResetPassword、WebView 两种状态下都挂着（参考版同样在条件分支之外），重置密码链接没登录也能打开。
 */
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { ResetPasswordScreen } from '../features/onboarding/screens/ResetPasswordScreen';
import { PendingScreen } from '../screens/PendingScreen';
import { useSessionStore } from '@quirk/data/state/session';
import { MainNavigator } from './MainNavigator';
import { OnboardingNavigator } from './OnboardingNavigator';
import { screenBoundary } from './screenBoundary';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const signOutCount = useSessionStore((s) => s.signOutCount);

  return (
    <Stack.Navigator screenLayout={screenBoundary} initialRouteName="Main" screenOptions={{ headerShown: false, orientation: 'portrait' }}>
      <Stack.Screen name="Main" component={MainNavigator} navigationKey={`main-${signOutCount}`} options={{ animation: 'fade', freezeOnBlur: false }} />
      {signedIn ? null : (
        <Stack.Screen name="Onboarding" component={OnboardingNavigator} options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
      )}
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
      <Stack.Screen name="WebView" component={PendingScreen} options={{ presentation: 'fullScreenModal' }} />
    </Stack.Navigator>
  );
}
