/**
 * 时间线布局的骨架（本版新增，参考版没有对应模块；2026-12-17）：首屏还没有内容时铺满一屏，翻页时列表尾巴放两条。
 * 和 TimelinePost 同样的左右留白、头像、名字行、媒体圆角，内容到了不跳位。
 */
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { TIMELINE_MEDIA_RADIUS } from '../shared/timeline/TimelineMedia';
import { TIMELINE_AVATAR } from './TimelinePost';

type Props = { rows?: number; topInset?: number };

export function TimelineSkeleton({ rows = 3, topInset = 0 }: Props) {
  return (
    <View style={{ paddingTop: topInset }} pointerEvents="none">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.row}>
          <View style={styles.avatar} />
          <View style={styles.body}>
            <View style={styles.name} />
            <View style={styles.line} />
            <View style={styles.media} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: { flexDirection: 'row', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
  avatar: { width: TIMELINE_AVATAR, height: TIMELINE_AVATAR, borderRadius: TIMELINE_AVATAR / 2, backgroundColor: theme.colors.surfaceCard },
  body: { flex: 1, gap: theme.spacing.xs },
  name: { width: 120, height: 12, marginTop: theme.spacing.xxs, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.surfaceCard },
  line: { width: '70%', height: 12, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.surfaceCard },
  media: { width: '100%', aspectRatio: 1, borderRadius: TIMELINE_MEDIA_RADIUS, backgroundColor: theme.colors.surfaceCard },
}));
