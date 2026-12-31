/**
 * 能点的帖子媒体（本版自有，2026-12-22）：帖子页用，画法同时间线卡片（./TimelineMedia）——
 * 单张按原比例、过高的限高，多张横滑轮播，视频在页内自动播、右下角开关声音。点哪张 onOpen 就给哪张，长按 onLongPress。
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type GestureResponderEvent } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import type { FeedElement } from '@quirk/data';
import { CustomPressable } from '../../../components/CustomPressable';
import { TimelineCarousel, TimelineMedia } from './TimelineMedia';

/** 手指挪开超过这么多（dp）就不算点按 / 长按（同时间线卡片） */
const DRAG_SLOP = 10;

type Props = {
  /** 一张，或同一条帖子的几张（组里的顺序）；数据没到齐时先给一张、mediaCount 是总数 */
  elements: FeedElement[];
  /** 多张时一开始停在哪张 */
  initialId?: string;
  /** 容器宽；inset 是媒体左右各留多少（轮播横滑时贯穿容器） */
  width: number;
  inset: number;
  listKey: string;
  onOpen: (element: FeedElement) => void;
  onLongPress: (element: FeedElement) => void;
};

export function PostMedia({ elements, initialId, width, inset, listKey, onOpen, onLongPress }: Props) {
  const { t } = useTranslation();
  const contentWidth = width - inset * 2;
  const scrollX = useSharedValue(0);
  const first = elements[0]!;
  const initialIndex = Math.max(
    0,
    elements.findIndex((el) => el.id === initialId),
  );
  // 点在轮播的哪张上：按下时记；没记到（键盘触发）的按停在第几张算
  const touched = useRef<FeedElement | null>(null);
  const settled = useRef(initialIndex);
  // 组里其他几张到了、或列表回收换了帖子：轮播按新的起始位置重建
  useEffect(() => {
    settled.current = initialIndex;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在重建时对齐
  }, [first.id, elements.length]);
  const touch = useRef({ x: 0, y: 0, dragged: false });
  const target = () => touched.current ?? elements[settled.current] ?? first;
  const onTouchMove = (e: GestureResponderEvent) => {
    const start = touch.current;
    if (Math.hypot(e.nativeEvent.pageX - start.x, e.nativeEvent.pageY - start.y) > DRAG_SLOP) start.dragged = true;
  };
  const run = (action: (element: FeedElement) => void) => () => {
    if (!touch.current.dragged) action(target());
    touched.current = null;
    touch.current.dragged = false;
  };

  return (
    <CustomPressable
      testID="post.media"
      // 不写 role：网页版手势库只认默认的 button，写成 imagebutton 会点不开
      accessibilityLabel={t('element.openMedia')}
      targetScale={1}
      haptics={false}
      onPress={run(onOpen)}
      onLongPress={run(onLongPress)}
      delayLongPress={280}
    >
      <View
        onTouchStart={(e) => {
          touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, dragged: false };
        }}
        onTouchMove={onTouchMove}
      >
        {first.mediaCount > 1 ? (
          <TimelineCarousel
            key={`${first.id}:${elements.length}`}
            element={first}
            groupMembers={elements}
            initialIndex={initialIndex}
            onIndexChange={(index) => {
              settled.current = index;
              touched.current = null;
            }}
            onTouchMember={(element) => {
              touched.current = element;
            }}
            scrollX={scrollX}
            width={contentWidth}
            fullWidth={width}
            insetLeft={inset}
            insetRight={inset}
            listKey={listKey}
            pagerActive
          />
        ) : (
          <View style={{ paddingHorizontal: inset }}>
            <TimelineMedia element={first} width={contentWidth} listKey={listKey} pagerActive />
          </View>
        )}
      </View>
    </CustomPressable>
  );
}
