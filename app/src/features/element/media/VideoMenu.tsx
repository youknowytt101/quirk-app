/**
 * 视频页菜单（2026-12-24 用户给的样子）：右上角三点和长按画面开的是同一个。
 * 顶上一排倍速，下面 质量（有两档才有，点了在弹层里换一页）/ 自动前进 / 全屏观看（横着的视频）/ 前往帖子 / 下载视频 / 不感兴趣 / 举报帖子。
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { HlsVariant } from '@quirk/core/hlsVariants';

import { AppSwitch } from '../../../components/AppSwitch';
import { useGlassSheetBack } from '../../../components/GlassSheet';
import { CirclePlayIcon, DownloadIcon, ExpandIcon, FlagIcon, ShrinkIcon, SlidersIcon } from '../../../components/icons';
import { ChatTabIcon, ChevronRightIcon } from '../../../components/icons/AppIcons';
import { ChevronLeftIcon, EyeOffIcon } from '../../../components/icons/SvgIcons';
import { SegmentedControl } from '../../../components/SegmentedControl';
import { SHEET_MENU_ICON_SIZE, SheetMenuModal, type SheetMenuItem } from '../../../components/SheetMenu';
import { useElementViewerVideoStore, VIDEO_PLAYBACK_RATES, type VideoQuality } from '../../../state/elementViewerVideoStore';

const CHEVRON_SIZE = 16;

type Props = {
  visible: boolean;
  onClose: () => void;
  onDidDismiss: () => void;
  /** 这个视频的各档，高的在前 */
  variants: HlsVariant[];
  /** 横着的视频才给（网页版不给） */
  fullscreen: { on: boolean; toggle: () => void } | null;
  onOpenPost: () => void;
  onDownload: () => void;
  onNotInterested: () => void;
  report: NonNullable<SheetMenuItem['page']>;
};

export function VideoMenu({ visible, onClose, onDidDismiss, variants, fullscreen, onOpenPost, onDownload, onNotInterested, report }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const rate = useElementViewerVideoStore((s) => s.rate);
  const setRate = useElementViewerVideoStore((s) => s.setRate);
  const quality = useElementViewerVideoStore((s) => s.quality);
  const setQuality = useElementViewerVideoStore((s) => s.setQuality);
  const autoAdvance = useElementViewerVideoStore((s) => s.autoAdvance);
  const setAutoAdvance = useElementViewerVideoStore((s) => s.setAutoAdvance);
  const [choosingQuality, setChoosingQuality] = useState(false);
  const color = theme.colors.textPrimary;
  const close = () => {
    setChoosingQuality(false);
    onClose();
  };

  const choices: { value: VideoQuality; label: string }[] = [
    { value: 'auto', label: t('element.qualityAuto') },
    ...(variants.length > 1
      ? [
          { value: 'high' as const, label: `${variants[0]!.height}p` },
          { value: 'low' as const, label: `${variants[variants.length - 1]!.height}p` },
        ]
      : []),
  ];
  const qualityLabel = choices.find((c) => c.value === quality)?.label ?? t('element.qualityAuto');

  const qualityPage: SheetMenuItem[][] = [
    [
      {
        key: 'back',
        label: t('element.quality'),
        icon: <ChevronLeftIcon size={SHEET_MENU_ICON_SIZE} color={color} />,
        keepOpen: true,
        morph: true,
        onPress: () => setChoosingQuality(false),
      },
    ],
    choices.map((c) => ({
      key: c.value,
      label: c.label,
      selected: c.value === quality,
      keepOpen: true,
      morph: true,
      onPress: () => {
        setQuality(c.value);
        setChoosingQuality(false);
      },
    })),
  ];

  const mainPage: SheetMenuItem[][] = [
    [
      ...(variants.length > 1
        ? [
            {
              key: 'quality',
              label: t('element.quality'),
              icon: <SlidersIcon size={SHEET_MENU_ICON_SIZE} color={color} />,
              trailing: (
                <View style={styles.value}>
                  <Text style={styles.valueText}>{qualityLabel}</Text>
                  <ChevronRightIcon size={CHEVRON_SIZE} color={theme.colors.textTertiary} />
                </View>
              ),
              keepOpen: true,
              morph: true,
              onPress: () => setChoosingQuality(true),
            },
          ]
        : []),
      {
        key: 'autoAdvance',
        label: t('element.autoAdvance'),
        icon: <CirclePlayIcon size={SHEET_MENU_ICON_SIZE} color={color} />,
        trailing: <AppSwitch value={autoAdvance} onValueChange={setAutoAdvance} accessibilityLabel={t('element.autoAdvance')} />,
        keepOpen: true,
        onPress: () => setAutoAdvance(!autoAdvance),
      },
      ...(fullscreen
        ? [
            {
              key: 'fullscreen',
              testID: 'video.rotate',
              label: fullscreen.on ? t('element.exitFullscreen') : t('element.fullscreen'),
              icon: fullscreen.on ? <ShrinkIcon size={SHEET_MENU_ICON_SIZE} color={color} /> : <ExpandIcon size={SHEET_MENU_ICON_SIZE} color={color} />,
              onPress: fullscreen.toggle,
            },
          ]
        : []),
      { key: 'post', label: t('element.viewPost'), icon: <ChatTabIcon size={SHEET_MENU_ICON_SIZE} color={color} />, onPress: onOpenPost },
      { key: 'download', label: t('element.downloadVideo'), icon: <DownloadIcon size={SHEET_MENU_ICON_SIZE} color={color} />, onPress: onDownload },
      { key: 'notInterested', label: t('common.notInterested'), icon: <EyeOffIcon size={SHEET_MENU_ICON_SIZE} color={color} />, onPress: onNotInterested },
      { key: 'report', label: t('element.reportPost'), icon: <FlagIcon size={SHEET_MENU_ICON_SIZE} color={color} />, onPress: () => undefined, page: report },
    ],
  ];

  return (
    <SheetMenuModal
      visible={visible}
      onClose={close}
      awaitDismiss
      onDidDismiss={onDidDismiss}
      groups={choosingQuality ? qualityPage : mainPage}
      top={
        choosingQuality ? (
          <SheetBack onBack={() => setChoosingQuality(false)} />
        ) : (
          <View style={styles.speed}>
            <SegmentedControl
              options={VIDEO_PLAYBACK_RATES.map((value) => ({ value: String(value), label: `${value}x` }))}
              value={String(rate)}
              onChange={(value) => {
                setRate(VIDEO_PLAYBACK_RATES.find((r) => String(r) === value) ?? 1);
                close();
              }}
            />
          </View>
        )
      }
    />
  );
}

/** 挂在子页里：安卓返回键（网页 Esc / 浏览器返回）先回菜单，不关整个弹层 */
function SheetBack({ onBack }: { onBack: () => void }) {
  const setBack = useGlassSheetBack();
  useEffect(() => {
    setBack(onBack);
    return () => setBack(null);
  });
  return null;
}

const styles = StyleSheet.create((theme) => ({
  speed: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs },
  value: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  valueText: { ...theme.typography.body, color: theme.colors.textTertiary },
}));
