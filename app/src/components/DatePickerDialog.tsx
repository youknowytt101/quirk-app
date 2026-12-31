/**
 * 日期选择对话框（本版，2026-11-27 用户要求替换系统日期选择器，样式统一成应用自己的 Dialog）。
 * - 外观：components/Dialog；标题 largePlus surfaceInverted 居中；三列滚轮 MM / DD / YYYY（和生日输入框显示顺序一致）
 * - 滚轮：每行 44、可见 5 行，中间一行垫 elevated 圆角底条；选中行 primary，其余 tertiary 并按距离变淡；点某一行滚到该行
 * - 范围：minimumDate ~ maximumDate；年 / 月到边界时月 / 日列跟着收窄，日数按当月天数
 * - 底部 Cancel（secondary）/ OK（primary）各 flex 1；点遮罩 / 返回键等同 Cancel
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Button } from './Button';
import { Dialog, DialogFooter, DialogHeader, DialogTitle } from './Dialog';

const ITEM_HEIGHT = 44;
const VISIBLE_ROWS = 5;
const PAD_ROWS = (VISIBLE_ROWS - 1) / 2;

const range = (lo: number, hi: number) => Array.from({ length: Math.max(0, hi - lo + 1) }, (_, i) => lo + i);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const pad2 = (n: number) => String(n).padStart(2, '0');

export function DatePickerDialog({
  open,
  title,
  value,
  minimumDate,
  maximumDate,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  value: Date;
  minimumDate: Date;
  maximumDate: Date;
  onCancel: () => void;
  onConfirm: (date: Date) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onCancel())}>
      {/* Dialog 每次打开才挂载内容，选择状态从 value 重新开始 */}
      <DatePickerBody title={title} value={value} minimumDate={minimumDate} maximumDate={maximumDate} onCancel={onCancel} onConfirm={onConfirm} />
    </Dialog>
  );
}

function DatePickerBody({
  title,
  value,
  minimumDate,
  maximumDate,
  onCancel,
  onConfirm,
}: {
  title: string;
  value: Date;
  minimumDate: Date;
  maximumDate: Date;
  onCancel: () => void;
  onConfirm: (date: Date) => void;
}) {
  const { t } = useTranslation();
  const [year, setYear] = useState(value.getFullYear());
  const [month, setMonth] = useState(value.getMonth() + 1);
  const [day, setDay] = useState(value.getDate());

  const minY = minimumDate.getFullYear();
  const minM = minimumDate.getMonth() + 1;
  const minD = minimumDate.getDate();
  const maxY = maximumDate.getFullYear();
  const maxM = maximumDate.getMonth() + 1;
  const maxD = maximumDate.getDate();

  const y = clamp(year, minY, maxY);
  const mLo = y === minY ? minM : 1;
  const mHi = y === maxY ? maxM : 12;
  const m = clamp(month, mLo, mHi);
  const daysInMonth = new Date(y, m, 0).getDate();
  const dLo = y === minY && m === minM ? minD : 1;
  const dHi = y === maxY && m === maxM ? Math.min(maxD, daysInMonth) : daysInMonth;
  const d = clamp(day, dLo, dHi);

  return (
    <>
      <DialogHeader style={styles.header}>
        <DialogTitle style={styles.title}>{title}</DialogTitle>
      </DialogHeader>
      <View style={styles.wheels}>
        <View pointerEvents="none" style={styles.band} />
        <WheelColumn values={range(mLo, mHi)} value={m} onChange={setMonth} format={pad2} />
        <WheelColumn values={range(dLo, dHi)} value={d} onChange={setDay} format={pad2} />
        <WheelColumn values={range(minY, maxY)} value={y} onChange={setYear} format={String} wide />
      </View>
      <DialogFooter>
        <Button text={t('common.cancel')} variant="secondary" style={styles.button} onPress={onCancel} />
        <Button text={t('common.ok')} variant="primary" style={styles.button} onPress={() => onConfirm(new Date(y, m - 1, d))} />
      </DialogFooter>
    </>
  );
}

function WheelColumn({
  values,
  value,
  onChange,
  format,
  wide,
}: {
  values: number[];
  value: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
  wide?: boolean;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const index = Math.max(0, values.indexOf(value));
  const [liveIndex, setLiveIndex] = useState(index);
  const dragging = useRef(false);
  const momentum = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const indexAt = (offsetY: number) => clamp(Math.round(offsetY / ITEM_HEIGHT), 0, values.length - 1);

  // 外部值变化（含边界收窄后被夹回）时对齐到对应行
  useEffect(() => {
    if (dragging.current || momentum.current) return;
    ref.current?.scrollTo({ y: index * ITEM_HEIGHT, animated: false });
    setLiveIndex(index);
  }, [index, values.length]);

  useEffect(
    () => () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
    },
    [],
  );

  const settle = (offsetY: number) => {
    dragging.current = false;
    momentum.current = false;
    const i = indexAt(offsetY);
    setLiveIndex(i);
    if (values[i] !== value) onChange(values[i]);
    else if (Math.abs(offsetY - i * ITEM_HEIGHT) > 1) ref.current?.scrollTo({ y: i * ITEM_HEIGHT, animated: true });
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = indexAt(e.nativeEvent.contentOffset.y);
    if (i !== liveIndex) setLiveIndex(i);
  };

  return (
    <View style={[styles.column, wide && styles.columnWide]}>
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        scrollEventThrottle={16}
        contentOffset={{ x: 0, y: index * ITEM_HEIGHT }}
        contentContainerStyle={styles.columnContent}
        onLayout={() => ref.current?.scrollTo({ y: index * ITEM_HEIGHT, animated: false })}
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          dragging.current = true;
          if (settleTimer.current) clearTimeout(settleTimer.current);
        }}
        onScrollEndDrag={(e) => {
          // 没甩动时安卓不一定发 momentum 事件，稍等一下没开始惯性就直接定位
          const y = e.nativeEvent.contentOffset.y;
          if (settleTimer.current) clearTimeout(settleTimer.current);
          settleTimer.current = setTimeout(() => {
            if (!momentum.current) settle(y);
          }, 80);
        }}
        onMomentumScrollBegin={() => {
          momentum.current = true;
          if (settleTimer.current) clearTimeout(settleTimer.current);
        }}
        onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}
      >
        {values.map((v, i) => {
          const distance = Math.abs(i - liveIndex);
          return (
            <Pressable key={v} style={styles.item} onPress={() => ref.current?.scrollTo({ y: i * ITEM_HEIGHT, animated: true })}>
              <Text style={[styles.itemText, distance === 0 ? styles.itemTextSelected : { opacity: distance === 1 ? 0.7 : 0.35 }]}>{format(v)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  header: {
    alignItems: 'center',
  },
  title: {
    ...theme.typography.headline2,
    color: theme.colors.textPrimary,
    textAlign: 'center',
  },
  wheels: {
    flexDirection: 'row',
    height: ITEM_HEIGHT * VISIBLE_ROWS,
    marginVertical: theme.spacing.sm,
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: ITEM_HEIGHT * PAD_ROWS,
    height: ITEM_HEIGHT,
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.surfaceCard,
  },
  column: {
    flex: 1,
  },
  columnWide: {
    flex: 1.4,
  },
  columnContent: {
    paddingVertical: ITEM_HEIGHT * PAD_ROWS,
  },
  item: {
    height: ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemText: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
  },
  itemTextSelected: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
  button: {
    flex: 1,
  },
}));
