/**
 * 选元素页顶部的「已选图片叠放」（m2634 GroupedImagesHeader）。
 *
 * 原模块常量：最多叠 5 张；图 32×38（宽×高）；叠放步长从 8 起、每张减 0.3、不小于 4（getStackStep / getLeftOffsets）；
 * 越往后的图缩放 1 − 0.03 × 序号 / (张数 − 1)（getImageScale）；旋转角从 3° 起每张加 4/3°（getImageRotationDegrees）；
 * 每张 { absolute、bottom 0、圆角 xs、边 2 colors.surfacePage }，后选的在上（zIndex 递增）；
 * 超过 5 张时右边 counterBadge「+N」：{ paddingHorizontal xs、圆角 full、elevated 底、1 像素 surfaceBorder 边 }，
 * 文字 captionPlus primary；container { row、居中、gap xs }。进出场用 Reanimated entering / exiting + layout。
 * 实现差异：旋转方向（左右交替还是同向）与 transformOrigin 未逆完，这里同向、以底边中点为轴。
 */
import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import type { ImageSource } from '@quirk/data/models/content';

const MAX_VISIBLE = 5;
const IMAGE_WIDTH = 32;
const IMAGE_HEIGHT = 38;
const STEP_START = 8;
const STEP_DECAY = 0.3;
const STEP_MIN = 4;
const SCALE_SPREAD = 0.03;
const ROTATION_START = 3;
const ROTATION_STEP = 4 / 3;

export function GroupedImagesHeader({ selectedImages }: { selectedImages: ImageSource[] }) {
  if (selectedImages.length === 0) return null;
  const visible = selectedImages.slice(-MAX_VISIBLE);
  const overflow = Math.max(selectedImages.length - visible.length, 0);
  const n = visible.length;

  const offsets: number[] = [];
  let left = 0;
  for (let i = 0; i < n; i += 1) {
    offsets.push(left);
    left += Math.max(STEP_START - i * STEP_DECAY, STEP_MIN);
  }
  const stackWidth = (offsets[n - 1] ?? 0) + IMAGE_WIDTH;

  return (
    <View style={styles.container}>
      <View style={{ width: stackWidth, height: IMAGE_HEIGHT, position: 'relative' }}>
        {visible.map((source, i) => {
          const fromTop = n - 1 - i;
          const scale = n <= 1 ? 1 : 1 - (SCALE_SPREAD / (n - 1)) * fromTop;
          const rotate = n <= 1 ? 0 : ROTATION_START + (i - 1) * ROTATION_STEP;
          return (
            <Animated.View
              key={`${i}-${typeof source === 'number' ? source : (source as { uri?: string }).uri}`}
              entering={FadeIn}
              exiting={FadeOut}
              layout={LinearTransition}
              style={[
                styles.image,
                {
                  left: offsets[i],
                  zIndex: i + 1,
                  transform: [{ rotate: `${rotate}deg` }, { scale }],
                },
              ]}
            >
              <Image source={source} style={styles.fill} contentFit="cover" />
            </Animated.View>
          );
        })}
      </View>
      {overflow > 0 ? (
        <View style={styles.counterBadge}>
          <Text style={styles.counterText}>{`+${overflow}`}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  image: {
    position: 'absolute',
    bottom: 0,
    width: IMAGE_WIDTH,
    height: IMAGE_HEIGHT,
    borderRadius: theme.borderRadius.xs,
    borderWidth: 2,
    borderColor: theme.colors.surfacePage,
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  counterBadge: {
    paddingHorizontal: theme.spacing.xs,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceCard,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  counterText: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.textPrimary,
  },
}));
