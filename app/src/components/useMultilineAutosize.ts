/**
 * 多行输入框的高度适配。原生 TextInput 自己会按内容长高（到外层 maxHeight 为止），这里什么都不做；
 * web 版的实现在 useMultilineAutosize.web.ts（react-native-web 的多行输入框是 textarea，默认两行高、不会长高）。
 */
import type { Ref } from 'react';
import type { TextInputInstance } from 'react-native';

type Options = { multiline?: boolean; value?: string; numberOfLines?: number; ref?: Ref<TextInputInstance> };

export function useMultilineAutosize({ ref }: Options): { ref?: Ref<TextInputInstance>; numberOfLines?: number } {
  return { ref };
}
