/**
 * 没设置过头像时的默认头像（2026-11-26 用户定，本版新增，参考版是空底色圆）：
 * 随机颜色铺满（色相按 seed 哈希固定，同一个人处处同色），上面叠一层白色径向渐变——
 * 35% 半径以内完全透明，往外逐渐不透明，边缘 0.5（11-26 用户两次嫌淡：0.2 → 0.32 → 0.5），做出「外描边内轻微过渡」；外圈白色描边由 Avatar 容器画。
 */
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { StyleSheet } from 'react-native';

/** FNV-1a 32 位，seed 为空时固定色相 */
export function defaultAvatarHue(seed: string | null | undefined): number {
  if (!seed) return 330;
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % 360;
}

export function defaultAvatarColor(seed: string | null | undefined): string {
  return `hsl(${defaultAvatarHue(seed)}, 66%, 62%)`;
}

/** 外圈白描边宽度：88 → 3，40 → 1，24 → 1 */
export function defaultAvatarBorderWidth(size: number): number {
  return Math.max(1, Math.round(size / 30));
}

const FADE_STOPS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.35, 0],
  [0.55, 0.085],
  [0.72, 0.225],
  [0.87, 0.375],
  [1, 0.5],
];

export function DefaultAvatarFill({ seed }: { seed: string | null | undefined }) {
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 100" preserveAspectRatio="none">
      <Defs>
        <RadialGradient id="defaultAvatarFade" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
          {FADE_STOPS.map(([offset, opacity]) => (
            <Stop key={offset} offset={offset} stopColor="#FFFFFF" stopOpacity={opacity} />
          ))}
        </RadialGradient>
      </Defs>
      <Circle cx="50" cy="50" r="50" fill={defaultAvatarColor(seed)} />
      <Circle cx="50" cy="50" r="50" fill="url(#defaultAvatarFade)" />
    </Svg>
  );
}
