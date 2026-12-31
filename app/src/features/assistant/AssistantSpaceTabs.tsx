/**
 * AI 页标题栏中间的页面切换：提问 / 发帖（只在普通模式出现）。
 * 2026-12-22 用户要求：词直接写在标题栏上，不套外层胶囊；选中的那个词后面垫一个胶囊气泡，点别的词气泡滑过去，宽度跟着那个词走。
 * 气泡是被直接点的小东西，用 lively 弹簧（轻微回弹）。有对话时消息从标题栏下面滚过去，字靠 AI 页那层渐变底托住。
 */
import { useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { CustomPressable } from '../../components/CustomPressable';
import type { AssistantSpace } from '@quirk/data/state/assistantStore';
import { BAR_PILL_RADIUS, HEADER_CONTROL_SIZE } from '../../theme/barConstants';
import { MOTION_SPRING } from '../../theme/motion';
import type { SpaceDef } from './assistantSpaces';

/** 气泡比标题栏按钮矮一点，不和两边的圆钮抢 */
const BUBBLE_INSET = 3;

type Box = { x: number; width: number };

export function AssistantSpaceTabs({ spaces, value, onChange }: { spaces: SpaceDef[]; value: AssistantSpace; onChange: (space: AssistantSpace) => void }) {
  const { t } = useTranslation();
  const [boxes, setBoxes] = useState<Partial<Record<AssistantSpace, Box>>>({});
  const box = boxes[value];
  const x = useSharedValue(0);
  const width = useSharedValue(0);

  useLayoutEffect(() => {
    if (!box) return;
    // 第一次量到时直接到位，不从最左边滑过来
    if (width.get() === 0) {
      x.set(box.x);
      width.set(box.width);
      return;
    }
    x.set(withSpring(box.x, MOTION_SPRING.lively));
    width.set(withSpring(box.width, MOTION_SPRING.lively));
  }, [box, x, width]);

  const bubbleStyle = useAnimatedStyle(() => ({ width: width.get(), transform: [{ translateX: x.get() }] }));

  return (
    <View style={styles.row} accessibilityRole="tablist">
      <Animated.View pointerEvents="none" style={[styles.bubble, bubbleStyle]} />
      {spaces.map((s) => {
        const selected = s.key === value;
        return (
          <View
            key={s.key}
            onLayout={(e) => {
              const { x: left, width: w } = e.nativeEvent.layout;
              setBoxes((prev) => (prev[s.key]?.x === left && prev[s.key]?.width === w ? prev : { ...prev, [s.key]: { x: left, width: w } }));
            }}
          >
            <CustomPressable
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={t(s.label)}
              testID={`assistant.tab.${s.key}`}
              onPress={() => onChange(s.key)}
              style={styles.tab}
            >
              <Text style={[styles.label, selected ? styles.labelSelected : null]} numberOfLines={1}>
                {t(s.label)}
              </Text>
            </CustomPressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: { height: HEADER_CONTROL_SIZE, flexDirection: 'row', alignItems: 'center' },
  bubble: {
    position: 'absolute',
    left: 0,
    top: BUBBLE_INSET,
    bottom: BUBBLE_INSET,
    borderRadius: BAR_PILL_RADIUS,
    backgroundColor: theme.colors.surfaceSheetCard,
  },
  tab: { height: HEADER_CONTROL_SIZE, paddingHorizontal: theme.spacing.sm, alignItems: 'center', justifyContent: 'center' },
  label: { ...theme.typography.bodyMedium, color: theme.colors.textTertiary },
  labelSelected: { color: theme.colors.textPrimary },
}));
