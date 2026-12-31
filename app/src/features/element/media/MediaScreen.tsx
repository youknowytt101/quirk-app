/**
 * 点图片 / 视频进来的页面（路由 ElementMedia），2026-12-24 用户要求照 X 重做，之前是「大图 + 下面相似瀑布流、左右翻别的帖子」：
 * - 点的是图片 → PhotoPage：单独的图片页，只有这条帖子自己的图，点一下或往外滑就返回
 * - 点的是视频 → VideoFeed：上下滑的视频页，往上滑是相似的视频
 * 相似内容、评论全文在帖子页（../post/PostScreen），从右上角菜单「前往帖子」进。
 * 两页固定黑底（2026-12-24 用户定）：画面上的东西直接用深色主题的颜色值，弹层照常跟应用主题。
 * 不能用 ScopedTheme：后挂上的内容（弹层、列表里滑到的下一条）拿不到它。
 *
 * 来源页的格子在 elementViewerStore 里，进页先拿它画；只有 id 的（网页版刷新、直接打开地址）等详情回来才知道是图还是视频。
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { repositories, type FeedElement } from '@quirk/data';
import type { ElementDetails } from '@quirk/data/models/element';
import { LoadErrorState } from '../../../components/EmptyState';
import { ScreenHeader } from '../../../components/ScreenHeader';
import type { ElementMediaParams } from '../../../navigation/types';
import { drawableSeed, USER_INTERACTION_SOURCE_UNSPECIFIED, useElementViewerStore } from '../../../state/elementViewerStore';
import { feedElementFromDetails } from '../../canvas/canvasDatasets';
import type { ViewerNavigation } from '../useElementViewerMenu';
import { PhotoPage } from './PhotoPage';
import type { MediaOrigin } from './useMediaPost';
import { VideoFeed } from './VideoFeed';

type Props = { route?: { params?: ElementMediaParams }; navigation: ViewerNavigation };

/** 点开的那一张：多图帖子的详情里 images 是整组，取自己那张 */
function elementFromDetails(details: ElementDetails): FeedElement | null {
  const element = feedElementFromDetails(details);
  const source = details.video?.source;
  return (
    element && { ...element, image: details.images[details.mediaIndex ?? 0] ?? element.image, videoUri: typeof source === 'object' ? source.uri : undefined }
  );
}

export function MediaScreen({ route, navigation }: Props) {
  const { t } = useTranslation();
  const params = route?.params;
  const elementId = params?.elementId ?? '';
  const viewerId = params?.viewerId;
  // 只在进页时取一次：退出时 store 里先删，画面不跟着变
  const [viewer] = useState(() => (viewerId ? useElementViewerStore.getState().viewers[viewerId] : undefined));
  useEffect(() => {
    if (!viewerId || !navigation.addListener) return;
    return navigation.addListener('beforeRemove', () => useElementViewerStore.getState().removeViewer(viewerId));
  }, [navigation, viewerId]);

  const [first, setFirst] = useState<FeedElement | null>(() => drawableSeed(viewer?.element));
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const missing = first == null;
  useEffect(() => {
    if (!missing) return;
    let active = true;
    setFailed(false);
    repositories.element
      .getElement(elementId)
      .then((details) => {
        const element = elementFromDetails(details);
        if (!active) return;
        if (element) setFirst(element);
        else setFailed(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [elementId, missing, reloadKey]);

  if (first == null)
    return (
      <View testID="screen.media" style={styles.screen}>
        <ScreenHeader onBack={navigation.goBack} backLabel={t('common.back')} />
        {failed ? <LoadErrorState onRetry={() => setReloadKey((k) => k + 1)} /> : null}
      </View>
    );

  const origin: MediaOrigin = {
    source: params?.source,
    interactionSource: viewer?.userInteractionSource ?? USER_INTERACTION_SOURCE_UNSPECIFIED,
    contextId: viewer?.interactionContextId ?? null,
    fromPost: params?.alreadyOpened === true,
  };
  return first.isVideo ? (
    <VideoFeed first={first} origin={origin} navigation={navigation} />
  ) : (
    <PhotoPage first={first} origin={origin} navigation={navigation} />
  );
}

const styles = StyleSheet.create((theme) => ({
  screen: { flex: 1, backgroundColor: theme.colors.surfacePage },
}));
