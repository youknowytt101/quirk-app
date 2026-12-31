/**
 * 画布分享面板（本版专有，用户要求 2026-11-23：画布右上角分享钮 → 和分享合集一样的面板，内容是当前画布截图；
 * 截图中间也要有合集卡片那套样式组件）。
 *
 * 参考版 m2717 的分享钮只在 element / cluster 来源、有 shareUrl 时显示，点了直接 useShare.shareLink(参考版站点/canvas?e= / ?c=)，没有面板。
 * 本版：
 * - 面板外框、卡片尺寸、底部按钮栏和 ShareClusterSheet 一样（SheetFrame + ShareActionBar）
 * - 卡片 = 合集分享第一种模板 branded_fullscreen（ShareClusterCard）：打开面板那一刻的画布截图整卡 cover，
 *   中间归属行「名称 by @用户名」+ 底部 Found on QUIRK。名称 / 用户由画布页传（见 InfiniteCanvasScreen）
 * - 下载 = 截这张卡片（含归属行和字标）存相册；分享 = 这张卡片图片走系统分享（expo-sharing）；复制链接 / 微信 / 短信发画布链接
 */
import { SHEET_FULL_DETENTS } from '../../theme/sheetHeights';
import { createRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';
import type { CanvasRef, SkImage } from '@shopify/react-native-skia';

import { SheetFrame } from '../../components/SheetMenu';
import { useToastStore } from '../../state/toastStore';
import { getHexColorFromBlurHash, isLightHexColor } from '@quirk/core/blurhashColor';
import { saveToCameraRoll } from '../../utils/saveToCameraRoll';
import { ShareClusterCard } from '../share/ShareClusterCard';
import { ShareActionBar } from '../share/ShareActionBar';
import { saveSkImageToFile, shareSkImage } from '../share/saveSkImage';
import { EMPTY_SOURCES, useShareCardResources, useSkiaImages } from '../share/shareCardResources';

export function ShareCanvasSheet({
  visible,
  link,
  snapshot,
  title,
  ownerUsername,
  ownerAvatar,
  blurHash,
  onClose,
}: {
  visible: boolean;
  link: string;
  /** 画布截图（Skia makeImageFromView） */
  snapshot: SkImage | null;
  title: string;
  ownerUsername: string;
  ownerAvatar: ImageSourcePropType | null;
  /** 归属行药丸按背景深浅换底色（同合集：取第一个带 blurHash 的元素） */
  blurHash: string | null | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const resources = useShareCardResources();
  const avatarSources = useMemo(() => (visible && ownerAvatar ? [ownerAvatar] : EMPTY_SOURCES), [visible, ownerAvatar]);
  const avatarImage = useSkiaImages(avatarSources)[0] ?? null;
  const images = useMemo(() => (snapshot != null ? [snapshot] : []), [snapshot]);
  const backgroundColor = getHexColorFromBlurHash(blurHash);
  const isLightBackground = isLightHexColor(backgroundColor);
  const canvasRef = useMemo(() => createRef<CanvasRef>(), []);

  // 卡片框同 ShareClusterSheet：左右各留 21dp，高 = 屏高 − 状态栏 − 底部安全区 − 128
  const cardSize = useMemo(() => ({ width: width - 42, height: height - insets.top - insets.bottom - 128 }), [width, height, insets.top, insets.bottom]);

  const download = async () => {
    const card = canvasRef.current?.makeImageSnapshot();
    if (card == null) {
      useToastStore.getState().showError({ text: t('toast.noMediaToSave') });
      return;
    }
    try {
      const saved = await saveSkImageToFile(card);
      await saveToCameraRoll({ uri: saved.uri }, t);
    } catch {
      useToastStore.getState().showError({ text: t('toast.saveToCameraRollFailed') });
    }
  };

  return (
    <SheetFrame visible={visible} onClose={onClose} detents={SHEET_FULL_DETENTS}>
      <View style={[styles.cardBox, { height: cardSize.height + 4 }]}>
        {resources != null && snapshot != null ? (
          <ShareClusterCard
            template="branded_fullscreen"
            size={cardSize}
            images={images}
            avatarImage={avatarImage}
            clusterName={title}
            ownerUsername={ownerUsername}
            backgroundColor={backgroundColor}
            isLightBackground={isLightBackground}
            isActive={visible}
            resources={resources}
            canvasRef={canvasRef}
          />
        ) : (
          <View style={[styles.cardPlaceholder, cardSize]} />
        )}
      </View>
      <View style={styles.dotsSpacer} />
      <ShareActionBar
        link={link}
        onDownload={() => void download()}
        onShare={() =>
          void shareSkImage(canvasRef.current?.makeImageSnapshot() ?? null, link, title).catch(() =>
            useToastStore.getState().showError({ text: t('toast.shareFailed') }),
          )
        }
      />
    </SheetFrame>
  );
}

const styles = StyleSheet.create((theme) => ({
  cardBox: { alignItems: 'center', justifyContent: 'center' },
  cardPlaceholder: { borderRadius: theme.borderRadius.lg, backgroundColor: theme.colors.surfaceCard },
  // 合集面板这里是分页点那一行（6 + 上下 sm），画布只有一页，留同样高度让按钮位置一致
  dotsSpacer: { height: 6 + theme.spacing.sm * 2 },
}));
