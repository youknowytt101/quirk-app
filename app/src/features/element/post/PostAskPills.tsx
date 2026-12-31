/**
 * 一排可以横滑的快捷提问（本版自有，2026-12-22 用户要求，照 X 帖子菜单最上面那排）：三点菜单里前面多一个实心底的「问 AI」，
 * AI 面板里只有问题。题目是文案 postAnalysis.questions，点了直接问。
 * 三点菜单里最后再多一个「在 Quirk AI 中打开」（onOpenInAi，2026-12-23 用户要求）：去 AI 页开新对话。
 */
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../../components/CustomPressable';
import { QuirkMark } from '../../../components/icons/QuirkMark';

export function PostAskPills({ onOpen, onAsk, onOpenInAi }: { onOpen?: () => void; onAsk: (question: string) => void; onOpenInAi?: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const questions = t('postAnalysis.questions', { returnObjects: true }) as unknown as string[];
  // 底色内联：CustomPressable 是动画组件，运行中换主题时样式表里的颜色不会跟着变
  const quiet = { backgroundColor: theme.colors.surfaceControl };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={[styles.scroll, onOpen ? styles.inMenu : null]}
      contentContainerStyle={{ gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md }}
    >
      {onOpen ? (
        <CustomPressable
          testID="post.ask.open"
          accessibilityRole="button"
          onPress={onOpen}
          style={[styles.pill, { backgroundColor: theme.colors.actionPrimary }]}
        >
          <QuirkMark size={16} color={theme.colors.onAction} />
          <Text style={[styles.label, styles.strong]}>{t('postAnalysis.ask')}</Text>
        </CustomPressable>
      ) : null}
      {questions.map((question, i) => (
        <CustomPressable key={question} testID={`post.ask.${i}`} accessibilityRole="button" onPress={() => onAsk(question)} style={[styles.pill, quiet]}>
          <Text style={styles.label}>{question}</Text>
        </CustomPressable>
      ))}
      {onOpenInAi ? (
        <CustomPressable testID="post.ask.openInAi" accessibilityRole="button" onPress={onOpenInAi} style={[styles.pill, quiet]}>
          <QuirkMark size={16} color={theme.colors.textPrimary} outline strokeWidth={2} />
          <Text style={styles.label}>{t('postMenu.openInAi')}</Text>
        </CustomPressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create((theme) => ({
  scroll: { flexGrow: 0, flexShrink: 0, marginTop: theme.spacing.xs },
  // 菜单里下面接着用户名那行；AI 面板里下面是输入框，它自己留了边
  inMenu: { marginBottom: theme.spacing.xs },
  pill: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.full,
  },
  label: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  strong: { color: theme.colors.onAction },
}));
