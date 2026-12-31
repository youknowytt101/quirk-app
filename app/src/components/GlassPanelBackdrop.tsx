/**
 * 弹层的底（DESIGN.md 3.6）：毛玻璃 + 一层半透明面板色，铺满父容器。所有从底部出来的弹层都用它
 * （GlassSheet 画在页面里的、AppSheet 原生面板），长得一样。
 * - shape：floating 浮起（四角 xxl + 发丝边）；docked 贴边（只有顶上两角）；footer 面板底部固定的一行（直角，盖住从下面滚过去的内容）
 * - solid：模糊不到背后内容的地方（盖在另一个面板上面）用同色实底，形状不变
 */
import type { RefObject } from 'react';
import { View, type ViewInstance } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { borderRadius } from '@quirk/tokens/tokens';
import { GlassBackdrop } from './GlassBackdrop';

/** 离屏幕边、离键盘多远 */
export const GLASS_PANEL_INSET = 8;
/** 比底栏糊得多：背后的字要认不出来，不然和弹层里的字叠在一起 */
const BLUR_REDUCTION = 1.5;

const TOP = borderRadius.xxl;
const CORNERS = {
  floating: { borderRadius: TOP },
  docked: { borderRadius: 0, borderTopLeftRadius: TOP, borderTopRightRadius: TOP },
  footer: { borderRadius: 0 },
};

type Props = { blurTarget?: RefObject<ViewInstance | null>; shape?: keyof typeof CORNERS; solid?: boolean };

export function GlassPanelBackdrop({ blurTarget, shape = 'floating', solid = false }: Props) {
  const { theme } = useUnistyles();
  return (
    <>
      {solid ? null : <GlassBackdrop blurTarget={blurTarget} blurReduction={BLUR_REDUCTION} style={CORNERS[shape]} />}
      <View
        pointerEvents="none"
        style={[
          styles.fill,
          CORNERS[shape],
          shape === 'floating' ? styles.edge : null,
          { backgroundColor: solid ? theme.colors.surfaceSheet : theme.colors.surfaceGlassSheet },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  edge: { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border },
}));
