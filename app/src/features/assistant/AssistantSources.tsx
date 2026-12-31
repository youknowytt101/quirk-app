/**
 * 【本版新增，2026-12-21】AI 联网回答的来源：答完后正文下面一排横滑的小卡（编号 + 网页标题 + 网站名），点了用系统浏览器打开。
 * 这一排左右铺到容器边（bleed），卡片从屏幕 / 面板边缘滑出去，不在内容边距处被切断；用它的地方左右内边距都是 spacing.md。
 * 只列正文引用到的；正文一个都没引用时标题换成「搜索过的网页」，列前几个（服务端 webSearch.ts keptSources 同样的规则）。帖子页的 AI 解析也用它（2026-12-22）。
 */
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../components/CustomPressable';
import type { AssistantMessage, AssistantSource } from '@quirk/data/queries/assistantQueries';
import { openWebUrl } from './AssistantMarkdown';

const UNCITED_KEEP = 5;
const CARD_WIDTH = 200;

export function openAssistantSource(source: AssistantSource) {
  openWebUrl(source.url);
}

export function shownSources(message: Pick<AssistantMessage, 'content' | 'sources'>): { cited: boolean; list: AssistantSource[] } {
  const used = message.sources.filter((s) => message.content.includes(`[${s.n}]`));
  return used.length > 0 ? { cited: true, list: used } : { cited: false, list: message.sources.slice(0, UNCITED_KEEP) };
}

export function AssistantSources({ message }: { message: Pick<AssistantMessage, 'content' | 'sources'> }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { cited, list } = shownSources(message);
  // 手势库的 ScrollView 是第三方组件，不认 unistyles 样式，用普通对象
  const bleed = { marginHorizontal: -theme.spacing.md };
  const row = { gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md };
  if (list.length === 0) return null;
  return (
    <View style={styles.root}>
      <Text style={styles.title}>{t(cited ? 'assistant.sources' : 'assistant.searchedPages')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={bleed} contentContainerStyle={row}>
        {list.map((s) => (
          <CustomPressable
            key={s.n}
            accessibilityRole="link"
            accessibilityLabel={s.title}
            onPress={() => openAssistantSource(s)}
            style={[styles.card, { backgroundColor: theme.colors.surfaceControl }]}
          >
            <Text numberOfLines={2} style={styles.cardTitle}>
              {s.title}
            </Text>
            <Text numberOfLines={1} style={styles.site}>
              {cited ? `${s.n} · ${s.site}` : s.site}
            </Text>
          </CustomPressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { gap: theme.spacing.xs, paddingTop: theme.spacing.xs },
  title: { ...theme.typography.subtext2Medium, color: theme.colors.textTertiary },
  card: {
    width: CARD_WIDTH,
    justifyContent: 'space-between',
    gap: theme.spacing.xxs,
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    // backgroundColor 内联：运行中换主题时动画组件的样式表颜色不会变
  },
  cardTitle: { ...theme.typography.subtext2Medium, color: theme.colors.textPrimary },
  site: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
