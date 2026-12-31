/**
 * 毛玻璃底（本版 2026-12-14）：铺满父容器，把背后的内容模糊后垫在下面，再叠一层随主题的浅 / 深底色（expo-blur 的 tint）。
 *
 * - 安卓：expo-blur 只能模糊一个 BlurTargetView 里的内容，所以要把「背后的内容」包进 BlurTargetView，ref 从 blurTarget 传进来；
 *   毛玻璃本身必须在 BlurTargetView 外面（不然会把自己也画进去）。没传 blurTarget 时只有半透明底色。
 *   用 dimezisBlurViewSdk31Plus：Android 12+ 走 RenderEffect，开销小；更老的系统退回半透明底色。
 * - 网页：CSS backdrop-filter，直接模糊背后的东西，blurTarget 不用。
 * - 圆角：毛玻璃自己带 borderRadius 并裁切（父级 Pressable 带缩放 transform 时安卓裁不住子视图圆角，见 MediaThumbnailStrip）。
 */
import { BlurView } from 'expo-blur';
import { useEffect, useState, type RefObject } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle, type ViewInstance } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

/** 模糊强度（1～100） */
const GLASS_INTENSITY = 40;

type Props = {
  /** 安卓：被模糊的内容外面那层 BlurTargetView */
  blurTarget?: RefObject<ViewInstance | null>;
  borderRadius?: number;
  intensity?: number;
  /** 安卓：模糊半径 = intensity / 它，越小越糊，染色深浅不变。不传用库默认 4 */
  blurReduction?: number;
  /** 不跟应用主题、固定按深色画（压在黑底的图片页 / 视频页、游戏上的） */
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function GlassBackdrop({ blurTarget, borderRadius = 0, intensity = GLASS_INTENSITY, blurReduction, dark, style }: Props) {
  const { theme } = useUnistyles();
  // 安卓：expo-blur 接上 blurTarget 时会重建模糊控制器，之前设的半径丢掉、变回库自己的缺省值；要等接上以后再改一次才生效
  const [attached, setAttached] = useState(false);
  useEffect(() => {
    if (blurReduction == null) return;
    const frame = requestAnimationFrame(() => setAttached(true));
    return () => cancelAnimationFrame(frame);
  }, [blurReduction]);
  return (
    <BlurView
      pointerEvents="none"
      blurTarget={blurTarget}
      blurMethod="dimezisBlurViewSdk31Plus"
      intensity={intensity}
      blurReductionFactor={attached ? blurReduction : undefined}
      tint={dark || theme.isDark ? 'dark' : 'light'}
      style={[StyleSheet.absoluteFill, { borderRadius, overflow: 'hidden' }, style]}
    />
  );
}
