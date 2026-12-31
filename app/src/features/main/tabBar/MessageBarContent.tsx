/**
 * 栏内消息（m2189 MessageTabBarContent，BAR_CONTENT_INDEX message，6h-2）。
 * m1746 bar store：showSuccess / showError / showAction 设 messageConfig（type / text / imageUrl / onPress / actionText），
 * TAB_BAR_TOAST_DURATION 3000ms 后 clearMessage；m2056 getBarTargets：messageConfig 不为空时内容态恒为 message，
 * 栏高 TAB_BAR_HEIGHT_MESSAGE 48，宽 = 内容实测宽，最大 屏宽 × TAB_BAR_MAX_WIDTH_PERCENTAGE 0.85。
 * 参考版唯一调用方：m2190 整理态操作栏 Remove 成功（toast.elementsRemoved）/ 失败（toast.removeElementsFailed）。
 *
 * 样式（m2189 StyleSheet）：
 * - container：absolute、row、居中、width 100%、paddingHorizontal spacing.sm、gap spacing.sm
 * - messageImage 24×24 圆角 BAR_PILL_RADIUS（有 imageUrl 时）
 * - messageText：regularPlus、primary、paddingLeft spacing.xxs、paddingTop 2、flex 1、minWidth 0、单行
 * - 右侧：有 actionText → actionButton（高 28、底 primary、paddingH spacing.xs、paddingV spacing.xxs、圆角 pill）+ actionText（regularPlus、inverted、paddingTop 2）；
 *   否则 iconCircle（28 圆、底 primary）里 success → Check 20、error → Close 20（colors.onAction）
 * - 有 onPress 时整条可点
 */
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Button } from '../../../components/Button';
import { CloseIcon } from '../../../components/icons/AppIcons';
import { CheckIcon } from '../../../components/icons/SvgIcons';
import type { BarMessage } from '../../../state/tabBarStore';

export const TAB_BAR_HEIGHT_MESSAGE = 48;
export const TAB_BAR_TOAST_DURATION = 3000;
export const TAB_BAR_MAX_WIDTH_PERCENTAGE = 0.85;

function MessageRow({ message, measuring }: { message: BarMessage; measuring?: boolean }) {
  const { theme } = useUnistyles();
  return (
    <>
      {message.imageUrl ? <Image source={{ uri: message.imageUrl }} style={styles.messageImage} /> : null}
      <Text numberOfLines={1} style={[styles.messageText, measuring && styles.messageTextMeasure]}>
        {message.text}
      </Text>
      {message.actionText ? (
        <Button size="extraSmall" text={message.actionText} onPress={message.onPress} />
      ) : (
        <View style={styles.iconCircle}>
          {message.type === 'error' ? <CloseIcon size={20} color={theme.colors.onAction} /> : <CheckIcon size={20} color={theme.colors.onAction} />}
        </View>
      )}
    </>
  );
}

export function MessageBarContent({ message }: { message: BarMessage }) {
  if (message.onPress && !message.actionText) {
    return (
      <Pressable style={styles.container} onPress={message.onPress}>
        <MessageRow message={message} />
      </Pressable>
    );
  }
  return (
    <View style={styles.container}>
      <MessageRow message={message} />
    </View>
  );
}

/** 量内容自然宽度用（参考版 getBarTargets 第 4 个参数是实测宽）：不限宽、透明、不接触摸 */
export function MessageBarMeasure({ message, onWidth }: { message: BarMessage; onWidth: (w: number) => void }) {
  return (
    <View style={styles.measure} pointerEvents="none" onLayout={(e) => onWidth(Math.ceil(e.nativeEvent.layout.width))}>
      <MessageRow message={message} measuring />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    height: '100%',
    paddingHorizontal: theme.spacing.sm,
    gap: theme.spacing.sm,
  },
  measure: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    opacity: 0,
    paddingHorizontal: theme.spacing.sm,
    gap: theme.spacing.sm,
  },
  messageImage: { width: 24, height: 24, borderRadius: theme.borderRadius.full },
  messageText: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.textPrimary,
    paddingLeft: theme.spacing.xxs,
    paddingTop: theme.spacing.xxxs,
    flex: 1,
    minWidth: 0,
  },
  messageTextMeasure: { flex: 0 },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.actionPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
}));
