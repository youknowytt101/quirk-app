/** 键盘弹出时的底部安全区（web 版见 KeyboardSafeArea.web.tsx）。原生由 react-native-keyboard-controller 算，这里原样透过 */
import type { ReactNode } from 'react';

export function KeyboardSafeArea({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
