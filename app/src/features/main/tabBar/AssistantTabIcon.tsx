/**
 * 【本版新增，2026-12-17 用户要求】底栏中间 AI 格（标签 Assistant）的图标：应用图标里的标志（QuirkMark）。
 * 排版参考同类产品底栏中间的 AI 格：未选中只画标志轮廓（同其他格的未选中灰），选中时标志实心、垫一块选中色的超椭圆方块（浅色主题黑、深色主题白），标志用反色挖出来。
 * 方块就是原来 + 号底下那块（2026-11-30 用户要求的超椭圆，n = 3.3、48 × 38），+ 号格改成 AI 格后搬到这里。
 */
import Svg, { Path } from 'react-native-svg';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';
import { View } from 'react-native';

import { QuirkMark } from '../../../components/icons/QuirkMark';

/**
 * + 号底下的方块（2026-11-30 用户要求，排版参考同类产品底栏的 + 号方块）。
 * 形状：不是普通圆角矩形，四条边微微外凸、转角曲率连续。按同类产品截图实测轮廓拟合：
 * 超椭圆 |x/a|^n + |y/b|^n = 1，n = 3.3 误差最小（比最优的圆角矩形 r=18/60 宽小），宽高比 60:47。
 * 尺寸换成本版 dp：48 × 38。用 SVG 路径画（RN 的 borderRadius 只能画圆弧转角）。
 */
const BLOCK_WIDTH = 48;
const BLOCK_HEIGHT = 38;
const BLOCK_EXPONENT = 3.3;
/** 方块里的标志 */
const MARK_IN_BLOCK_SIZE = 24;

/** 超椭圆路径：参数式 x = a·sgn(cos t)|cos t|^(2/n)、y = b·sgn(sin t)|sin t|^(2/n)，取 96 个点连成折线（48dp 宽时肉眼看是光滑曲线） */
function superellipsePath(width: number, height: number, n: number, steps = 96): string {
  const a = width / 2;
  const b = height / 2;
  const e = 2 / n;
  const pts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = a + a * Math.sign(c) * Math.abs(c) ** e;
    const y = b + b * Math.sign(s) * Math.abs(s) ** e;
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
}
const BLOCK_PATH = superellipsePath(BLOCK_WIDTH, BLOCK_HEIGHT, BLOCK_EXPONENT);

export function AssistantTabIcon({ focused, color, size }: { focused: boolean; color: string; size: number }) {
  const { theme } = useUnistyles();
  // 要在提前返回之前取：useUnistyles 按读过的字段订阅，没选中时一次没读过，切主题后再选中还是旧主题的颜色
  const { colors } = theme;
  if (!focused) return <QuirkMark size={size} color={color} outline />;
  return (
    <View style={styles.block}>
      <Svg width={BLOCK_WIDTH} height={BLOCK_HEIGHT} style={StyleSheet.absoluteFill}>
        <Path d={BLOCK_PATH} fill={colors.actionPrimary} />
      </Svg>
      <QuirkMark size={MARK_IN_BLOCK_SIZE} color={colors.onAction} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    width: BLOCK_WIDTH,
    height: BLOCK_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
