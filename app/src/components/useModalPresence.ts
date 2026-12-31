/**
 * RN Modal 弹层（Dialog、ContactsDataDisclosureDialog、ImageViewer）的显示状态：Modal 什么时候可见、里面的内容什么时候挂着。
 *
 * 原生：两者都跟 open 走，和以前直接写 visible={open} 一样。
 * web（useModalPresence.web.ts）：react-native-web 的 Modal 在 visible 变 false 时立刻卸载，里面 Reanimated 的 exiting 放不出来，
 * 所以关闭时先卸掉内容（触发出场动画）、Modal 再多留 exitMs。
 */
export function useModalPresence(open: boolean, _exitMs: number): { modalVisible: boolean; contentPresent: boolean } {
  return { modalVisible: open, contentPresent: open };
}
