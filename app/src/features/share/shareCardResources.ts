/**
 * 分享卡片的资源加载（从 ShareClusterSheet 抽出来，合集分享和画布分享共用）：
 * - useShareCardResources：m3164 useShareClusterCardResources，Found on 400/16（参考版 12，本版 11-26 放大）、名称和 "by" 500/16、用户名 500/15，加 QUIRK 字标
 * - useSkiaImages：一次性把一组图片解码成 SkImage（m3122 useShareClusterImages 在页面层统一加载）；失败的跳过
 */
import { Skia, useFont, useImage, type SkImage } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { Image as RNImage, type ImageSourcePropType } from 'react-native';

import type { ShareCardResources } from './ShareClusterCard';
import { SHARE_CARD_FONTS } from './shareClusterLayout';

/* eslint-disable @typescript-eslint/no-require-imports */
const WORDMARK = require('../../../assets/images/share/wordmark-quirk.png');
const FONT_REGULAR = require('../../../assets/fonts/Inter-Regular.ttf');
const FONT_MEDIUM = require('../../../assets/fonts/Inter-Medium.ttf');
/* eslint-enable @typescript-eslint/no-require-imports */

export const EMPTY_SOURCES: ImageSourcePropType[] = [];

/** 字体都加载完才返回资源，否则 null（字标可以晚到） */
export function useShareCardResources(): ShareCardResources | null {
  const foundOnFont = useFont(FONT_REGULAR, SHARE_CARD_FONTS.foundOn.size);
  const labelFont = useFont(FONT_MEDIUM, SHARE_CARD_FONTS.label.size);
  const usernameFont = useFont(FONT_MEDIUM, SHARE_CARD_FONTS.username.size);
  const wordmark = useImage(WORDMARK);
  return foundOnFont && labelFont && usernameFont ? { foundOnFont, labelFont, usernameFont, wordmark } : null;
}

/** RN 图片源 → 能给 Skia.Data.fromURI 的地址（本地 require 走 resolveAssetSource） */
function toUri(source: ImageSourcePropType): string | null {
  if (typeof source === 'number') return RNImage.resolveAssetSource(source)?.uri ?? null;
  if (source != null && 'length' in source) return source[0]?.uri ?? null;
  return source?.uri ?? null;
}

export function useSkiaImages(sources: ImageSourcePropType[]): SkImage[] {
  const [images, setImages] = useState<SkImage[]>([]);
  useEffect(() => {
    let alive = true;
    Promise.all(
      sources.map(async (source) => {
        const uri = toUri(source);
        if (uri == null) return null;
        try {
          const data = await Skia.Data.fromURI(uri);
          return Skia.Image.MakeImageFromEncoded(data);
        } catch {
          return null;
        }
      }),
    ).then((decoded) => {
      if (alive) setImages(decoded.filter((image): image is SkImage => image != null));
    });
    return () => {
      alive = false;
    };
  }, [sources]);
  return images;
}
