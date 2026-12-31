/**
 * 会话列表一行的左滑操作（2026-12-07 用户要求）：
 * - 左滑整行左移，右边露出按钮：有未读时「已读」+「删除」（删除在最右），没有未读只有「删除」
 * - 「已读」：标已读到最后一条（chatStore markConversationRead），收起
 * - 「删除」：不弹窗，按钮区原地变成一个确认按钮（「确认删除」+「清空聊天记录，聊天不再显示」），再点才删
 *   （chatStore clearConversation：只对自己清空，对方再发消息会话回来、只有新消息）；收起后确认态复原
 * - 打开时点行本身 = 收起（不进聊天）；同一时间只开一行，开新的一行先收起上一行
 * 自己写的 pan + 位移：手势库的 ReanimatedSwipeable 只能按它量到的宽度打开，按钮区变宽（确认按钮）后再 openRight 会量到 0、整行收起。
 * 行和按钮都用 RN 自带的 Pressable：手势库的 Pressable 在 Android 上是原生按钮，一按下就占住触摸，左滑起不来。
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import type { ChatConversation } from '@quirk/data/models/chat';
import { clearConversation, markConversationRead } from '@quirk/data/state/chatStore';
import { useToastStore } from '../../state/toastStore';
import { MOTION_DURATION } from '../../theme/motion';

/** 一个按钮的宽度；确认按钮占两个 */
const ACTION_WIDTH = 80;
const SNAP_MS = MOTION_DURATION.base;
/** 松手时往左甩得够快也算打开（px/s） */
const OPEN_VELOCITY = 500;

/** 当前开着的那一行的收起函数（只开一行） */
let closeOpenRow: (() => void) | null = null;

export function ConversationSwipeRow({ conversation, children }: { conversation: ChatConversation; children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const unread = conversation.unreadCount > 0;
  const width = confirming || unread ? ACTION_WIDTH * 2 : ACTION_WIDTH;

  const offset = useSharedValue(0);
  const start = useSharedValue(0);
  const widthSV = useSharedValue(width);

  const close = useCallback(() => {
    offset.set(withTiming(0, { duration: SNAP_MS }));
    setOpen(false);
    setConfirming(false);
  }, [offset]);

  const didOpen = useCallback(() => {
    if (closeOpenRow && closeOpenRow !== close) closeOpenRow();
    closeOpenRow = close;
    setOpen(true);
  }, [close]);

  // 按钮区宽度变了（变成确认按钮 / 未读没了）：开着就吸附到新宽度
  useEffect(() => {
    widthSV.set(width);
    if (open) offset.set(withTiming(-width, { duration: SNAP_MS }));
  }, [width, open, offset, widthSV]);

  useEffect(
    () => () => {
      if (closeOpenRow === close) closeOpenRow = null;
    },
    [close],
  );

  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-10, 10])
    .onBegin(() => {
      start.set(offset.get());
    })
    .onUpdate((e) => {
      offset.set(Math.min(0, Math.max(-widthSV.get(), start.get() + e.translationX)));
    })
    .onEnd((e) => {
      const w = widthSV.get();
      const shouldOpen = offset.get() < -w / 2 || e.velocityX < -OPEN_VELOCITY;
      if (shouldOpen && e.velocityX < OPEN_VELOCITY) {
        offset.set(withTiming(-w, { duration: SNAP_MS }));
        runOnJS(didOpen)();
      } else {
        runOnJS(close)();
      }
    });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));

  const markRead = () => {
    markConversationRead(conversation.id);
    close();
  };
  const remove = () => {
    if (closeOpenRow === close) closeOpenRow = null;
    clearConversation(conversation.id).catch(() => useToastStore.getState().showError({ text: t('chat.deleteChatFailed') }));
  };

  return (
    <View style={styles.container}>
      <View style={[styles.actions, { width }]}>
        {confirming ? (
          <Pressable accessibilityRole="button" onPress={remove} style={[styles.action, styles.delete, styles.confirm]}>
            <Text style={styles.actionText}>{t('chat.confirmDeleteChat')}</Text>
            <Text style={styles.confirmHint} numberOfLines={2}>
              {t('chat.deleteChatHint')}
            </Text>
          </Pressable>
        ) : (
          <>
            {unread ? (
              <Pressable accessibilityRole="button" onPress={markRead} style={[styles.action, styles.read]}>
                <Text style={styles.readText}>{t('chat.markRead')}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={() => setConfirming(true)} style={[styles.action, styles.delete]}>
              <Text style={styles.actionText}>{t('chat.deleteChat')}</Text>
            </Pressable>
          </>
        )}
      </View>
      <GestureDetector
        gesture={pan}
        // 网页版：手势库缺省 touch-action none，会让手机浏览器里整页竖向滑不动；横向手势只要拦横向
        touchAction="pan-y"
      >
        <Animated.View style={[styles.row, rowStyle]}>
          {children}
          {/* 打开时盖一层：点行 = 收起，不进聊天 */}
          {open ? <Pressable accessibilityRole="button" accessibilityLabel={t('a11y.close')} onPress={close} style={StyleSheet.absoluteFill} /> : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { overflow: 'hidden' },
  // 按钮区贴右边、在行的下面，行左移后露出来
  actions: { position: 'absolute', top: 0, bottom: 0, right: 0, flexDirection: 'row' },
  // 行本身要有底色，盖住后面的按钮
  row: { backgroundColor: theme.colors.surfacePage },
  action: { width: ACTION_WIDTH, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.xs },
  read: { backgroundColor: theme.colors.surfaceSheetCard },
  delete: { backgroundColor: theme.colors.danger },
  confirm: { width: ACTION_WIDTH * 2, gap: theme.spacing.xxxs },
  readText: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  // 红底上的字两套主题都用白
  actionText: { ...theme.typography.subtext1Medium, color: theme.colors.onMedia },
  confirmHint: { ...theme.typography.subtext2, color: theme.colors.onMedia, textAlign: 'center', opacity: 0.85 },
}));
