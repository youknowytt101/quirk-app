/**
 * 热门关键词（原名话题广场 → 频道广场，2026-12-04 用户要求）：首页话题面板（ChannelPanel）「推荐话题」下面一区。
 * - 数据：服务端 topicSquare（content/topics.ts），全部 #话题按热度（用过它的公开帖子数）排，采集来的和用户发的都算；面板打开时拉
 * - 排版：标题行（标题 + 右边翻译按钮、齿轮），下面按列排、每列最多 SQUARE_ROWS 个，列多了横向滑；
 *   列宽不到半屏，右边露出下一列的一截，看得出能滑
 * - 格子：「#话题名」+ 右边帖子数；已加进我的频道的是实底（同已置顶），没加的是发丝线描边（同推荐话题）
 * - 点没加的 = 加到我的频道末尾（onAdd）；点已加的 = 直接进这个话题（onSelect）
 * - 面板的搜索框关键字也筛这一区；筛完没有就整块不显示
 * 2026-12-06 用户要求：标题「频道广场」改「热门关键词」；标题行最右加翻译按钮（点了在原文 / 译文之间切）和它右边的齿轮
 * （点了叠一层底部面板选翻译成哪种语言，样式同频道面板、高度按内容；App 的 11 种界面语言，选了顺带切到译文）。译文由服务端 DeepL 翻、按词缓存
 * （useTopicSquareTranslations）；开关和语言记在本机（topicTranslationPrefs）。显示译文时搜索框原文、译文都匹配。
 * 没翻出来的词照常显示原文。2026-12-15：开关是全局的，开着译文时首页分类栏、已置顶的话题也显示译文（频道面板建一份 useTopicLabels 传进来）。
 * 2026-12-07 用户要求：标题右边的灰字提示去掉；按钮改成显示当前状态（显示原文时写「原文」、显示译文时写「译文」），
 * 齿轮再靠近按钮一点。
 * 横向列表用 RN 自带的 ScrollView（同 PinBoardPanel：手势库的会拦住父层，原生面板拖不动）。
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
// 面板里的 Pressable 一律取手势库的（见 components/CustomPressable 注释）：RN 自带的在键盘开着时第一下点不动
import { Pressable } from 'react-native-gesture-handler';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Button } from '../../components/Button';
import { LogoSpinner } from '../../components/LogoSpinner';
import { openAfterKeyboardHidden } from '../../components/AppSheet';
import { GearIcon } from '../../components/icons/SvgIcons';
import { SheetMenuModal } from '../../components/SheetMenu';
import { useTopicSquare, type TopicSuggestion } from '@quirk/data/queries/smallQueries';
import { LANGUAGES } from '../settings/LanguageScreen';
import { topicChannelKey } from './channels';
import { CELL_HEIGHT, CELL_MARGIN_H, CELL_MARGIN_V, PANEL_PADDING_H } from './PinBoardPanel';
import type { useTopicLabels } from './topicTranslationPrefs';

/** 每列最多几个（用户定） */
const SQUARE_ROWS = 5;
/** 列宽占屏宽的比例：两列多一点，右边露出第三列一截 */
const COLUMN_WIDTH_RATIO = 0.42;

export function TopicSquare({
  visible,
  keyword,
  mine,
  topicLabels,
  onAdd,
  onSelect,
}: {
  /** 面板开着才拉 */
  visible: boolean;
  /** 面板搜索框的关键字（已小写去空白；空串 = 没在搜） */
  keyword: string;
  /** 我的频道（判断哪些话题已加） */
  mine: string[];
  /** 译文开关、查询结果和 label（频道面板里建一份，已置顶和这里共用；见 topicTranslationPrefs useTopicLabels） */
  topicLabels: ReturnType<typeof useTopicLabels>;
  onAdd: (topic: string) => void;
  onSelect: (topic: string) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { width } = useWindowDimensions();
  const { topics, fetching } = useTopicSquare(visible);
  /** label：格子上显示的词，译文模式下有译文用译文 */
  const { prefs, tr, label } = topicLabels;
  const translating = prefs.enabled;
  const [pickerOpen, setPickerOpen] = useState(false);
  const needle = keyword.replace(/^#+/, '');
  const shown = useMemo(
    () =>
      (topics ?? []).filter((x) => {
        if (needle === '' || x.name.includes(needle)) return true;
        const text = translating ? tr.translations.get(x.name) : undefined;
        return text != null && text.toLowerCase().includes(needle);
      }),
    [topics, needle, translating, tr.translations],
  );
  const columns = useMemo(() => {
    const out: TopicSuggestion[][] = [];
    for (let i = 0; i < shown.length; i += SQUARE_ROWS) out.push(shown.slice(i, i + SQUARE_ROWS));
    return out;
  }, [shown]);
  const pinned = useMemo(() => new Set(mine), [mine]);
  const columnWidth = Math.round(width * COLUMN_WIDTH_RATIO);

  if (topics == null) return fetching ? <LogoSpinner size={24} style={styles.loading} tintColor={theme.colors.textTertiary} /> : null;
  if (shown.length === 0) return null;

  const loadingTranslation = translating && tr.fetching && tr.translations.size === 0;

  return (
    <View>
      <View style={styles.titleRow}>
        <Text style={styles.title}>{t('home.channelPanel.square')}</Text>
        <Button
          size="extraSmall"
          variant="secondary"
          loading={loadingTranslation}
          text={translating ? t('home.channelPanel.translated') : t('home.channelPanel.original')}
          onPress={() => prefs.setEnabled(!translating)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.channelPanel.translateSettings')}
          hitSlop={8}
          // 叠在频道面板上开：搜索框的键盘先收完（同 AppSheet openAfterKeyboardHidden 说明）
          onPress={() => openAfterKeyboardHidden(() => setPickerOpen(true))}
          style={styles.gearButton}
        >
          <GearIcon size={20} color={theme.colors.textSecondary} />
        </Pressable>
      </View>
      <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={styles.columns}>
        {columns.map((column, ci) => (
          <View key={ci} style={{ width: columnWidth }}>
            {column.map((topic) => {
              const added = pinned.has(topicChannelKey(topic.name));
              return (
                <Pressable
                  key={topic.name}
                  accessibilityRole="button"
                  accessibilityLabel={label(topic.name)}
                  onPress={() => (added ? onSelect(topic.name) : onAdd(topic.name))}
                  style={[styles.cell, added ? styles.cellAdded : styles.cellOther]}
                >
                  <Text style={[styles.name, added && styles.nameAdded]} numberOfLines={1}>
                    {/* 话题名不加 #（2026-12-11 用户要求，同 channelTitle） */}
                    {label(topic.name)}
                  </Text>
                  <Text style={styles.count}>{t('home.channelPanel.squarePosts', { count: topic.postCount })}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
      <SheetMenuModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={t('home.channelPanel.translateTo')}
        groups={[
          LANGUAGES.map((lang) => ({
            key: lang.code,
            label: lang.native,
            selected: lang.code === prefs.lang,
            onPress: () => {
              // 选了语言就是想看译文：顺带切到译文
              prefs.setLang(lang.code);
              prefs.setEnabled(true);
              setPickerOpen(false);
            },
          })),
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  loading: { marginVertical: theme.spacing.lg },
  // 同 PinBoardPanel 的标题行：左边标题 + 灰字，右边翻译按钮（样式同「进入编辑」）+ 齿轮
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
    paddingLeft: PANEL_PADDING_H + CELL_MARGIN_H,
    paddingRight: theme.spacing.sm,
  },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary, flex: 1, marginRight: theme.spacing.xs },
  // 齿轮紧挨按钮（2026-12-07 用户要求再近一点）
  gearButton: { marginLeft: theme.spacing.xxxs, padding: theme.spacing.xxs },
  columns: { paddingHorizontal: PANEL_PADDING_H },
  cell: {
    height: CELL_HEIGHT,
    marginHorizontal: CELL_MARGIN_H,
    marginVertical: CELL_MARGIN_V,
    borderRadius: theme.borderRadius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  // 已加：实底（同已置顶）；没加：发丝线描边（同推荐话题）
  cellAdded: { backgroundColor: theme.colors.surfaceSheetCard },
  cellOther: { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border },
  name: { ...theme.typography.subtext1, color: theme.colors.textSecondary, flex: 1 },
  nameAdded: { color: theme.colors.textPrimary },
  count: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
