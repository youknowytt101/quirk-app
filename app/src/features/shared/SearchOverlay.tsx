/**
 * 搜索页上的全屏浮层（m2642 SearchOverlay）。
 * - overlay：absoluteFill + zIndex 100 + marginTop = HEADER_CONTENT_HEIGHT + 顶部安全区，
 *   visible 时 opacity 1，否则 0
 * - backdrop：铺底，底色 colors.surfacePage
 * - contentWrapper：flex 1
 */
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { HEADER_CONTENT_HEIGHT } from '../../theme/barConstants';

export function SearchOverlay({
  visible,
  containerStyle,
  children,
}: {
  visible: boolean;
  onClose?: () => void;
  containerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  return (
    <View style={[styles.overlay, { marginTop: HEADER_CONTENT_HEIGHT + insets.top, opacity: 1 }, containerStyle]}>
      <View style={styles.backdrop} />
      <View style={styles.contentWrapper}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: theme.colors.surfacePage,
  },
  contentWrapper: {
    flex: 1,
  },
}));
