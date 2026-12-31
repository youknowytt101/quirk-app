/**
 * 【本版新增】元素小图：活动缩略图、画布种子历史、推荐元素预览、选元素页等不走 MasonryTile 的地方用它。
 * 2026-11-21 起没有付费看图（改成 Pro 才能保存），图照常画；2026-11-23 起不叠 Pro 角标（用户要求宫格小图不做角标）。
 * 名字沿用（原先按看图权限模糊 / 叠锁标）。点按行为由外层决定。
 */
import { Image, type ImageProps } from 'expo-image';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

type Props = {
  /** 调用方照旧传（以前按 id 取 Pro 角标，现在不用） */
  elementId: string;
  source: ImageProps['source'];
  /** 容器样式：尺寸、圆角、底色都放这里，图片铺满容器 */
  style: StyleProp<ViewStyle>;
  contentFit?: ImageProps['contentFit'];
  transition?: number;
  placeholder?: ImageProps['placeholder'];
};

export function GatedElementImage({ source, style, contentFit = 'cover', transition, placeholder }: Props) {
  return (
    <View style={[style, styles.clip]}>
      <Image source={source} style={StyleSheet.absoluteFill} contentFit={contentFit} transition={transition} placeholder={placeholder} />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
