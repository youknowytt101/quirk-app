/**
 * 【本版新增】聊天 C9 长按菜单用的图标（参考版没有对应图标，自绘；线宽 1.75、24 格，和 components/icons/SvgIcons 的描边图标一致）。
 * SvgIcons.tsx 是从参考版 SVG 自动生成的，不能手改，所以单放这里。
 */
import Svg, { Path, Rect } from 'react-native-svg';

type Props = { size?: number; color?: string };

/** 回复：向左弯的箭头 */
export function ReplyIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M9.5 6L4 11.5L9.5 17" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
      <Path d="M4.5 11.5H14C17.31 11.5 20 14.19 20 17.5V19" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
    </Svg>
  );
}

/** 转发：向右弯的箭头 */
export function ForwardIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M14.5 6L20 11.5L14.5 17" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
      <Path d="M19.5 11.5H10C6.69 11.5 4 14.19 4 17.5V19" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
    </Svg>
  );
}

/** 复制：两张叠着的卡片 */
export function CopyIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5" stroke={color} strokeWidth="1.75" />
      <Path d="M15.5 8.5V6.5C15.5 5.12 14.38 4 13 4H6.5C5.12 4 4 5.12 4 6.5V13C4 14.38 5.12 15.5 6.5 15.5H8.5" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}
