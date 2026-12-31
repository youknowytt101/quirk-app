/**
 * 居中对话框内容的进出场（m2778 DialogTsx1 / DialogTsx2），给 components/Dialog.tsx 用。web 版见 dialogMotion.web.ts。
 * 进场：opacity 0→1 withTiming 140，scale 0.97→1 withSpring {stiffness 850, damping 60, mass 0.7, overshootClamping}；
 * 出场：opacity / scale 0.97 各 withTiming 100。
 */
import { withSpring, withTiming } from 'react-native-reanimated';

import { MOTION_DURATION, MOTION_SPRING } from '../theme/motion';

export function dialogContentEntering() {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.97 }] },
    animations: {
      opacity: withTiming(1, { duration: MOTION_DURATION.fast }),
      transform: [{ scale: withSpring(1, MOTION_SPRING.dialog) }],
    },
  };
}

export function dialogContentExiting() {
  'worklet';
  return {
    initialValues: { opacity: 1, transform: [{ scale: 1 }] },
    animations: {
      opacity: withTiming(0, { duration: MOTION_DURATION.fast }),
      transform: [{ scale: withTiming(0.97, { duration: MOTION_DURATION.fast }) }],
    },
  };
}
