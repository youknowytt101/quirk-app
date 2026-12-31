/**
 * 瀑布流里的一个元素（m2325 BaseFlashList 的 tileContainer / tileInner + m2375 ElementMediaWithViewerState）。
 * tileInner：colors.surfaceCard 底、radius borderRadius.element(3)；参考版有 hairline surfaceBorder 描边，本版 2026-12-15 用户要求去掉；
 * 右上角标记（iconContainer top/right 12）：视频 PlayIcon，多图 StackIcon。
 * 本版 2026-12-13（用户要求）：模糊显示的元素正中放和看图页同一个「查看露骨内容」胶囊，点了就地揭开（shared/tiles/revealContent.ts），
 * 点胶囊以外的地方照旧进看图页。
 */
import * as Haptics from 'expo-haptics';
import { memo, useLayoutEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { useTranslation } from 'react-i18next';

import { AppImage } from '../../../components/AppImage';
import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { PlayIcon, StackIcon } from '../../../components/icons/AppIcons';
import type { FeedElement } from '@quirk/data';
import { useHapticsEnabled } from '../../../state/preferences';
import { getBlurhashColorStyle } from '@quirk/core/blurhashColor';
import { gridThumbnailSource } from '@quirk/core/imageUrl';
import { DELAY_LONG_PRESS_MS, LinkElement, LinkFallbackCard } from './LinkElement';
import { getLinkFallbackDomain, getLinkFooterHeight, getLinkFooterUrl, getLinkLabel, isXLiveUrl } from '../../../components/linkElementRules';
import { withoutTrailingUrl } from '../timeline/cardLayout';
import { TextElementView } from './TextElementView';
import { CONTENT_BLUR_RADIUS, useContentTreatment } from './useContentTreatment';
import { revealBlurredContent } from './revealContent';
import { tileThumbCacheKey } from './tileImage';
import { feedLoadNow, recordTileError, recordTileLoad } from './feedLoadMetrics';
import { markTileMounted, markTileSettled } from './tileLoadEvents';

type Props = {
  element: FeedElement;
  /** 列宽（不含格子间距） */
  width: number;
  onPress: (element: FeedElement) => void;
  /**
   * 长按（m2325 onItemLongPress → createItemLongPressHandler）。不传就没有长按。
   * 6j-2 起参考版接 m2643 的网格都传了（For You / Following / Explore / 搜索 / 主页 / 合集 / 相似 / All Elements / 元素页相似）。
   */
  onLongPress?: (element: FeedElement) => void;
  /** 本版 2026-12-12：For You 的格子（加载指标只拿 For You 的第一张出图算首图时间，见 feedLoadMetrics） */
  forYou?: boolean;
};

// memo：列表状态变了（翻页骨架、加载中）时，元素和回调没变的格子不重渲染
export const MasonryTile = memo(function MasonryTile({ element, width, onPress, onLongPress, forYou = false }: Props) {
  // m2460 getItemHeight：媒体高 + getItemFooterHeight（链接条的高）
  const linkUrl = getLinkFooterUrl(element);
  const footerHeight = getLinkFooterHeight(element);
  const height = width / element.aspectRatio + footerHeight;
  const fallbackDomain = getLinkFallbackDomain(element);
  // 内容过滤为 Blur 的元素在网格里模糊显示（m2375 showBlurredChrome）
  const treatment = useContentTreatment(element.id, element);
  const { t } = useTranslation();
  const hapticsEnabled = useHapticsEnabled();
  // 加载指标（feedLoadMetrics）：格子开始显示这个元素的时刻。列表复用格子时换元素重新计时；
  // 用 layout effect，赶在原生出图事件之前记上
  const loadStartRef = useRef<{ id: string; at: number } | null>(null);
  useLayoutEffect(() => {
    loadStartRef.current = { id: element.id, at: feedLoadNow() };
  }, [element.id]);
  // 挂载登记（tileLoadEvents）：随滚动预取跳过正挂着的格子，免得同一张图预取和格子各下一遍
  useLayoutEffect(() => markTileMounted(element.id), [element.id]);

  // m2465 PlainPressableContainer（m2325 传 scaleOnLongPress false）：长按先 triggerImpactFeedback(Light)，再调回调。
  // 与纵向滚动的竞争沿用 RN Pressable 本身的行为（开始滚动即取消长按），参考版同样是 RN Pressable。
  const longPress = onLongPress
    ? () => {
        if (hapticsEnabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onLongPress(element);
      }
    : undefined;
  const withLink = (content: ReactNode) =>
    linkUrl == null ? (
      content
    ) : (
      // m2325：hasLinkFooter 时用 m2453 LinkElement（媒体 + 底部链接条）
      <LinkElement label={isXLiveUrl(linkUrl) ? t('element.xLive') : getLinkLabel(element)} url={linkUrl} height={footerHeight} onLongPress={longPress}>
        {content}
      </LinkElement>
    );
  const media = (
    <AppImage
      // 本版：网格只要缩略图（KQ-44，见 utils/imageUrl gridThumbnailSource），原图留给看图页
      source={gridThumbnailSource(element.image)}
      // 本版：按元素 id 缓存，签名 URL 变了也命中磁盘缓存（批 4）；与看图页的原图缓存分开。
      // 11-19 起格子取缩略图，键从 `:tile`（存的是原图）改成 `:thumb`，旧缓存不再命中
      cacheKey={tileThumbCacheKey(element.id)}
      style={styles.media}
      contentFit="cover"
      // 解码后的图留在内存（上限按机器内存分档，系统紧张时 Glide 自己清）：往回滑、切页回来直接出图。
      // expo-image 缺省只存磁盘，格子每复用一次就重读重解一次
      cachePolicy="memory-disk"
      // m2325 网格 imageTransition 0（运行时确认：出图无淡入）
      transition={0}
      blurRadius={treatment === 'Blur' ? CONTENT_BLUR_RADIUS : 0}
      // 本版 2026-12-12：格子图高优先级，排在随滚动的预取（普通优先级，useScrollAheadImagePrefetch）前面；网页版是 fetchpriority=high。
      // For You 首屏另有闸门（home/useFirstScreenGate）：首屏的图有结果之前不渲染屏外格子、不预取
      priority="high"
      // 出图事件（首屏闸门用，每次都报）；加载指标一个元素只记第一次出图 / 失败（记完把起点清掉）
      onLoad={(event) => {
        markTileSettled(element.id);
        const start = loadStartRef.current;
        if (start?.id !== element.id) return;
        loadStartRef.current = null;
        recordTileLoad(element.id, event.cacheType, start.at, forYou);
      }}
      onError={() => {
        markTileSettled(element.id);
        if (loadStartRef.current?.id !== element.id) return;
        loadStartRef.current = null;
        recordTileError();
      }}
    />
  );
  return (
    <CustomPressable
      testID="masonry.tile"
      haptics={false}
      onPress={() => onPress(element)}
      onLongPress={longPress}
      delayLongPress={onLongPress ? DELAY_LONG_PRESS_MS : undefined}
      style={styles.pressable}
    >
      {/* m2375：网格里没有 blurhash 图占位，媒体容器垫 blurHash 主色（m2450 getElementBlurhashPlaceholderColorStyle），没有 blurHash 时是 elevated 底 */}
      <View style={[styles.tileInner, { height }, getBlurhashColorStyle(element.blurHash)]}>
        {fallbackDomain != null && element.text
          ? // m2375 → m2377 LinkFallbackCard：没有媒体的链接元素画域名大字
            withLink(<LinkFallbackCard domain={fallbackDomain} url={element.text.body} />)
          : element.text
            ? // 投票卡 2026-12-05 去掉了，文字元素只画纯文字；链接条已经写了网址的，正文末尾那个不再显示
              withLink(
                <TextElementView
                  text={linkUrl != null ? { ...element.text, body: withoutTrailingUrl(element.text.body, linkUrl) || element.text.body } : element.text}
                />,
              )
            : withLink(media)}
        {/* m2325 在「有价格、没商品名」的商品元素上挂 m2456 价格角标（法币）。本版 2026-11-18 用户要求去掉
            （帖子标价暂缓，见 KI-67；11-21 起整套付费都去掉了，11-24 Pro 收藏门槛也去掉，收费系统待重做） */}
        {element.isVideo ? (
          <View style={styles.iconContainer}>
            <PlayIcon />
          </View>
        ) : element.mediaCount > 1 ? (
          <View style={styles.iconContainer}>
            <StackIcon />
          </View>
        ) : null}
        {treatment === 'Blur' ? (
          <View style={styles.blurOverlay} pointerEvents="box-none">
            <Button
              text={t('element.viewExplicitContent')}
              variant="secondary"
              size="small"
              fitContent
              onPress={() => void revealBlurredContent(element.id, element.nsfw)}
            />
          </View>
        ) : null}
      </View>
    </CustomPressable>
  );
});

const styles = StyleSheet.create((theme) => ({
  pressable: { flex: 1 },
  tileInner: {
    backgroundColor: theme.colors.surfaceCard,
    borderRadius: theme.borderRadius.element,
    overflow: 'hidden',
    position: 'relative',
  },
  media: { width: '100%', height: '100%' },
  iconContainer: { position: 'absolute', top: 12, right: 12 },
  // 和看图页 blurOverlay 一样：铺满、胶囊居中；只有胶囊接点按，其余透给格子（进看图页）
  blurOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
}));
