/**
 * 搜索页「当前趋势」标签页（本版自有）：热门话题榜，名次 + 话题 + 近 7 天的帖子数，点了就搜这个词。排行规则在 server discovery/trending.ts。
 * 2026-12-22 用户要求照同类产品的搜索页加；2026-12-23 起独占一个标签页，全部列出来，不再折叠成 5 条。
 * 频道面板里开着「译文」时这里也显示译文（同分类栏，home/topicTranslationPrefs），搜的还是原词。
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useTrendingTopics, type TopicSuggestion } from '@quirk/data/queries/smallQueries';
import { HEADER_SCROLL_EVENT_THROTTLE } from '../../components/collapsibleHeader';
import { CustomPressable } from '../../components/CustomPressable';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { Skeleton } from '../../components/Skeleton';
import { topicChannelKey } from '../home/channels';
import { useTopicLabels } from '../home/topicTranslationPrefs';
import { FeedEmptyState, FeedErrorState } from '../shared/FeedStates';
import type { SearchHomePageProps } from './SearchHome';
import { usePullRefresh } from './usePullRefresh';

/** 前几名的名次用主文字色 */
const TOP_RANKS = 3;
const SKELETON_ROWS = 10;
const NO_TOPICS: TopicSuggestion[] = [];

export function TrendingTopics({ onTopicPress, topInset, bottomInset, scrollHandler, listRef, onContentSizeChange }: SearchHomePageProps) {
  const { t } = useTranslation();
  const { topics: data, fetching, error, refresh } = useTrendingTopics();
  const topics = data ?? NO_TOPICS;
  const loaded = data != null;
  const keys = useMemo(() => topics.map((x) => topicChannelKey(x.name)), [topics]);
  const { label } = useTopicLabels(keys, true);
  const scrollY = useSharedValue(0);
  const pull = usePullRefresh(fetching, refresh);

  if (!loaded && error != null && !fetching) return <FeedErrorState topInset={topInset} onRetry={refresh} />;
  if (loaded && !fetching && topics.length === 0) return <FeedEmptyState topInset={topInset} subtitleKey="explore.comingSoonHint" />;

  return (
    <CustomRefreshControl {...pull} onScroll={scrollHandler} scrollY={scrollY} indicatorTopInset={topInset}>
      {({ onScroll }) => (
        <ReanimatedFlashList
          ref={listRef as never}
          data={topics}
          keyExtractor={(topic: TopicSuggestion) => topic.name}
          ListHeaderComponent={loaded ? null : <TrendingSkeleton />}
          renderItem={({ item, index }: { item: TopicSuggestion; index: number }) => (
            <CustomPressable
              testID="search.trending.item"
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel={label(item.name)}
              onPress={() => onTopicPress(item.name)}
              style={styles.row}
            >
              <Text style={[styles.rank, index < TOP_RANKS ? styles.rankTop : null]}>{index + 1}</Text>
              <View style={styles.main}>
                <Text style={styles.name} numberOfLines={1}>
                  {label(item.name)}
                </Text>
                <Text style={styles.count}>{t('home.channelPanel.squarePosts', { count: item.postCount })}</Text>
              </View>
            </CustomPressable>
          )}
          onScroll={onScroll}
          scrollEventThrottle={HEADER_SCROLL_EVENT_THROTTLE}
          onContentSizeChange={onContentSizeChange}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: topInset, paddingBottom: bottomInset }}
        />
      )}
    </CustomRefreshControl>
  );
}

function TrendingSkeleton() {
  const { theme } = useUnistyles();
  return (
    <View>
      {Array.from({ length: SKELETON_ROWS }, (_, i) => (
        <View key={i} style={styles.row}>
          <View style={styles.skeleton}>
            <Skeleton height={20} borderRadius={theme.borderRadius.xs} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs },
  rank: { ...theme.typography.subtext1Medium, color: theme.colors.textTertiary, width: 32, fontVariant: ['tabular-nums'] },
  rankTop: { color: theme.colors.textPrimary },
  main: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  name: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  count: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  skeleton: { width: 180, marginLeft: theme.spacing.xxxl },
}));
