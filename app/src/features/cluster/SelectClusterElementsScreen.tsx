/**
 * 新建合集后的「Ideas for {name}」选元素页（m2633 SelectClusterElementsScreen + m2636 useSelectClusterElements
 * + m2634 GroupedImagesHeader + m2635 SelectableImageCard，路由 SelectClusterElements，注册在主栈 m2278）。
 *
 * 入口（m3037 CreateClusterSheet t1）：createSheetSourceContext === 'profile' 且不是子合集时，建完合集
 * navigate(MAIN, { screen: SELECT_CLUSTER_ELEMENTS, params: { searchTerm: 合集名, clusterId } })。
 *
 * 数据（m2636）：SearchGlobalElementsUser { searchTerm, origin SearchBox, contentType Image, enablePublicElements, pageSize 40 }，
 * 游标分页（onEndReachedThreshold 0.6）；选中用 Map(id → 图 url)，再点取消。
 * 提交（submitSelection）：有选中 → AddElementsToCluster({ userId, clusterId, elementIds })，失败不跳；然后完成：
 * completionLabel 'create'（默认）→ reset 到 MAIN → MAIN_TABS(index 2 = Profile) → Profile 栈 [ProfileRoot, UserCluster{clusterId}]；
 * completionLabel 'done' → goBack。
 * 按钮文案：completionLabel 'done' → common.done；否则有选中 cluster.createCluster，无选中 cluster.skipAndCreate。
 *
 * 样式（m2633）：container flex 1 background；groupedImagesHeaderContainer { 高 70、居中、background、zIndex 100 }；
 * title（列表头）largePlus、background；buttonContainer { absolute 底部、左右 md、paddingTop xl、paddingBottom 底部安全区 }，
 * 背景 LinearGradient [transparent → background]；网格 2 列；加载时骨架（Skeleton 圆角 element）。
 * SelectableImageCard（m2635）：card { background、padding 2 }，mediaContainer { 圆角 element、hairline surfaceBorder 边、
 * overflow hidden }；选中时 selectionBorder { absolute 铺满、边 2 primary、圆角 element } + 右上 xs 处 CheckIcon 16。
 * 实现差异：列表头标题的左右 / 上下间距原模块没给具体值（量不到），按 md 处理；勾图标颜色未取证（用白色）。
 */
import { CommonActions, useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { fixedColors } from '@quirk/tokens/tokens';
import { GatedElementImage } from '../shared/tiles/GatedElementImage';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet as RNStyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { Skeleton } from '../../components/Skeleton';
import { CheckIcon } from '../../components/icons/SvgIcons';
import { repositories } from '@quirk/data';
import type { FeedElement } from '@quirk/data/models/feed';
import { useToastStore } from '../../state/toastStore';
import { DEFAULT_GRID_GAP } from '../../theme/barConstants';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { GroupedImagesHeader } from './GroupedImagesHeader';
import { useSelectClusterElementsSearch } from '@quirk/data/queries/clusterSearchQueries';
import { resolveEndReachedThreshold } from '../../components/masonryDefaults';

const COLUMNS = 2;
const CARD_PADDING = 2;
const HEADER_HEIGHT = 70;

type Params = { searchTerm?: string; clusterId?: string; completionLabel?: 'create' | 'done' };

function isImageElement(e: FeedElement) {
  return !e.isVideo && e.text == null;
}

function SelectableImageCard({ element, width, selected, onSelect }: { element: FeedElement; width: number; selected: boolean; onSelect: () => void }) {
  const height = (width - CARD_PADDING * 2) / element.aspectRatio;
  return (
    <CustomPressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} style={[styles.card, { width }]} onPress={onSelect}>
      <View style={[styles.mediaContainer, { height }]}>
        <GatedElementImage elementId={element.id} source={element.image} style={styles.cardImage} />
      </View>
      {selected ? (
        <View pointerEvents="none" style={styles.selectionBorder}>
          <View style={styles.selectionIcon}>
            <CheckIcon size={16} color={fixedColors.onMedia} />
          </View>
        </View>
      ) : null}
    </CustomPressable>
  );
}

export function SelectClusterElementsScreen() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const navigation = useNavigation();
  const params = (useRoute().params ?? {}) as Params;
  const searchTerm = (params.searchTerm ?? '').trim();
  const clusterId = params.clusterId ?? '';
  const completionLabel = params.completionLabel ?? 'create';
  // m2056 DynamicBar 的隐藏路由表里有 SELECT_CLUSTER_ELEMENTS：本页不显示底部动态栏
  useHideDynamicBar();

  // m2636 useSelectClusterElements 的查询部分（S4 迁 urql：SearchGlobalElementsUser，contentType IMAGE，分页 40）
  const search = useSelectClusterElementsSearch({ searchTerm });
  // 只要图片元素（参考版查询本身就限 contentType IMAGE；这里兜底再滤一遍）
  const elements = useMemo(() => search.elements.filter(isImageElement), [search.elements]);
  const loading = search.isLoadingInitial || (search.loading && elements.length === 0);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<Map<string, FeedElement['image']>>(new Map());

  const fetchMore = () => {
    search.loadMore();
  };

  const toggle = (element: FeedElement) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(element.id)) next.delete(element.id);
      else next.set(element.id, element.image);
      return next;
    });
  };

  const complete = () => {
    if (completionLabel === 'done') {
      navigation.goBack();
      return;
    }
    // m2636 t12：reset 到主页 Tab，主页栈压上新合集
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [
          {
            name: 'MainTabs',
            state: {
              // 本版底部标签 Home / Chat / Profile（2026-11-29 删探索；社区 11-30 加、12-05 删）
              index: 2,
              routes: [
                { name: 'Home' },
                { name: 'Chat' },
                {
                  name: 'Profile',
                  state: { index: 1, routes: [{ name: 'ProfileRoot' }, { name: 'UserClusterRoot', params: { clusterId } }] },
                },
              ],
            },
          },
        ],
      }),
    );
  };

  const submit = async () => {
    if (saving) return;
    const ids = Array.from(selected.keys());
    if (ids.length > 0) {
      setSaving(true);
      try {
        await repositories.cluster.connectElements(clusterId, ids);
      } catch {
        setSaving(false);
        useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
        return;
      }
      setSaving(false);
    }
    complete();
  };

  const columnWidth = (width - DEFAULT_GRID_GAP) / COLUMNS;
  const columns = useMemo(() => {
    const cols: FeedElement[][] = Array.from({ length: COLUMNS }, () => []);
    const heights = new Array(COLUMNS).fill(0);
    elements.forEach((e) => {
      const target = heights[0] <= heights[1] ? 0 : 1;
      cols[target].push(e);
      heights[target] += 1 / e.aspectRatio;
    });
    return cols;
  }, [elements]);

  const buttonText = completionLabel === 'done' ? t('common.done') : selected.size > 0 ? t('cluster.createCluster') : t('cluster.skipAndCreate');

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.groupedImagesHeaderContainer}>
        <GroupedImagesHeader selectedImages={Array.from(selected.values())} />
      </View>
      <FlatList
        data={[0]}
        keyExtractor={() => 'grid'}
        onEndReached={fetchMore}
        // m2633 传 0.6，m2325 网格取 max(阈值, 1)（F8）
        onEndReachedThreshold={resolveEndReachedThreshold(0.6, true)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120, paddingHorizontal: DEFAULT_GRID_GAP / 2 }}
        ListHeaderComponent={<Text style={styles.title}>{t('cluster.ideasFor', { searchTerm })}</Text>}
        renderItem={() =>
          loading ? (
            <View style={styles.grid}>
              {[0, 1].map((c) => (
                <View key={c} style={styles.column}>
                  {[1.2, 0.8, 1.4].map((ratio, i) => (
                    <View key={i} style={{ padding: CARD_PADDING }}>
                      <Skeleton height={(columnWidth - CARD_PADDING * 2) * (c === 0 ? ratio : 2.2 - ratio)} borderRadius={theme.borderRadius.element} />
                    </View>
                  ))}
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.grid}>
              {columns.map((col, c) => (
                <View key={c} style={styles.column}>
                  {col.map((e) => (
                    <SelectableImageCard key={e.id} element={e} width={columnWidth} selected={selected.has(e.id)} onSelect={() => toggle(e)} />
                  ))}
                </View>
              ))}
            </View>
          )
        }
      />
      <LinearGradient colors={['transparent', theme.colors.surfacePage]} style={[styles.buttonContainer, { paddingBottom: insets.bottom + theme.spacing.md }]}>
        <Button text={buttonText} onPress={submit} fullWidth loading={saving} disabled={loading || saving} />
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  groupedImagesHeaderContainer: {
    height: HEADER_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.surfacePage,
    zIndex: 100,
  },
  title: {
    ...theme.typography.headline2,
    color: theme.colors.textPrimary,
    backgroundColor: theme.colors.surfacePage,
    paddingHorizontal: theme.spacing.md - DEFAULT_GRID_GAP / 2,
    paddingBottom: theme.spacing.md,
  },
  grid: {
    flexDirection: 'row',
  },
  column: {
    flex: 1,
  },
  buttonContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xl,
  },
  card: {
    backgroundColor: theme.colors.surfacePage,
    padding: CARD_PADDING,
  },
  mediaContainer: {
    width: '100%',
    borderRadius: theme.borderRadius.element,
    borderWidth: RNStyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  selectionBorder: {
    position: 'absolute',
    top: CARD_PADDING,
    right: CARD_PADDING,
    bottom: CARD_PADDING,
    left: CARD_PADDING,
    borderWidth: 2,
    borderColor: theme.colors.actionPrimary,
    borderRadius: theme.borderRadius.element,
  },
  selectionIcon: {
    position: 'absolute',
    top: theme.spacing.xs,
    right: theme.spacing.xs,
  },
}));
