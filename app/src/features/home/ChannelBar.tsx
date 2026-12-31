/**
 * 首页频道栏（2026-11-29）。排版参考同类产品发现页（横滑频道），字号 / 尺寸 / 颜色用本版自己的设计语言（用户要求不照抄同类产品）。
 * 2026-12-15 用户要求（同短视频类产品首页）：频道栏挪进标题行当主标题（夹在左三道杠和右画布 Logo 中间，原来的 QUIRK 标题去掉），
 * 顶栏不垫底色；用 ScrollableTopTabBar（16 号 / 500、44 高），放不下就在两侧按钮之间横滑。
 * 选中不画下划线、只加粗（2026-12-15 用户要求，见 ScrollableTopTabBar）。
 * 标签行跟着页面横滑同步平移，选中的频道尽量居中、靠两头的停在边上（2026-12-22 用户要求照 X 重做，原来的「始终在正中 + 弹簧延迟」作废）；
 * 标签行也能自己横滑。见 ScrollableTopTabBar。
 * 右端加号去掉，改成长按这一行（频道上或空白处都行）开管理面板（GlobalChannelPanel，从底部滑出、盖到状态栏下沿）。
 * pagerX 是首页大 pager 的横向位置；关注也是频道（广场右边），频道 i 就是第 i 页，直接用。
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native-gesture-handler';

import { scrollActiveToTop } from '../../state/scrollToTop';
import type { SharedValue } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { ScrollableTopTabBar } from '../../components/ScrollableTopTabBar';
import { channelTitle } from './channels';
import { useTopicLabels } from './topicTranslationPrefs';

export function ChannelBar({
  channels,
  activeIndex,
  pagerX,
  layoutWidth,
  onChannelPress,
  onLongPress,
}: {
  channels: string[];
  /** 当前频道下标 */
  activeIndex: number;
  pagerX: SharedValue<number>;
  /** 首页 pager 的页宽（指示条 / 颜色按它插值） */
  layoutWidth: number;
  onChannelPress: (index: number) => void;
  /** 长按频道栏：开管理面板 */
  onLongPress: () => void;
}) {
  const { t } = useTranslation();
  // 热门关键词开着译文时话题频道显示译文（2026-12-15 用户要求，topicTranslationPrefs）
  const { label } = useTopicLabels(channels, true);
  const tabs = channels.map((key) => ({ key, title: channelTitle(key, t, label) }));
  // 行夹在两侧按钮中间，比整屏窄：居中按行宽算
  const [rowWidth, setRowWidth] = useState(layoutWidth);
  return (
    // 空白处长按也算（频道标签自己是按钮，长按走 onTabLongPress；两处可能都报，onLongPress 要幂等）。
    // 用手势库的 Pressable：顶栏透明，整行要在手势库里接住点击，不然空白处会点到下面的格子（见 TabTitleHeader 文件头）
    // 空白处点一下回顶（2026-12-19，state/scrollToTop；整行都是这个按钮，顶栏底下的回顶层接不到）
    <Pressable
      accessibilityHint={t('home.channelPanel.title')}
      onPress={scrollActiveToTop}
      onLongPress={onLongPress}
      onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}
      style={styles.bar}
    >
      <ScrollableTopTabBar
        tabs={tabs}
        pagerX={pagerX}
        layoutWidth={layoutWidth}
        rowWidth={rowWidth}
        activeIndex={activeIndex}
        onTabPress={onChannelPress}
        onTabLongPress={onLongPress}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create(() => ({
  bar: { flex: 1, justifyContent: 'center' },
}));
