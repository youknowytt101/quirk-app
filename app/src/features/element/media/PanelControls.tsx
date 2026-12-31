/**
 * 评论 /「谁收藏了」面板上沿外面右侧的静音和暂停（2026-12-24 用户定），跟着面板上沿走。
 * 只在视频页、面板开着时挂；不带进度条（用户定）。面板拉到快全屏时让开。
 */
import { useTranslation } from 'react-i18next';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../../components/CustomPressable';
import { MuteIcon, PauseIcon, PlayIcon, UnmuteIcon } from '../../../components/icons/AppIcons';
import { useElementViewerVideoStore } from '../../../state/elementViewerVideoStore';

const BUTTON_SIZE = 36;
const ICON_SIZE = 20;
/** 面板上沿离屏幕顶不到这么远时开始淡出，再往上 FADE 之内淡完 */
const HIDE_BELOW = 160;
const FADE = 40;

type Props = {
  sheetTop: SharedValue<number>;
  screenHeight: number;
  paused: boolean;
  onTogglePause: () => void;
};

export function PanelControls({ sheetTop, screenHeight, paused, onTogglePause }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const muted = useElementViewerVideoStore((s) => s.muted);
  const setMuted = useElementViewerVideoStore((s) => s.setMuted);
  const gap = theme.spacing.xs;
  const style = useAnimatedStyle(() => {
    // 面板还没滑出来（没报过位置）时按在屏幕底边算，那时不画，不然钮会先闪在底下
    const top = Math.min(sheetTop.get(), screenHeight);
    return {
      opacity: interpolate(top, [HIDE_BELOW - FADE, HIDE_BELOW, screenHeight - FADE, screenHeight], [0, 1, 1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: top - BUTTON_SIZE - gap }],
    };
  }, [screenHeight, gap]);

  return (
    <Animated.View testID="video.panelControls" pointerEvents="box-none" style={[styles.row, style]}>
      <CustomPressable
        testID="video.sound"
        accessibilityRole="button"
        accessibilityLabel={muted ? t('element.unmuteVideo') : t('element.muteVideo')}
        onPress={() => setMuted(!muted)}
        style={styles.button}
      >
        {muted ? <MuteIcon size={ICON_SIZE} color={theme.colors.onMedia} /> : <UnmuteIcon size={ICON_SIZE} color={theme.colors.onMedia} />}
      </CustomPressable>
      <CustomPressable
        testID="video.pause"
        accessibilityRole="button"
        accessibilityLabel={paused ? t('element.playVideo') : t('element.pauseVideo')}
        onPress={onTogglePause}
        style={styles.button}
      >
        {paused ? <PlayIcon size={ICON_SIZE} color={theme.colors.onMedia} /> : <PauseIcon size={ICON_SIZE} color={theme.colors.onMedia} />}
      </CustomPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: {
    position: 'absolute',
    top: 0,
    right: theme.spacing.md,
    flexDirection: 'row',
    gap: theme.spacing.xs,
  },
  button: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: theme.borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.mediaScrim,
  },
}));
