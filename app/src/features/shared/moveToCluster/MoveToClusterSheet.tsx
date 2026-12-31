/**
 * 存入 / 移到合集面板（m3092 MoveSheet + m3111 MoveSheetList + m3109 MoveSheetFooter + m3110 MoveSheetCreateRow
 * + m3114 ClusterRow + m3108 useMoveSheetSearch，常量 m3107，6j-1a）。
 *
 * 结构（原 MoveSheetContent / MoveSheetList）：搜索框（SearchInput 高 46）→ 发丝线 → 列表
 * （紧凑模式不画搜索框和发丝线：合集数 ≤ 4 且都没有子合集，m3107 shouldUseCompactMoveSheet / m3111 compactList，2026-11-27 补）
 * （首行 Profile「Display on profile」= 存到主页，只在长按保存时有；然后每个合集一行）→ 底栏（渐变 + 新建合集行）。
 * 参考版没有「Move」标题。
 * - 行（m3114 ClusterRow，m3107）：高 ROW_HEIGHT 60、左缩进 ROW_LEADING_INSET = spacing.lg、缩略图 THUMBNAIL_SIZE 40、
 *   标题 regularPlus primary / 副标题 caption tertiary（元素数），右侧 ADD_BUTTON_BOX_WIDTH 72 的盒子里一个 ＋ 按钮（m3115 ConnectAddButton）
 * - Profile 行缩略图里是 16 的 Logo（primary）
 * - 搜索（m3108）：按名称小写包含过滤；无匹配时空态 explore.searchClustersEmptyTitle / explore.searchEmptyHint
 * - 新建行（m3110）：MosaicPlaceholder 缩略图 + 「Create collection / Organize your elements」+ ＋（PlusIcon 18 secondary）；
 *   有搜索词时标题换成「prefix + query + suffix」三段（createNamedCollectionParts），前后缀文案来源未取到，**待确认**，先用 Create “query”
 * - 点行（m3094 handleRowConnect → connectClusterInstant）：立即连接，单选模式下随即关面板并出保存提示（调用方负责）
 * - 新建（m3119 useAutoConnectCreatedCluster）：建好后自动连接
 *
 * - 子合集树（6j-1b，m3113 ClusterGroup / m3116 ClusterSubtree + TreeRow / m3117 SubtreeActionRow，常量 m3107）：
 *   合集 hasSubClusters 时拉子合集（m3094 useMoveSheetSubclusters），父行下面一棵树。默认收起：超过 2 个只显示前 2 个
 *   + 「More」行（MoreIcon），点开显示全部 + 「Create subcollection」行（PlusIcon，开新建面板带父合集，m3093
 *   handleCreateSubclusterPress → handleOpenCreateCluster(parent)）；没有子合集整棵树不画（参考版 subclusters.length 为 0 返回 null）。
 *   子合集行缩进 SUBCLUSTER_LEADING_INSET = lg+44；树线 sheetElevated：竖干 left TREE_LINE_LEFT = lg+20−1、top −6、bottom 60、宽 2；
 *   每行一个肘 left TREE_LINE_LEFT、高 30、宽 TREE_ELBOW_WIDTH = (lg+20)/2+1、左 + 下边框 2、左下圆角 10。
 *   展开状态参考版是 useRecyclingState(false, [parent.id])，本版按父合集 id 存在面板里，面板每次打开重置。
 *   搜索（m3108）只按顶层合集名过滤，子合集跟着父合集走。
 * - 「不感兴趣」行（本版 2026-12-15 用户要求）：推荐类页面长按时（onNotInterested 给了才画），在新建行下面，
 *   眼睛划掉图标 + common.notInterested，没有副标题和 ＋。和新建行之间原来有一条通栏分割线，2026-12-17 用户要求去掉；底栏上沿那条（新建行上方）保留。
 * 没做：多选保持打开（allowMultipleSelection，
 * 参考版只在分享进来的草稿用）、已在合集里的 ✓ 态（本版不查元素归属）、分页加载 / 骨架。
 */
import { spacing } from '@quirk/tokens/tokens';
import { SHEET_HALF_DETENTS } from '../../../theme/sheetHeights';
import { SheetTitle } from '../../../components/GlassSheetPage';
import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Divider } from '../../../components/Divider';
import { EmptyState } from '../../../components/EmptyState';
import { SearchInput } from '../../../components/SearchInput';
import { AppSheet } from '../../../components/AppSheet';
import { CustomPressable } from '../../../components/CustomPressable';
import { PlusIcon } from '../../../components/icons/AppIcons';
import { Logo } from '../../../components/icons/Logo';
import { EyeOffIcon, MoreIcon } from '../../../components/icons/SvgIcons';
import { repositories } from '@quirk/data';
import type { ProfileCollection } from '@quirk/data/models/profile';
import { CreateClusterSheet } from './CreateClusterSheet';
import { fetchMoveSubclusters } from '@quirk/data/queries/moveSheetQueries';
import { gridThumbnailSource } from '@quirk/core/imageUrl';

/** m3107 */
const ROW_HEIGHT = 60;
const THUMBNAIL_SIZE = 40;
const ADD_BUTTON_BOX_WIDTH = 72;
/** m3107：SUBCLUSTER_LEADING_INSET = spacing.lg + 44；TREE_LINE_LEFT = lg + 20 − 1；TREE_ELBOW_WIDTH = (lg + 20) / 2 + 1 */
const SUBCLUSTER_EXTRA_INSET = 44;
const TREE_STROKE = 2;
const TREE_RADIUS = 10;
const TREE_LINE_TOP_OVERSHOOT = 6;
/** m3116 slot8：收起时显示的子合集数 */
const COLLAPSED_SUBCLUSTER_COUNT = 2;
/** m3116 slot9：More / Plus 图标尺寸 */
const SUBTREE_ACTION_ICON_SIZE = 24;
/** m3107 shouldUseCompactMoveSheet：合集数 ≤ 4 且没有带子合集的 → 紧凑模式（m3111 compactList：不画搜索框和发丝线） */
const COMPACT_MAX_CLUSTERS = 4;

export function MoveToClusterSheet({
  visible,
  collections,
  onSelect,
  onClose,
  onSelectProfile,
  onNotInterested,
}: {
  visible: boolean;
  collections: ProfileCollection[];
  onSelect: (collection: ProfileCollection) => void;
  onClose: () => void;
  /** 原 handleProfileConnect：给了才显示 Profile 行（长按保存时） */
  onSelectProfile?: () => void;
  /** 本版 2026-12-15：给了才在底栏新建行下面加「不感兴趣」行（推荐类页面长按时） */
  onNotInterested?: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  /** 新建子合集时的父合集（null = 新建顶层合集） */
  const [createParent, setCreateParent] = useState<ProfileCollection | null>(null);
  /** m3094 subclustersByParentId */
  const [subclustersByParentId, setSubclustersByParentId] = useState<Record<string, ProfileCollection[]>>({});
  /** 展开过的父合集（m3116 useRecyclingState(false, [parent.id])） */
  const [expandedParentIds, setExpandedParentIds] = useState<Record<string, true>>({});

  // 每次打开清空搜索（原 clearTransientSelectionState）
  useEffect(() => {
    if (visible) {
      setSearch('');
      setExpandedParentIds({});
    }
  }, [visible]);

  // m3094 useMoveSheetSubclusters：有子合集的父合集各拉一次
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const parents = collections.filter((c) => c.hasSubClusters === true);
    Promise.all(parents.map(async (p) => [p.id, await fetchMoveSubclusters(p.id)] as const))
      .then((entries) => {
        if (!cancelled) setSubclustersByParentId(Object.fromEntries(entries));
      })
      .catch(() => {
        // 参考版拉子合集失败也只是不画树
      });
    return () => {
      cancelled = true;
    };
  }, [visible, collections]);

  const searchTrimmed = search.trim();
  // m3108：名称小写包含搜索词
  const filtered = useMemo(
    () => (searchTrimmed.length === 0 ? collections : collections.filter((c) => c.name.toLowerCase().includes(searchTrimmed.toLowerCase()))),
    [collections, searchTrimmed],
  );
  const searchHasNoClusterMatches = searchTrimmed.length > 0 && filtered.length === 0;
  // m3093：isCompact = shouldUseCompactMoveSheet(estimatedClusterCount, clusters.some(c => c.hasSubClusters === true))
  const isCompact = collections.length <= COMPACT_MAX_CLUSTERS && !collections.some((c) => c.hasSubClusters === true);

  const connectCreated = async (clusterId: string, fallbackName: string) => {
    let name = fallbackName;
    try {
      name = (await repositories.cluster.getCluster(clusterId)).name;
    } catch {
      // 取不到就用输入的名字
    }
    onSelect({ id: clusterId, name, elementCount: 0, cover: null } as ProfileCollection);
  };

  const onCreatePress = async () => {
    if (searchTrimmed.length > 0) {
      // 有搜索词：直接用它建合集（原「Create “query”」行）
      const id = await repositories.cluster.createCluster({ name: searchTrimmed, isPrivate: false });
      await connectCreated(id, searchTrimmed);
      return;
    }
    setCreateParent(null);
    setCreateOpen(true);
  };

  // m3093 handleCreateSubclusterPress(parent) → handleOpenCreateCluster(parent)
  const onCreateSubcluster = (parent: ProfileCollection) => {
    setCreateParent(parent);
    setCreateOpen(true);
  };

  // m3109 MoveSheetFooter：新建行。走原生 footer：面板停在 SHEET_HALF 时内容按全屏高排，放在内容最下面会落到屏幕外
  const footer = (
    <View style={[styles.footer, { paddingBottom: insets.bottom + theme.spacing.sm }]}>
      <Row
        title={searchTrimmed.length > 0 ? `Create “${searchTrimmed}”` : t('cluster.newCollectionTitle')}
        subtitle={t('cluster.newCollectionSubtitle')}
        thumbnail={<View style={styles.mosaic} />}
        onPress={onCreatePress}
      />
      {onNotInterested != null ? (
        <Row
          title={t('common.notInterested')}
          thumbnail={<EyeOffIcon size={20} color={theme.colors.textSecondary} />}
          onPress={onNotInterested}
          trailing={false}
        />
      ) : null}
    </View>
  );
  const footerHeight = insets.bottom + spacing.xs + spacing.sm + ROW_HEIGHT * (onNotInterested != null ? 2 : 1);

  return (
    <>
      <AppSheet visible={visible} onClose={onClose} detents={SHEET_HALF_DETENTS} scrollable bottomInset={false} footer={footer}>
        <SheetTitle title={t('cluster.saveTo')} />
        {/* 外层不滚动，只为 keyboardShouldPersistTaps：搜索框聚焦时点底栏「新建」一次就生效（实测默认要点两次，第一下只收键盘）；
            参考版列表也是 keyboardShouldPersistTaps="handled" */}
        <ScrollView scrollEnabled={false} keyboardShouldPersistTaps="handled" style={styles.flex} contentContainerStyle={styles.flex}>
          {isCompact ? null : (
            <>
              <View style={styles.searchContainer}>
                <SearchInput value={search} onChangeText={setSearch} onSheet />
              </View>
              <Divider />
            </>
          )}
          <ScrollView style={styles.flex} nestedScrollEnabled contentContainerStyle={{ paddingBottom: footerHeight }} keyboardShouldPersistTaps="handled">
            {onSelectProfile != null && searchTrimmed.length === 0 ? (
              <Row
                title={t('common.saved')}
                subtitle={t('cluster.profileDisplaySubtitle')}
                thumbnail={<Logo width={16} height={16} color={theme.colors.textPrimary} />}
                onPress={onSelectProfile}
              />
            ) : null}
            {searchHasNoClusterMatches ? (
              <EmptyState inline title={t('explore.searchClustersEmptyTitle')} description={t('explore.searchEmptyHint')} />
            ) : (
              // m3113 ClusterGroup：ClusterRow + ClusterSubtree
              filtered.map((collection) => {
                const subclusters = subclustersByParentId[collection.id];
                return (
                  <View key={collection.id}>
                    <ClusterRow collection={collection} onPress={() => onSelect(collection)} />
                    {collection.hasSubClusters === true && subclusters != null ? (
                      <ClusterSubtree
                        parent={collection}
                        subclusters={subclusters}
                        expanded={expandedParentIds[collection.id] === true}
                        onExpand={() => setExpandedParentIds((prev) => ({ ...prev, [collection.id]: true }))}
                        onSelectSub={onSelect}
                        onCreateSubcluster={onCreateSubcluster}
                      />
                    ) : null}
                  </View>
                );
              })
            )}
          </ScrollView>
        </ScrollView>
      </AppSheet>
      <CreateClusterSheet
        overlay
        visible={visible && createOpen}
        parentCluster={createParent != null ? { id: createParent.id, isPrivate: createParent.isPrivate === true } : null}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setCreateOpen(false);
          void connectCreated(id, '');
        }}
      />
    </>
  );
}

/** m3114 ClusterRow（合集 / 子合集行；indented 时左缩进 SUBCLUSTER_LEADING_INSET） */
function ClusterRow({ collection, onPress, indented = false }: { collection: ProfileCollection; onPress: () => void; indented?: boolean }) {
  const { t } = useTranslation();
  return (
    <Row
      title={collection.name}
      subtitle={t('cluster.elementCount', { count: collection.elementCount })}
      thumbnail={collection.cover != null ? <Image source={gridThumbnailSource(collection.cover)} style={styles.thumbnailImage} contentFit="cover" /> : null}
      onPress={onPress}
      indented={indented}
    />
  );
}

/** m3116 ClusterSubtree */
function ClusterSubtree({
  parent,
  subclusters,
  expanded,
  onExpand,
  onSelectSub,
  onCreateSubcluster,
}: {
  parent: ProfileCollection;
  subclusters: ProfileCollection[];
  expanded: boolean;
  onExpand: () => void;
  onSelectSub: (collection: ProfileCollection) => void;
  onCreateSubcluster: (parent: ProfileCollection) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  if (subclusters.length === 0) return null;
  const collapsed = !expanded && subclusters.length > COLLAPSED_SUBCLUSTER_COUNT;
  const visibleSubclusters = collapsed ? subclusters.slice(0, COLLAPSED_SUBCLUSTER_COUNT) : subclusters;
  return (
    <View style={styles.subtree}>
      <View pointerEvents="none" style={styles.trunk} />
      {visibleSubclusters.map((sub) => (
        <TreeRow key={sub.id}>
          <ClusterRow collection={sub} onPress={() => onSelectSub(sub)} indented />
        </TreeRow>
      ))}
      <TreeRow>
        {collapsed ? (
          <SubtreeActionRow
            icon={<MoreIcon size={SUBTREE_ACTION_ICON_SIZE} color={theme.colors.textSecondary} />}
            title={t('cluster.more')}
            onPress={onExpand}
          />
        ) : (
          <SubtreeActionRow
            icon={<PlusIcon size={SUBTREE_ACTION_ICON_SIZE} color={theme.colors.textSecondary} />}
            title={t('cluster.createSubcluster')}
            onPress={() => onCreateSubcluster(parent)}
          />
        )}
      </TreeRow>
    </View>
  );
}

/** m3116 TreeRow：肘线 + 内容 */
function TreeRow({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.treeRow}>
      <View pointerEvents="none" style={styles.elbow} />
      {children}
    </View>
  );
}

/** m3117 SubtreeActionRow：40 的 sheetElevated 圆角 sm 方块里放图标 + 标题 */
function SubtreeActionRow({ icon, title, onPress }: { icon: React.ReactNode; title: string; onPress: () => void }) {
  return (
    <CustomPressable accessibilityRole="button" accessibilityLabel={title} style={styles.subtreeActionRow} onPress={onPress}>
      <View style={styles.subtreeActionTile}>{icon}</View>
      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.subtreeActionTitle}>
        {title}
      </Text>
    </CustomPressable>
  );
}

function Row({
  title,
  subtitle,
  thumbnail,
  onPress,
  indented = false,
  trailing = true,
}: {
  title: string;
  /** 不给就只有一行标题（「不感兴趣」行） */
  subtitle?: string;
  thumbnail: React.ReactNode;
  onPress: () => void;
  indented?: boolean;
  /** 右侧 ＋ 按钮；「不感兴趣」行不是存入动作，不画 */
  trailing?: boolean;
}) {
  const { theme } = useUnistyles();
  return (
    <CustomPressable accessibilityRole="button" accessibilityLabel={title} style={[styles.row, indented ? styles.rowIndented : null]} onPress={onPress} haptics>
      <View style={styles.thumbnail}>{thumbnail}</View>
      <View style={styles.textStack}>
        <Text numberOfLines={1} ellipsizeMode="tail" style={styles.title}>
          {title}
        </Text>
        {subtitle != null ? (
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.subtitle}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ? (
        <View style={styles.addButtonBox}>
          <View style={styles.addButton}>
            <PlusIcon size={20} color={theme.colors.textSecondary} />
          </View>
        </View>
      ) : null}
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  flex: { flex: 1 },
  searchContainer: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  rowIndented: {
    paddingLeft: theme.spacing.md + SUBCLUSTER_EXTRA_INSET,
  },
  // m3116 样式
  subtree: {
    position: 'relative',
  },
  trunk: {
    position: 'absolute',
    left: theme.spacing.md + 20 - 1,
    top: -TREE_LINE_TOP_OVERSHOOT,
    bottom: ROW_HEIGHT,
    width: TREE_STROKE,
    backgroundColor: theme.colors.surfaceControl,
  },
  treeRow: {
    position: 'relative',
  },
  elbow: {
    position: 'absolute',
    left: theme.spacing.md + 20 - 1,
    top: 0,
    height: ROW_HEIGHT / 2,
    width: (theme.spacing.md + 20) / 2 + 1,
    borderLeftWidth: TREE_STROKE,
    borderBottomWidth: TREE_STROKE,
    borderColor: theme.colors.surfaceControl,
    borderBottomLeftRadius: TREE_RADIUS,
  },
  // m3117 样式
  subtreeActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ROW_HEIGHT,
    paddingLeft: theme.spacing.md + SUBCLUSTER_EXTRA_INSET,
  },
  subtreeActionTile: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.surfaceControl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtreeActionTitle: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.textPrimary,
    marginLeft: theme.spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  thumbnail: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: theme.borderRadius.xs,
    overflow: 'hidden',
    backgroundColor: theme.colors.surfaceControl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
  },
  mosaic: {
    width: '100%',
    height: '100%',
    backgroundColor: theme.colors.surfaceControl,
  },
  textStack: {
    flex: 1,
    minWidth: 0,
    gap: theme.spacing.xxxs,
  },
  title: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.textPrimary,
  },
  subtitle: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
  },
  addButtonBox: {
    width: ADD_BUTTON_BOX_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButton: {
    width: 32,
    height: 32,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceControl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    paddingTop: theme.spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
}));
