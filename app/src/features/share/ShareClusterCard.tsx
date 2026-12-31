/**
 * 分享合集卡片（m3140 ShareClusterPreviewCard / ShareClusterCardDrawing），用 Skia 画，结构逐项对应参考版：
 * - 帧：useClock 的毫秒数 → floor(clock / (1000 / FLIPBOOK_FPS))（原 Tsx1）；不是当前页或只有一张图时恒为 0
 * - branded_fullscreen：整卡 cover 翻页（FlipbookPreviewImage，radius 0）+ BrandedOverlays
 * - unbranded_fullscreen：只有整卡 cover 翻页
 * - branded_centered：纯色底 + 顶部 Found on + 居中方图 contain 翻页 + 下方归属行（getCenteredTemplateRects）
 * - branded_seeded：纯色底 + 叠卡层（SeededPreviewCardLayer，每帧多一张、最多叠 5 张）+ BrandedOverlays
 * - 翻页层（FlipbookImageLayer）：所有图都画，只有 getClusterShareLoopFrame(frame) === index 的那张 opacity 1（原 Tsx2）
 * - BrandedOverlays：归属行垂直居中（y = (H − PILL.height) / 2、最大宽 W − 32），Found on 药丸底边距底 20（本版 2026-11-26，参考版文字基线在 H − 32）
 * - 归属行（OwnerStack）：合集名药丸 + "by" + 用户药丸（头像 24 + @用户名），按最大宽度整体缩放（原 shareClusterVideoTs18 同算法）；
 *   药丸 = BackdropBlur(14) + 圆角 10 底色（浅背景 rgba(0,0,0,0.1)，深背景 rgba(255,255,255,0.1)），文字白色
 * - Found on：参考版「Found on」12 号白 60% + 字标高 12（间距 5）、无底；本版 2026-11-26 放大到 16 号 + 字标高 16（间距 6），套和归属行一样的毛玻璃药丸，整体水平居中
 * 本版差异：参考版字标是矢量 path（logoTextPaths），这里用 QUIRK 字标 PNG 染白色。
 * 【本版 2026-11-23】药丸文字（合集名 / 画布名 / 用户名）随包字体缺字（中日韩等）时改用 Skia Paragraph 排版：
 * Paragraph 走系统字体集合、自带字体回退，不会画成方块；字体全覆盖的照旧用 SkiaText（和参考版一致）。
 * 【本版 2026-11-23】clusterName 为空时归属行只画用户药丸（不画名称药丸和 "by"），给首页画布分享用。
 */
import {
  BackdropBlur,
  BlendColor,
  Canvas,
  Circle,
  Group,
  Image as SkiaImage,
  Paragraph,
  RoundedRect,
  Shadow,
  Skia,
  Text as SkiaText,
  rect,
  rrect,
  useClock,
  type CanvasRef,
  type SkFont,
  type SkParagraph,
  type SkImage,
} from '@shopify/react-native-skia';
import { useMemo, type RefObject } from 'react';
import { Platform, View } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import {
  SHARE_CARD_FONTS,
  FLIPBOOK_FPS,
  FOUND_ON_BOTTOM_OFFSET,
  FOUND_ON_LOGO_GAP,
  FOUND_ON_PILL_PADDING,
  FOUND_ON_TEXT_COLOR,
  IMAGE_RADIUS,
  LOGO_IMAGE_HEIGHT,
  LOGO_TEXT_ASPECT_RATIO,
  LOGO_TEXT_HEIGHT,
  OVERLAY_TEXT_COLOR,
  PILL,
  PILL_COLOR_ON_DARK,
  PILL_COLOR_ON_LIGHT,
  PILL_FALLBACK_AVATAR_COLOR,
  SEEDED_SHADOW,
  TEXT_SHADOW_COLOR,
  TEXT_SHADOW_OFFSET_Y,
  TEXT_SHADOW_RADIUS,
  WORDMARK_SHADOW_COLOR,
  WORDMARK_SHADOW_RADIUS,
  generateClusterShareLayouts,
  getCenteredTemplateRects,
  getClusterShareLoopFrame,
  getSeededCardRect,
  getSeededSlotCount,
  isSeededSlotVisible,
  type ClusterShareTemplate,
  type Rect,
  type SeededLayout,
} from './shareClusterLayout';

export type ShareCardResources = {
  foundOnFont: SkFont;
  labelFont: SkFont;
  usernameFont: SkFont;
  wordmark: SkImage | null;
};

type Size = { width: number; height: number };

type Props = {
  template: ClusterShareTemplate;
  size: Size;
  images: SkImage[];
  avatarImage: SkImage | null;
  clusterName: string;
  ownerUsername: string;
  backgroundColor: string;
  isLightBackground: boolean;
  /** 当前选中的页（原 isActive：只有它播放） */
  isActive: boolean;
  resources: ShareCardResources;
  /** 本版：面板「下载」按钮用它截当前卡片（makeImageSnapshot） */
  canvasRef?: RefObject<CanvasRef | null>;
};

export function ShareClusterCard({ canvasRef, ...props }: Props) {
  const { size, isActive, images } = props;
  const clock = useClock();
  const imageCount = images.length;
  // 原 ShareClusterPreviewCardTsx1
  const frame = useDerivedValue(() => {
    if (!isActive || imageCount <= 1) return 0;
    return Math.floor(clock.get() / (1000 / FLIPBOOK_FPS));
  });
  return (
    <View style={[styles.card, size]}>
      <Canvas ref={canvasRef} style={StyleSheet.absoluteFill}>
        <CardDrawing {...props} frame={frame} />
      </Canvas>
      <View pointerEvents="none" style={styles.cardBorder} />
    </View>
  );
}

/** 原 ShareClusterCardDrawing：按模板分三种画法 */
function CardDrawing({
  template,
  size,
  images,
  avatarImage,
  clusterName,
  ownerUsername,
  backgroundColor,
  isLightBackground,
  resources,
  frame,
}: Props & { frame: SharedValue<number> }) {
  const owner = { clusterName, ownerUsername, avatarImage, isLightBackground, resources };
  if (template === 'branded_seeded') {
    return (
      <>
        <RoundedRect x={0} y={0} width={size.width} height={size.height} r={0} color={backgroundColor} />
        <SeededLayers images={images} frame={frame} size={size} />
        <BrandedOverlays size={size} {...owner} />
      </>
    );
  }
  if (template === 'branded_centered') {
    const rects = getCenteredTemplateRects(size.width, size.height);
    return (
      <>
        <RoundedRect x={0} y={0} width={size.width} height={size.height} r={0} color={backgroundColor} />
        <FoundOn centerX={size.width / 2} y={rects.foundOnY} resources={resources} isLightBackground={isLightBackground} />
        <FlipbookImage images={images} frame={frame} rect={rects.image} fit="contain" radius={IMAGE_RADIUS} />
        <OwnerStack centerX={size.width / 2} y={rects.ownerY} maxWidth={size.width - 32} {...owner} />
      </>
    );
  }
  return (
    <>
      <FlipbookImage images={images} frame={frame} rect={{ x: 0, y: 0, ...size }} fit="cover" radius={0} />
      {template === 'branded_fullscreen' ? <BrandedOverlays size={size} {...owner} /> : null}
    </>
  );
}

/** 原 FlipbookPreviewImage：没图时画 elevated 占位块 */
function FlipbookImage({
  images,
  frame,
  rect: r,
  fit,
  radius,
}: {
  images: SkImage[];
  frame: SharedValue<number>;
  rect: Rect;
  fit: 'cover' | 'contain';
  radius: number;
}) {
  const { theme } = useUnistyles();
  const clip = rrect(rect(r.x, r.y, r.width, r.height), radius, radius);
  if (images.length === 0) {
    return <RoundedRect x={r.x} y={r.y} width={r.width} height={r.height} r={IMAGE_RADIUS} color={theme.colors.surfaceCard} />;
  }
  return (
    <>
      {images.map((image, index) => (
        <FlipbookLayer key={index} image={image} index={index} imageCount={images.length} frame={frame} rect={r} fit={fit} clip={clip} />
      ))}
    </>
  );
}

/** 原 FlipbookImageLayer：opacity = 当前帧是不是自己（原 Tsx2） */
function FlipbookLayer({
  image,
  index,
  imageCount,
  frame,
  rect: r,
  fit,
  clip,
}: {
  image: SkImage;
  index: number;
  imageCount: number;
  frame: SharedValue<number>;
  rect: Rect;
  fit: 'cover' | 'contain';
  clip: ReturnType<typeof rrect>;
}) {
  const opacity = useDerivedValue(() => (getClusterShareLoopFrame(frame.get(), imageCount) === index ? 1 : 0));
  return (
    <Group opacity={opacity} clip={clip}>
      <SkiaImage image={image} x={r.x} y={r.y} width={r.width} height={r.height} fit={fit} />
    </Group>
  );
}

/** m3140 叠卡：槽位数 max(图片数, 30)，第 n 个槽位用第 n % 图片数 张图 */
function SeededLayers({ images, frame, size }: { images: SkImage[]; frame: SharedValue<number>; size: Size }) {
  const slotCount = getSeededSlotCount(images.length);
  const layouts = useMemo(() => generateClusterShareLayouts(slotCount), [slotCount]);
  if (images.length === 0) return null;
  return (
    <>
      {layouts.map((layout, slot) => (
        <SeededLayer
          key={`${slot}-${layout.offsetX}`}
          image={images[slot % images.length]}
          layout={layout}
          slot={slot}
          slotCount={slotCount}
          frame={frame}
          size={size}
        />
      ))}
    </>
  );
}

/** 原 SeededPreviewCardLayer：可见度按 isSeededSlotVisible（原 Tsx3），卡片带下投影 */
function SeededLayer({
  image,
  layout,
  slot,
  slotCount,
  frame,
  size,
}: {
  image: SkImage;
  layout: SeededLayout;
  slot: number;
  slotCount: number;
  frame: SharedValue<number>;
  size: Size;
}) {
  const opacity = useDerivedValue(() => (isSeededSlotVisible(frame.get(), slotCount, slot) ? 1 : 0));
  const { rect: r, shadowDy, shadowBlur } = getSeededCardRect(layout, image.width(), image.height(), size);
  return (
    <Group opacity={opacity}>
      <RoundedRect x={r.x} y={r.y} width={r.width} height={r.height} r={0} color="rgba(0,0,0,0.01)">
        <Shadow dx={0} dy={shadowDy} blur={shadowBlur} color={SEEDED_SHADOW.color} />
      </RoundedRect>
      <SkiaImage image={image} x={r.x} y={r.y} width={r.width} height={r.height} fit="cover" />
    </Group>
  );
}

type OwnerProps = {
  clusterName: string;
  ownerUsername: string;
  avatarImage: SkImage | null;
  isLightBackground: boolean;
  resources: ShareCardResources;
};

/** 原 BrandedOverlays */
function BrandedOverlays({ size, ...owner }: OwnerProps & { size: Size }) {
  return (
    <>
      <OwnerStack centerX={size.width / 2} y={(size.height - PILL.height) / 2} maxWidth={size.width - 32} {...owner} />
      <FoundOn
        centerX={size.width / 2}
        y={size.height - FOUND_ON_BOTTOM_OFFSET - PILL.height}
        resources={owner.resources}
        isLightBackground={owner.isLightBackground}
      />
    </>
  );
}

/** 原 getBaseline：文字在 [y, y + height] 里垂直居中的基线 */
function getBaseline(font: SkFont, y: number, height: number) {
  const metrics = font.getMetrics();
  return y + height / 2 - (metrics.ascent + metrics.descent) / 2;
}

/**
 * 文字宽度。Skia 的 web 版没实现 measureText（直接抛 Not implemented on React Native Web，2026-12-12 网页版分享卡片因此整张画不出来），
 * web 上用 getTextWidth（字形前进宽度之和，比 measureText 的包围盒宽一两个像素）；原生照旧
 */
const textWidth = (font: SkFont, text: string) => (Platform.OS === 'web' ? font.getTextWidth(text) : font.measureText(text).width);

/** 字体里有没有这段文字的全部字形（缺字的字形 id 是 0） */
function fontCovers(font: SkFont, text: string) {
  return font.getGlyphIDs(text).every((id) => id !== 0);
}

/**
 * 药丸里的一段文字：随包字体能画就用它（kind font），缺字就用 Paragraph（系统字体回退）。
 * width 是文字本身的宽度（不含药丸内边距）
 */
type PillLabel = { kind: 'font'; text: string; font: SkFont; width: number } | { kind: 'paragraph'; paragraph: SkParagraph; width: number };

function makePillLabel(font: SkFont, text: string, spec: { weight: string; size: number }): PillLabel {
  if (fontCovers(font, text)) return { kind: 'font', text, font, width: textWidth(font, text) };
  const paragraph = Skia.ParagraphBuilder.Make({ maxLines: 1, ellipsis: '...' })
    .pushStyle({ color: Skia.Color(OVERLAY_TEXT_COLOR), fontSize: spec.size, fontStyle: { weight: Number(spec.weight) } })
    .addText(text)
    .build();
  paragraph.layout(100000);
  return { kind: 'paragraph', paragraph, width: Math.ceil(paragraph.getLongestLine()) };
}

/** 药丸文字：左边 x，在 [0, PILL.height] 里垂直居中 */
function PillText({ label, x, maxWidth }: { label: PillLabel; x: number; maxWidth: number }) {
  if (label.kind === 'font') {
    const text = truncateText(label.font, label.text, maxWidth);
    return <SkiaText x={x} y={getBaseline(label.font, 0, PILL.height)} text={text} font={label.font} color={OVERLAY_TEXT_COLOR} />;
  }
  return <Paragraph paragraph={label.paragraph} x={x} y={(PILL.height - label.paragraph.getHeight()) / 2} width={Math.max(1, maxWidth)} />;
}

/** 原 truncateText：放不下时二分截断加 "..." */
function truncateText(font: SkFont, text: string, maxWidth: number) {
  if (maxWidth <= 0) return '';
  if (textWidth(font, text) <= maxWidth) return text;
  const ellipsis = '...';
  let low = 1;
  let high = text.length;
  let truncated = ellipsis;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const candidate = `${text.slice(0, middle)}${ellipsis}`;
    if (textWidth(font, candidate) <= maxWidth) {
      truncated = candidate;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return truncated;
}

/** 原 OwnerStack：[合集名药丸] by [@用户药丸]，整行按 maxWidth 缩放后水平居中 */
function OwnerStack({
  centerX,
  y,
  maxWidth,
  clusterName,
  ownerUsername,
  avatarImage,
  isLightBackground,
  resources,
}: OwnerProps & { centerX: number; y: number; maxWidth: number }) {
  const { labelFont, usernameFont } = resources;
  const nameLabel = useMemo(() => makePillLabel(labelFont, clusterName, SHARE_CARD_FONTS.label), [labelFont, clusterName]);
  const userLabel = useMemo(() => makePillLabel(usernameFont, `@${ownerUsername}`, SHARE_CARD_FONTS.username), [usernameFont, ownerUsername]);
  const hasName = clusterName.trim() !== '';
  const clusterPillWidth = hasName ? PILL.horizontalPadding * 2 + nameLabel.width : 0;
  const userPillWidth = PILL.horizontalPadding * 2 + PILL.avatarSize + PILL.gap + userLabel.width;
  const byWidth = hasName ? textWidth(labelFont, 'by') : 0;
  const rowWidth = hasName ? clusterPillWidth + PILL.rowGap + byWidth + PILL.rowGap + userPillWidth : userPillWidth;
  const rowScale = Math.min(1, maxWidth / rowWidth);
  const rowX = centerX - (rowWidth * rowScale) / 2;
  const rowY = y + (PILL.height - PILL.height * rowScale) / 2;
  const byX = clusterPillWidth + PILL.rowGap;
  const userX = hasName ? byX + byWidth + PILL.rowGap : 0;
  const pillColor = isLightBackground ? PILL_COLOR_ON_LIGHT : PILL_COLOR_ON_DARK;
  return (
    <Group transform={[{ translateX: rowX }, { translateY: rowY }, { scale: rowScale }]}>
      {hasName ? (
        <>
          <TextPill x={0} width={clusterPillWidth} label={nameLabel} color={pillColor} />
          <SkiaText x={byX} y={getBaseline(labelFont, 0, PILL.height)} text="by" font={labelFont} color={OVERLAY_TEXT_COLOR}>
            <Shadow dx={0} dy={TEXT_SHADOW_OFFSET_Y} blur={TEXT_SHADOW_RADIUS} color={TEXT_SHADOW_COLOR} />
          </SkiaText>
        </>
      ) : null}
      <UserPill x={userX} width={userPillWidth} label={userLabel} avatarImage={avatarImage} color={pillColor} />
    </Group>
  );
}

/** 原 BlurredTextPill */
function TextPill({ x, width, label, color }: { x: number; width: number; label: PillLabel; color: string }) {
  const clip = rrect(rect(x, 0, width, PILL.height), PILL.borderRadius, PILL.borderRadius);
  return (
    <>
      <BackdropBlur blur={PILL.blur} clip={clip}>
        <RoundedRect x={x} y={0} width={width} height={PILL.height} r={PILL.borderRadius} color={color} />
      </BackdropBlur>
      <PillText label={label} x={x + PILL.horizontalPadding} maxWidth={width - PILL.horizontalPadding * 2} />
    </>
  );
}

/** 原 UserPill：头像底色 #F0A0C9，头像圆形裁切 */
function UserPill({ x, width, label, avatarImage, color }: { x: number; width: number; label: PillLabel; avatarImage: SkImage | null; color: string }) {
  const clip = rrect(rect(x, 0, width, PILL.height), PILL.borderRadius, PILL.borderRadius);
  const avatarX = x + PILL.horizontalPadding;
  const avatarY = (PILL.height - PILL.avatarSize) / 2;
  const radius = PILL.avatarSize / 2;
  const textX = avatarX + PILL.avatarSize + PILL.gap;
  return (
    <>
      <BackdropBlur blur={PILL.blur} clip={clip}>
        <RoundedRect x={x} y={0} width={width} height={PILL.height} r={PILL.borderRadius} color={color} />
      </BackdropBlur>
      <Group clip={rrect(rect(avatarX, avatarY, PILL.avatarSize, PILL.avatarSize), radius, radius)}>
        <Circle cx={avatarX + radius} cy={avatarY + radius} r={radius} color={PILL_FALLBACK_AVATAR_COLOR} />
        {avatarImage ? <SkiaImage image={avatarImage} x={avatarX} y={avatarY} width={PILL.avatarSize} height={PILL.avatarSize} fit="cover" /> : null}
      </Group>
      <PillText label={label} x={textX} maxWidth={x + width - textX - PILL.horizontalPadding} />
    </>
  );
}

/**
 * 原 FoundOnLogo：「Found on」+ 字标，整体以 centerX 水平居中。
 * 本版 2026-11-26（用户要求）：整体放大（16 号），外面套一层和归属行药丸一样的毛玻璃底（BackdropBlur + 圆角底色，高 PILL.height），
 * y 是药丸顶边，文字在药丸里垂直居中、字标和文字同一条基线
 */
function FoundOn({ centerX, y, resources, isLightBackground }: { centerX: number; y: number; resources: ShareCardResources; isLightBackground: boolean }) {
  const { foundOnFont, wordmark } = resources;
  const labelWidth = textWidth(foundOnFont, 'Found on');
  const logoWidth = LOGO_IMAGE_HEIGHT * LOGO_TEXT_ASPECT_RATIO;
  const contentWidth = labelWidth + FOUND_ON_LOGO_GAP + logoWidth;
  const pillWidth = contentWidth + FOUND_ON_PILL_PADDING * 2;
  const pillX = centerX - pillWidth / 2;
  const x = pillX + FOUND_ON_PILL_PADDING;
  const baseline = getBaseline(foundOnFont, y, PILL.height);
  const clip = rrect(rect(pillX, y, pillWidth, PILL.height), PILL.borderRadius, PILL.borderRadius);
  return (
    <>
      <BackdropBlur blur={PILL.blur} clip={clip}>
        <RoundedRect
          x={pillX}
          y={y}
          width={pillWidth}
          height={PILL.height}
          r={PILL.borderRadius}
          color={isLightBackground ? PILL_COLOR_ON_LIGHT : PILL_COLOR_ON_DARK}
        />
      </BackdropBlur>
      <SkiaText x={x} y={baseline} text="Found on" font={foundOnFont} color={FOUND_ON_TEXT_COLOR}>
        <Shadow dx={0} dy={TEXT_SHADOW_OFFSET_Y} blur={TEXT_SHADOW_RADIUS} color={TEXT_SHADOW_COLOR} />
      </SkiaText>
      {wordmark ? (
        <SkiaImage
          image={wordmark}
          x={x + labelWidth + FOUND_ON_LOGO_GAP}
          y={baseline - LOGO_TEXT_HEIGHT}
          width={logoWidth}
          height={LOGO_IMAGE_HEIGHT}
          fit="contain"
        >
          <BlendColor color={OVERLAY_TEXT_COLOR} mode="srcIn" />
          <Shadow dx={0} dy={TEXT_SHADOW_OFFSET_Y} blur={WORDMARK_SHADOW_RADIUS} color={WORDMARK_SHADOW_COLOR} />
        </SkiaImage>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  card: {
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.surfaceCard,
    overflow: 'hidden',
  },
  // m3140 cardBorder：盖在 Canvas 上的描边
  cardBorder: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: theme.borderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
}));
