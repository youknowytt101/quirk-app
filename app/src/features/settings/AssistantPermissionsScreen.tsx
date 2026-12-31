/**
 * 【本版新增，2026-12-17】设置 → AI 助手 →「操作权限」（docs/ASSISTANT_PLAN.md 9.10，服务端 modules/assistant/actions.ts）：
 * 照桌面端 AI 工具的权限设置，AI 在应用里替你做事前要不要先问。每组一行分段选择：
 * - 读取我的内容（看你的作品、收藏、合集）：允许 / 禁止
 * - 发布内容、合集（新建、加入）：每次询问 / 始终允许 / 禁止
 * 「禁止」的那组 AI 根本拿不到这个能力。改了立刻保存（乐观更新，失败改回去）。服务端执行时按这里判断，不信客户端。
 * 页面骨架同 AI 助手设置页（SettingsHeader + 滚动内容）。
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { ScreenHeader } from '../../components/ScreenHeader';
import { Segments } from '../../components/Segments';
import { SafeAreaView } from '../../components/SafeAreaView';
import {
  fetchAssistantPermissions,
  setAssistantPermission,
  type AssistantPermission,
  type AssistantPermissionMode,
} from '@quirk/data/queries/assistantQueries';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { useToastStore } from '../../state/toastStore';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';

const MODE_KEYS: Record<AssistantPermissionMode, string> = {
  ASK: 'assistantPermissions.ask',
  ALLOW: 'assistantPermissions.allow',
  DENY: 'assistantPermissions.deny',
};

export function AssistantPermissionsScreen({ navigation }: { navigation: { goBack: () => void } }) {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  const { t } = useTranslation();
  useHideDynamicBar();
  const [items, setItems] = useState<AssistantPermission[] | null>(null);
  const [failed, setFailed] = useState(false);
  /** 正在保存的组（保存期间这组不能再点，免得失败回滚盖掉后一次选择） */
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAssistantPermissions().then(
      (list) => {
        if (alive) setItems(list);
      },
      () => {
        if (alive) setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  const choose = (p: AssistantPermission, mode: AssistantPermissionMode) => {
    if (p.mode === mode || saving === p.group) return;
    const swap = (to: AssistantPermissionMode) => setItems((cur) => cur?.map((x) => (x.group === p.group ? { ...x, mode: to } : x)) ?? cur);
    swap(mode);
    setSaving(p.group);
    setAssistantPermission(p.group, mode)
      .catch(() => {
        swap(p.mode);
        useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
      })
      .finally(() => setSaving(null));
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader embedded title={t('assistantPermissions.title')} onBack={navigation.goBack} />
      <ScrollView ref={scrollToTopRef as never} style={styles.flex} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>{t('assistantPermissions.intro')}</Text>
        {failed ? <Text style={styles.note}>{t('errors.pleaseTryAgain')}</Text> : null}
        {(items ?? []).map((p) => (
          <View key={p.group} style={styles.group}>
            <Text style={styles.groupTitle}>{t(`assistantPermissions.group.${p.group}`)}</Text>
            <Text style={styles.note}>{t(`assistantPermissions.groupHint.${p.group}`)}</Text>
            <View style={styles.segments}>
              <Segments value={p.mode} options={p.modes.map((mode) => ({ value: mode, label: t(MODE_KEYS[mode]) }))} onChange={(mode) => choose(p, mode)} />
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfaceGroupedPage,
    paddingBottom: theme.spacing.md,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  flex: { flex: 1 },
  content: { gap: theme.spacing.lg, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.xl },
  intro: { ...theme.typography.subtext1, color: theme.colors.textSecondary },
  note: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  group: { gap: theme.spacing.xs },
  groupTitle: { ...theme.typography.body, color: theme.colors.textPrimary },
  segments: { marginTop: theme.spacing.xxs },
}));
