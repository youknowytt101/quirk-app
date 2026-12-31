/**
 * 顶栏底下垫的一层「点了回顶」（2026-12-19 用户要求点屏幕顶部回到最顶上，state/scrollToTop；本版自有，参考版没有）。
 * 铺满所在的顶栏、放在顶栏内容的最下层：点在按钮上按钮先命中，点在空白处落到这一层 → 当前页主列表回顶。
 * 不包住按钮，是因为有的顶栏按钮是 RN 自带的 Pressable，外面套手势库的 Pressable 会抢走它们的点击。
 * 用手势库的 Pressable：顶栏透明浮在列表上时，命中停在这一层，不会点穿到下面的格子（见 TabTitleHeader 文件头）。
 */
import { StyleSheet as RNStyleSheet } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';

import { scrollActiveToTop } from '../state/scrollToTop';

export function ScrollToTopLayer({ onPress }: { /** 回顶前另外要做的（比如放出收起的顶栏） */ onPress?: () => void }) {
  return (
    <Pressable
      accessible={false}
      style={RNStyleSheet.absoluteFill}
      onPress={() => {
        onPress?.();
        scrollActiveToTop();
      }}
    />
  );
}
