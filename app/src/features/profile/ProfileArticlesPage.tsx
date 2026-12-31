/**
 * 主页「文章」标签页（2026-12-22 用户要求）：采集来的和自己用 AI 发的文章都在这里，「帖子」里不再出现；没有文章的主页不出这个标签。
 * 一行一篇（timeline/ArticleRow），点开是帖子页的文章排版，长按收藏。
 */
import { useEffect } from 'react';

import type { FeedElement } from '@quirk/data';
import type { InteractionContext } from '@quirk/data/models/interactions';
import { requestTimelineCards } from '@quirk/data/queries/timelineCards';
import { useViewerId } from '@quirk/data/state/session';
import { useImpressionTracking } from '../recommendation/impressionTracking';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { ArticleRow } from '../timeline/ArticleRow';
import { ProfileFeedList } from './ProfileFeedList';
import type { ProfileListProps } from './profileList';

type Props = ProfileListProps & {
  elements: FeedElement[];
  openById: (id: string) => void;
  interaction: InteractionContext & { enabled: boolean };
};

export function ProfileArticlesPage({ elements, openById, interaction, ...list }: Props) {
  const viewerId = useViewerId();
  useEffect(() => {
    requestTimelineCards(elements.map((el) => el.id));
  }, [elements, viewerId]);
  const moveLongPress = useElementMoveLongPress({ attribution: interaction });
  const impressionPairs = useImpressionTracking({
    enabled: interaction.enabled,
    userInteractionSource: interaction.source,
    contextId: interaction.contextId,
  });
  return (
    <>
      <ProfileFeedList
        {...list}
        elements={elements}
        viewabilityPairs={impressionPairs}
        renderItem={({ item }) => (
          <ArticleRow
            element={item}
            onPress={(el) => openById(el.id)}
            onLongPress={(el) => moveLongPress.onLongPressElement(el.id, el.mediaCount > 1 ? { includeGroup: true } : undefined)}
          />
        )}
        renderEmpty={() => null}
      />
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </>
  );
}
