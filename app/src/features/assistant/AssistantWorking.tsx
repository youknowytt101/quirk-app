/**
 * 【本版新增，2026-12-18 用户要求，参考版没有对应模块】AI 回答还没出字时的等待效果（替换原来的三个跳动的点），
 * 照桌面端 AI 工具的等待样式：
 * - 左边一个小标记（WorkingGlyph，2026-12-21 用户要求换掉原来的四点菱形）：三个小点在一条横线上绕圈，像从侧面看一个转动的圆环，
 *   转到前面的大、转到后面的小；深色主题纯白，浅色主题用主文字色
 * - 刚开始只有标记，等了 LABEL_AFTER_MS 后右边出现「思考中 18秒」（灰色静态字，2026-12-21 去掉扫光和轮换的几句话）；
 *   给了 label 的（正在搜索网页、正在生成图片）一开始就显示文字
 * - 给了 detail（思考过程）时右边多一个箭头，点整行展开 / 收起，默认收起
 * 回答出字过程中末尾的小标记也用 WorkingGlyph。
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  useReducedMotion,
  type SharedValue,
} from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../components/CustomPressable';
import { ChevronDownIcon } from '../../components/icons';

/** 三个点绕一圈多久；点的个数；转到最后面时缩到多小 */
const GLYPH_TURN_MS = 1600;
const DOT_COUNT = 3;
const DOT_MIN_SCALE = 0.6;
/** 圆环稍微往前倾：纵向半径是横向的多少（一前一后两个点交错时不糊成一个） */
const ORBIT_TILT = 0.15;
/** 减少动画时停在这个角度（弧度）：三个点左右对称 */
const GLYPH_STILL_ANGLE = Math.PI / 2;
/** 等了多久开始显示状态文字和秒数 */
const LABEL_AFTER_MS = 2000;

function GlyphDot({ index, angle, radius, dot, color }: { index: number; angle: SharedValue<number>; radius: number; dot: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const a = angle.get() + (index * 2 * Math.PI) / DOT_COUNT;
    // sin 当深度：1 = 最后面（最小），-1 = 最前面（原大）
    const near = (1 - Math.sin(a)) / 2;
    return {
      transform: [
        { translateX: radius * (1 + Math.cos(a)) },
        { translateY: radius * ORBIT_TILT * (1 - Math.sin(a)) },
        { scale: DOT_MIN_SCALE + (1 - DOT_MIN_SCALE) * near },
      ],
    };
  });
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: color }, style]} />;
}

/** 等待标记：三个点绕圈（见文件头）；size 是整体宽度 */
export function WorkingGlyph({ size = 20 }: { size?: number }) {
  const { theme } = useUnistyles();
  const reduced = useReducedMotion();
  const angle = useSharedValue(GLYPH_STILL_ANGLE);
  useEffect(() => {
    // 系统开了「减少动画」：标记不转，只走秒数
    if (reduced) return;
    angle.set(GLYPH_STILL_ANGLE);
    angle.set(withRepeat(withTiming(GLYPH_STILL_ANGLE + 2 * Math.PI, { duration: GLYPH_TURN_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(angle);
  }, [reduced, angle]);
  const dot = size * 0.22;
  const radius = (size - dot) / 2;
  return (
    <View style={{ width: size, height: dot + 2 * radius * ORBIT_TILT }}>
      {Array.from({ length: DOT_COUNT }, (_, i) => (
        <GlyphDot key={i} index={i} angle={angle} radius={radius} dot={dot} color={theme.colors.textPrimary} />
      ))}
    </View>
  );
}

/** 回答还没出字时的一行（见文件头） */
export function AssistantWorking({ label, detail }: { label?: string; detail?: string }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [open, setOpen] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const elapsed = now - startedAt;
  const late = elapsed >= LABEL_AFTER_MS;
  const text = label ?? t('assistant.working1');
  const expandable = Boolean(detail) && (late || label != null);
  return (
    <View style={styles.root}>
      <CustomPressable
        accessibilityRole={expandable ? 'button' : 'progressbar'}
        accessibilityLabel={text}
        accessibilityState={expandable ? { expanded: open } : undefined}
        disabled={!expandable}
        onPress={() => setOpen((v) => !v)}
        hitSlop={8}
        style={styles.working}
      >
        <WorkingGlyph />
        {late || label != null ? <Text style={styles.text}>{text}</Text> : null}
        {late ? <Text style={styles.text}>{t('assistant.elapsedSeconds', { count: Math.floor(elapsed / 1000) })}</Text> : null}
        {expandable ? (
          <View style={{ transform: [{ rotate: open ? '0deg' : '-90deg' }] }}>
            <ChevronDownIcon size={16} color={theme.colors.textSecondary} />
          </View>
        ) : null}
      </CustomPressable>
      {open && detail ? <ReasoningText text={detail} /> : null}
    </View>
  );
}

/** 思考过程的正文（思考中展开、答完再点开都用它） */
export function ReasoningText({ text }: { text: string }) {
  return (
    <Text selectable style={styles.reasoning}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { gap: theme.spacing.xxs },
  // 最小高度固定：文字晚两秒出现时整行不跳
  working: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: theme.spacing.xs, minHeight: 28 },
  text: { ...theme.typography.subtext1, color: theme.colors.textSecondary },
  reasoning: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
    borderLeftWidth: 2,
    borderLeftColor: theme.colors.border,
    paddingLeft: theme.spacing.sm,
  },
}));
