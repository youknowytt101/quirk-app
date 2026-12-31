/**
 * 我的数据（本版 11-28，首页侧边栏；以后收益挂在这里）。2026-11-28 用户定不区分创作者 / 收藏家，一套统一口径。
 * 服务端口径见 server/src/modules/creator/creatorStats.ts，元素那几项和元素互动面板的数字一致
 *（含机器人；收藏按人、不算作者；查看 / 下载 / 转发不算作者）。文件名 / 路由名保留 CreatorStats：改名会让线上老包对不上。
 *
 * - 区间：近 7 天 / 近 30 天（按手机时区切天，含今天），整页都跟着区间走（12-15 用户定，排行也是）
 * - 八格：查看 / 收藏 / 下载 / 转发 / 评论 / 粉丝 / 合集 / 合集被关注；大字 = 区间内新增，
 *   小字 = 和上一个同样天数的区间比（12-15：涨用主色、跌用 alert；上一周期是 0 就写 +新增数）。点格子切换下面的每日趋势
 * - 每日趋势：标题行右边是这项的累计；柱状图（最高的柱子顶满，0 的天画一条底线），按住 / 拖动看某一天的数，松手后保留，
 *   换区间 / 换指标清掉；下面首尾日期，中间是最高值或选中那天
 * - 元素排行：按查看 / 收藏 / 下载 / 转发 / 评论（区间内，只列 > 0 的）每页 20，「加载更多」翻页，点了进元素页
 * - 合集排行：按被关注 / 元素数（区间内新增，只算普通合集），同上，点了进合集页
 * - 加载：第一次是骨架；换区间 / 下拉刷新时旧数据留着压暗，新的回来整体替换（格子和图表不会一边新一边旧）
 * - 什么数都是 0 的账号也照常显示格子 / 图表 / 排行（12-15 用户定：默认展示 0，不要单独的空状态卡）
 * - 顶部同首页（2026-12-19 用户要求）：透明顶栏浮在内容上（TabTitleHeader transparent：左返回、中间标题），
 *   上滑整块收走（含状态栏那段）、下滑放出来（collapsibleHeader）；内容顶部留出顶栏高，下拉刷新的圈从顶栏下沿长出来；
 *   点顶栏空白处 / 收起后状态栏下面的感应带回顶（state/scrollToTop）
 */
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { FilterChip } from '../../components/FilterChip';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { HEADER_SCROLL_EVENT_THROTTLE, useCollapsibleHeader, useCollapsibleHeaderList } from '../../components/collapsibleHeader';
import { HeaderBackButton } from '../../components/HeaderIconButton';
import { TabTitleHeader } from '../../components/TabTitleHeader';
import { HEADER_CONTENT_HEIGHT } from '../../theme/barConstants';
import { Skeleton } from '../../components/Skeleton';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';
import { gridThumbnailSource } from '@quirk/core/imageUrl';
import { elementViewerRouteParams, useOpenElementViewer, type ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import {
  CLUSTER_TOP_METRICS,
  CREATOR_METRICS,
  TOP_METRICS,
  useCreatorStats,
  useTopClusters,
  useTopElements,
  type ClusterTopMetricKey,
  type CreatorMetricKey,
  type TopMetricKey,
} from '@quirk/data/queries/creatorQueries';

const RANGES = [7, 30] as const;
const CHART_HEIGHT = 120;
const THUMB = 56;
/** 内容在顶栏收起逻辑里的 id（只有这一条） */
const STATS_LIST_ID = 'list:creatorStats';
/** 换条件 / 刷新时旧数据压暗到多少 */
const STALE_OPACITY = 0.4;

type Props = {
  navigation: { goBack: () => void; navigate: (route: string, params?: object) => void };
};

function formatNumber(n: number, lang: string) {
  try {
    return new Intl.NumberFormat(lang).format(n);
  } catch {
    return String(n);
  }
}

/** 百分比按语言格式（fr / de 是「12 %」），取整；Intl 不可用时退回「12%」 */
function formatPercent(ratio: number, lang: string) {
  try {
    return new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0 }).format(ratio);
  } catch {
    return `${Math.round(ratio * 100)}%`;
  }
}

/** 环比：up / down / flat，文字是 +12% / -5% / 0%；上一周期是 0 时写 +新增数；两边都是 0 → null（不显示） */
function changeOf(cur: number, prev: number, fmt: (n: number) => string, lang: string): { text: string; dir: 'up' | 'down' | 'flat' } | null {
  if (cur === 0 && prev === 0) return null;
  if (prev === 0) return { text: `+${fmt(cur)}`, dir: 'up' };
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (pct === 0) return { text: formatPercent(0, lang), dir: 'flat' };
  return { text: `${pct > 0 ? '+' : '-'}${formatPercent(Math.abs(pct) / 100, lang)}`, dir: pct > 0 ? 'up' : 'down' };
}

/** 没有环比 / 还没加载时的占位 */
const PLACEHOLDER = '–';

export function CreatorStatsScreen({ navigation }: Props) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const [metric, setMetric] = useState<CreatorMetricKey>('views');
  const [sort, setSort] = useState<TopMetricKey>('views');
  const [clusterSort, setClusterSort] = useState<ClusterTopMetricKey>('follows');
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [chartWidth, setChartWidth] = useState(0);
  const [pulling, setPulling] = useState(false);
  // 点顶栏回顶（state/scrollToTop）
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef);
  // 顶栏随滚动收起（同首页，见文件头）
  const [headerHeight, setHeaderHeight] = useState(0);
  const { headerChrome, revealHeader, rootStyle, contentStyle, collapsed } = useCollapsibleHeader(insets.top + HEADER_CONTENT_HEIGHT, STATS_LIST_ID);
  const { scrollHandler, onContentSizeChange } = useCollapsibleHeaderList(headerChrome, STATS_LIST_ID, listRef);
  const { stats, error, loading, reload } = useCreatorStats(days);
  const top = useTopElements(sort, days);
  const topClusters = useTopClusters(clusterSort, days);
  const fmt = (n: number) => formatNumber(n, i18n.language);

  const topElements = (top.items ?? []).map((r) => r.element);
  const navigateToElementViewer = useCallback(
    (params: ElementViewerNavigateParams) => navigation.navigate('Explore', { screen: 'ElementsViewer', params: elementViewerRouteParams(params) }),
    [navigation],
  );
  const viewer = useOpenElementViewer({ elements: topElements, onNavigate: navigateToElementViewer });

  // 下拉刷新：三个请求都回来才收起
  const anyLoading = loading || top.loading || topClusters.loading;
  useEffect(() => {
    if (pulling && !anyLoading) setPulling(false);
  }, [pulling, anyLoading]);
  const refresh = () => {
    setPulling(true);
    reload();
    top.reload();
    topClusters.reload();
  };

  const retryRow = (onRetry: () => void) => (
    <View style={styles.inlineError}>
      <Text style={styles.muted}>{t('errors.pleaseTryAgain')}</Text>
      <Button size="small" fitContent variant="secondary" text={t('common.retry')} onPress={onRetry} />
    </View>
  );

  // 翻页失败时按钮变「重试」，点了再翻同一页
  const loadMoreButton = (list: { hasMore: boolean; loadingMore: boolean; moreError: boolean; loadMore: () => void }) =>
    list.hasMore ? (
      <View style={styles.loadMore}>
        <Button
          size="small"
          fitContent
          variant="secondary"
          text={list.moreError ? t('common.retry') : t('creator.loadMore')}
          loading={list.loadingMore}
          onPress={list.loadMore}
        />
      </View>
    ) : null;

  const pickRange = (r: (typeof RANGES)[number]) => {
    setDays(r);
    setSelectedDay(null);
  };
  const pickMetric = (m: CreatorMetricKey) => {
    setMetric(m);
    setSelectedDay(null);
  };

  const daily = stats?.daily ?? [];
  const values = daily.map((d) => d[metric]);
  const max = Math.max(1, ...values);
  const shortDate = (iso: string) => iso.slice(5).replace('-', '/');
  const selected = selectedDay != null ? daily[selectedDay] : undefined;

  // 按住 / 拖动选某一天：按横坐标算第几根柱子（柱子都是 pointerEvents none，locationX 相对整个柱区）。
  // 按下就先选上给反馈；手势被页面滚动接走（onResponderTerminate）就退回按下前的选中，免得上下滑页面时误选
  const selectionBeforeTouch = useRef<number | null>(null);
  const pickDayAt = (e: GestureResponderEvent) => {
    if (chartWidth <= 0 || daily.length === 0) return;
    const i = Math.floor((e.nativeEvent.locationX / chartWidth) * daily.length);
    setSelectedDay(Math.min(daily.length - 1, Math.max(0, i)));
  };
  const onChartGrant = (e: GestureResponderEvent) => {
    selectionBeforeTouch.current = selectedDay;
    pickDayAt(e);
  };
  const onChartTerminate = () => setSelectedDay(selectionBeforeTouch.current);
  const onChartLayout = (e: LayoutChangeEvent) => setChartWidth(e.nativeEvent.layout.width);

  // 换条件 / 刷新中，或者刷新失败（屏幕上还是上一次的数）：压暗，失败时上面给重试
  const stale = (loading || error) && stats != null;

  const statsSection = (
    <>
      {error && stats != null ? retryRow(reload) : null}
      <View style={stale ? styles.stale : null}>
        {/* 八格 */}
        <View style={styles.tiles}>
          {CREATOR_METRICS.map((m) => {
            const change = stats ? changeOf(stats.recent[m], stats.previous[m], fmt, i18n.language) : null;
            return (
              <CustomPressable
                key={m}
                accessibilityRole="button"
                accessibilityState={{ selected: metric === m }}
                style={[styles.tile, metric === m ? styles.tileActive : null]}
                onPress={() => pickMetric(m)}
              >
                <Text style={styles.tileLabel} numberOfLines={1}>
                  {t(`creator.metric.${m}`)}
                </Text>
                {stats ? (
                  <>
                    <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
                      {fmt(stats.recent[m])}
                    </Text>
                    <Text
                      style={[styles.tileChange, change?.dir === 'up' ? styles.changeUp : change?.dir === 'down' ? styles.changeDown : null]}
                      numberOfLines={1}
                    >
                      {change?.text ?? PLACEHOLDER}
                    </Text>
                  </>
                ) : (
                  <>
                    <Skeleton width="70%" height={24} style={styles.skeletonValue} />
                    <Skeleton width="45%" height={12} style={styles.skeletonChange} />
                  </>
                )}
              </CustomPressable>
            );
          })}
        </View>

        {/* 每日趋势 */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitleText}>
            {t('creator.daily')} · {t(`creator.metric.${metric}`)}
          </Text>
          {stats ? <Text style={styles.sectionCount}>{t('creator.total', { formatted: fmt(stats.totals[metric]) })}</Text> : null}
        </View>
        <View style={styles.chart}>
          {stats ? (
            <>
              <View
                style={styles.bars}
                onLayout={onChartLayout}
                onStartShouldSetResponder={() => true}
                onResponderGrant={onChartGrant}
                onResponderMove={pickDayAt}
                onResponderTerminationRequest={() => true}
                onResponderTerminate={onChartTerminate}
              >
                {daily.map((d, i) => {
                  const v = d[metric];
                  const dim = selectedDay != null && selectedDay !== i;
                  return (
                    <View key={d.date} style={styles.barSlot} pointerEvents="none" accessibilityLabel={`${d.date} ${v}`}>
                      <View
                        style={[
                          styles.bar,
                          { height: v > 0 ? Math.max(3, (v / max) * CHART_HEIGHT) : 1 },
                          v === 0 ? styles.barZero : null,
                          dim ? styles.barDim : null,
                        ]}
                      />
                    </View>
                  );
                })}
              </View>
              {daily.length > 0 ? (
                <View style={styles.chartAxis}>
                  <Text style={styles.axisText}>{shortDate(daily[0]!.date)}</Text>
                  {selected ? (
                    <Text style={styles.axisSelected}>
                      {shortDate(selected.date)} · {fmt(selected[metric])}
                    </Text>
                  ) : (
                    <Text style={styles.axisText}>{t('creator.peak', { formatted: fmt(Math.max(0, ...values)) })}</Text>
                  )}
                  <Text style={styles.axisText}>{shortDate(daily[daily.length - 1]!.date)}</Text>
                </View>
              ) : null}
            </>
          ) : (
            <Skeleton height={CHART_HEIGHT + 22} />
          )}
        </View>
      </View>
    </>
  );

  const elementsSection = (
    <>
      <Text style={styles.sectionTitle}>
        {t('creator.topElements')}
        {stats ? <Text style={styles.sectionCount}> {t('creator.elementCount', { count: stats.totals.elements })}</Text> : null}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {TOP_METRICS.map((m) => (
          <FilterChip key={m} label={t(`creator.metric.${m}`)} selected={sort === m} onPress={() => setSort(m)} />
        ))}
      </ScrollView>
      {top.error ? retryRow(top.reload) : null}
      {top.items != null && top.items.length === 0 ? (
        <Text style={[styles.muted, styles.emptyTop]}>{(stats?.totals.elements ?? 0) > 0 ? t('creator.rangeEmpty') : t('creator.empty')}</Text>
      ) : null}
      <View style={(top.loading || top.error) && top.items != null ? styles.stale : null}>
        {(top.items ?? []).map((r, i) => (
          <CustomPressable key={r.element.id} accessibilityRole="button" style={styles.row} onPress={() => viewer.openById(r.element.id)}>
            <Text style={styles.rank}>{i + 1}</Text>
            {r.element.text ? (
              <View style={[styles.thumb, styles.textThumb]}>
                <Text style={styles.textThumbBody} numberOfLines={3}>
                  {r.element.text.body}
                </Text>
              </View>
            ) : (
              <Image source={gridThumbnailSource(r.element.image)} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" />
            )}
            <View style={styles.rowBody}>
              <Text style={styles.rowMain}>
                {fmt(r[sort])} <Text style={styles.rowMainLabel}>{t(`creator.metric.${sort}`)}</Text>
              </Text>
              <Text style={styles.rowOthers} numberOfLines={1}>
                {TOP_METRICS.filter((m) => m !== sort)
                  .map((m) => `${t(`creator.metric.${m}`)} ${fmt(r[m])}`)
                  .join(' · ')}
              </Text>
            </View>
          </CustomPressable>
        ))}
        {loadMoreButton(top)}
      </View>
    </>
  );

  const clustersSection = (
    <>
      <Text style={styles.sectionTitle}>
        {t('creator.topClusters')}
        {stats ? <Text style={styles.sectionCount}> {t('creator.clusterCount', { count: stats.totals.clusters })}</Text> : null}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {CLUSTER_TOP_METRICS.map((m) => (
          <FilterChip key={m} label={t(`creator.clusterMetric.${m}`)} selected={clusterSort === m} onPress={() => setClusterSort(m)} />
        ))}
      </ScrollView>
      {topClusters.error ? retryRow(topClusters.reload) : null}
      {topClusters.items != null && topClusters.items.length === 0 ? (
        <Text style={[styles.muted, styles.emptyTop]}>{(stats?.totals.clusters ?? 0) > 0 ? t('creator.rangeEmpty') : t('creator.clusterEmpty')}</Text>
      ) : null}
      <View style={(topClusters.loading || topClusters.error) && topClusters.items != null ? styles.stale : null}>
        {(topClusters.items ?? []).map((r, i) => (
          <CustomPressable
            key={r.cluster.id}
            accessibilityRole="button"
            style={styles.row}
            onPress={() => navigation.navigate('Explore', { screen: 'UserClusterRoot', params: { clusterId: r.cluster.id } })}
          >
            <Text style={styles.rank}>{i + 1}</Text>
            {r.cluster.coverImageUrl ? (
              <Image source={{ uri: r.cluster.coverImageUrl }} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" />
            ) : (
              <View style={styles.thumb} />
            )}
            <View style={styles.rowBody}>
              <Text style={styles.rowMain} numberOfLines={1}>
                {r.cluster.name}
              </Text>
              <Text style={styles.rowOthers} numberOfLines={1}>
                {CLUSTER_TOP_METRICS.map((m) => `${t(`creator.clusterMetric.${m}`)} ${fmt(r[m])}`).join(' · ')}
              </Text>
            </View>
          </CustomPressable>
        ))}
        {loadMoreButton(topClusters)}
      </View>
    </>
  );

  return (
    <View style={styles.container}>
      <CustomRefreshControl isRefreshing={pulling} onRefresh={refresh} onScroll={scrollHandler} indicatorTopInset={headerHeight}>
        {({ onScroll }) => (
          <Animated.ScrollView
            ref={listRef as never}
            onContentSizeChange={onContentSizeChange}
            onScroll={onScroll}
            scrollEventThrottle={HEADER_SCROLL_EVENT_THROTTLE}
            contentContainerStyle={{ paddingTop: headerHeight, paddingBottom: insets.bottom + 120 }}
          >
            {error && stats == null ? (
              <View style={styles.errorBox}>
                <Text style={styles.muted}>{t('errors.pleaseTryAgain')}</Text>
                <Button size="small" fitContent variant="secondary" text={t('common.retry')} onPress={reload} />
              </View>
            ) : (
              <>
                {/* 区间 + 环比说明 */}
                <View style={styles.ranges}>
                  {RANGES.map((r) => (
                    <FilterChip key={r} label={t('creator.lastDays', { count: r })} selected={days === r} onPress={() => pickRange(r)} />
                  ))}
                  <Text style={styles.compareNote} numberOfLines={1}>
                    {t('creator.compareTo', { count: days })}
                  </Text>
                </View>
                {statsSection}
                {elementsSection}
                {clustersSection}
              </>
            )}
          </Animated.ScrollView>
        )}
      </CustomRefreshControl>
      <TabTitleHeader
        transparent
        title={t('drawer.creatorStats')}
        topInset={insets.top}
        startAccessory={<HeaderBackButton onPress={navigation.goBack} accessibilityLabel={t('common.back')} />}
        rootStyle={rootStyle}
        contentStyle={contentStyle}
        collapsed={collapsed}
        onRevealHeader={revealHeader}
        onLayout={setHeaderHeight}
      />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  stale: { opacity: STALE_OPACITY },
  ranges: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs },
  compareNote: { ...theme.typography.subtext2, color: theme.colors.textTertiary, flex: 1, textAlign: 'right' },
  errorBox: { alignItems: 'center', gap: theme.spacing.sm, paddingTop: theme.spacing.xl },
  inlineError: { alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.lg },
  muted: { ...theme.typography.subtext1, color: theme.colors.textTertiary, textAlign: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: theme.spacing.md - theme.spacing.xs, paddingTop: theme.spacing.sm },
  // 选中的格子（下面趋势图画的那项）垫一层 elevated 底
  tile: { width: '25%', padding: theme.spacing.xs, borderRadius: theme.borderRadius.md },
  tileActive: { backgroundColor: theme.colors.surfaceCard },
  tileLabel: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  tileValue: { ...theme.typography.headline2, color: theme.colors.textPrimary, marginTop: theme.spacing.xxxs },
  tileChange: { ...theme.typography.subtext2, color: theme.colors.textTertiary, marginTop: theme.spacing.xxxs },
  changeUp: { color: theme.colors.textPrimary },
  changeDown: { color: theme.colors.danger },
  skeletonValue: { marginTop: theme.spacing.iconGap },
  skeletonChange: { marginTop: theme.spacing.iconGap },
  sectionTitle: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.textPrimary,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xl,
    paddingBottom: theme.spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xl,
    paddingBottom: theme.spacing.sm,
  },
  sectionTitleText: { ...theme.typography.bodyBold, color: theme.colors.textPrimary, flexShrink: 1 },
  sectionCount: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  chart: { marginHorizontal: theme.spacing.md, padding: theme.spacing.sm, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceCard },
  // web 上鼠标拖动选日时不要顺带选中文字
  bars: { height: CHART_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.xxxs, userSelect: 'none' },
  barSlot: { flex: 1, height: CHART_HEIGHT, justifyContent: 'flex-end' },
  bar: { borderRadius: theme.borderRadius.element, backgroundColor: theme.colors.actionPrimary },
  barZero: { backgroundColor: theme.colors.border },
  barDim: { opacity: 0.3 },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.xs },
  axisText: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  axisSelected: { ...theme.typography.subtext2Medium, color: theme.colors.textPrimary },
  chips: { gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.sm },
  emptyTop: { paddingTop: theme.spacing.lg, paddingHorizontal: theme.spacing.xl },
  loadMore: { alignItems: 'center', paddingTop: theme.spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs },
  rank: { ...theme.typography.subtext2Medium, color: theme.colors.textTertiary, width: 24, textAlign: 'center' },
  thumb: { width: THUMB, height: THUMB, borderRadius: theme.borderRadius.xs, backgroundColor: theme.colors.surfaceCard },
  textThumb: { padding: theme.spacing.xxs, justifyContent: 'center' },
  textThumbBody: { ...theme.typography.subtext3, color: theme.colors.textSecondary },
  rowBody: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  rowMain: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  rowMainLabel: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  rowOthers: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
