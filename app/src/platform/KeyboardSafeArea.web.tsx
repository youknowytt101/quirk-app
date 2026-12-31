/**
 * 网页版：软键盘弹出时底部安全区算 0（2026-12-24）。
 * iPhone 上键盘已经盖住了底部横条，但浏览器报的 env(safe-area-inset-bottom) 不变，输入栏和键盘之间会空出一条。
 * 键盘开没开没有直接的接口：有输入框聚焦，而且可见区域比 App 外框（#root）矮了一大截，就算开着。
 */
import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

/** 矮这么多才算键盘；地址栏收放、主屏幕模式少报的状态栏高都不到这个数 */
const KEYBOARD_MIN_HEIGHT = 150;
const EDITABLE = 'input, textarea, [contenteditable="true"]';

function isKeyboardOpen(): boolean {
  const viewport = window.visualViewport;
  const root = document.getElementById('root');
  if (!viewport || !root || !document.activeElement?.matches(EDITABLE)) return false;
  return root.clientHeight - viewport.height * viewport.scale > KEYBOARD_MIN_HEIGHT;
}

export function KeyboardSafeArea({ children }: { children: ReactNode }) {
  const insets = useContext(SafeAreaInsetsContext);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setOpen(isKeyboardOpen());
    viewport.addEventListener('resize', update);
    return () => viewport.removeEventListener('resize', update);
  }, []);
  const value = useMemo(() => (insets && open ? { ...insets, bottom: 0 } : insets), [insets, open]);
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}
