/**
 * 「日期 · N 次查看」里的查看次数（本版自有）：数字白色加粗，其余跟外面的灰字（2026-12-22 用户要求；帖子页和互动面板共用）。
 * 数字在文案里的位置各语言不同（韩语在中间）：先用占位符取出整句再切开，数字单独套一层 Text。放在外层 Text 里用。
 */
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { formatCount } from './commentFormat';

const SLOT = '\u0001';

export function PostViews({ count }: { count: number }) {
  const { t, i18n } = useTranslation();
  const [before = '', after = ''] = t('comments.views', { count, formatted: SLOT }).split(SLOT);
  return (
    <>
      {before}
      <Text style={styles.count}>{formatCount(count, i18n.language)}</Text>
      {after}
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  count: { ...theme.typography.subtext1Bold, color: theme.colors.textPrimary },
}));
