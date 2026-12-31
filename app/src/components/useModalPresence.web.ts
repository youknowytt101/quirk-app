/**
 * useModalPresence 的 web 实现（原生版和说明见 useModalPresence.ts）。
 *
 * react-native-web 的 Modal（animationType 'none'）在 visible 变 false 的那次提交就把整层藏掉、随后卸载；
 * Reanimated 在 web 上的 exiting 是把要卸载的节点克隆一份挂回它的定位父节点再放 CSS 动画，父节点就在 Modal 里，
 * Modal 一没，出场动画也跟着没了（2026-12-11 网页版弹窗「啪」一下消失）。
 * 这里关闭时：内容先卸载（exiting 开始放），Modal 再保持可见 exitMs + EXIT_SLACK_MS，放完才真正关掉。
 * 关的这段时间里又打开：Modal 一直没关，内容重新挂上、照常放进场动画（旧内容的出场克隆在 animationend 前还在，会和新内容叠约 100ms）。
 * 多留的这 exitMs 里 Modal 的全屏层还在，点不到下面的页面，同原生弹窗窗口关完之前的行为。
 */
import { useEffect, useState } from 'react';

/** 出场动画按 animationend 收尾，多留一点余量 */
const EXIT_SLACK_MS = 50;

export function useModalPresence(open: boolean, exitMs: number): { modalVisible: boolean; contentPresent: boolean } {
  const [prevOpen, setPrevOpen] = useState(open);
  const [lingering, setLingering] = useState(false);
  // 渲染期间就切到「留着」：等 effect 再改会有一次提交里 Modal 是关着的，react-native-web 会马上把它藏掉
  if (prevOpen !== open) {
    setPrevOpen(open);
    setLingering(!open);
  }

  useEffect(() => {
    if (!lingering) return undefined;
    const timer = setTimeout(() => setLingering(false), exitMs + EXIT_SLACK_MS);
    return () => clearTimeout(timer);
  }, [lingering, exitMs]);

  return { modalVisible: open || lingering, contentPresent: open };
}
