/** 积分卡右上角的芯片（本版新增，2026-12-24 用户要求照银行卡）：圆角方块 + 触点分割线。只用灰，触点线透出卡片底色；纯装饰，读屏不念 */
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useUnistyles } from 'react-native-unistyles';

const WIDTH = 44;
const HEIGHT = 33;
/** 中间一块触点，左右各三块 */
const CONTACTS = 'M16 11h12v11H16zM22 0v11M22 22v11M0 11h16M0 22h16M28 11h16M28 22h16';

export function CardChip() {
  const { theme } = useUnistyles();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <Rect width={WIDTH} height={HEIGHT} rx={7} fill={theme.colors.textTertiary} />
        <Path d={CONTACTS} stroke={theme.colors.surfaceCard} strokeWidth={1.5} fill="none" />
      </Svg>
    </View>
  );
}
