/**
 * 笔记编辑器格式栏图标（m3044 editorOptions 用的 m2134 图标表：lucide 的 Heading1 m2147、Heading2 m2148、Bold m2139、
 * Italic m2150、List m2151、Underline m2155；m2136 默认 24 / strokeWidth 2 / 圆头圆角）。路径照参考版。
 */
import Svg, { Line, Path } from 'react-native-svg';

type Props = { size?: number; color?: string };

function LucideSvg({ size = 24, color = '#0D0D0D', children }: Props & { children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  );
}

export function Heading1Icon(props: Props) {
  return (
    <LucideSvg {...props}>
      <Path d="M4 12h8" />
      <Path d="M4 18V6" />
      <Path d="M12 18V6" />
      <Path d="m17 12 3-2v8" />
    </LucideSvg>
  );
}

export function Heading2Icon(props: Props) {
  return (
    <LucideSvg {...props}>
      <Path d="M4 12h8" />
      <Path d="M4 18V6" />
      <Path d="M12 18V6" />
      <Path d="M21 18h-4c0-4 4-3 4-6 0-1.5-2-2.5-4-1" />
    </LucideSvg>
  );
}

export function BoldIcon(props: Props) {
  return (
    <LucideSvg {...props}>
      <Path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8" />
    </LucideSvg>
  );
}

export function ItalicIcon(props: Props) {
  return (
    <LucideSvg {...props}>
      <Line x1="19" x2="10" y1="4" y2="4" />
      <Line x1="14" x2="5" y1="20" y2="20" />
      <Line x1="15" x2="9" y1="4" y2="20" />
    </LucideSvg>
  );
}

export function ListIcon(props: Props) {
  return (
    <LucideSvg {...props}>
      <Path d="M3 5h.01" />
      <Path d="M3 12h.01" />
      <Path d="M3 19h.01" />
      <Path d="M8 5h13" />
      <Path d="M8 12h13" />
      <Path d="M8 19h13" />
    </LucideSvg>
  );
}

export function UnderlineIcon(props: Props) {
  return (
    <LucideSvg {...props}>
      <Path d="M6 4v6a6 6 0 0 0 12 0V4" />
      <Line x1="4" x2="20" y1="20" y2="20" />
    </LucideSvg>
  );
}
