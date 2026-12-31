/**
 * 内容过滤页（m2957 ContentFilteringScreen + m2958 ContentFilterCategory
 * + m2376 ContentFilterPill）。
 *
 * - container：flex 1、底色 colors.surfaceGroupedPage、左右 16、paddingBottom 16
 * - content：gap 16、marginTop 24、paddingBottom 16
 * - 每个分类是一张卡 categoryCard：底 colors.surfaceSheet（浅色白、深色 #212020）、圆角 20、padding 16
 *   标题 typography.bodyMedium，描述 typography.subtext1 tertiary + marginBottom 16
 * - 三选一：参考版 m2958 是 optionsContainer（描边 1 surfaceBorder、圆角 9999、padding 1）里三个 Button
 *   （size regular 高 40，选中 primary、未选中 transparent，底色各自 200ms 淡入淡出）。
 *   本版 2026-12-06 用户要求改成滑块滑动：components/SegmentedControl，外观尺寸不变，选中底色从旧格滑到新格。
 *   m2376 ContentFilterPill 不在这页用
 * - Explicit（GAP-21，m2957 + m1743 getIsExplicitContentDisabled：年龄状态不是 'adult' 就禁用，
 *   生日没填 / 解析不了算 'unknown'）：禁用时描述换 explicitContentDescriptionMinor、标题旁 Lock 14 surfaceInverted、
 *   三个选项不可点（滑块 primary 33% 透明）、
 *   下方 m2958 actionButton「Confirm age」（Button outline regular，alignSelf flex-start、marginTop md）
 *   → AccountDetails { openDobPicker: true }
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { ScreenHeader } from '../../components/ScreenHeader';
import { Button } from '../../components/Button';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Lock } from '../../components/icons';
import { repositories } from '@quirk/data';
import { areContentFilteringOptionsEqual, type ContentFilterLevel, type ContentFilteringSettings } from '@quirk/data/models/contentFiltering';
import { useContentFilterStore } from '@quirk/data/state/contentFilterStore';
import { useToastStore } from '../../state/toastStore';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { isAdult } from '../shared/tiles/useContentTreatment';
import { hydrateContentFiltering } from './contentFilteringSync';
import { useFocusEffect } from '@react-navigation/native';
import { useUnistyles } from 'react-native-unistyles';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';

type CategoryKey = keyof ContentFilteringSettings;

const CATEGORIES: { key: CategoryKey; titleKey: string; descriptionKey: string }[] = [
  { key: 'aiGenerated', titleKey: 'settings.aiContent', descriptionKey: 'settings.aiContentDescription' },
  {
    key: 'suggestive',
    titleKey: 'settings.suggestiveContent',
    descriptionKey: 'settings.suggestiveContentDescription',
  },
  {
    key: 'explicit',
    titleKey: 'settings.explicitContent',
    descriptionKey: 'settings.explicitContentDescriptionAdult',
  },
];

const LEVELS: ContentFilterLevel[] = ['Show', 'Blur', 'Hide'];

export function ContentFilteringScreen({
  navigation,
}: {
  navigation: { goBack: () => void; navigate: (route: 'AccountDetails', params: { openDobPicker: boolean }) => void };
}) {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  // m2959 useContentFiltering 的 birthday / isExplicitDisabled；从设置生日回来要重新判断，所以聚焦时拉
  const [birthday, setBirthday] = useState<string | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      repositories.account
        .getAccountDetails()
        .then((d) => setBirthday(d.birthday ?? null))
        .catch(() => setBirthday(null));
    }, []),
  );
  // 还没拿到生日时先按可用渲染，避免闪锁
  const isExplicitDisabled = birthday !== undefined && !isAdult(birthday);
  useHideDynamicBar();
  // m1742 useContentFilterStore + m2959 useContentFiltering：进页面拉一次服务端设置
  // （用户已经点过就不再用拉回来的值覆盖，m2959 hasUserChanged；判断在 hydrateContentFiltering 里按 store.version 做）
  const levels = useContentFilterStore((s) => s.settings);
  const savedRef = useRef(levels); // 服务端最后确认的那份
  const pendingRef = useRef(levels); // 最新的目标值
  const savingRef = useRef(false); // m2959 withSavingLock
  const hasUserChangedRef = useRef(false);
  useEffect(() => {
    void hydrateContentFiltering().then((settings) => {
      if (settings == null || hasUserChangedRef.current) return;
      savedRef.current = settings;
      pendingRef.current = settings;
    });
  }, []);
  // m2959 保存队列：同一时间只有一个请求；连点时每轮存最新目标，追平后只弹一次 toast.contentFilteringUpdated。
  // 失败退回服务端最后确认的那份并 toast.updateContentFilteringFailed
  const flush = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    try {
      let saved = false;
      while (!areContentFilteringOptionsEqual(pendingRef.current, savedRef.current)) {
        const target = pendingRef.current;
        try {
          await repositories.account.updateContentFiltering(target);
        } catch {
          pendingRef.current = savedRef.current;
          useContentFilterStore.getState().setSettings(savedRef.current);
          useToastStore.getState().showError({ text: t('toast.updateContentFilteringFailed') });
          return;
        }
        savedRef.current = target;
        // 服务端确认后更新本机快照，冷启先用它（state/contentFilterStore）
        useContentFilterStore.getState().saveSnapshot(target);
        saved = true;
      }
      if (saved) useToastStore.getState().showSuccess({ text: t('toast.contentFilteringUpdated') });
    } finally {
      savingRef.current = false;
    }
  };
  // m2959 handleOptionChange：本地立即切（滑块 200ms 滑过去），再排进保存队列
  const select = (key: CategoryKey, level: ContentFilterLevel) => {
    if (pendingRef.current[key] === level) return;
    hasUserChangedRef.current = true;
    pendingRef.current = { ...pendingRef.current, [key]: level };
    useContentFilterStore.getState().setSettings(pendingRef.current);
    void flush();
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader transparent title={t('settings.contentFiltering')} onBack={navigation.goBack} />
      <ScrollView ref={scrollToTopRef as never} style={styles.container} contentContainerStyle={styles.content}>
        {CATEGORIES.map((category) => {
          const disabled = category.key === 'explicit' && isExplicitDisabled;
          return (
            <View key={category.key} style={styles.categoryCard}>
              <View style={styles.categoryTitleContainer}>
                <Text style={styles.categoryTitle}>{t(category.titleKey)}</Text>
                {disabled ? <Lock size={14} color={theme.colors.textPrimary} /> : null}
              </View>
              <Text style={styles.categoryDescription}>{t(disabled ? 'settings.explicitContentDescriptionMinor' : category.descriptionKey)}</Text>

              <SegmentedControl
                options={LEVELS.map((level) => ({ value: level, label: t(`settings.${level.toLowerCase()}`) }))}
                value={levels[category.key]}
                disabled={disabled}
                onChange={(level) => select(category.key, level)}
              />
              {disabled ? (
                <Button
                  text={t('settings.confirmAge')}
                  variant="secondary"
                  size="regular"
                  fitContent
                  style={styles.actionButton}
                  onPress={() => navigation.navigate('AccountDetails', { openDobPicker: true })}
                />
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.surfaceGroupedPage,
  },
  container: {
    flex: 1,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  content: {
    gap: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    marginTop: theme.spacing.xl,
  },
  // m2958 categoryCard = sheetBackground
  categoryCard: {
    backgroundColor: theme.colors.surfaceSheet,
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.md,
  },
  categoryTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  categoryTitle: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
  categoryDescription: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
    marginBottom: theme.spacing.md,
  },
  // m2958 actionButton
  actionButton: {
    alignSelf: 'flex-start',
    marginTop: theme.spacing.md,
  },
}));
