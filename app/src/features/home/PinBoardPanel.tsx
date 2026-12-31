/**
 * 「已置顶」格子面板（2026-11-30 从首页频道管理面板 ChannelPanel 抽出来，现在只有首页频道面板用）。
 * 排版和交互都是首页频道面板原来的（细节见 ChannelPanel 文件头）：
 * - SheetFrame 底部弹窗页，档位 [1]（顶到屏幕顶）；面板顶部居中标题 → 搜索框（按名字筛格子，筛着时不让拖）
 * - 「已置顶」+ 右边胶囊「进入编辑 / 完成编辑」；格子 2 列、高 40、sheetElevated 实底；编辑中右上角删除角标；固定的格子（isFixed）不显示角标、不能拖、别的拖不到它们前面
 * - 平时点 = onSelect；长按 = 进编辑并开始拖动（松手 onReorder）；编辑中点（固定以外的）= onRemove
 * - 每个 key 一个常驻组件（绝对定位），增删 / 拖动时位置按 MOVE_MS 动，板子高度跟着动。
 *   位置一律走 transform（translateX / translateY），不动 left / top（2026-12-05 用户报飞行动画卡）：新架构下 Reanimated 改布局属性要每帧
 *   提交一次 ShadowTree 重新布局，十几个格子一起飞就掉帧；transform 直接改原生视图、不过布局。格子用 memo + 稳定回调，
 *   增删时只有位置变了的格子重渲染，点按手势也不每次渲染都重建（重建会让手势库在 UI 线程上重新挂处理器）
 * - renderExtra（2026-12-04，首页的频道广场）：板子下面再放一块调用方的内容，拿到搜索框的关键字一起筛
 * - 2026-12-05 用户要求去掉下面的「推荐话题」区（原来删掉的格子飞到那一区、点了加回来），这里只剩已置顶一区。
 * 增删本身由调用方改 mine（这里只负责摆放和动画）。
 */
import { SHEET_FULL_DETENTS } from '../../theme/sheetHeights';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
// 面板里的 Pressable 一律取手势库的（见 components/CustomPressable 注释）：RN 自带的在键盘开着时第一下点不动
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { RemoveBadge } from '../../components/DraftThumb';
import { Button } from '../../components/Button';
import { SearchInput } from '../../components/SearchInput';
import { SheetFrame } from '../../components/SheetMenu';
import { MOTION_DURATION, MOTION_EASING } from '../../theme/motion';

// 尺寸按本版自己的间距 token（2026-11-29 用户要求不照抄同类产品的字号 / 尺寸，只参考排版）
const COLUMNS = 2;
export const PANEL_PADDING_H = 12;
export const CELL_MARGIN_H = 4;
export const CELL_MARGIN_V = 4;
export const CELL_HEIGHT = 40;
const ROW_HEIGHT = CELL_HEIGHT + CELL_MARGIN_V * 2;
const LONG_PRESS_MS = 300;
/** 同类产品面板没设 ItemAnimator，用 DefaultItemAnimator：move / change 都是 250ms */
const MOVE_MS = MOTION_DURATION.base;
/** DefaultItemAnimator 的插值器 = ValueAnimator 默认的 AccelerateDecelerateInterpolator（(cos((t+1)π) + 1) / 2，就是 sin 的 inOut） */
const EASE = MOTION_EASING.standard;
const MOVE = { duration: MOVE_MS, easing: EASE };

/** 顶到屏幕顶（只露出手机自带的顶部 UI） */

export function PinBoardPanel({
  visible,
  onClose,
  title,
  mine,
  titleOf,
  searchTextsOf,
  isFixed,
  activeKey = null,
  onSelect,
  onRemove,
  onReorder,
  renderExtra,
  onDidDismiss,
}: {
  visible: boolean;
  onClose: () => void;
  /** 面板完全收起 */
  onDidDismiss?: () => void;
  /** 弹窗标题 */
  title: string;
  /** 已置顶（按顺序；固定的必须排在最前） */
  mine: string[];
  titleOf: (key: string) => string;
  /** 除了显示名以外也能搜到这一格的词（首页话题频道显示译文时传原文） */
  searchTextsOf?: (key: string) => string[];
  /** 固定的格子（首页的推荐 / 关注） */
  isFixed: (key: string) => boolean;
  /** 当前项（文字标出来） */
  activeKey?: string | null;
  onSelect: (key: string) => void;
  onRemove: (key: string) => void;
  onReorder: (next: string[]) => void;
  /** 板子下面的一块（参数是搜索框里规范化后的关键字，空串 = 没在搜） */
  renderExtra?: (keyword: string) => ReactNode;
}) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [editing, setEditing] = useState(false);
  const cellWidth = (width - PANEL_PADDING_H * 2) / COLUMNS;
  const fixedCount = mine.filter(isFixed).length;

  // 拖动时的顺序（共享值，worklet 里改）；mine 变了就同步
  const order = useSharedValue<string[]>(mine);
  useEffect(() => {
    order.set(mine);
  }, [mine, order]);

  // 一次点击只删一个（格子删掉后下一个滑到同一格，防止同一下点击被处理两次连删）
  const lastChange = useRef(0);
  const remove = (key: string) => {
    if (isFixed(key)) return;
    const now = Date.now();
    if (now - lastChange.current < 400) return;
    lastChange.current = now;
    onRemove(key);
  };
  const startEdit = useCallback(() => setEditing(true), []);

  // 给格子的回调保持引用不变（格子是 memo 的）：里面读最新的 props / 状态
  const latest = useRef({ onSelect, onReorder, remove, editing });
  latest.current = { onSelect, onReorder, remove, editing };
  const pressCell = useCallback((key: string) => {
    const l = latest.current;
    if (l.editing) l.remove(key);
    else l.onSelect(key);
  }, []);
  const dragEnd = useCallback((next: string[]) => latest.current.onReorder(next), []);

  // 搜索框（2026-11-29 用户要求）：按名字筛显示的格子；筛着的时候不让拖（位置按筛后的下标算，拖动排序会错位）。
  // 关掉面板清空关键字、退出编辑，下次打开是全量
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);
  const keyword = query.trim().toLowerCase();
  const filtering = keyword.length > 0;
  // 显示名和另外给的搜索词（话题显示译文时的原文，2026-12-15）都能搜到
  const matches = (key: string) => [titleOf(key), ...(searchTextsOf?.(key) ?? [])].some((text) => text.toLowerCase().includes(keyword));
  const shownMine = filtering ? mine.filter(matches) : mine;
  const filteringSV = useSharedValue(filtering);
  useEffect(() => {
    filteringSV.set(filtering);
  }, [filtering, filteringSV]);
  // 已置顶格数（拖动时算目标格用）：放共享值，增删时格子不用因为它重渲染
  const mineCountSV = useSharedValue(shownMine.length);
  useEffect(() => {
    mineCountSV.set(shownMine.length);
  }, [mineCountSV, shownMine.length]);

  // 板子高度按行数、和格子位置同样的时长动
  const boardHeight = Math.ceil(shownMine.length / COLUMNS) * ROW_HEIGHT;
  const boardHeightSV = useSharedValue(boardHeight);
  useEffect(() => {
    boardHeightSV.set(withTiming(boardHeight, MOVE));
  }, [boardHeight, boardHeightSV]);
  const boardStyle = useAnimatedStyle(() => ({ height: boardHeightSV.get() }));

  return (
    <SheetFrame visible={visible} onClose={onClose} onDidDismiss={onDidDismiss} detents={SHEET_FULL_DETENTS} title={title}>
      <View style={styles.panel}>
        <SearchInput value={query} onChangeText={setQuery} onSheet style={styles.searchBox} />
        {/* 格子多了超出一屏：标题行以下放进滚动区。用普通 ScrollView（不是手势库那个）：
            手势库的 ScrollView 会拦住父层拦截触摸，原生面板就拖不动、下滑收不起来（2026-11-30 实测，同「更多社区」弹窗） */}
        <ScrollView style={styles.scroll} nestedScrollEnabled showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.titleRow}>
            <Text style={styles.title}>{t('home.channelPanel.pinned')}</Text>
            <Button
              size="extraSmall"
              variant="secondary"
              text={editing ? t('home.channelPanel.finishEdit') : t('home.channelPanel.edit')}
              onPress={() => setEditing((v) => !v)}
            />
          </View>
          <Animated.View style={[styles.board, boardStyle]}>
            {shownMine.map((key, index) => (
              <PinCell
                key={key}
                itemKey={key}
                title={titleOf(key)}
                fixed={isFixed(key)}
                fixedCount={fixedCount}
                index={index}
                order={order}
                cellWidth={cellWidth}
                count={mineCountSV}
                filtering={filteringSV}
                editing={editing}
                active={key === activeKey}
                onPress={pressCell}
                onDragStart={startEdit}
                onDragEnd={dragEnd}
              />
            ))}
          </Animated.View>
          {renderExtra?.(keyword)}
          <View style={styles.panelBottom} />
        </ScrollView>
      </View>
    </SheetFrame>
  );
}

/** 第 index 格的位置（相对板子左上角，格子按 transform 摆过去） */
function cellPosition(index: number, cellWidth: number) {
  'worklet';
  return {
    x: PANEL_PADDING_H + (index % COLUMNS) * cellWidth + CELL_MARGIN_H,
    y: Math.floor(index / COLUMNS) * ROW_HEIGHT + CELL_MARGIN_V,
  };
}

const PinCell = memo(function PinCell({
  itemKey,
  title,
  fixed,
  fixedCount,
  index,
  order,
  cellWidth,
  count,
  filtering,
  editing,
  active,
  onPress,
  onDragStart,
  onDragEnd,
}: {
  itemKey: string;
  title: string;
  fixed: boolean;
  /** 已置顶最前面固定的个数（worklet 里只用数字） */
  fixedCount: number;
  /** 位置（拖动时以 order 为准） */
  index: number;
  order: SharedValue<string[]>;
  cellWidth: number;
  /** 已置顶格数 */
  count: SharedValue<number>;
  /** 搜索框里有关键字：格子按筛后的下标摆，不让拖 */
  filtering: SharedValue<boolean>;
  editing: boolean;
  active: boolean;
  /** 父组件给的稳定回调，按 key 分派 */
  onPress: (key: string) => void;
  onDragStart: () => void;
  onDragEnd: (next: string[]) => void;
}) {
  const draggable = !fixed && !filtering.get();
  const dragging = useSharedValue(false);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  // 位置放进共享值给 worklet 读
  const indexSV = useSharedValue(index);
  useEffect(() => {
    indexSV.set(index);
  }, [index, indexSV]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(draggable)
        .activateAfterLongPress(LONG_PRESS_MS)
        .onStart(() => {
          const p = cellPosition(order.get().indexOf(itemKey), cellWidth);
          startX.set(p.x);
          startY.set(p.y);
          dragX.set(p.x);
          dragY.set(p.y);
          dragging.set(true);
          runOnJS(onDragStart)();
        })
        .onUpdate((e) => {
          const x = startX.get() + e.translationX;
          const y = startY.get() + e.translationY;
          dragX.set(x);
          dragY.set(y);
          // 手指所在格（按格子中心算），固定的那几格不让占
          const col = Math.min(COLUMNS - 1, Math.max(0, Math.floor((x + cellWidth / 2 - PANEL_PADDING_H) / cellWidth)));
          const row = Math.max(0, Math.floor((y + CELL_HEIGHT / 2) / ROW_HEIGHT));
          const target = Math.min(count.get() - 1, Math.max(fixedCount, row * COLUMNS + col));
          const current = order.get();
          const from = current.indexOf(itemKey);
          if (from === target || from < 0) return;
          const next = current.slice();
          next.splice(from, 1);
          next.splice(target, 0, itemKey);
          order.set(next);
        })
        .onFinalize(() => {
          if (!dragging.get()) return;
          dragging.set(false);
          runOnJS(onDragEnd)(order.get());
        }),
    [cellWidth, itemKey, count, dragX, dragY, dragging, draggable, fixedCount, onDragEnd, onDragStart, order, startX, startY],
  );

  // 手势只按 key 建一次
  const press = useCallback(() => onPress(itemKey), [itemKey, onPress]);
  const gesture = useMemo(
    () =>
      Gesture.Exclusive(
        pan,
        Gesture.Tap()
          .maxDuration(LONG_PRESS_MS)
          .onEnd((_e, success) => {
            if (success) runOnJS(press)();
          }),
      ),
    [pan, press],
  );

  const style = useAnimatedStyle(() => {
    if (dragging.get()) {
      return {
        zIndex: 2,
        transform: [{ translateX: dragX.get() }, { translateY: dragY.get() }, { scale: withTiming(1.08, { duration: MOTION_DURATION.fast }) }],
      };
    }
    // 按 order 摆（拖动中别的格子跟着让位）；刚加进来、order 还没同步时用 index；筛着时 order 是全量，只能用 index
    const inOrder = !filtering.get() ? order.get().indexOf(itemKey) : -1;
    const p = cellPosition(inOrder >= 0 ? inOrder : indexSV.get(), cellWidth);
    return {
      zIndex: 0,
      transform: [{ translateX: withTiming(p.x, MOVE) }, { translateY: withTiming(p.y, MOVE) }, { scale: withTiming(1, { duration: MOTION_DURATION.fast }) }],
    };
  });

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.cell, { width: cellWidth - CELL_MARGIN_H * 2 }, style]}>
        {/* 点击和长按拖动在同一个手势里分开（格子里再套 Pressable 时，安卓上一下点击可能被处理两次） */}
        <View accessible accessibilityRole="button" accessibilityLabel={title} style={StyleSheet.absoluteFill}>
          <View style={[styles.cellLayer, styles.cellMine]}>
            <Text style={[styles.cellText, active && styles.cellTextActive, fixed && editing && styles.cellTextFixed]} numberOfLines={1}>
              {title}
            </Text>
          </View>
        </View>
        {editing && !fixed ? <RemoveBadge style={styles.deleteBadge} /> : null}
      </Animated.View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create((theme) => ({
  // 面板内容：从面板顶边往下排（面板本体、圆角、遮罩都是 SheetFrame / AppSheet 的）
  panel: { flex: 1 },
  scroll: { flex: 1 },
  // 搜索框（按名字筛）：和全站搜索框同高
  // 底色同格子（SearchInput 默认的 elevated 在面板的 sheetBackground 上看不出来）
  searchBox: { marginHorizontal: PANEL_PADDING_H + CELL_MARGIN_H },
  // 「已置顶」+ 编辑按钮
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
    paddingLeft: PANEL_PADDING_H + CELL_MARGIN_H,
    paddingRight: theme.spacing.sm,
  },
  board: { position: 'relative' },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary },
  cell: { position: 'absolute', left: 0, top: 0, height: CELL_HEIGHT },
  cellLayer: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: theme.spacing.xxxs,
    paddingHorizontal: theme.spacing.xs,
  },
  // 面板底是 sheetBackground，实底格子用 sheetElevated 才看得出（原来在 background 上用 elevated）
  cellMine: { backgroundColor: theme.colors.surfaceSheetCard },
  cellText: { ...theme.typography.subtext1, color: theme.colors.textSecondary },
  cellTextActive: { color: theme.colors.textPrimary },
  cellTextFixed: { color: theme.colors.textTertiary },
  deleteBadge: { top: -6, right: -6 },
  panelBottom: { height: theme.spacing.md },
}));
