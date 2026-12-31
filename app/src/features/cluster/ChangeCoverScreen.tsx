/**
 * 换合集封面（m2324 ChangeCoverScreen）。路由 ChangeCover，参数 clusterId（没给就用当前选中的合集）。
 *
 * - container：flex 1、底 colors.surfacePage；SafeAreaView 给左右下安全区，顶部安全区由页头给
 * - 页头：通用 ScreenHeader（左返回箭头、居中标题「Change cover」），右边「Upload」文字按钮（regularPlus primary，
 *   CustomPressable minWidth 48、alignItems flex-end、hitSlop 15）。2026-12-18 用户定全站顶栏统一规则，
 *   参考版的「Back」文字按钮 + 小号标题、两层顶部安全区不再照搬
 * - 首屏加载：loadingContainer（flex 1、居中）里一个 large Spinner
 * - 内容：MasonryGrid numColumns 3、gap DEFAULT_GRID_GAP（参考版 12，现 2），onEndReachedThreshold 0.6，可下拉刷新；
 *   加载更多时底部 footerLoader（paddingVertical spacing.lg）里一个 small Spinner
 * - 点元素：取元素图片 url → 跳 CropProfilePicture（mode 'cluster-cover'，标题 settings.cropCover）；
 * - Upload：申请相册权限（拒绝 → Alert permissionRequired / cameraRollPermission）→ 系统相册
 *   （images、不裁剪、quality 1）→ 同样跳 CropProfilePicture；出错 toast errors.pickImageFailed
 * 参考版样式表里还有 imageContainer / image / selectedOverlay / uploadButtonDisabled，但这一页没用到。
 */
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image as RNImage, Text, View, useWindowDimensions } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { LogoSpinner } from '../../components/LogoSpinner';
import { appAlert } from '../../components/AppAlert';
import { CustomPressable } from '../../components/CustomPressable';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { SafeAreaView } from '../../components/SafeAreaView';
import { ScreenHeader } from '../../components/ScreenHeader';
import { repositories } from '@quirk/data';
import type { FeedElement } from '@quirk/data';
import { useToastStore } from '../../state/toastStore';
import { MasonryTile } from '../shared/tiles/MasonryTile';
import { usePagedFeed } from '../shared/usePagedFeed';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { DEFAULT_GRID_GAP } from '../../theme/barConstants';
import { useMasonryListProps, resolveEndReachedThreshold } from '../../components/masonryDefaults';
import { ensurePhotoPickerPermission } from '../../utils/photoPickerPermission';

/** m2324：MasonryGrid numColumns / gap */
const COVER_GRID_COLUMNS = 3;
const COVER_GRID_GAP = DEFAULT_GRID_GAP;

type Props = {
  route: { key: string; params?: { clusterId?: string } };
  navigation: {
    goBack: () => void;
    navigate: (route: string, params?: object) => void;
    getState: () => { key: string };
  };
};

/** 参考版 getElementImage(element).url；随包资源号解析成 uri */
function elementImageUrl(element: FeedElement): string | null {
  const resolved = RNImage.resolveAssetSource(element.image as never);
  return resolved?.uri ?? null;
}

export function ChangeCoverScreen({ route, navigation }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { width } = useWindowDimensions();
  const masonryListProps = useMasonryListProps();
  useHideDynamicBar();

  const clusterId = route.params?.clusterId ?? 'me-c-0';
  const fetchPage = useCallback((cursor: string | null) => repositories.cluster.getElements(clusterId, cursor), [clusterId]);
  const { items, status, refreshing, refresh, loadMore, isFetchingMore } = usePagedFeed(fetchPage);
  // 点顶栏回顶（state/scrollToTop）
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef);

  const columnWidth = useMemo(() => (width - COVER_GRID_GAP * (COVER_GRID_COLUMNS + 1)) / COVER_GRID_COLUMNS, [width]);

  const goToCrop = (imageUri: string) => {
    navigation.navigate('CropProfilePicture', {
      imageUri,
      title: t('settings.cropCover'),
      mode: 'cluster-cover',
      clusterStackTargetKey: navigation.getState().key,
      changeCoverRouteKey: route.key,
    });
  };

  const onItemPress = (element: FeedElement) => {
    const url = elementImageUrl(element);
    if (url) goToCrop(url);
  };

  const onUpload = async () => {
    try {
      if (!(await ensurePhotoPickerPermission())) {
        appAlert(t('errors.permissionRequired'), t('errors.cameraRollPermission'));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });
      const asset = result.assets?.[0];
      if (!result.canceled && asset != null) goToCrop(asset.uri);
    } catch {
      useToastStore.getState().showError({ text: t('errors.pickImageFailed') });
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <ScreenHeader
        title={t('cluster.changeCover')}
        onBack={navigation.goBack}
        backLabel={t('common.back')}
        actions={
          <CustomPressable onPress={onUpload} style={styles.headerButton} hitSlop={15} accessibilityRole="button" accessibilityLabel={t('common.upload')}>
            <Text style={styles.uploadButton}>{t('common.upload')}</Text>
          </CustomPressable>
        }
      />

      {status === 'loading' ? (
        <View style={styles.loadingContainer}>
          <LogoSpinner size={24} tintColor={theme.colors.textPrimary} />
        </View>
      ) : (
        <CustomRefreshControl isRefreshing={refreshing} onRefresh={refresh}>
          {({ onScroll, scrollEventThrottle }) => (
            <ReanimatedFlashList
              ref={listRef as never}
              onScroll={onScroll}
              scrollEventThrottle={scrollEventThrottle}
              // m2324 → m2325：drawDistance 至少一屏、removeClippedSubviews 缺省 true（F16）
              {...masonryListProps}
              data={items}
              masonry
              numColumns={COVER_GRID_COLUMNS}
              keyExtractor={(item: FeedElement) => item.id}
              contentContainerStyle={styles.gridContent}
              onEndReached={loadMore}
              // m2324 传 0.6，m2325 网格取 max(阈值, 1)（F8）
              onEndReachedThreshold={resolveEndReachedThreshold(0.6, true)}
              ListFooterComponent={
                isFetchingMore ? (
                  <View style={styles.footerLoader}>
                    <ActivityIndicator size="small" color={theme.colors.textTertiary} />
                  </View>
                ) : null
              }
              renderItem={({ item }: { item: FeedElement }) => (
                <View style={styles.itemWrap}>
                  <MasonryTile element={item} width={columnWidth} onPress={onItemPress} />
                </View>
              )}
            />
          )}
        </CustomRefreshControl>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  headerButton: {
    minWidth: 48,
    alignItems: 'flex-end',
  },
  uploadButton: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.textPrimary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerLoader: {
    paddingVertical: theme.spacing.lg,
  },
  gridContent: {
    paddingHorizontal: COVER_GRID_GAP / 2,
    // 参考版第一行图片顶 = 页头底 + 6（格子四周各 gap/2），对过截图 08
    paddingTop: COVER_GRID_GAP / 2,
  },
  itemWrap: {
    paddingHorizontal: COVER_GRID_GAP / 2,
    paddingBottom: COVER_GRID_GAP,
  },
}));
