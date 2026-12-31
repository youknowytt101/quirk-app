/**
 * 【本版新增】软键盘开着没有（AI 页键盘开着时收起底栏、输入框贴着键盘）。原生用 Keyboard 的 didShow / didHide；
 * 网页版另写（useKeyboardOpen.web.ts）：react-native-web 的 Keyboard 不发事件。
 */
import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}
