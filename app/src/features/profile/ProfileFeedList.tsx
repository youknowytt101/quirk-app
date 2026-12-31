/**
 * 主页的单列列表（本版自有，2026-12-22）：「帖子」的时间线样式和「文章」标签页共用。
 * 只管列表本身（让出浮动头部、滚动余量、翻页、空状态）；一行画什么由调用方给。瀑布流样式是 ProfileGrids 的 ProfileElementGrid。
 */
import { useMemo, type ReactElement } from 'react';
import { useWindowDimensions, View } from 'react-native';

import type { FeedElement } from '@quirk/data';
import { useViewerId } from '@quirk/data/state/session';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { useMasonryListProps } from '../../components/masonryDefaults';
import { DEFAULT_GRID_GAP, getBarReservedSpace } from '../../theme/barConstants';
import { UploadFeedStateTile } from '../upload/UploadFeedStateCard';
import { isUploadPlaceholderItem, useUploadGrid } from '../upload/uploadFeed';
import { useScrollRoom, type ProfileListProps } from './profileList';

const keyExtractor = (item: FeedElement) => item.id;

type Props = ProfileListProps & {
  elements: FeedElement[];
  renderItem: (info: { item: FeedElement }) => ReactElement;
  listHeader?: ReactElement | null;
  /** 列表为空时画什么；minHeight = 头部以下、底栏以上那一块 */
  renderEmpty: (minHeight: number) => ReactElement | null;
  viewabilityPairs?: unknown[];
  /** 自己主页的「帖子」：正在上传的在最前面占一格 */
  showsUploads?: boolean;
};

export function ProfileFeedList({
  listRef,
  headerHeight,
  bottomInset,
  scrollHandler,
  onEndReached,
  minScrollDistance = 0,
  elements,
  renderItem,
  listHeader,
  renderEmpty,
  viewabilityPairs,
  showsUploads = false,
}: Props) {
  const { width, height } = useWindowDimensions();
  const listProps = useMasonryListProps();
  const reserved = getBarReservedSpace(bottomInset);
  const scrollRoom = useScrollRoom(height, minScrollDistance, reserved);
  const viewerId = useViewerId();
  const uploadScope = useMemo(() => (showsUploads && viewerId ? { userId: viewerId, clusterId: null } : null), [showsUploads, viewerId]);
  const { items, tileProps } = useUploadGrid(uploadScope, elements);
  return (
    <ReanimatedFlashList
      ref={listRef as never}
      // 安卓滑到顶时列表自带的回弹会只把这一块拉长、头部不动：关掉，往下拉只由整页下拉刷新接（2026-12-23 用户要求）
      overScrollMode="never"
      {...listProps}
      data={items}
      keyExtractor={keyExtractor}
      renderItem={(info: { item: FeedElement }) =>
        isUploadPlaceholderItem(info.item) ? (
          <View style={{ width: width / 2, padding: DEFAULT_GRID_GAP / 2 }}>
            <UploadFeedStateTile itemWidth={width / 2 - DEFAULT_GRID_GAP} {...tileProps} />
          </View>
        ) : (
          renderItem(info)
        )
      }
      viewabilityConfigCallbackPairs={viewabilityPairs as never}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={renderEmpty(height - headerHeight - reserved)}
      onEndReached={onEndReached}
      onScroll={scrollHandler}
      onContentSizeChange={scrollRoom.onContentSizeChange}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingTop: headerHeight, paddingBottom: scrollRoom.paddingBottom }}
    />
  );
}
