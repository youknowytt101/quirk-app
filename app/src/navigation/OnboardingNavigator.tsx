/**
 * 未登录栈（m3523 OnboardingNavigator，native-stack）。
 * screenOptions 照参考版：headerShown false、animation 'none'、freezeOnBlur false，背景 colors.surfacePage。
 * 本版 2026-12-06：介绍页和分步注册（姓名 / 年龄 / 性别 / 兴趣等）去掉，只剩入口页 Auth（登录 / 注册同一页）
 * 和登录到合作方账号时的 OpenDesktop。
 * 2026-12-13 起是盖在主栈上的登录弹层（navigation/RootNavigator.tsx）：卸载时（登录成功或关掉）通知登录门卫，没登录就丢掉记下的操作。
 */
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useEffect } from 'react';
import { useUnistyles } from 'react-native-unistyles';

import { dropPendingSignInAction } from './requireSignIn';
import { setSignInPromptOpen } from '../state/signInPrompt';
import { AuthScreen } from '../features/onboarding/screens/AuthScreen';
import { OpenDesktopScreen } from '../features/onboarding/screens/OpenDesktopScreen';
import { screenBoundary } from './screenBoundary';
import type { OnboardingStackParamList } from './types';

const Stack = createNativeStackNavigator<OnboardingStackParamList>();

export function OnboardingNavigator() {
  const { theme } = useUnistyles();
  useEffect(() => {
    setSignInPromptOpen(true);
    return () => {
      setSignInPromptOpen(false);
      dropPendingSignInAction();
    };
  }, []);

  return (
    <Stack.Navigator
      screenLayout={screenBoundary}
      initialRouteName="Auth"
      screenOptions={{
        headerShown: false,
        animation: 'none',
        freezeOnBlur: false,
        contentStyle: { backgroundColor: theme.colors.surfacePage },
      }}
    >
      <Stack.Screen name="Auth" component={AuthScreen} />
      {/* m3523：OPEN_DESKTOP 只给 name + component（默认选项）；登录到合作方账号时由入口页 navigate 过来 */}
      <Stack.Screen name="OpenDesktop" component={OpenDesktopScreen} />
    </Stack.Navigator>
  );
}
