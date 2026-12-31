/**
 * 参考版自绘的 SVG 图标（m2069 汇总导出）。路径原样取自各模块，不要手改。
 * - m2084 HomeIcon / m2098 ShopIcon：focused 时 fill 用 color，否则 none
 * - m2096 SearchIcon、m2076 CloseIcon、m2075 ClockIcon、m2095 PlusIcon、m2073 ChevronLeftIcon、
 *   m3467 Zap、m2100 StackIcon
 * - ChatTabIcon：本版自有（2026-11-17 底栏消息），图形取m3016 ContactUsIcon
 */
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useUnistyles } from 'react-native-unistyles';

type IconProps = { size?: number; color?: string; focused?: boolean };

const HOME_PATH =
  'M3 12.23V16.2C3 17.88 3 18.72 3.33 19.36C3.61 19.93 4.07 20.39 4.64 20.67C5.28 21 6.12 21 7.8 21H16.2C17.88 21 18.72 21 19.36 20.67C19.93 20.39 20.39 19.93 20.67 19.36C21 18.72 21 17.88 21 16.2V12.23C21 11.36 21 10.93 20.89 10.53C20.79 10.17 20.62 9.84 20.40 9.54C20.15 9.21 19.80 8.94 19.11 8.42L14.91 5.22C13.87 4.42 13.35 4.03 12.77 3.87C12.27 3.74 11.73 3.74 11.23 3.87C10.65 4.03 10.13 4.42 9.09 5.22L4.89 8.42C4.20 8.94 3.85 9.21 3.60 9.54C3.38 9.84 3.21 10.17 3.11 10.53C3 10.93 3 11.36 3 12.23Z';

/** m2084 */
export function HomeIcon({ size = 24, color, focused = false }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={HOME_PATH} fill={focused ? color : 'none'} stroke={color} strokeWidth="1.75" strokeLinecap="round" />
    </Svg>
  );
}

/** m2098 */
export function ShopIcon({ size = 24, color, focused = false }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M17.43 21.25H6.56C5.34 21.25 4.41 20.16 4.58 18.96L5.99 9.46C6.14 8.48 6.98 7.75 7.97 7.75H16.02C17.01 7.75 17.85 8.48 18 9.46L19.41 18.96C19.58 20.16 18.65 21.25 17.43 21.25Z"
        fill={focused ? color : 'none'}
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <Path d="M15.2 7.75V6C15.2 4.21 13.75 2.75 11.95 2.75C10.16 2.75 8.7 4.21 8.7 6V7.75" stroke={color} strokeWidth="1.75" strokeLinecap="round" />
    </Svg>
  );
}

const CHAT_BUBBLE_PATH =
  'M3.5 8.8C3.5 7.12 3.5 6.28 3.83 5.64C4.11 5.07 4.57 4.61 5.14 4.33C5.78 4 6.62 4 8.3 4H15.7C17.38 4 18.22 4 18.86 4.33C19.43 4.61 19.89 5.07 20.17 5.64C20.5 6.28 20.5 7.12 20.5 8.8V10.75V12.7C20.5 14.38 20.5 15.22 20.17 15.86C19.89 16.43 19.43 16.89 18.86 17.17C18.22 17.5 17.38 17.5 15.7 17.5H15L12 20.5L9 17.5H8.3C6.62 17.5 5.78 17.5 5.14 17.17C4.57 16.89 4.11 16.43 3.83 15.86C3.5 15.22 3.5 14.38 3.5 12.7V10.75V8.8Z';

/**
 * 底栏消息（Chat）标签图标，图形同设置页 Contact us（m3016 ContactUsIcon）。
 * focused：气泡用 color 实心，三个点挖空成背景色（浅色主题即黑底白点）；否则描边气泡 + 实心点（同 ContactUsIcon）。
 */
export function ChatTabIcon({ size = 24, color, focused = false }: IconProps) {
  const { theme } = useUnistyles();
  const dotColor = focused ? theme.colors.surfacePage : color;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={CHAT_BUBBLE_PATH} fill={focused ? color : 'none'} stroke={color} strokeWidth="1.75" strokeLinecap="square" strokeLinejoin="round" />
      <Circle cx="8" cy="10.75" r="1.12" fill={dotColor} />
      <Circle cx="12" cy="10.75" r="1.12" fill={dotColor} />
      <Circle cx="16" cy="10.75" r="1.12" fill={dotColor} />
    </Svg>
  );
}

/** m2096：focused 时中间实心圆点 */
export function SearchIcon({ size = 24, color, focused = false }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="10.75" cy="10.75" r="7.5" stroke={color} strokeWidth="1.754" />
      <Path d="M20.25 20.25L16 16" stroke={color} strokeWidth="1.75" />
      {focused ? (
        <>
          <Circle cx="10.75" cy="10.75" r="4" fill={color} stroke={color} strokeWidth="1.75" />
          <Path d="M19.5 19.5L16.5 16.5" stroke={color} strokeWidth="1.75" strokeLinecap="square" />
        </>
      ) : null}
    </Svg>
  );
}

/** m2076 */
export function CloseIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 5L19 19M19 5L5 19" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** m2073 ChevronLeftIcon（ScreenHeader 的返回按钮） */
export function ChevronLeftIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M14.75 19.75L7 12L14.75 4.25" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
    </Svg>
  );
}

/** m2095 PlusIcon */
export function PlusIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3V21M3 12H21" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** m2075 ClockIcon */
export function ClockIcon({ size = 24, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9.875" stroke={color} strokeWidth="1.75" />
      <Path d="M12 6.75V12H7.75" stroke={color} strokeWidth="1.75" strokeLinecap="square" strokeLinejoin="round" />
    </Svg>
  );
}

/** m3467 Zap：viewBox 15×19，高度取 size，宽度按比例 */
export function Zap({ size = 19, color }: Omit<IconProps, 'focused'>) {
  return (
    <Svg width={(size * 15) / 19} height={size} viewBox="0 0 15 19" fill="none">
      <Path
        d="M8.35 0C8.45 0 8.54 0.02 8.64 0.06C8.94 0.20 9.11 0.54 9.05 0.87L7.94 7.01H14.29C14.56 7.01 14.80 7.17 14.92 7.42C15.05 7.67 15.02 7.97 14.86 8.19L7.22 18.70C7.02 18.98 6.67 19.08 6.36 18.94C6.06 18.80 5.89 18.46 5.95 18.13L7.06 11.99H0.71C0.44 11.99 0.20 11.83 0.08 11.58C-0.05 11.33 -0.02 11.03 0.14 10.81L7.78 0.30C7.92 0.10 8.13 0 8.35 0Z"
        fill={color}
      />
    </Svg>
  );
}

/** m2100 StackIcon：多元素卡片右上角的叠放标记，默认 14 */
export function StackIcon({ size = 14, color = '#FFFFFF' }: Omit<IconProps, 'focused'>) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Path d="M5 6.5A1.5 1.5 0 0 1 6.5 5h6A1.5 1.5 0 0 1 14 6.5v6a1.5 1.5 0 0 1-1.5 1.5h-6A1.5 1.5 0 0 1 5 12.5v-6Z" fill={color} />
      <Path d="M3.5 2A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11V6.5a3 3 0 0 1 3-3H11A1.5 1.5 0 0 0 9.5 2h-6Z" fill={color} />
    </Svg>
  );
}

/** m2094 PlayIcon：视频元素右上角，默认 14，白色 */
export function PlayIcon({ size = 14, color = '#FFFFFF' }: Omit<IconProps, 'focused'>) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Path d="M3 3.732a1.5 1.5 0 0 1 2.305-1.265l6.706 4.267a1.5 1.5 0 0 1 0 2.531l-6.706 4.268A1.5 1.5 0 0 1 3 12.267V3.732Z" fill={color} />
    </Svg>
  );
}

/** m2089 MuteIcon：视频点按切到静音时的反馈图标（VideoScrubber 传 24、白色），viewBox 24 */
export function MuteIcon({ size = 24, color = '#FFFFFF' }: Omit<IconProps, 'focused'>) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <MutePaths color={color} />
    </Svg>
  );
}

function MutePaths({ color }: { color: string }) {
  return (
    <>
      <Path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.77 9.12H8C7.38 9.12 6.88 9.63 6.88 10.25V13.75C6.88 14.37 7.38 14.87 8 14.87H11.34L11.59 15.10L15.12 18.28V14.78L16.88 16.33V20.25C16.88 20.60 16.67 20.91 16.36 21.05C16.04 21.19 15.67 21.13 15.41 20.90L10.66 16.62H8C6.41 16.62 5.12 15.34 5.12 13.75V10.25C5.13 9.01 5.91 7.96 7.00 7.56L8.77 9.12ZM15.41 3.10C15.67 2.87 16.04 2.81 16.36 2.95C16.67 3.09 16.87 3.40 16.88 3.75V13.15L15.12 11.60V5.71L11.84 8.67L10.37 7.37H10.66L15.41 3.10Z"
        fill={color}
      />
      <Path d="M3 4L21 20" stroke={color} strokeWidth="1.75" />
    </>
  );
}

/** m2103 UnmuteIcon：视频点按取消静音时的反馈图标（24、白色），viewBox 24 */
export function UnmuteIcon({ size = 24, color = '#FFFFFF' }: Omit<IconProps, 'focused'>) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <UnmutePaths color={color} />
    </Svg>
  );
}

function UnmutePaths({ color }: { color: string }) {
  return (
    <>
      <Path
        d="M7 8.25V9.12H7.34L7.59 8.90L7 8.25ZM12 3.75H12.88C12.88 3.40 12.67 3.09 12.36 2.95C12.04 2.81 11.67 2.87 11.41 3.10L12 3.75ZM12 20.25L11.41 20.90C11.67 21.13 12.04 21.19 12.36 21.05C12.67 20.91 12.88 20.60 12.88 20.25H12ZM7 15.75L7.59 15.10L7.34 14.88H7V15.75ZM4 8.25V9.12H7V8.25V7.38H4V8.25ZM7 8.25L7.59 8.90L12.59 4.40L12 3.75L11.41 3.10L6.41 7.60L7 8.25ZM12 3.75H11.12V20.25H12H12.88V3.75H12ZM12 20.25L12.59 19.60L7.59 15.10L7 15.75L6.41 16.40L11.41 20.90L12 20.25ZM7 15.75V14.88H4V15.75V16.62H7V15.75ZM2 13.75H2.88V10.25H2H1.12V13.75H2ZM4 15.75V14.88C3.38 14.88 2.88 14.37 2.88 13.75H2H1.12C1.12 15.34 2.41 16.62 4 16.62V15.75ZM4 8.25V7.38C2.41 7.38 1.12 8.66 1.12 10.25H2H2.88C2.88 9.63 3.38 9.12 4 9.12V8.25Z"
        fill={color}
      />
      <Path d="M15.89 8.11C16.88 9.11 17.50 10.48 17.50 12C17.50 13.52 16.88 14.89 15.89 15.89" stroke={color} strokeWidth="1.75" />
      <Path d="M19.07 4.93C20.88 6.74 22.00 9.24 22.00 12C22.00 14.76 20.88 17.26 19.07 19.07" stroke={color} strokeWidth="1.75" />
    </>
  );
}

/** 时间线滚动时圆底和喇叭一起绘制。24 的路径缩到 16，居中放进直径 26 的圆。 */
export function VideoSoundIcon({ muted }: { muted: boolean }) {
  return (
    <Svg width={26} height={26} viewBox="0 0 26 26" fill="none" pointerEvents="none">
      <Circle cx={13} cy={13} r={13} fill="#000000" fillOpacity={0.4} />
      <G transform="translate(5 5) scale(0.666667)">{muted ? <MutePaths color="#FFFFFF" /> : <UnmutePaths color="#FFFFFF" />}</G>
    </Svg>
  );
}

/** m2091 PauseIcon：暂停（视频页评论面板上沿的暂停钮），viewBox 24 */
export function PauseIcon({ size = 24, color = '#FFFFFF' }: Omit<IconProps, 'focused'>) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="7" y="6.96429" width="4" height="10" rx="0.888889" fill={color} />
      <Rect x="13" y="7" width="4" height="10" rx="0.888889" fill={color} />
    </Svg>
  );
}

/** m2104 VerifiedBadgeIcon：默认 16，viewBox 18 */
export function VerifiedBadgeIcon({ size = 16, color }: Omit<IconProps, 'focused'>) {
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Path
        d="M9 1.59C10.39 1.59 11.6 2.41 12.15 3.61C12.24 3.6 12.34 3.59 12.43 3.59C14.32 3.59 15.89 5.12 15.89 7.04C15.89 7.77 15.67 8.44 15.28 9C15.67 9.55 15.89 10.22 15.89 10.95C15.89 12.88 14.32 14.4 12.43 14.4C12.34 14.4 12.24 14.4 12.16 14.39C11.61 15.59 10.39 16.41 9 16.41C7.61 16.41 6.4 15.59 5.85 14.4H5.57C3.68 14.4 2.11 12.88 2.11 10.96C2.11 10.23 2.33 9.55 2.72 9C2.33 8.45 2.11 7.77 2.11 7.04C2.11 5.12 3.68 3.59 5.57 3.59C5.66 3.59 5.76 3.6 5.85 3.61C6.4 2.41 7.61 1.59 9 1.59ZM10.92 5.8C9.7 7.22 8.6 8.69 7.61 10.25L6.28 8.97L5.67 9.61L5.07 10.24L7.18 12.26C7.37 12.44 7.63 12.53 7.9 12.49C8.16 12.46 8.4 12.3 8.53 12.07C9.62 10.26 10.85 8.56 12.24 6.95L10.92 5.8Z"
        fill={color}
      />
    </Svg>
  );
}

/** m2074 ChevronRightIcon：默认 18，viewBox 18 */
export function ChevronRightIcon({ size = 18, color }: Omit<IconProps, 'focused'>) {
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18" fill="none">
      <Path d="M7.25 3.25L13 9L7.25 14.75" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
    </Svg>
  );
}
