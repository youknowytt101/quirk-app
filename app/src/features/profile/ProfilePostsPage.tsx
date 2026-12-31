/**
 * 主页「帖子」标签页（2026-12-22 用户要求三种样式）：单列时间线 / 三列瀑布流 / 两列瀑布流，点标签上的箭头弹窗里选（ProfileFeedLayoutSheet）。
 * 样式由看的人选，看所有主页都用它（state/profileFeedLayout）。时间线和首页是同一套卡片和接线（timeline/useTimelineLayout）；
 * 瀑布流是原来的元素网格（自己的主页长按多选、拖动排序只在瀑布流里）。
 */
import { useNavigation } from '@react-navigation/native';
import { useEffect, useMemo, useRef, type ComponentProps } from 'react';

import type { FeedElement } from '@quirk/data';
import type { InteractionContext } from '@quirk/data/models/interactions';
import { profileFeedLayout } from '../../state/profileFeedLayout';
import { ProfileGamesRow } from '../games/ProfileGamesRow';
import { useImpressionTracking } from '../recommendation/impressionTracking';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { useTimelineLayout } from '../timeline/useTimelineLayout';
import { ProfileFeedList } from './ProfileFeedList';
import { ProfileElementGrid, ProfilePostsEmpty } from './ProfileGrids';
import type { ProfileListProps } from './profileList';

const COLUMNS = { masonry3: 3, masonry2: 2 };

type Props = ProfileListProps & {
  /** 主页是谁的；还没取到为 null */
  ownerId: string | null;
  elements: FeedElement[];
  loaded: boolean;
  isMyProfile: boolean;
  openById: (id: string, opts?: { member?: FeedElement; media?: boolean }) => void;
  /** 瀑布流样式点格子 */
  openTile: (element: FeedElement) => void;
  selection: ComponentProps<typeof ProfileElementGrid>['selection'];
  /** enabled = 这一栏正在显示 */
  interaction: InteractionContext & { enabled: boolean };
  /** 换样式、列表重挂之后调：滚动量归零 */
  onLayoutChange: () => void;
};

export function ProfilePostsPage({
  ownerId,
  elements,
  loaded,
  isMyProfile,
  openById,
  openTile,
  selection,
  interaction,
  onLayoutChange,
  minScrollDistance,
  ...list
}: Props) {
  const navigation = useNavigation();
  const layout = profileFeedLayout.use();
  const moveLongPress = useElementMoveLongPress({ attribution: interaction });
  const save = (el: FeedElement) => moveLongPress.openMoveSheet(el.id, el.mediaCount > 1 ? { includeGroup: true } : undefined);
  const timeline = useTimelineLayout({
    on: layout === 'timeline',
    listKey: `profile:${ownerId}`,
    items: elements,
    pagerActive: interaction.enabled,
    openById,
    onLongPress: save,
    onSave: save,
    source: interaction.source,
  });
  const impressionPairs = useImpressionTracking({
    enabled: timeline.on && interaction.enabled,
    userInteractionSource: interaction.source,
    contextId: interaction.contextId,
  });
  const { withViewabilityPairs } = timeline;
  const viewabilityPairs = useMemo(() => withViewabilityPairs(impressionPairs), [impressionPairs, withViewabilityPairs]);

  // 不管是点切换还是账号同步换的样式，列表都会重挂、从头开始
  const shownLayout = useRef(layout);
  useEffect(() => {
    if (shownLayout.current === layout) return;
    shownLayout.current = layout;
    onLayoutChange();
  }, [layout, onLayoutChange]);
  // 作者上架的游戏和工具（2026-12-20，GAME_PUBLISHING 第 10 节）：一行横滑封面，没有就不画
  const header = <ProfileGamesRow userId={ownerId} />;
  // 发布一律在 AI 页让 AI 发（2026-12-18 用户要求）
  const onAddWork = () => (navigation.navigate as (route: string) => void)('Assistant');

  return (
    <>
      {layout === 'timeline' ? (
        <ProfileFeedList
          {...list}
          minScrollDistance={minScrollDistance}
          elements={elements}
          renderItem={timeline.renderItem}
          listHeader={header}
          viewabilityPairs={viewabilityPairs}
          showsUploads={isMyProfile}
          renderEmpty={(minHeight) => (loaded ? <ProfilePostsEmpty isMyProfile={isMyProfile} minHeight={minHeight} onAddWork={onAddWork} /> : null)}
        />
      ) : (
        <ProfileElementGrid
          // 换列数重挂，不复用旧的格子尺寸
          key={layout}
          kind="works"
          columns={COLUMNS[layout]}
          {...list}
          minScrollDistance={minScrollDistance}
          elements={elements}
          loaded={loaded}
          isMyProfile={isMyProfile}
          onElementPress={openTile}
          listHeader={header}
          selection={selection}
          interaction={interaction}
          onAddWork={onAddWork}
        />
      )}
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </>
  );
}
