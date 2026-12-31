/**
 * 全仓库统一的输入框底座：除了这里，别的地方不要直接渲染 react-native 的 TextInput
 *（类型 / ref 还用 `TextInput`，渲染用 `AppTextInput`）。
 *
 * 在原生 TextInput 之上只加两条全局行为（2026-12-02 用户要求）：
 * 1. 一聚焦，框里的灰色占位文字就消失（原生行为是留到输入第一个字为止）；
 * 2. 聚焦且还没输入时，光标靠左 —— 居中对齐的输入框（注册流程的 BorderLessInput）点进去时
 *    光标会停在正中间，看着像停在半空。有内容之后仍按各自样式的对齐走。
 *
 * 3. web 版多行输入框默认一行高、按内容长高（useMultilineAutosize.web.ts）；原生不变。
 *
 * 其它一律透传，调用方的 style / placeholder / onFocus / onBlur 都照旧。
 */
import { useState, type Ref } from 'react';
import { TextInput, type TextInputProps, type TextInputInstance } from 'react-native';

import { useMultilineAutosize } from './useMultilineAutosize';

export type AppTextInputProps = TextInputProps & { ref?: Ref<TextInputInstance> };

export function AppTextInput({ ref, placeholder, style, onFocus, onBlur, ...rest }: AppTextInputProps) {
  const [focused, setFocused] = useState(false);
  const empty = (rest.value?.length ?? 0) === 0;
  const autosize = useMultilineAutosize({ multiline: rest.multiline, value: rest.value, numberOfLines: rest.numberOfLines, ref });

  return (
    <TextInput
      {...rest}
      ref={autosize.ref}
      numberOfLines={autosize.numberOfLines ?? rest.numberOfLines}
      // 置空串而不是 undefined：Fabric 下把属性删掉时安卓原生会留着上一次的占位文字（实测）
      placeholder={focused ? '' : placeholder}
      style={[style, focused && empty ? CURSOR_LEFT : null]}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
    />
  );
}

/** 聚焦且空值时的对齐：光标靠左 */
const CURSOR_LEFT = { textAlign: 'left' } as const;
