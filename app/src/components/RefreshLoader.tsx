/**
 * 对应m2462 RefreshLoader：循环播放 m2463 Symbol_SettingUp 的 Lottie（按主题着色）。
 * 尺寸：small 24、default 48、large 64。
 *
 * 动画数据（2026-12-19）：导出时 10 个圆点的缩放带 AE 表达式「自身缩放 × 100 / 父层缩放」，让父层（Null 1 / Null 2）
 * 放大时只把圆点撑开、点本身不变大。lottie-android 不跑表达式，圆点跟着父层一起缩放：四点阶段越变越大，
 * 换六点那一帧突然缩小两成再长回来，看着一跳一跳。已把表达式按父层缩放曲线逐帧烤成关键帧、删掉表达式，
 * 各端渲染一致（点大小：单点 127、四点 120.7、六点 129.7，全程不变）。换动画文件时要重新检查有没有表达式。
 */
import { ThemeLottieView } from './ThemeLottieView';
import refreshLoader from '../../assets/lottie/refresh-loader.json';

const LOADER_SIZES = { small: 24, default: 48, large: 64 } as const;

export function RefreshLoader({ size = 'default' }: { size?: keyof typeof LOADER_SIZES }) {
  const px = LOADER_SIZES[size];
  return <ThemeLottieView source={refreshLoader} autoPlay loop style={{ width: px, height: px }} />;
}
