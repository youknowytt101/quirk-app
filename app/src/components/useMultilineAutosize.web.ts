/**
 * web 版多行输入框的高度适配（2026-12-11 用户：网页版聊天底部输入框明显偏高、占位文字贴顶）。
 *
 * react-native-web 把 multiline 的 TextInput 渲染成 textarea，行数取 numberOfLines（多行时它只用来给 rows）；没给时 textarea 不带 rows，
 * 浏览器按默认两行算高度，而且之后不会随内容变高（原生会，到外层 maxHeight 为止）。这里在调用方没指定行数时：
 * - numberOfLines 给 1（即 rows=1）：空框是一行高，和原生一致；
 * - 每次内容或宽度变化，先把高度置 auto 再取 scrollHeight 写回，长高也能缩回；
 *   样式里有 max-height 时不超过它（超出部分在框内滚动），min-height 照样由 CSS 生效。
 * 调用方指定了 numberOfLines 的，按调用方的固定行数，不做自动增高。
 */
import { useCallback, useLayoutEffect, useRef, type Ref } from 'react';
import type { TextInputInstance } from 'react-native';

type Options = { multiline?: boolean; value?: string; numberOfLines?: number; ref?: Ref<TextInputInstance> };

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}

function fitHeight(node: HTMLTextAreaElement) {
  node.style.height = 'auto';
  const max = parseFloat(getComputedStyle(node).maxHeight);
  const next = Number.isFinite(max) ? Math.min(node.scrollHeight, max) : node.scrollHeight;
  node.style.height = `${next}px`;
}

export function useMultilineAutosize({ multiline, value, numberOfLines, ref }: Options): { ref?: Ref<TextInputInstance>; numberOfLines?: number } {
  const enabled = multiline === true && numberOfLines == null;
  const nodeRef = useRef<HTMLTextAreaElement | null>(null);

  const mergedRef = useCallback(
    (instance: TextInputInstance | null) => {
      // web 上 TextInput 的实例就是宿主 DOM 节点
      nodeRef.current = instance as unknown as HTMLTextAreaElement | null;
      assignRef(ref, instance);
    },
    [ref],
  );

  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (enabled && node) fitHeight(node);
  }, [enabled, value]);

  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (!enabled || !node || typeof ResizeObserver === 'undefined') return;
    // 宽度变了（窗口缩放、外层布局完成）折行会变，重新量
    let lastWidth = node.clientWidth;
    const observer = new ResizeObserver(() => {
      if (node.clientWidth === lastWidth) return;
      lastWidth = node.clientWidth;
      fitHeight(node);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled]);

  if (!enabled) return { ref };
  return { ref: mergedRef, numberOfLines: 1 };
}
