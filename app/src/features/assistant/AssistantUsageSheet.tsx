/**
 * 【本版新增，2026-12-17 用户要求】AI 侧边栏「今日额度」（2026-12-22 以前在 AI 页右上角）点开的面板：今天的用量详情。
 * 2026-12-23 起只给游客和用自己接口的人看，登录用户用平台接口时进我的积分（features/credits/CreditsScreen）。
 * - 对话：今天已用 / 上限 + 进度条；图片（生图 / 改图）同样一行（生图没开放时不显示）
 * - 几点重置（服务端 resetsAt，UTC 0 点，按本地时间显示）
 * - 用的是平台接口还是自己的接口（自己的不限次数）；Pro 不限
 * - 底部：游客「登录后每天能问更多次」
 * 数据来自 assistantStatus（打开时重拉一次）。
 */
import { SheetFrame } from '../../components/SheetMenu';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { afterSheetsDismissed } from '../../components/AppSheet';
import { Button } from '../../components/Button';
import { refreshAssistantStatus, useAssistantStore } from '@quirk/data/state/assistantStore';
import { requireSignIn } from '../../navigation/requireSignIn';

function UsageRow({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const { t } = useTranslation();
  const ratio = limit ? Math.min(1, used / Math.max(1, limit)) : 0;
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{limit == null ? t('assistant.usage.unlimited') : t('assistant.usage.usedOf', { used, limit })}</Text>
      </View>
      {limit != null ? (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${ratio * 100}%` }, ratio >= 1 ? styles.fillFull : null]} />
        </View>
      ) : null}
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

export function AssistantUsageSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const status = useAssistantStore((s) => s.status);

  useEffect(() => {
    if (visible) void refreshAssistantStatus();
  }, [visible]);

  const resets = status ? new Date(status.resetsAt) : null;
  const resetTime = resets && !Number.isNaN(resets.getTime()) ? `${pad(resets.getHours())}:${pad(resets.getMinutes())}` : null;

  return (
    <SheetFrame visible={visible} onClose={onClose} title={t('assistant.usage.title')}>
      <View style={styles.sheet}>
        {!status ? null : !status.available && !status.ownProviderBroken ? (
          <Text style={styles.note}>{t('assistant.comingSoon')}</Text>
        ) : (
          <>
            <UsageRow label={t('assistant.usage.chat')} used={status.chatUsed} limit={status.chatLimit} />
            {status.imageAvailable ? <UsageRow label={t('assistant.usage.images')} used={status.imageUsed} limit={status.imageLimit} /> : null}
            {resetTime && (status.chatLimit != null || status.imageLimit != null) ? (
              <Text style={styles.note}>{t('assistant.usage.resets', { time: resetTime })}</Text>
            ) : null}
            <Text style={styles.note}>
              {status.source === 'OWN'
                ? t('assistant.usage.sourceOwn')
                : status.chatLimit == null && !status.isGuest
                  ? t('assistant.usage.sourcePro')
                  : t('assistant.usage.sourcePlatform')}
            </Text>
          </>
        )}
        {status?.isGuest ? (
          <Button
            text={t('assistant.usage.signIn')}
            variant="secondary"
            onPress={() => {
              onClose();
              afterSheetsDismissed(() => requireSignIn());
            }}
          />
        ) : null}
      </View>
    </SheetFrame>
  );
}

const styles = StyleSheet.create((theme) => ({
  sheet: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.md, gap: theme.spacing.md },
  row: { gap: theme.spacing.xs },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowLabel: { ...theme.typography.body, color: theme.colors.textPrimary },
  rowValue: { ...theme.typography.subtext1, color: theme.colors.textSecondary },
  track: { height: 6, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.surfaceTrack, overflow: 'hidden' },
  fill: { height: 6, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.actionPrimary },
  fillFull: { backgroundColor: theme.colors.danger },
  note: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
