/** 关注流顶上的「有新帖子」提示（本版新增，参考版没有对应模块；2026-12-21，照 X）：箭头 + 最多三个作者头像 + 文字，点了回顶并刷新。 */
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { FollowingHeadPost } from '@quirk/data/queries/followingHead';
import { Avatar } from '../../components/Avatar';
import { CustomPressable } from '../../components/CustomPressable';
import { ArrowUpIcon } from '../../components/icons';
import { MOTION_DURATION } from '../../theme/motion';

const AVATARS_MAX = 3;

export function NewPostsPill({ posts, top, onPress }: { posts: readonly FollowingHeadPost[]; top: number; onPress: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  if (posts.length === 0) return null;
  const authors = [...new Map(posts.map((post) => [post.author.id, post.author])).values()].slice(0, AVATARS_MAX);
  return (
    <Animated.View
      entering={FadeInUp.duration(MOTION_DURATION.base)}
      exiting={FadeOutUp.duration(MOTION_DURATION.fast)}
      style={[styles.position, { top }]}
      pointerEvents="box-none"
    >
      <CustomPressable testID="timeline.newPosts" accessibilityRole="button" accessibilityLabel={t('home.newPosts')} onPress={onPress} style={styles.pill}>
        <ArrowUpIcon size={16} color={theme.colors.onAction} />
        <View style={styles.avatars}>
          {authors.map((author, i) => (
            <Avatar key={author.id} source={author.avatar} size="extraSmall" seed={author.id} style={i > 0 ? styles.overlap : undefined} />
          ))}
        </View>
        <Text style={styles.label} numberOfLines={1}>
          {t('home.newPosts')}
        </Text>
      </CustomPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  position: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.actionPrimary,
  },
  avatars: { flexDirection: 'row' },
  overlap: { marginLeft: -8 },
  label: { ...theme.typography.subtext1Medium, color: theme.colors.onAction },
}));
