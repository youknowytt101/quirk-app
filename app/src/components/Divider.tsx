/** 分割线（DESIGN.md 2.7）：发丝线 + border 色。start / end 是左右缩进，列表里从文字起始处开始画时用。 */
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

export function Divider({ start = 0, end = 0, style }: { start?: number; end?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.line, { marginLeft: start, marginRight: end }, style]} />;
}

const styles = StyleSheet.create((theme) => ({
  line: { height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border },
}));
