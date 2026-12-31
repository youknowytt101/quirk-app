/**
 * 附近的人（本版新增，2026-12-06 用户要求；入口是聊天页「添加微信朋友」下面那一行 NearbyPeopleRow，路由 ChatStack NearbyPeople）。
 *
 * 用户定的规则（服务端 modules/users/nearby.ts 文件头有完整说明）：
 * - 只用手机定位（粗略定位权限），不按 IP 猜
 * - 打开过才出现：没开（服务端 enabled = false）时先显示说明页「你也会出现在附近的人里，位置 24 小时后自动清除」，
 *   点「开始查看」才请求权限、上报位置；右上角「…」→「清除位置并退出」删掉位置、返回聊天页
 * - 列表：头像昵称 + 模糊距离（「x 公里以内」），近的在前；右边关注按钮，点行进主页
 *
 * 状态：
 * - 老安装包没有定位原生模块（nearbyLocation.isLocationSupported）：提示去官网下载新版
 * - 开着的人每次进来 / 下拉刷新：有权限就先重新上报一次位置再拉列表（拿不到位置就用服务端存的那次）；
 *   权限被关了也照样按存的位置显示（24 小时后服务端自己过期）
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { spacing } from '@quirk/tokens/tokens';
import { LogoSpinner } from '../../../components/LogoSpinner';
import { LIST_ROW_LEADING } from '../../../components/ListRow';
import { Divider } from '../../../components/Divider';
import { appAlert } from '../../../components/AppAlert';
import { CustomRefreshControl } from '../../../components/CustomRefreshControl';
import { EmptyState, LoadErrorState } from '../../../components/EmptyState';
import { HeaderIconButton } from '../../../components/HeaderIconButton';
import { MoreIcon } from '../../../components/icons/SvgIcons';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { repositories, useCurrentUser, type NearbyPerson, type ProfileConnection } from '@quirk/data';
import { useHideDynamicBar } from '../../../state/tabBarStore';
import { useToastStore } from '../../../state/toastStore';
import { useScrollToTopTarget } from '../../../state/scrollToTop';
import type { ScrollableHandle } from '../../../state/tabReselect';
import { ConnectionListItem } from '../../shared/ConnectionListItem';
import { getCurrentCoordinates, getLocationPermission, isLocationSupported, requestLocationPermission } from './nearbyLocation';

type Phase =
  | 'unsupported'
  | 'loading'
  /** 没开：说明页 */
  | 'intro'
  /** 正在请求权限 / 取位置 / 上报 */
  | 'locating'
  /** 拒绝了权限：denied 还能再弹，blocked 只能去系统设置 */
  | 'denied'
  | 'blocked'
  /** 有权限但拿不到位置（定位服务关着 / 超时） */
  | 'noLocation'
  | 'error'
  | 'list';

/** 距离档（米）→ 公里数（「x 公里以内」） */
const distanceKm = (meters: number) => Math.round(meters / 1000);

/** 下拉刷新给的 onScroll 是 Reanimated 的滚动处理器，列表要用 Reanimated 的 FlatList */
const AnimatedFlatList = Animated.FlatList<NearbyPerson>;

export function NearbyPeopleScreen({ navigation }: { navigation: { goBack: () => void; navigate: (route: 'Profile', params: { userId: string }) => void } }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  useHideDynamicBar();
  const me = useCurrentUser();
  const viewerId = me?.id ?? '';
  const [phase, setPhase] = useState<Phase>(() => (isLocationSupported() ? 'loading' : 'unsupported'));
  const [people, setPeople] = useState<NearbyPerson[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  // 点顶栏回顶（state/scrollToTop）
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef);
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  /** 拉列表；返回服务端说自己开着没有 */
  const loadList = useCallback(async () => {
    const r = await repositories.nearby.list(viewerId);
    if (!mounted.current) return r.enabled;
    setPeople(r.people);
    setFollowed({});
    return r.enabled;
  }, [viewerId]);

  /** 有权限时取位置并上报；返回是否报上去了 */
  const reportLocation = useCallback(async () => {
    const coords = await getCurrentCoordinates();
    if (coords == null) return false;
    await repositories.nearby.updateLocation(coords.latitude, coords.longitude);
    return true;
  }, []);

  // 进页面：先按服务端存的显示，开着且有权限的话再刷新一次位置
  useEffect(() => {
    if (phase !== 'loading') return;
    void (async () => {
      try {
        const enabled = await loadList();
        if (!mounted.current) return;
        if (!enabled) {
          setPhase('intro');
          return;
        }
        setPhase('list');
        if ((await getLocationPermission()) === 'granted' && (await reportLocation())) await loadList();
      } catch {
        if (mounted.current) setPhase((p) => (p === 'list' ? p : 'error'));
      }
    })();
  }, [phase, loadList, reportLocation]);

  /** 说明页「开始查看」/ 拒绝后「重试」：请求权限 → 取位置 → 上报 → 列表 */
  const start = useCallback(async () => {
    setPhase('locating');
    try {
      const permission = await requestLocationPermission();
      if (permission !== 'granted') {
        if (mounted.current) setPhase(permission === 'blocked' ? 'blocked' : 'denied');
        return;
      }
      if (!(await reportLocation())) {
        if (mounted.current) setPhase('noLocation');
        return;
      }
      await loadList();
      if (mounted.current) setPhase('list');
    } catch {
      if (mounted.current) setPhase('error');
    }
  }, [loadList, reportLocation]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if ((await getLocationPermission()) === 'granted') await reportLocation().catch(() => false);
      const enabled = await loadList();
      // 别的设备上清除了位置：回说明页
      if (!enabled && mounted.current) setPhase('intro');
    } catch {
      useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
    } finally {
      if (mounted.current) setRefreshing(false);
    }
  }, [loadList, reportLocation, t]);

  const clearAndExit = useCallback(() => {
    appAlert(t('nearby.clearTitle'), t('nearby.clearMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('nearby.clearAction'),
        style: 'destructive',
        onPress: () => {
          repositories.nearby
            .clear()
            .then(() => {
              useToastStore.getState().showSuccess({ text: t('nearby.cleared') });
              navigation.goBack();
            })
            .catch(() => useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') }));
        },
      },
    ]);
  }, [navigation, t]);

  // 行上拿到的 c.isFollowed 已经合进了本地改过的状态
  const toggleFollow = useCallback((c: ProfileConnection) => {
    const next = !c.isFollowed;
    setFollowed((m) => ({ ...m, [c.id]: next }));
    repositories.profile.setFollowing(c.id, next).catch(() => setFollowed((m) => ({ ...m, [c.id]: !next })));
  }, []);

  const renderBody = () => {
    switch (phase) {
      case 'unsupported':
        return <EmptyState title={t('nearby.unsupportedTitle')} description={t('nearby.unsupportedMessage')} />;
      case 'loading':
      case 'locating':
        return (
          <View style={styles.center}>
            <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
            {phase === 'locating' ? <Text style={styles.hint}>{t('nearby.locating')}</Text> : null}
          </View>
        );
      case 'intro':
        return (
          <EmptyState title={t('nearby.introTitle')} description={t('nearby.introMessage')} action={{ text: t('nearby.start'), onPress: () => void start() }} />
        );
      case 'denied':
        return (
          <EmptyState
            title={t('nearby.permissionTitle')}
            description={t('nearby.permissionMessage')}
            action={{ text: t('common.retry'), onPress: () => void start() }}
          />
        );
      case 'blocked':
        return (
          <EmptyState
            title={t('nearby.permissionTitle')}
            description={t('nearby.permissionMessage')}
            action={{ text: t('nearby.openSettings'), onPress: () => void Linking.openSettings().catch(() => undefined) }}
          />
        );
      case 'noLocation':
        return (
          <EmptyState
            title={t('nearby.noLocationTitle')}
            description={t('nearby.noLocationMessage')}
            action={{ text: t('common.retry'), onPress: () => void start() }}
          />
        );
      case 'error':
        return <LoadErrorState onRetry={() => setPhase('loading')} />;
      case 'list':
        return (
          <CustomRefreshControl isRefreshing={refreshing} onRefresh={onRefresh}>
            {({ onScroll, scrollEventThrottle }) => (
              <AnimatedFlatList
                ref={listRef as never}
                onScroll={onScroll}
                scrollEventThrottle={scrollEventThrottle}
                data={people}
                keyExtractor={(p) => p.user.id}
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                ItemSeparatorComponent={RowSeparator}
                renderItem={({ item }) => (
                  <View style={styles.row}>
                    <ConnectionListItem
                      compact
                      connection={{ ...item.user, isFollowed: followed[item.user.id] ?? item.user.isFollowed }}
                      subtitle={t('nearby.withinKm', { km: distanceKm(item.distanceWithin) })}
                      onPress={(userId) => navigation.navigate('Profile', { userId })}
                      onToggleFollow={toggleFollow}
                    />
                  </View>
                )}
                ListEmptyComponent={<EmptyState description={t('nearby.empty')} />}
                ListFooterComponent={people.length > 0 ? <Text style={styles.footer}>{t('nearby.footer')}</Text> : undefined}
              />
            )}
          </CustomRefreshControl>
        );
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('nearby.title')}
        onBack={navigation.goBack}
        backLabel={t('common.back')}
        actions={
          phase === 'list' ? (
            <HeaderIconButton Icon={<MoreIcon size={24} color={theme.colors.textPrimary} />} onPress={clearAndExit} accessibilityLabel={t('a11y.more')} />
          ) : undefined
        }
      />
      <View style={styles.body}>{renderBody()}</View>
    </View>
  );
}

function RowSeparator() {
  return <Divider start={LIST_ROW_LEADING + spacing.sm} />;
}

// 列表样式同设置 → 已拉黑（BlockedAccountsScreen）
const styles = StyleSheet.create((theme) => ({
  screen: { flex: 1, backgroundColor: theme.colors.surfacePage },
  body: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm },
  hint: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  content: { flexGrow: 1, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md, marginTop: theme.spacing.xs },
  row: { paddingVertical: theme.spacing.sm },
  footer: { ...theme.typography.subtext2, color: theme.colors.textTertiary, textAlign: 'center', paddingVertical: theme.spacing.lg },
}));
