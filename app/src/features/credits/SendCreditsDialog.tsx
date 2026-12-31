/**
 * 给别人 Coin 的弹窗（本版新增，2026-12-24 用户定，docs/PAYWALL_PLAN.md 第 4 节）：个人主页的打赏、私信里的转账共用。
 * 居中对话框，右上角关闭（同日用户要求，原来是底部弹层）。
 * 拖滑块和直接输入都行（2026-12-24 用户要求），范围 1 ～ 余额，不够时就地报错。
 * 拖的时候大数字逐位滚动（RollingNumber）。位置和数量是共享值，滑块、数字都在 UI 线程走；React 这边只隔 COMMIT_MS 跟一次，
 * 更新按钮上的数量，松手时再对齐。别把每一下都接回 setState：那样整个弹窗跟着重渲染，就卡。
 * 点大数字（旁边有支笔）弹键盘，滑块收起来、弹窗跟着变矮；收了键盘再展开，滑块停在刚输入的数上。
 * 滑块前密后疏（位置的平方）：余额几万时，十几、几十这种小数量也拖得出来；数越大跳得越粗（stepOf）。
 * 转出后立即到账、不能撤回，所以按钮上写清数量。
 * 同一个数量重试用同一个 requestId：超时但其实已经转了的，再点不会多转；改了数量才算新的一笔。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Platform, Text, View, type TextInputInstance } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { creditErrorOf, refreshCredits } from '@quirk/data/queries/creditQueries';
import { newClientId } from '@quirk/data/state/chatStore';
import { useCreditStore } from '@quirk/data/state/creditStore';
import { AppTextInput } from '../../components/AppTextInput';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { Dialog, DialogHeader, DialogTitle } from '../../components/Dialog';
import { PencilIcon } from '../../components/icons/SvgIcons';
import { RollingNumber } from '../../components/RollingNumber';
import { Slider } from '../../components/Slider';
import { spacing, typography } from '@quirk/tokens/tokens';
import { MOTION_DURATION } from '../../theme/motion';
import { formatCredits } from './creditFormat';

const MAX_DIGITS = 8;
/** 刚打开时选多少 */
const DEFAULT_AMOUNT = 10;
/** 一位大数字大约多宽（title1 等宽数字），输入框跟着内容变宽，光标才在中间 */
const DIGIT_WIDTH = 24;
/** 滑块那一块多高；量到真实高度后以它为准（系统字号会变） */
const SLIDER_BLOCK = 64;

/** 拖的时候隔多久把数量同步给 React（按钮上的字） */
const COMMIT_MS = 100;

const stepOf = (n: number) => {
  'worklet';
  return n <= 100 ? 1 : n <= 1000 ? 10 : n <= 10_000 ? 100 : 1000;
};
/** 位置 → 数量；拖到头正好是全部 */
function amountAt(position: number, max: number): number {
  'worklet';
  if (position >= 1) return max;
  const raw = 1 + (max - 1) * position * position;
  const step = stepOf(raw);
  return Math.min(max, Math.max(1, Math.round(raw / step) * step));
}
const positionOf = (amount: number, max: number) => (max <= 1 ? (amount >= 1 ? 1 : 0) : Math.sqrt(Math.min(1, Math.max(0, (amount - 1) / (max - 1)))));

type Props = {
  visible: boolean;
  onClose: () => void;
  kind: 'tip' | 'transfer';
  /** 对方的名字 */
  name: string;
  /** 转出去；失败抛错，弹窗留着报错 */
  onSend: (amount: number, requestId: string) => Promise<void>;
};

export function SendCreditsDialog(props: Props) {
  const { t } = useTranslation();
  const { visible, kind, name, onClose } = props;
  useEffect(() => {
    if (visible) void refreshCredits();
  }, [visible]);
  return (
    <Dialog open={visible} onOpenChange={(open) => (open ? undefined : onClose())} closeButton>
      <DialogHeader style={styles.header}>
        <DialogTitle style={styles.title}>{t(kind === 'tip' ? 'sendCredits.tipTitle' : 'sendCredits.transferTitle', { name })}</DialogTitle>
      </DialogHeader>
      {/* 每次打开才挂载，都从头开始 */}
      <SendCreditsForm {...props} />
    </Dialog>
  );
}

function SendCreditsForm({ kind, onSend, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const balance = useCreditStore((s) => s.account?.balance ?? null);
  /** 能转的最多：整积分 */
  const max = Math.floor(balance ?? 0);
  /** null = 还没动过，用缺省的 */
  const [edited, setEdited] = useState<string | null>(null);
  const text = edited ?? (max >= 1 ? String(Math.min(DEFAULT_AMOUNT, max)) : '0');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amount = Number(text || 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 数量变了就是新的一笔
  const requestId = useMemo(() => newClientId(), [amount]);
  const short = balance != null && (amount > balance || max < 1);
  const count = (n: number) => formatCredits(n, i18n.language);

  // ---- 滑块和大数字：共享值 ----
  const amountValue = useSharedValue(amount);
  const position = useSharedValue(positionOf(amount, max));
  const maxValue = useSharedValue(max);
  const committedAt = useSharedValue(0);
  const commit = useCallback((n: number) => {
    setEdited(String(n));
    setError(null);
  }, []);
  const onMove = useCallback(
    (p: number) => {
      'worklet';
      const next = amountAt(p, maxValue.get());
      if (next === amountValue.get()) return;
      amountValue.set(next);
      const now = Date.now();
      if (now - committedAt.get() < COMMIT_MS) return;
      committedAt.set(now);
      runOnJS(commit)(next);
    },
    [amountValue, committedAt, commit, maxValue],
  );
  const onRelease = useCallback(() => commit(amountValue.get()), [amountValue, commit]);
  /** 输入、读屏上下调：数定了，滑块和大数字跟过去 */
  const change = (value: string) => {
    const next = value.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS);
    setEdited(next);
    setError(null);
    amountValue.set(Number(next || 0));
    position.set(positionOf(Number(next || 0), max));
  };
  // 余额刚取到 / 变了：范围跟着变，数不变
  const latestAmount = useRef(amount);
  useEffect(() => {
    latestAmount.current = amount;
  });
  useEffect(() => {
    maxValue.set(max);
    amountValue.set(latestAmount.current);
    position.set(positionOf(latestAmount.current, max));
  }, [max, maxValue, amountValue, position]);
  const send = async () => {
    if (amount < 1 || short || sending) return;
    setSending(true);
    setError(null);
    try {
      await onSend(amount, requestId);
      onClose();
    } catch (e) {
      setError(t(creditErrorOf(e)));
      void refreshCredits();
    } finally {
      setSending(false);
    }
  };

  // ---- 输入时滑块收起 ----
  const input = useRef<TextInputInstance>(null);
  const [typing, setTyping] = useState(false);
  const folded = useSharedValue(0);
  const sliderHeight = useSharedValue(SLIDER_BLOCK);
  const setMode = (next: boolean) => {
    setTyping(next);
    folded.set(withTiming(next ? 1 : 0, { duration: MOTION_DURATION.base }));
  };
  // 收起时连同上下间距一起收掉，下面的按钮正好补上来
  const sliderStyle = useAnimatedStyle(() => ({
    height: sliderHeight.get() * (1 - folded.get()),
    marginBottom: -spacing.md * folded.get(),
    opacity: 1 - folded.get(),
  }));
  useEffect(() => {
    // 安卓返回键只收键盘、焦点还在：跟着失焦，滑块才会回来
    const sub = Keyboard.addListener('keyboardDidHide', () => input.current?.blur());
    return () => sub.remove();
  }, []);

  const message = short ? t('sendCredits.insufficient') : error;
  return (
    <View style={styles.sheet}>
      <View style={styles.amount}>
        <AppTextInput
          ref={input}
          allowFontScaling={false}
          testID="sendCredits.amount"
          accessibilityLabel={t('credits.label')}
          value={text}
          onChangeText={change}
          editable={!sending}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={theme.colors.textTertiary}
          cursorColor={theme.colors.textPrimary}
          selectionColor={theme.colors.border}
          returnKeyType="done"
          // 点进来全选，直接打就换掉。安卓不能用 selectTextOnFocus：每打一个字它又全选一遍，下一个字会把前面的盖掉；
          // 网页反过来，自己设的选区会被松开鼠标冲掉
          selectTextOnFocus={Platform.OS === 'web'}
          onFocus={() => {
            setMode(true);
            if (Platform.OS !== 'web') requestAnimationFrame(() => input.current?.setSelection(0, text.length));
          }}
          onBlur={() => {
            setMode(false);
            // 清空了没填：回到缺省的数
            if (text === '') {
              change(String(Math.min(DEFAULT_AMOUNT, Math.max(1, max))));
              setEdited(null);
            }
          }}
          style={[styles.input, typing ? null : styles.inputHidden, { width: (Math.max(1, text.length) + 1) * DIGIT_WIDTH }]}
        />
        <View pointerEvents="box-none" style={[styles.rolling, typing ? styles.inputHidden : null]}>
          <RollingNumber
            value={amountValue}
            maxDigits={Math.max(String(max).length, text.length, 1)}
            lineHeight={typography.title1.lineHeight}
            textStyle={styles.digits}
            color={theme.colors.textPrimary}
            background={theme.colors.surfaceSheet}
            trailing={
              typing ? null : (
                <CustomPressable
                  testID="sendCredits.edit"
                  accessibilityRole="button"
                  accessibilityLabel={t('chat.edit')}
                  hitSlop={16}
                  style={PENCIL}
                  disabled={sending}
                  onPress={() => input.current?.focus()}
                >
                  <PencilIcon size={16} color={theme.colors.textTertiary} />
                </CustomPressable>
              )
            }
          />
        </View>
      </View>
      <Text style={message ? styles.error : styles.note} testID="sendCredits.note">
        {message ?? (balance == null ? ' ' : t('sendCredits.balance', { amount: count(balance) }))}
      </Text>
      <Animated.View pointerEvents={typing ? 'none' : 'auto'} style={[FOLD_STYLE, sliderStyle]}>
        <View style={styles.slider} onLayout={(e) => sliderHeight.set(e.nativeEvent.layout.height || SLIDER_BLOCK)}>
          <Slider
            testID="sendCredits.slider"
            accessibilityLabel={t('credits.label')}
            valueText={count(amount)}
            position={position}
            disabled={max < 1 || sending}
            onMove={onMove}
            onRelease={onRelease}
            onStep={(direction) => change(String(Math.min(max, Math.max(1, amount + direction * stepOf(amount)))))}
          />
          <View style={styles.ends}>
            <Text style={styles.note}>1</Text>
            <Text style={styles.note}>{max >= 1 ? count(max) : ' '}</Text>
          </View>
        </View>
      </Animated.View>
      <Button
        fullWidth
        testID="sendCredits.send"
        loading={sending}
        disabled={amount < 1 || short}
        text={
          amount < 1
            ? t(kind === 'tip' ? 'sendCredits.tip' : 'sendCredits.transfer')
            : t(kind === 'tip' ? 'sendCredits.tipAmount' : 'sendCredits.transferAmount', { amount: count(amount) })
        }
        onPress={() => void send()}
      />
      <Text style={styles.note}>{t('sendCredits.final')}</Text>
    </View>
  );
}

/** 动画组件的样式用普通对象 */
const PENCIL = { marginLeft: spacing.sm } as const;
const FOLD_STYLE = { alignSelf: 'stretch', overflow: 'hidden' } as const;

const styles = StyleSheet.create((theme) => ({
  // 标题两边让出关闭叉
  header: { marginBottom: theme.spacing.md, paddingHorizontal: theme.spacing.xl },
  title: { marginBottom: 0 },
  sheet: { alignItems: 'center', gap: theme.spacing.md },
  input: {
    ...theme.typography.title1,
    padding: 0,
    textAlign: 'center',
    color: theme.colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  // 不在输入时看到的是滚动的数字，输入框透明着垫在下面接点按
  inputHidden: { opacity: 0 },
  rolling: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'center' },
  note: { ...theme.typography.subtext2, color: theme.colors.textTertiary, textAlign: 'center', fontVariant: ['tabular-nums'] },
  error: { ...theme.typography.subtext2, color: theme.colors.danger, textAlign: 'center' },
  amount: { alignSelf: 'stretch', alignItems: 'center' },
  digits: { ...theme.typography.title1, fontVariant: ['tabular-nums'] },
  // 不受外面收起的高度影响，量到的始终是自己的高度
  slider: { position: 'absolute', top: 0, left: 0, right: 0 },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
}));
