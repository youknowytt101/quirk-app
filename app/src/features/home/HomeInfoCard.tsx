/**
 * 首页「最新」页内容顶部的长方形信息卡（2026-12-19 用户要求）：以后放动态展示的信息，具体放什么用户还没定，先占位。
 * 现在只是一块和格子同底色的空卡片，宽度撑满（外边距由列表表头的包裹层给，见 ForYouFeed），高 = 宽 / 6
 * （12-19 用户要求从宽 / 3 砍一半）；圆角同时间线帖子图片（TIMELINE_MEDIA_RADIUS，用户要求，瀑布流布局下也一样）。
 * 跟着列表一起滚，顶栏收起时一起滑走。
 */
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { TIMELINE_MEDIA_RADIUS } from '../shared/timeline/TimelineMedia';

/** 宽高比（宽 / 高） */
const CARD_ASPECT_RATIO = 6;

export function HomeInfoCard() {
  return <View testID="home.infoCard" style={styles.card} />;
}

const styles = StyleSheet.create((theme) => ({
  card: {
    width: '100%',
    aspectRatio: CARD_ASPECT_RATIO,
    borderRadius: TIMELINE_MEDIA_RADIUS,
    backgroundColor: theme.colors.surfaceCard,
  },
}));
