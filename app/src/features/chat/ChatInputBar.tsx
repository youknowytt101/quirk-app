/**
 * 聊天输入栏（本版自有，2026-12-24 用户要求照微信的布局）：
 * [语音 / 键盘切换] [输入框，语音时换成「按住说话」] [表情] [+，有字时换成发送]
 * - 表情和 + 各开一个面板，出现在输入栏下面、和键盘一样高；和键盘互相替换，输入栏不跳
 * - + 面板里放支持的功能（actions，由页面给）；以后加拍摄、位置这些，在页面的 actions 里加一项
 * - 语音消息还没做（要录音的原生模块，得重打安装包）：按住说话先提示即将上线
 *
 * 高度：输入栏下面一块占位 = max(底部安全区, 键盘, 面板)。键盘收、面板开同时发生，取大的那个就不会先塌再弹。
 * 收起：点输入框（换回键盘）、碰消息列表、返回键、再点一次同一个按钮（换回键盘）。
 */
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Keyboard, Platform, Text, View, type TextInputInstance } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CHAT_MAX_BODY_LENGTH } from '@quirk/data/models/chat';
import { COMPOSER_CONTROL, ComposerIconButton, ComposerInput, SendButton } from '../../components/Composer';
import { CustomPressable } from '../../components/CustomPressable';
import { Divider } from '../../components/Divider';
import { CirclePlusIcon, KeyboardIcon, SmileIcon, VoiceIcon } from '../../components/icons';
import { CheckIcon } from '../../components/icons/SvgIcons';
import { useToastStore } from '../../state/toastStore';
import { MOTION_DURATION } from '../../theme/motion';
import { ChatEmojiPanel } from './ChatEmojiPanel';
import { deleteBefore } from './emojis';

export type ChatInputAction = { key: string; label: string; Icon: (props: { size: number; color: string }) => ReactNode; onPress: () => void };
export type ChatInputBarHandle = {
  /** 换回文字并弹键盘（点了回复 / 编辑） */
  focus: () => void;
  /** 收起表情 / 功能面板 */
  closePanel: () => void;
};

type Panel = 'emoji' | 'more';

const ICON = 24;
/** 没弹过键盘时面板多高；弹过就和键盘一样高（限制在这个范围里，免得浮动键盘算出来太矮） */
const PANEL_HEIGHT = { default: 290, min: 240, max: 380 };
/** 键盘弹起来大约要这么久，之后才撤面板 */
const KEYBOARD_OPEN_MS = 350;
let lastKeyboardHeight: number = PANEL_HEIGHT.default;

type Props = {
  ref?: Ref<ChatInputBarHandle>;
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  /** 正在改一条消息：发送键换成对勾 */
  editing: boolean;
  /** + 面板里的功能 */
  actions: ChatInputAction[];
};

export function ChatInputBar({ ref, value, onChangeText, onSend, editing, actions }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const input = useRef<TextInputInstance>(null);
  const [voice, setVoice] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  /** 收起时内容留到动画放完 */
  const [shown, setShown] = useState<Panel>('more');
  /** 光标；插表情、删表情按它来 */
  const selection = useRef({ start: value.length, end: value.length });
  const canSend = value.trim().length > 0;

  const { height: keyboardHeight } = useReanimatedKeyboardAnimation();
  const panelHeight = useSharedValue(0);
  const bottomInset = insets.bottom;
  const spacer = useAnimatedStyle(() => ({ height: Math.max(bottomInset, -keyboardHeight.get(), panelHeight.get()) }));

  // 面板收着时内容藏起来，不然会从底部安全区露出一条边
  const panelStyle = useAnimatedStyle(() => ({ opacity: panelHeight.get() > 0 ? 1 : 0 }));

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      const height = -keyboardHeight.get();
      if (height > 0) lastKeyboardHeight = Math.min(PANEL_HEIGHT.max, Math.max(PANEL_HEIGHT.min, height));
    });
    return () => sub.remove();
  }, [keyboardHeight]);

  const closePanel = () => {
    if (panel == null) return;
    setPanel(null);
    panelHeight.set(withTiming(0, { duration: MOTION_DURATION.base }));
  };
  const focusInput = () => {
    setVoice(false);
    // 从语音换回来时输入框这一帧才重新显示
    requestAnimationFrame(() => input.current?.focus());
  };
  useImperativeHandle(ref, () => ({ focus: focusInput, closePanel }));

  const togglePanel = (next: Panel) => {
    if (panel === next) return focusInput();
    setVoice(false);
    setPanel(next);
    setShown(next);
    const height = lastKeyboardHeight;
    // 键盘开着：面板马上就位，键盘落下去正好露出来；没开就升上来
    panelHeight.set(-keyboardHeight.get() > bottomInset ? height : withTiming(height, { duration: MOTION_DURATION.base }));
    input.current?.blur();
    Keyboard.dismiss();
  };
  const toggleVoice = () => {
    if (voice) return focusInput();
    closePanel();
    input.current?.blur();
    Keyboard.dismiss();
    setVoice(true);
  };
  const onFocus = () => {
    if (panel == null) return;
    setPanel(null);
    const close = withTiming(0, { duration: MOTION_DURATION.base });
    panelHeight.set(Platform.OS === 'web' ? close : withDelay(KEYBOARD_OPEN_MS, close));
  };

  // 返回键先收面板
  useEffect(() => {
    if (panel == null || !isFocused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPanel(null);
      panelHeight.set(withTiming(0, { duration: MOTION_DURATION.base }));
      return true;
    });
    return () => sub.remove();
  }, [panel, isFocused, panelHeight]);

  const replaceSelection = (text: string, start: number, end: number) => {
    const next = value.slice(0, start) + text + value.slice(end);
    if (next.length > CHAT_MAX_BODY_LENGTH) return;
    selection.current = { start: start + text.length, end: start + text.length };
    onChangeText(next);
  };
  const cursor = () => {
    const end = Math.min(selection.current.end, value.length);
    return { start: Math.min(selection.current.start, end), end };
  };
  const onEmoji = (emoji: string) => {
    const { start, end } = cursor();
    replaceSelection(emoji, start, end);
  };
  const onDelete = () => {
    const { start, end } = cursor();
    replaceSelection('', start === end ? deleteBefore(value, end) : start, end);
  };
  const send = () => {
    selection.current = { start: 0, end: 0 };
    onSend();
  };

  const color = theme.colors.textPrimary;
  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <ComposerIconButton
          testID="chat.voice"
          accessibilityLabel={t(voice ? 'chat.keyboard' : 'chat.voice')}
          onPress={toggleVoice}
          Icon={voice ? <KeyboardIcon size={ICON} color={color} /> : <VoiceIcon size={ICON} color={color} />}
        />
        {voice ? (
          <CustomPressable
            testID="chat.holdToTalk"
            accessibilityRole="button"
            accessibilityLabel={t('chat.holdToTalk')}
            onPress={() => useToastStore.getState().showInfo({ text: t('explore.comingSoon', { name: t('chat.voice') }) })}
            style={[styles.field, styles.talk, { backgroundColor: theme.colors.surfaceCard }]}
          >
            <Text style={styles.talkText}>{t('chat.holdToTalk')}</Text>
          </CustomPressable>
        ) : (
          <View style={[styles.field, { backgroundColor: theme.colors.surfaceCard }]}>
            <ComposerInput
              ref={input}
              testID="chat.input"
              value={value}
              onChangeText={onChangeText}
              onFocus={onFocus}
              onSelectionChange={(e) => {
                selection.current = e.nativeEvent.selection;
              }}
              placeholder={t('chat.messagePlaceholder')}
              maxLength={CHAT_MAX_BODY_LENGTH}
            />
          </View>
        )}
        <ComposerIconButton
          testID="chat.emoji"
          accessibilityLabel={t(panel === 'emoji' ? 'chat.keyboard' : 'chat.emoji')}
          onPress={() => togglePanel('emoji')}
          Icon={panel === 'emoji' ? <KeyboardIcon size={ICON} color={color} /> : <SmileIcon size={ICON} color={color} />}
        />
        {!voice && (canSend || editing) ? (
          <SendButton
            testID="chat.send"
            ready={canSend}
            Icon={editing ? CheckIcon : undefined}
            accessibilityLabel={editing ? t('chat.edit') : t('common.send')}
            onPress={send}
          />
        ) : (
          <ComposerIconButton
            testID="chat.more"
            accessibilityLabel={t('chat.moreActions')}
            onPress={() => togglePanel('more')}
            Icon={<CirclePlusIcon size={ICON} color={color} />}
          />
        )}
      </View>
      <Animated.View style={[{ overflow: 'hidden' }, spacer]}>
        <Animated.View style={panelStyle}>
          {/* 输入栏和面板之间的分割线（2026-12-24 用户要求） */}
          <Divider />
          {shown === 'emoji' ? (
            <ChatEmojiPanel height={lastKeyboardHeight} bottomInset={bottomInset} canDelete={value.length > 0} onPick={onEmoji} onDelete={onDelete} />
          ) : (
            <View style={styles.actions} testID="chat.actions">
              {actions.map(({ key, label, Icon, onPress }) => (
                <CustomPressable
                  key={key}
                  testID={`chat.action.${key}`}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  onPress={() => {
                    closePanel();
                    onPress();
                  }}
                  style={styles.action}
                >
                  <View style={[styles.actionIcon, { backgroundColor: theme.colors.surfaceCard }]}>
                    <Icon size={ICON} color={color} />
                  </View>
                  <Text style={styles.actionLabel} numberOfLines={1}>
                    {label}
                  </Text>
                </CustomPressable>
              ))}
            </View>
          )}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border, backgroundColor: theme.colors.surfacePage },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.xxs, paddingHorizontal: theme.spacing.xs, paddingVertical: theme.spacing.xs },
  field: { flex: 1, minWidth: 0, minHeight: COMPOSER_CONTROL, borderRadius: theme.borderRadius.xl, paddingHorizontal: theme.spacing.xs },
  talk: { alignItems: 'center', justifyContent: 'center' },
  talkText: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: theme.spacing.xs, paddingTop: theme.spacing.md, rowGap: theme.spacing.md },
  action: { width: '25%', alignItems: 'center', gap: theme.spacing.xs },
  actionIcon: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: theme.borderRadius.md },
  actionLabel: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
