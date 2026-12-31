/**
 * 分享合集面板（m3122 ShareClusterScreen + m3139 ShareSheetCarousel + m3140 ShareClusterPreviewCard +
 * m3137 ShareActionButton；设计参考，截到的是卡片生成中的 loading 态）。
 *
 * - 面板几乎全高：上面横向翻页的分享卡片（4 页，下方分页点），底部一排操作按钮
 * - 4 页模板（m3147 CLUSTER_SHARE_TEMPLATES，2026-11-17 按源码重做）：
 *   branded_fullscreen / branded_seeded / branded_centered / unbranded_fullscreen，画法和动画见 ShareClusterCard
 * - 卡片数据（m3122）：预览图最多 30 张（m3146）；背景色 = getHexColorFromBlurHash(cluster.cover.blurHash)，
 *   isLightBackground = isLightHexColor(背景色)（m2451）；归属行用合集名 + 作者 @用户名 + 作者头像。
 *   本版的合集封面没有 blurHash，背景色取第一个带 blurHash 的元素（封面通常就是它）
 * - 字体（m3164 useShareClusterCardResources）：Found on 400/12、合集名和 "by" 500/16、用户名 500/15
 * - 按钮栏抽到 features/share/ShareActionBar（画布分享共用）。下载 = 截当前这页卡片（Skia makeImageSnapshot，当前帧）→ PNG → 存相册。
 *   参考版导出的是 1080×1920 视频，这里存的是预览尺寸的静态图
 * - 预览图地址（2026-11-23 修）：媒体地址带签名 `?exp=&sig=`，原来先 getStrippedImageUrl 再加尺寸，把签名删了，
 *   图片全部 403、卡片只剩背景和文字。现在保留原查询串，只追加 w / format
 * - 参考版把卡片导出成视频 / 图片再分享；本版分享的是合集链接，不生成卡片文件
 */
import { SHEET_FULL_DETENTS } from '../../theme/sheetHeights';
import { type CanvasRef } from '@shopify/react-native-skia';
import { createRef, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { HorizontalPager } from '../../components/HorizontalPager';
import { SheetFrame } from '../../components/SheetMenu';
import type { FeedElement } from '@quirk/data';
import { useToastStore } from '../../state/toastStore';
import { getHexColorFromBlurHash, isLightHexColor } from '@quirk/core/blurhashColor';
import { STANDARD_THUMBNAIL_WIDTH, getScaledImageUrl, hasImageSizeParams } from '@quirk/core/imageUrl';
import { saveToCameraRoll } from '../../utils/saveToCameraRoll';
import { ShareActionBar } from '../share/ShareActionBar';
import { saveSkImageToFile, shareSkImage } from '../share/saveSkImage';
import { EMPTY_SOURCES, useShareCardResources, useSkiaImages } from '../share/shareCardResources';
import { ShareClusterCard } from '../share/ShareClusterCard';
import { CLUSTER_SHARE_TEMPLATES, SHARE_PREVIEW_IMAGE_LIMIT } from '../share/shareClusterLayout';

export function ShareClusterSheet({
  visible,
  link,
  elements,
  clusterName,
  ownerUsername,
  ownerAvatar,
  onClose,
}: {
  visible: boolean;
  link: string;
  elements: FeedElement[];
  clusterName: string;
  ownerUsername: string;
  ownerAvatar: ImageSourcePropType | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const pagerX = useSharedValue(0);

  // m3146：预览图最多 30 张（文字元素没有图）
  const sources = useMemo(
    () =>
      elements
        .filter((e) => !e.text)
        .slice(0, SHARE_PREVIEW_IMAGE_LIMIT)
        .map((e) => toPreviewSource(e.image)),
    [elements],
  );
  // 面板打开后才解码
  const images = useSkiaImages(visible ? sources : EMPTY_SOURCES);
  const avatarSources = useMemo(() => (visible && ownerAvatar ? [ownerAvatar] : EMPTY_SOURCES), [visible, ownerAvatar]);
  const avatarImage = useSkiaImages(avatarSources)[0] ?? null;
  const backgroundColor = getHexColorFromBlurHash(elements.find((e) => e.blurHash)?.blurHash);
  const isLightBackground = isLightHexColor(backgroundColor);

  // m3164
  const resources = useShareCardResources();

  // 卡片外框按设计参考：左右各留约 21dp，高度占满面板顶边和分页点之间（截图里约 685dp，宽高比约 0.54，不是严格 9:16）
  const cardWidth = width - 42;
  // 设计参考（914dp 高屏）卡片约 685dp = 屏高 − 状态栏 − 底部安全区 − 152（抓手、分页点、按钮区；按截图逐像素对过）；2026-12-02 去掉抓手和它占的 24dp 后改 128
  const cardHeight = height - insets.top - insets.bottom - 128;
  const cardSize = useMemo(() => ({ width: cardWidth, height: cardHeight }), [cardWidth, cardHeight]);
  // 每页一个 Canvas ref，下载时截当前页
  const canvasRefs = useMemo(() => CLUSTER_SHARE_TEMPLATES.map(() => createRef<CanvasRef>()), []);

  const downloadCard = async () => {
    const snapshot = canvasRefs[page]?.current?.makeImageSnapshot();
    if (snapshot == null) {
      useToastStore.getState().showError({ text: t('toast.noMediaToSave') });
      return;
    }
    try {
      const saved = await saveSkImageToFile(snapshot);
      await saveToCameraRoll({ uri: saved.uri }, t);
    } catch {
      useToastStore.getState().showError({ text: t('toast.saveToCameraRollFailed') });
    }
  };

  return (
    <SheetFrame visible={visible} onClose={onClose} detents={SHEET_FULL_DETENTS}>
      <View style={{ height: cardHeight + 4 }}>
        <HorizontalPager
          pageCount={CLUSTER_SHARE_TEMPLATES.length}
          pagerX={pagerX}
          lazy={false}
          onIndexChange={setPage}
          renderPage={(index) => (
            <View style={styles.cardPage}>
              {resources ? (
                <ShareClusterCard
                  template={CLUSTER_SHARE_TEMPLATES[index]}
                  size={cardSize}
                  images={images}
                  avatarImage={avatarImage}
                  clusterName={clusterName}
                  ownerUsername={ownerUsername}
                  backgroundColor={backgroundColor}
                  isLightBackground={isLightBackground}
                  isActive={visible && index === page}
                  resources={resources}
                  canvasRef={canvasRefs[index]}
                />
              ) : (
                <View style={[styles.cardPlaceholder, cardSize]} />
              )}
            </View>
          )}
        />
      </View>
      <View style={styles.dots}>
        {CLUSTER_SHARE_TEMPLATES.map((p, i) => (
          <View key={p} style={[styles.dot, i === page && styles.dotActive]} />
        ))}
      </View>
      <ShareActionBar
        link={link}
        onDownload={() => void downloadCard()}
        onShare={() =>
          void shareSkImage(canvasRefs[page]?.current?.makeImageSnapshot() ?? null, link, clusterName).catch(() =>
            useToastStore.getState().showError({ text: t('toast.shareFailed') }),
          )
        }
      />
    </SheetFrame>
  );
}

/**
 * m3146 预览图宽度 720（getElementThumbnailUrl(element, 720)）。本版后端 w ≤ 600 回 600 宽 webp、更大回原图，
 * 这里封顶 600，免得 30 张原图解码占内存。
 * 2026-12-12 后端分 400 / 600 / 900 三档后，720 会拿到 900 档 webp（不再是原图）；仍封顶在标准档 600：
 * 分享卡预览一屏要解码几十张，600 足够清楚，也和改动前一致、能复用常见手机网格已缓存的 600 档。
 */
const SHARE_PREVIEW_IMAGE_WIDTH = Math.min(720, STANDARD_THUMBNAIL_WIDTH);

/**
 * 远程图追加 w / format=webp 取预览尺寸；随包图片、已带尺寸参数的原样。
 * 原查询串（签名 exp / sig）必须保留，不能先去掉再拼（2026-11-23 卡片全空就是这个原因）
 */
function toPreviewSource(source: ImageSourcePropType): ImageSourcePropType {
  const uri = typeof source === 'object' && source != null && 'uri' in source ? source.uri : null;
  if (uri == null || !/^https?:/.test(uri) || hasImageSizeParams(uri)) return source;
  return { uri: getScaledImageUrl(uri, SHARE_PREVIEW_IMAGE_WIDTH) };
}

const styles = StyleSheet.create((theme) => ({
  cardPage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cardPlaceholder: { borderRadius: theme.borderRadius.lg, backgroundColor: theme.colors.surfaceCard },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: theme.spacing.iconGap, paddingVertical: theme.spacing.sm },
  dot: { width: 6, height: 6, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.border },
  dotActive: { backgroundColor: theme.colors.actionPrimary },
}));
