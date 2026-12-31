/**
 * 网页版（触屏）：点按钮聚焦 / 收起输入框时，焦点不被浏览器补发的鼠标事件搅乱（2026-12-23）。
 *
 * 手势库的 Pressable 在 pointerup 就触发 onPress，焦点当场就变了；但手机浏览器抬手后还会补发一串兼容鼠标事件，
 * 其中 mousedown 的默认动作是把焦点移到**那一刻**手指位置上的元素。两种情况要拦掉这个默认动作（click 照常）：
 * 1. 这次触摸让输入框获得了焦点：按钮会把焦点抢走，键盘刚要弹就收回（用户报：再点一次底栏搜索，键盘弹不出来）
 * 2. 按下的不是输入框，补发时手指下却成了输入框：搜索页点「取消」后按钮消失、输入框变宽补到手指下面，
 *    刚收起的键盘又弹出来（用户报：点取消收不起键盘）
 * 挂在 document 上，搜索、评论、聊天等都管。用鼠标点时 mousedown 在 pointerup 之前，没有这些问题，不拦。
 */
const EDITABLE = 'input, textarea, [contenteditable="true"]';
const isEditable = (node: EventTarget | null) => node instanceof Element && node.closest(EDITABLE) != null;

export function installTapFocusGuard(): void {
  let touching = false;
  /** 手指按下时底下就是输入框 */
  let pressedEditable = false;
  let focusedByTap = false;
  document.addEventListener(
    'pointerdown',
    (e) => {
      touching = e.pointerType !== 'mouse';
      pressedEditable = isEditable(e.target);
      focusedByTap = false;
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    'focusin',
    (e) => {
      if (touching && isEditable(e.target)) focusedByTap = true;
    },
    true,
  );
  document.addEventListener(
    'mousedown',
    (e) => {
      // 点的就是输入框：让浏览器自己放光标
      if (!touching || pressedEditable) return;
      const stolen = focusedByTap && isEditable(document.activeElement);
      if (stolen || isEditable(e.target)) e.preventDefault();
      focusedByTap = false;
    },
    true,
  );
}
