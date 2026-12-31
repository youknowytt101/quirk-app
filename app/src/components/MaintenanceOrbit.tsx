/**
 * 维护 / 桌面提示页背后转动的图片环（m1205 MaintenanceOrbit）。
 *
 * 参考版：
 * - 8 张 maintenance-1..8（225×225 原图），半径 = min(屏宽, 屏高) / 2
 * - 第 i 张角度 = −90 + i × 45（度），位置 translateX = r·cos、translateY = r·sin，自身再转 角度 + 90 度（朝外）
 * - tile { absolute、left / top 50%、75×75、marginLeft / marginTop −37.5、圆角 2、底色 colors.surfacePage }，contentFit cover
 * - orbit：absoluteFill、居中、pointerEvents none；整体 rotation 0 → 360 用 withRepeat(withTiming(…, 50000ms, linear), −1)
 *   不停转；useReducedMotion 为真时不转
 */
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { MOTION_EASING } from '../theme/motion';

const TILES: number[] = [
  /* eslint-disable @typescript-eslint/no-require-imports */
  require('../../assets/images/maintenance/maintenance-1.png'),
  require('../../assets/images/maintenance/maintenance-2.png'),
  require('../../assets/images/maintenance/maintenance-3.png'),
  require('../../assets/images/maintenance/maintenance-4.png'),
  require('../../assets/images/maintenance/maintenance-5.png'),
  require('../../assets/images/maintenance/maintenance-6.png'),
  require('../../assets/images/maintenance/maintenance-7.png'),
  require('../../assets/images/maintenance/maintenance-8.png'),
  /* eslint-enable @typescript-eslint/no-require-imports */
];
const TILE_SIZE = 75;
const ANGLE_STEP = 45;
const START_ANGLE = -90;
const ROTATION_DURATION_MS = 50000;

export function MaintenanceOrbit() {
  const { width, height } = useWindowDimensions();
  const radius = Math.min(width, height) / 2;
  const reducedMotion = useReducedMotion();
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    rotation.set(withRepeat(withTiming(360, { duration: ROTATION_DURATION_MS, easing: MOTION_EASING.linear }), -1));
  }, [reducedMotion, rotation]);

  const orbitStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.get()}deg` }] }));

  return (
    <Animated.View pointerEvents="none" style={[styles.orbit, orbitStyle]}>
      {TILES.map((source, i) => {
        const angle = START_ANGLE + i * ANGLE_STEP;
        const rad = (angle * Math.PI) / 180;
        return (
          <Image
            key={i}
            source={source}
            contentFit="cover"
            accessible={false}
            style={[
              styles.tile,
              {
                transform: [{ translateX: radius * Math.cos(rad) }, { translateY: radius * Math.sin(rad) }, { rotate: `${angle + 90}deg` }],
              },
            ]}
          />
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  orbit: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tile: {
    position: 'absolute',
    backgroundColor: theme.colors.surfacePage,
    left: '50%',
    top: '50%',
    width: TILE_SIZE,
    height: TILE_SIZE,
    marginLeft: -TILE_SIZE / 2,
    marginTop: -TILE_SIZE / 2,
    borderRadius: theme.borderRadius.element,
  },
}));
