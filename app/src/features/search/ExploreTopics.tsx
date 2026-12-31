/**
 * 搜索页「探索」标签页（本版自有，2026-12-23 用户要求，替掉热门帖子）：一个话题一组，话题名 + 帖子数 + 一排可以横滑的配图。
 * 点话题名搜这个词，点图进帖子，长按图收藏。话题和配图怎么挑在 server discovery/trending.ts。
 * 频道面板里开着「译文」时话题名显示译文（同 TrendingTopics），搜的还是原词。
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { getBlurhashColorStyle } from '@quirk/core/blurhashColor';
import { gridThumbnailSource } from '@quirk/core/imageUrl';
import type { FeedElement } from '@quirk/data';
import { INTERACTION_SOURCE } from '@quirk/data/models/interactions';
import { useExploreTopics, type ExploreTopic } from '@quirk/data/queries/exploreQueries';
import { useWithoutBlocked } from '@quirk/data/state/relationships';
import { AppImage } from '../../components/AppImage';
import { HEADER_SCROLL_EVENT_THROTTLE } from '../../components/collapsibleHeader';
import { CustomPressable } from '../../components/CustomPressable';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { ChevronRightIcon, PlayIcon, StackIcon } from '../../components/icons/AppIcons';
import { useMasonryListProps } from '../../components/masonryDefaults';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { Skeleton } from '../../components/Skeleton';
import { useOpenElementViewer, type ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import { topicChannelKey } from '../home/channels';
import { useTopicLabels } from '../home/topicTranslationPrefs';
import { FeedEmptyState, FeedErrorState } from '../shared/FeedStates';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { tileThumbCacheKey } from '../shared/tiles/tileImage';
import { CONTENT_BLUR_RADIUS, useContentTreatment } from '../shared/tiles/useContentTreatment';
import type { SearchHomePageProps } from './SearchHome';
import { usePullRefresh } from './usePullRefresh';

const CONTEXT_ID = 'search:explore';
/** 配图一样高，宽按图的比例走，太窄太宽的裁到这个范围 */
const THUMB_HEIGHT = 168;
const MIN_RATIO = 0.66;
const MAX_RATIO = 1.4;
const SKELETON_ROWS = 4;
const SKELETON_THUMBS = 4;

export function ExploreTopics({ onOpenViewer, onTopicPress, topInset, bottomInset, scrollHandler, listRef, onContentSizeChange }: SearchHomePageProps) {
  const listProps = useMasonryListProps();
  const { topics, loaded, fetching, error, refresh } = useExploreTopics();
  const keys = useMemo(() => topics.map((x) => topicChannelKey(x.name)), [topics]);
  const { label } = useTopicLabels(keys, true);
  const moveLongPress = useElementMoveLongPress({ attribution: { source: INTERACTION_SOURCE.Explore, contextId: CONTEXT_ID }, notInterested: true });
  const scrollY = useSharedValue(0);
  const pull = usePullRefresh(fetching, refresh);

  if (!loaded && error != null && !fetching) return <FeedErrorState topInset={topInset} onRetry={refresh} />;
  if (loaded && !fetching && topics.length === 0) return <FeedEmptyState topInset={topInset} subtitleKey="explore.comingSoonHint" />;

  return (
    <View style={styles.root}>
      <CustomRefreshControl {...pull} onScroll={scrollHandler} scrollY={scrollY} indicatorTopInset={topInset}>
        {({ onScroll }) => (
          <ReanimatedFlashList
            {...listProps}
            ref={listRef as never}
            data={topics}
            keyExtractor={(topic: ExploreTopic) => topic.name}
            ListHeaderComponent={loaded ? null : <ExploreSkeleton />}
            renderItem={({ item }: { item: ExploreTopic }) => (
              // key：列表复用格子时换话题要整行重建（横滑位置、打开的看图列表都是这一行自己的）
              <TopicRow
                key={item.name}
                topic={item}
                title={label(item.name)}
                onTopicPress={onTopicPress}
                onOpenViewer={onOpenViewer}
                onLongPress={moveLongPress.onLongPressElement}
              />
            )}
            onScroll={onScroll}
            scrollEventThrottle={HEADER_SCROLL_EVENT_THROTTLE}
            onContentSizeChange={onContentSizeChange}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingTop: topInset, paddingBottom: bottomInset }}
          />
        )}
      </CustomRefreshControl>
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </View>
  );
}

function TopicRow({
  topic,
  title,
  onTopicPress,
  onOpenViewer,
  onLongPress,
}: {
  topic: ExploreTopic;
  title: string;
  onTopicPress: (topic: string) => void;
  onOpenViewer: (params: ElementViewerNavigateParams) => void;
  onLongPress: (elementId: string) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const elements = useWithoutBlocked(topic.elements);
  const { openTile } = useOpenElementViewer({
    elements,
    userInteractionSource: INTERACTION_SOURCE.Explore,
    interactionContextId: CONTEXT_ID,
    onNavigate: onOpenViewer,
  });
  if (elements.length === 0) return null;
  return (
    <View style={styles.row}>
      <CustomPressable
        testID="search.explore.topic"
        haptics={false}
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={() => onTopicPress(topic.name)}
        style={styles.header}
      >
        <View style={styles.headerText}>
          <Text style={styles.name} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.count}>{t('home.channelPanel.squarePosts', { count: topic.postCount })}</Text>
        </View>
        <ChevronRightIcon size={20} color={theme.colors.textTertiary} />
      </CustomPressable>
      <Thumbs>
        {elements.map((element) => (
          <Thumb key={element.id} element={element} onPress={() => openTile(element)} onLongPress={() => onLongPress(element.id)} />
        ))}
      </Thumbs>
    </View>
  );
}

/** 手势库的 ScrollView：先于侧边栏的右滑手势和标签翻页认领横滑 */
function Thumbs({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
      {children}
    </ScrollView>
  );
}

function Thumb({ element, onPress, onLongPress }: { element: FeedElement; onPress: () => void; onLongPress: () => void }) {
  const { t } = useTranslation();
  // 同瀑布流格子：内容过滤为 Blur 的模糊显示；格子小，放不下「查看露骨内容」按钮，点进帖子再揭开
  const treatment = useContentTreatment(element.id, element);
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  const width = Math.round(THUMB_HEIGHT * Math.min(Math.max(element.aspectRatio, MIN_RATIO), MAX_RATIO));
  return (
    <CustomPressable
      testID="search.explore.thumb"
      haptics={false}
      accessibilityRole="button"
      accessibilityLabel={t('common.elements')}
      onPress={onPress}
      onLongPress={onLongPress}
    >
      <View style={[styles.thumb, { width }, getBlurhashColorStyle(element.blurHash)]}>
        <AppImage
          source={gridThumbnailSource(element.image)}
          cacheKey={tileThumbCacheKey(element.id)}
          style={styles.image}
          contentFit="cover"
          transition={0}
          blurRadius={treatment === 'Blur' ? CONTENT_BLUR_RADIUS : 0}
          onError={() => setFailed(true)}
        />
        {element.isVideo ? (
          <View style={styles.badge}>
            <PlayIcon />
          </View>
        ) : element.mediaCount > 1 ? (
          <View style={styles.badge}>
            <StackIcon />
          </View>
        ) : null}
      </View>
    </CustomPressable>
  );
}

function ExploreSkeleton() {
  const { theme } = useUnistyles();
  return (
    <View>
      {Array.from({ length: SKELETON_ROWS }, (_, row) => (
        <View key={row} style={styles.row}>
          <View style={styles.header}>
            <View style={styles.skeletonTitle}>
              <Skeleton height={20} borderRadius={theme.borderRadius.xs} />
            </View>
          </View>
          <View style={[styles.thumbs, styles.skeletonThumbs]}>
            {Array.from({ length: SKELETON_THUMBS }, (__, i) => (
              <View key={i} style={styles.skeletonThumb}>
                <Skeleton height={THUMB_HEIGHT} borderRadius={theme.borderRadius.element} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { flex: 1 },
  row: { paddingBottom: theme.spacing.md },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md },
  headerText: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  name: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  count: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  thumbs: { flexDirection: 'row', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md },
  thumb: { height: THUMB_HEIGHT, borderRadius: theme.borderRadius.element, overflow: 'hidden', backgroundColor: theme.colors.surfaceCard },
  image: { width: '100%', height: '100%' },
  badge: { position: 'absolute', top: 8, right: 8 },
  skeletonTitle: { width: 120 },
  skeletonThumbs: { overflow: 'hidden' },
  skeletonThumb: { width: 126 },
}));
