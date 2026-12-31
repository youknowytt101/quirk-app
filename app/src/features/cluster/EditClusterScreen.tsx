/**
 * 编辑合集（m2616 EditClusterScreen + m2617 EditClusterForm + m2315 useEditCluster）。路由 EditCluster。
 *
 * - container：底 colors.surfacePage；SafeAreaView 给左右下安全区，顶部安全区由页头给
 * - 页头：通用 ScreenHeader（左返回箭头、居中标题「Edit collection」）。2026-12-18 用户定全站顶栏统一规则，
 *   参考版的「Cancel」文字按钮 + 小号标题、两层顶部安全区（页头比别的页低一个状态栏高度）都不再照搬
 * - 内容（KeyboardAwareScrollView，flexGrow 1、padding md）：
 *   - 封面（coverImageContainer：居中、marginBottom xl）：180×180、圆角 lg、hairline 描边、底 elevated、
 *     shadows.raised，下面「Change cover」（captionPlus primary），点了进 ChangeCover
 *   - 名字 / 描述两个块（section：elevated 底、圆角 md、左右 md、上下 sm、marginBottom xl）：
 *     标签 subtext2Medium tertiary，输入 typography.body primary、paddingTop xs；描述多行、paddingBottom md
 *   - Make private 行（row、space-between、marginBottom xl）：标题 regularPlus、说明 caption tertiary；
 *     右边系统 Switch。父合集是私密的时候锁定（LOCKED_PRIVACY_SWITCH_OPACITY）
 *   - Done（Button 默认 primary large、fullWidth；buttonContainer marginTop auto、上下 md）
 * - 名字为空或保存中 Done 禁用；保存成功弹 toast「Collection updated」并返回；失败弹 toast.updateClusterFailed
 */
import { Image } from 'expo-image';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { SettingsInput } from '../../components/SettingsInput';
import { SettingsGroup, SettingsRow } from '../../components/SettingsGroup';
import { LogoSpinner } from '../../components/LogoSpinner';
import { AppSwitch } from '../../components/AppSwitch';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { SafeAreaView } from '../../components/SafeAreaView';
import { ScreenHeader } from '../../components/ScreenHeader';
import { repositories } from '@quirk/data';
import type { ClusterDetails } from '@quirk/data/models/cluster';
import { useToastStore } from '../../state/toastStore';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { MOTION_DURATION } from '../../theme/motion';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';

/** m2315 MAX_CLUSTER_NAME_LENGTH（定义在 m2317 = 24；6j-1b 从 100 更正） */
const MAX_CLUSTER_NAME_LENGTH = 24;

type Props = {
  route: { params?: { clusterId?: string } };
  navigation: { goBack: () => void; navigate: (route: string, params?: object) => void };
};

export function EditClusterScreen({ route, navigation }: Props) {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  useHideDynamicBar();

  const clusterId = route.params?.clusterId ?? 'me-c-0';
  const [cluster, setCluster] = useState<ClusterDetails | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [isSaving, setSaving] = useState(false);

  // 获得焦点就重新取：换封面 → 裁剪保存回来要显示新封面；表单只在第一次加载时填，避免冲掉正在改的内容
  const loadedRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      repositories.cluster
        .getCluster(clusterId)
        .then((details) => {
          if (!active) return;
          setCluster(details);
          if (loadedRef.current) return;
          loadedRef.current = true;
          setName(details.name);
          setDescription(details.description);
          setIsPrivate(details.isPrivate);
        })
        // 拉不到合集：表单保持空，保存按钮因为没有 cluster 不可用
        .catch(() => {
          if (active) useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
        });
      return () => {
        active = false;
      };
    }, [clusterId, t]),
  );

  const isDoneDisabled = name.trim().length === 0 || isSaving;

  const handleDone = async () => {
    setSaving(true);
    try {
      await repositories.cluster.updateCluster(clusterId, {
        name: name.trim(),
        description: description.trim(),
        isPrivate,
      });
      useToastStore.getState().showSuccess({ text: t('toast.clusterUpdated') });
      navigation.goBack();
    } catch {
      useToastStore.getState().showError({ text: t('toast.updateClusterFailed') });
    } finally {
      setSaving(false);
    }
  };

  if (cluster == null) {
    return (
      <SafeAreaView style={[styles.container, styles.loading]}>
        <LogoSpinner size={24} tintColor={theme.colors.textPrimary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <ScreenHeader transparent title={t('cluster.editCollection')} onBack={navigation.goBack} backLabel={t('common.back')} />

      <KeyboardAwareScrollView
        ref={scrollToTopRef as never}
        bottomOffset={24}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <CustomPressable
          accessibilityRole="button"
          accessibilityLabel={t('cluster.changeCover')}
          onPress={() => navigation.navigate('ChangeCover', { clusterId })}
          style={styles.coverImageContainer}
        >
          <View style={styles.coverImage}>
            {cluster.cover != null ? <Image source={cluster.cover} style={styles.coverImageFill} contentFit="cover" transition={MOTION_DURATION.base} /> : null}
          </View>
          <Text style={styles.changeCoverText}>{t('cluster.changeCover')}</Text>
        </CustomPressable>

        {/* m2617 EditClusterForm */}
        <SettingsInput
          label={t('cluster.clusterName')}
          value={name}
          onChangeText={setName}
          placeholder={t('cluster.enterClusterName')}
          maxLength={MAX_CLUSTER_NAME_LENGTH}
        />
        <SettingsInput
          label={t('cluster.description')}
          value={description}
          onChangeText={setDescription}
          placeholder={t('cluster.enterDescription')}
          multiline
        />
        <SettingsGroup style={styles.privateSection}>
          <SettingsRow
            title={t('cluster.makePrivate')}
            subtitle={cluster.isPrivacyLocked ? t('cluster.privateParentDescription') : t('cluster.privateDescription')}
            right={
              <AppSwitch accessibilityLabel={t('cluster.makePrivate')} value={isPrivate} onValueChange={setIsPrivate} disabled={cluster.isPrivacyLocked} />
            }
          />
        </SettingsGroup>

        <View style={styles.buttonContainer}>
          <Button text={t('common.done')} onPress={handleDone} fullWidth loading={isSaving} disabled={isDoneDisabled} />
        </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfaceGroupedPage,
  },
  loading: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    padding: theme.spacing.md,
  },
  coverImageContainer: {
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
  },
  coverImage: {
    height: 180,
    width: 180,
    aspectRatio: 1,
    borderRadius: theme.borderRadius.lg,
    marginBottom: theme.spacing.sm,
    backgroundColor: theme.colors.surfaceSheet,
    overflow: 'hidden',
  },
  coverImageFill: {
    width: '100%',
    height: '100%',
  },
  changeCoverText: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.textPrimary,
  },
  privateSection: { marginVertical: theme.spacing.xl },
  buttonContainer: {
    marginTop: 'auto',
    paddingVertical: theme.spacing.md,
  },
}));
