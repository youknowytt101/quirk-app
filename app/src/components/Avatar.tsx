/**
 * 对应m2258 Avatar：expo-image 圆形头像，尺寸档位原样取自参考版样式表。
 * 底色 colors.surfaceCard；withOutlined 时外圈 1.5 描边 + 1.5 内边距。
 * isVerified（KI-47）：参考版改走 m2262 RemoteSvgAvatar——认证账号头像是 SVG 字标；模板模式（单色字标）时
 * 底色 colors.actionPrimary、字标 colors.onAction 居中占 60%，非模板（满版图）时 cover 铺满、底色 elevated。
 * 本版拿不到远程 SVG：以前 isVerified 且没有图时按模板模式画应用 Logo；2026-11-26 用户定 Pro 即认证、没头像一律用默认头像，
 * 模板模式去掉，isVerified 不再影响显示（参数保留）。
 * 没图时画默认头像（DefaultAvatarFill：按 seed 取色铺满 + 内侧白色过渡 + 白描边），seed 传用户 id。
 */
import { Image } from 'expo-image';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { DefaultAvatarFill, defaultAvatarBorderWidth } from './DefaultAvatarFill';
import { StyleSheet } from 'react-native-unistyles';

import type { ImageSource } from '@quirk/data';

export type AvatarSize = 'micro' | 'mini' | 'miniPlus' | 'extraSmall' | 'smallPlus' | 'small' | 'medium' | 'large';

export type AvatarProps = {
  source?: ImageSource | null;
  size?: AvatarSize;
  borderColor?: string;
  style?: StyleProp<ViewStyle>;
  /** 认证账号（m2258 isVerified → m2262 RemoteSvgAvatar）；本版不再影响显示 */
  isVerified?: boolean;
  /** 默认头像取色用，传用户 id（没有 id 时传用户名） */
  seed?: string | null;
};

const SIZE_PX: Record<AvatarSize, number> = {
  micro: 14,
  mini: 16,
  miniPlus: 20,
  extraSmall: 24,
  smallPlus: 32,
  small: 40,
  medium: 56,
  large: 88,
};

export function Avatar({ source, size = 'small', borderColor, style, seed }: AvatarProps) {
  styles.useVariants({ size });
  const fallback = !source;
  const image = (
    <View style={[styles.container, fallback ? { borderWidth: defaultAvatarBorderWidth(SIZE_PX[size]), borderColor: '#FFFFFF' } : null, style]}>
      {source ? (
        // m2258：Image cachePolicy 'memory-disk'（翻页回到见过的头像时同步从内存出图）
        <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
      ) : (
        <DefaultAvatarFill seed={seed} />
      )}
    </View>
  );
  if (borderColor === undefined) return image;
  return <View style={[styles.withOutlined, { borderColor }]}>{image}</View>;
}

const styles = StyleSheet.create((theme) => ({
  withOutlined: {
    borderWidth: 1.5,
    borderRadius: theme.borderRadius.full,
    padding: 1.5,
  },
  container: {
    backgroundColor: theme.colors.surfaceCard,
    overflow: 'hidden',
    variants: {
      size: {
        micro: { width: 14, height: 14, borderRadius: 7 },
        mini: { width: 16, height: 16, borderRadius: 8 },
        miniPlus: { width: 20, height: 20, borderRadius: 10 },
        extraSmall: { width: 24, height: 24, borderRadius: 16 },
        smallPlus: { width: 32, height: 32, borderRadius: 16 },
        small: { width: 40, height: 40, borderRadius: 20 },
        medium: { width: 56, height: 56, borderRadius: 44 },
        large: { width: 88, height: 88, borderRadius: 44 },
      },
    },
  },
}));
