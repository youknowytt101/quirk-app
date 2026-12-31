/**
 * 页内标签栏，全应用统一用这一个（2026-12-23 用户要求：选中动效都用主页这套，标签平分整行、不挤在中间）。
 * 探索页的分类也用这个（同日用户要求，放在标题行里，见 pageWidth）；只有首页频道那一行用 ScrollableTopTabBar。两种样子（primary，用户定）：
 * - text（缺省）：名字一直在，选中的图标在名字左边从小长大、淡入
 * - icon：只有个人主页用（2026-12-22 用户要求「默认显示图标，选中时自然展开显示名字」）：平时只有图标，当前标签的名字在图标右边展开、淡入
 *
 * 两种样子的动效是同一份（Reveal + ease + 指示条），要调只改这个文件，别在页面里另写：
 * - 不垫任何底色做遮挡（2026-12-24 用户要求：原来用底色渐变遮，放在毛玻璃弹层上是一块黑）：放在什么底上都一样。
 *   图标按外框的宽缩放，任何时刻都装得下、切不到；名字靠淡入盖住切口
 * - 开合、颜色、指示条都按 pagerX 在 UI 线程现算，横滑时跟手。不靠 onLayout 量标签位置：宽度是动画直接改的，onLayout 报得晚
 * - 名字展开占掉的宽度由所有标签均摊（其余空间平分），长名字不会被自己那一格截断
 * - 指示条贴着「图标 + 名字」，在相邻两个标签之间插值
 * - hasMenu 的标签名字后面多一个向下箭头，当前就在这一页时再点它是开菜单（onMenuPress）；没有菜单的，再点当前标签走 onActivePress（一般是回顶）
 * 名字的自然宽度由一行看不见的文字量出来。
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { ChevronDownIcon } from './icons';

export const TAB_BAR_HEIGHT = 48;
const ICON_SIZE = 20;
const TITLE_GAP = 6;
/** 相邻两个名字至少隔这么多 */
const MIN_TAB_GAP = 12;
const CHEVRON_SIZE = 16;
const CHEVRON_GAP = 2;
/** 名字展开到这么多才开始显出来，之前只让位（切口最窄的时候看不见字） */
const TITLE_FADE_FROM = 0.3;

/** 量过的名字宽：页面重新进来时直接用，名字不用等量完才冒出来（2026-12-23） */
const measuredWidths = new Map<string, number>();

export type IconTab = {
  key: string;
  title: string;
  Icon: (props: { size: number; color: string }) => ReactNode;
  hasMenu?: boolean;
};

/** 展开时图标右边那一段的宽 */
const labelWidth = (titleWidth: number, hasMenu?: boolean) => TITLE_GAP + titleWidth + (hasMenu ? CHEVRON_GAP + CHEVRON_SIZE : 0);

type Props = {
  tabs: readonly IconTab[];
  pagerX: SharedValue<number>;
  /** 这一行的宽 */
  layoutWidth: number;
  /** 分页宽，不传就是 layoutWidth；这一行比页面窄时传（探索页夹在标题行两侧按钮中间） */
  pageWidth?: number;
  activeIndex: number;
  /** 点了别的标签 */
  onTabPress: (index: number) => void;
  /** 点了当前标签，且它 hasMenu */
  onMenuPress?: (index: number) => void;
  /** 点了当前标签，它没有菜单 */
  onActivePress?: () => void;
  /** 平时露名字还是图标（见文件头） */
  primary?: 'text' | 'icon';
  /** 每个标签的 testID = `${testIDPrefix}.${key}` */
  testIDPrefix: string;
};

/** 起步和停下都放缓；相邻两个标签一开一合加起来仍是 1，总宽不跳 */
const ease = (t: number) => {
  'worklet';
  return t * t * (3 - 2 * t);
};

/** 某一刻一个标签的位置：content = 一直露着的 + 展开的，slot = 整格 */
type Frame = { shown: number; slot: number; contentLeft: number; content: number };

export function ExpandingIconTabBar({
  tabs,
  pagerX,
  layoutWidth,
  pageWidth = layoutWidth,
  activeIndex,
  onTabPress,
  onMenuPress,
  onActivePress,
  primary = 'text',
  testIDPrefix,
}: Props) {
  const [titleWidths, setTitleWidths] = useState<Record<string, number>>(() => Object.fromEntries(measuredWidths));
  /** text：名字加起来放不下一行时（文字长的语言、数字大），每个名字最多这么宽，超出的省略 */
  const maxTitle = useMemo(() => {
    const room = layoutWidth - ICON_SIZE - TITLE_GAP - MIN_TAB_GAP * tabs.length;
    const total = tabs.reduce((sum, tab) => sum + (titleWidths[tab.title] ?? 0), 0);
    return primary === 'text' && total > room ? Math.floor(room / tabs.length) : Number.MAX_SAFE_INTEGER;
  }, [tabs, titleWidths, layoutWidth, primary]);
  /** 每个标签平时的宽（base）和选中时多出来的宽（extra） */
  const widths = useMemo(
    () =>
      tabs.map((tab) => {
        const title = Math.min(titleWidths[tab.title] ?? 0, maxTitle);
        return primary === 'text' ? { base: title, extra: ICON_SIZE + TITLE_GAP } : { base: ICON_SIZE, extra: labelWidth(title, tab.hasMenu) };
      }),
    [tabs, titleWidths, primary, maxTitle],
  );

  const frames = useDerivedValue<Frame[]>(() => {
    const page = Math.min(Math.max(pagerX.get() / pageWidth, 0), widths.length - 1);
    const parts = widths.map(({ base, extra }, i) => {
      const shown = ease(1 - Math.min(Math.abs(page - i), 1));
      return { shown, content: base + extra * shown };
    });
    const spare = (layoutWidth - parts.reduce((sum, part) => sum + part.content, 0)) / parts.length;
    let left = 0;
    return parts.map(({ shown, content }) => {
      const frame = { shown, content, slot: content + spare, contentLeft: left + spare / 2 };
      left += frame.slot;
      return frame;
    });
  });

  const indicatorStyle = useAnimatedStyle(() => {
    const all = frames.get();
    const page = Math.min(Math.max(pagerX.get() / pageWidth, 0), all.length - 1);
    const from = all[Math.floor(page)]!;
    const to = all[Math.ceil(page)]!;
    const f = ease(page - Math.floor(page));
    return { left: from.contentLeft + (to.contentLeft - from.contentLeft) * f, width: from.content + (to.content - from.content) * f };
  });

  return (
    <View style={styles.row}>
      <View style={styles.measureClip} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        <View style={styles.measure}>
          {tabs.map(({ key, title }) => (
            <Text
              key={key}
              style={styles.title}
              numberOfLines={1}
              onLayout={(e) => {
                // 进一位：安卓上刚好等于文字宽会被省略号截掉
                const width = Math.ceil(e.nativeEvent.layout.width) + 1;
                measuredWidths.set(title, width);
                setTitleWidths((prev) => (prev[title] === width ? prev : { ...prev, [title]: width }));
              }}
            >
              {title}
            </Text>
          ))}
        </View>
      </View>
      {tabs.map((tab, index) => {
        const Content = primary === 'text' ? TextFirst : IconFirst;
        return (
          <TabSlot
            key={tab.key}
            title={tab.title}
            index={index}
            frames={frames}
            selected={index === activeIndex}
            onPress={() => {
              if (index !== activeIndex) onTabPress(index);
              else if (tab.hasMenu) onMenuPress?.(index);
              else onActivePress?.();
            }}
            testID={`${testIDPrefix}.${tab.key}`}
          >
            <Content tab={tab} index={index} frames={frames} titleWidth={Math.min(titleWidths[tab.title] ?? 0, maxTitle)} />
          </TabSlot>
        );
      })}
      <Animated.View style={[styles.indicator, indicatorStyle]} pointerEvents="none" />
    </View>
  );
}

type SlotProps = {
  title: string;
  index: number;
  frames: SharedValue<Frame[]>;
  selected: boolean;
  onPress: () => void;
  testID: string;
  children: ReactNode;
};

/** 一格：宽度跟手，点按区占满 */
function TabSlot({ title, index, frames, selected, onPress, testID, children }: SlotProps) {
  const slotStyle = useAnimatedStyle(() => ({ width: frames.get()[index]?.slot ?? 0 }));
  return (
    <Animated.View style={slotStyle}>
      {/* role 用 button：网页版手势库只认它（同 PostMedia） */}
      <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={title} onPress={onPress} style={styles.tab}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

type RevealProps = {
  /** 全展开的宽 */
  width: number;
  index: number;
  frames: SharedValue<Frame[]>;
  /** 跟着外框的宽整块缩放（图标用：框多宽它就多大，切不到）；不给是只淡入（文字缩放会发虚） */
  grow?: boolean;
  children: ReactNode;
};

/** 选中时展开的那一块，两种样子共用（见文件头）：外框跟着变宽，里面贴着左沿 */
function Reveal({ width, index, frames, grow = false, children }: RevealProps) {
  const clipStyle = useAnimatedStyle(() => ({ width: width * (frames.get()[index]?.shown ?? 0) }));
  const innerStyle = useAnimatedStyle(() => {
    const shown = frames.get()[index]?.shown ?? 0;
    return grow ? { opacity: shown, transform: [{ scale: shown }] } : { opacity: interpolate(shown, [TITLE_FADE_FROM, 1], [0, 1], 'clamp') };
  });
  return (
    <Animated.View style={[styles.clip, clipStyle]}>
      <Animated.View style={[styles.reveal, grow ? styles.grow : styles.revealTitle, { width }, innerStyle]}>{children}</Animated.View>
    </Animated.View>
  );
}

type ContentProps = { tab: IconTab; index: number; frames: SharedValue<Frame[]>; titleWidth: number };

/** 名字一直在，选中时图标在名字左边长出来 */
function TextFirst({ tab: { title, Icon }, index, frames, titleWidth }: ContentProps) {
  const { theme } = useUnistyles();
  const activeStyle = useAnimatedStyle(() => ({ opacity: frames.get()[index]?.shown ?? 0 }));
  return (
    <>
      <Reveal grow width={ICON_SIZE + TITLE_GAP} index={index} frames={frames}>
        <Icon size={ICON_SIZE} color={theme.colors.textPrimary} />
      </Reveal>
      <View style={{ width: titleWidth }}>
        <Text style={[styles.title, styles.titleIdle]} numberOfLines={1}>
          {title}
        </Text>
        <Animated.View style={[styles.activeTitle, activeStyle]} aria-hidden importantForAccessibility="no-hide-descendants">
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        </Animated.View>
      </View>
    </>
  );
}

/** 图标一直在，选中时名字在图标右边展开 */
function IconFirst({ tab: { title, Icon, hasMenu }, index, frames, titleWidth }: ContentProps) {
  const { theme } = useUnistyles();
  const activeIconStyle = useAnimatedStyle(() => ({ opacity: frames.get()[index]?.shown ?? 0 }));
  return (
    <>
      <View>
        <Icon size={ICON_SIZE} color={theme.colors.textTertiary} />
        <Animated.View style={[styles.activeIcon, activeIconStyle]}>
          <Icon size={ICON_SIZE} color={theme.colors.textPrimary} />
        </Animated.View>
      </View>
      <Reveal width={labelWidth(titleWidth, hasMenu)} index={index} frames={frames}>
        <Text style={[styles.title, { width: titleWidth }]} numberOfLines={1}>
          {title}
        </Text>
        {hasMenu ? <ChevronDownIcon size={CHEVRON_SIZE} color={theme.colors.textPrimary} /> : null}
      </Reveal>
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: { flexDirection: 'row', height: TAB_BAR_HEIGHT, overflow: 'hidden' },
  // 量名字用的那一行宽 1000，收在 0 大小的盒子里：直接放在行里的话，网页版点标签 / 键盘切焦点时浏览器会把整行横着滚走
  measureClip: { position: 'absolute', width: 0, height: 0, overflow: 'hidden' },
  measure: { position: 'absolute', width: 1000, alignItems: 'flex-start', opacity: 0 },
  tab: { height: TAB_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  activeIcon: { position: 'absolute', top: 0, left: 0 },
  clip: { alignSelf: 'stretch', overflow: 'hidden' },
  reveal: { position: 'absolute', top: 0, bottom: 0, left: 0, flexDirection: 'row', alignItems: 'center', gap: CHEVRON_GAP },
  revealTitle: { paddingLeft: TITLE_GAP },
  // 缩放贴左沿，和外框同一个起点
  grow: { transformOrigin: 'left center' },
  activeTitle: { position: 'absolute', top: 0, left: 0, right: 0 },
  title: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary },
  titleIdle: { color: theme.colors.textTertiary },
  indicator: { position: 'absolute', bottom: 0, height: 2, backgroundColor: theme.colors.actionPrimary },
}));
