/**
 * 由参考版 SVG 自动生成（路径原样），不要手改。
 * 对应模块：m2073 ChevronLeftIcon、m2080 GearIcon、m1089 InstagramIcon、m2088 MoreIcon、m2093 PinIcon、m2095 PlusIcon、m2097 ShareIcon。
 */
import { fixedColors } from '@quirk/tokens/tokens';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

type Props = { size?: number; color?: string };

/** m2073 ChevronLeftIcon（默认 24） */
export function ChevronLeftIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M14.75 19.75L7 12L14.75 4.25" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
    </Svg>
  );
}

/** m2080 GearIcon（默认 24） */
export function GearIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth="1.75" />
      <Path
        d="M13.70 3.16L14.44 2.70C14.31 2.49 14.10 2.35 13.86 2.30L13.70 3.16ZM15.32 5.76L14.58 6.23C14.66 6.36 14.78 6.47 14.91 6.54L15.32 5.76ZM15.79 6.04L15.32 6.78C15.46 6.86 15.61 6.91 15.76 6.91L15.79 6.04ZM18.83 6.14L19.49 5.57C19.33 5.39 19.10 5.28 18.86 5.27L18.83 6.14ZM20.50 9.06L21.28 9.47C21.39 9.25 21.41 9.00 21.33 8.77L20.50 9.06ZM19.00 11.89L18.23 11.47C18.16 11.60 18.12 11.74 18.12 11.88L19.00 11.89ZM18.99 12.11L18.12 12.08C18.11 12.23 18.15 12.38 18.22 12.52L18.99 12.11ZM20.50 14.95L21.33 15.23C21.41 15.00 21.39 14.75 21.28 14.54L20.50 14.95ZM18.83 17.86L18.86 18.74C19.10 18.73 19.33 18.62 19.49 18.43L18.83 17.86ZM15.49 17.98L15.46 17.10C15.17 17.11 14.90 17.27 14.75 17.51L15.49 17.98ZM13.70 20.84L13.87 21.70C14.10 21.65 14.31 21.51 14.44 21.30L13.70 20.84ZM10.38 20.85L9.64 21.32C9.77 21.52 9.98 21.67 10.23 21.71L10.38 20.85ZM8.59 17.98L9.33 17.52C9.18 17.27 8.91 17.11 8.62 17.10L8.59 17.98ZM5.17 17.86L4.51 18.43C4.67 18.61 4.90 18.73 5.14 18.73L5.17 17.86ZM3.52 15.03L2.75 14.62C2.64 14.84 2.62 15.10 2.70 15.33L3.52 15.03ZM5.14 12.00L5.91 12.41C6.05 12.16 6.05 11.85 5.91 11.59L5.14 12.00ZM3.52 8.97L2.70 8.68C2.62 8.91 2.64 9.16 2.75 9.38L3.52 8.97ZM5.17 6.15L5.14 5.27C4.89 5.28 4.66 5.39 4.50 5.58L5.17 6.15ZM8.43 6.03L8.46 6.91C8.62 6.90 8.77 6.85 8.90 6.77L8.43 6.03ZM8.67 5.89L9.11 6.64C9.24 6.57 9.34 6.47 9.42 6.35L8.67 5.89ZM10.39 3.15L10.23 2.29C9.99 2.33 9.77 2.47 9.64 2.68L10.39 3.15ZM12 3V3.88C12.52 3.88 13.04 3.93 13.53 4.02L13.70 3.16L13.86 2.30C13.26 2.19 12.64 2.12 12 2.12V3ZM13.70 3.16L12.96 3.62L14.58 6.23L15.32 5.76L16.06 5.30L14.44 2.70L13.70 3.16ZM15.32 5.76L14.91 6.54C15.05 6.61 15.19 6.69 15.32 6.78L15.79 6.04L16.26 5.30C16.09 5.19 15.91 5.09 15.73 4.99L15.32 5.76ZM15.79 6.04L15.76 6.91L18.80 7.02L18.83 6.14L18.86 5.27L15.82 5.16L15.79 6.04ZM18.83 6.14L18.17 6.71C18.82 7.48 19.34 8.37 19.68 9.34L20.50 9.06L21.33 8.77C20.92 7.58 20.29 6.50 19.49 5.57L18.83 6.14ZM20.50 9.06L19.73 8.64L18.23 11.47L19.00 11.89L19.77 12.30L21.28 9.47L20.50 9.06ZM19.00 11.89L18.12 11.88C18.12 11.94 18.12 12.00 18.12 12.08L18.99 12.11L19.87 12.14C19.87 12.07 19.87 11.98 19.87 11.89L19.00 11.89ZM18.99 12.11L18.22 12.52L19.73 15.36L20.50 14.95L21.28 14.54L19.77 11.70L18.99 12.11ZM20.50 14.95L19.68 14.66C19.34 15.63 18.82 16.52 18.16 17.29L18.83 17.86L19.49 18.43C20.29 17.50 20.92 16.42 21.33 15.23L20.50 14.95ZM18.83 17.86L18.79 16.99L15.46 17.10L15.49 17.98L15.52 18.85L18.86 18.74L18.83 17.86ZM15.49 17.98L14.75 17.51L12.96 20.37L13.70 20.84L14.44 21.30L16.23 18.44L15.49 17.98ZM13.70 20.84L13.54 19.98C13.04 20.07 12.52 20.12 12 20.12V21V21.88C12.64 21.88 13.26 21.81 13.87 21.70L13.70 20.84ZM12 21V20.12C11.50 20.12 11.02 20.08 10.54 19.99L10.38 20.85L10.23 21.71C10.80 21.82 11.39 21.88 12 21.88V21ZM10.38 20.85L11.12 20.39L9.33 17.52L8.59 17.98L7.85 18.44L9.64 21.32L10.38 20.85ZM8.59 17.98L8.62 17.10L5.20 16.98L5.17 17.86L5.14 18.73L8.56 18.85L8.59 17.98ZM5.17 17.86L5.84 17.29C5.19 16.54 4.69 15.68 4.35 14.74L3.52 15.03L2.70 15.33C3.11 16.48 3.73 17.52 4.51 18.43L5.17 17.86ZM3.52 15.03L4.30 15.44L5.91 12.41L5.14 12.00L4.37 11.59L2.75 14.62L3.52 15.03ZM5.14 12.00L5.91 11.59L4.30 8.56L3.52 8.97L2.75 9.38L4.37 12.41L5.14 12.00ZM3.52 8.97L4.35 9.26C4.68 8.32 5.19 7.46 5.83 6.72L5.17 6.15L4.50 5.58C3.73 6.48 3.11 7.53 2.70 8.68L3.52 8.97ZM5.17 6.15L5.20 7.02L8.46 6.91L8.43 6.03L8.40 5.16L5.14 5.27L5.17 6.15ZM8.43 6.03L8.90 6.77C8.97 6.73 9.04 6.69 9.11 6.64L8.67 5.89L8.24 5.13C8.15 5.18 8.06 5.24 7.97 5.29L8.43 6.03ZM8.67 5.89L9.42 6.35L11.13 3.61L10.39 3.15L9.64 2.68L7.93 5.42L8.67 5.89ZM10.39 3.15L10.54 4.01C11.02 3.92 11.50 3.88 12 3.88V3V2.12C11.39 2.12 10.80 2.18 10.23 2.29L10.39 3.15Z"
        fill={color}
      />
    </Svg>
  );
}

/** m1089 InstagramIcon（默认 24） */
export function InstagramIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 4.21C14.54 4.21 14.84 4.22 15.84 4.27C16.44 4.27 17.04 4.38 17.60 4.59C18.02 4.75 18.39 4.99 18.69 5.31C19.01 5.61 19.25 5.98 19.41 6.40C19.61 6.96 19.73 7.56 19.73 8.16C19.78 9.16 19.79 9.46 19.79 12C19.79 14.54 19.78 14.84 19.73 15.84C19.73 16.44 19.61 17.04 19.41 17.60C19.25 18.01 19.01 18.38 18.69 18.69C18.38 19.01 18.01 19.25 17.60 19.41C17.04 19.61 16.44 19.73 15.84 19.73C14.84 19.78 14.54 19.79 12 19.79C9.46 19.79 9.16 19.78 8.16 19.73C7.56 19.73 6.96 19.62 6.40 19.41C5.98 19.25 5.61 19.01 5.31 18.69C4.99 18.39 4.75 18.02 4.59 17.60C4.38 17.04 4.27 16.44 4.27 15.84C4.22 14.84 4.21 14.54 4.21 12C4.21 9.46 4.22 9.16 4.27 8.16C4.27 7.56 4.38 6.96 4.59 6.40C4.75 5.98 4.99 5.61 5.31 5.31C5.61 4.99 5.98 4.75 6.40 4.59C6.96 4.38 7.56 4.27 8.16 4.27C9.16 4.22 9.46 4.21 12 4.21ZM12 2.5C9.42 2.5 9.10 2.51 8.08 2.56C7.30 2.57 6.52 2.72 5.78 3.00C5.14 3.24 4.57 3.61 4.09 4.10C3.61 4.57 3.24 5.14 3.00 5.78C2.72 6.52 2.57 7.30 2.56 8.08C2.51 9.10 2.5 9.42 2.5 12C2.5 14.58 2.51 14.90 2.56 15.92C2.57 16.70 2.72 17.48 3.00 18.22C3.24 18.86 3.61 19.43 4.10 19.91C4.57 20.39 5.14 20.76 5.78 21.00C6.52 21.28 7.30 21.43 8.08 21.44C9.10 21.49 9.42 21.5 12 21.5C14.58 21.5 14.90 21.49 15.92 21.44C16.70 21.43 17.48 21.28 18.22 21.00C18.85 20.76 19.43 20.38 19.91 19.91C20.38 19.43 20.76 18.85 21.00 18.22C21.28 17.48 21.43 16.70 21.44 15.92C21.49 14.90 21.5 14.58 21.5 12C21.5 9.42 21.49 9.10 21.44 8.08C21.43 7.30 21.28 6.52 21.00 5.78C20.76 5.14 20.39 4.57 19.90 4.09C19.43 3.61 18.86 3.24 18.22 3.00C17.48 2.72 16.70 2.57 15.92 2.56C14.90 2.51 14.58 2.5 12 2.5ZM12 7.12C11.04 7.12 10.09 7.41 9.29 7.94C8.49 8.48 7.86 9.24 7.49 10.13C7.12 11.02 7.03 12.01 7.22 12.95C7.40 13.90 7.87 14.77 8.55 15.45C9.23 16.13 10.10 16.60 11.05 16.78C11.99 16.97 12.98 16.88 13.87 16.51C14.76 16.14 15.52 15.51 16.06 14.71C16.59 13.91 16.88 12.96 16.88 12C16.88 10.71 16.36 9.47 15.45 8.55C14.53 7.64 13.29 7.12 12 7.12ZM12 15.17C11.37 15.17 10.76 14.98 10.24 14.63C9.72 14.29 9.31 13.79 9.07 13.21C8.83 12.63 8.77 12.00 8.89 11.38C9.02 10.77 9.32 10.20 9.76 9.76C10.20 9.32 10.77 9.02 11.38 8.89C12.00 8.77 12.63 8.83 13.21 9.07C13.79 9.31 14.29 9.72 14.63 10.24C14.98 10.76 15.17 11.37 15.17 12C15.17 12.84 14.83 13.65 14.24 14.24C13.65 14.83 12.84 15.17 12 15.17ZM17.07 5.79C16.85 5.79 16.63 5.86 16.44 5.98C16.25 6.11 16.10 6.28 16.02 6.49C15.93 6.70 15.91 6.93 15.95 7.15C16.00 7.37 16.11 7.58 16.27 7.73C16.42 7.89 16.63 8.00 16.85 8.05C17.07 8.09 17.30 8.07 17.51 7.98C17.72 7.90 17.89 7.75 18.02 7.56C18.14 7.37 18.21 7.15 18.21 6.93C18.21 6.63 18.09 6.34 17.88 6.12C17.66 5.91 17.37 5.79 17.07 5.79Z"
        fill={color}
      />
    </Svg>
  );
}

/** m2088 MoreIcon（默认 24） */
export function MoreIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="2" fill={color} />
      <Circle cx="19" cy="12" r="2" fill={color} />
      <Circle cx="5" cy="12" r="2" fill={color} />
    </Svg>
  );
}

/** m2093 PinIcon（默认 24） */
export function PinIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6.31 13.98C6.31 12.43 7.55 10.80 9.60 10.05L9.85 6.69C8.78 6.08 7.90 5.39 7.52 4.90C7.33 4.65 7.24 4.40 7.24 4.18C7.24 3.74 7.58 3.41 8.10 3.41H15.90C16.42 3.41 16.76 3.74 16.76 4.18C16.76 4.40 16.67 4.65 16.48 4.90C16.09 5.39 15.22 6.08 14.15 6.69L14.39 10.05C16.45 10.80 17.68 12.43 17.68 13.98C17.68 14.60 17.27 15.01 16.61 15.01H12.64V18.43C12.64 19.55 12.18 20.48 12 20.48C11.82 20.48 11.35 19.55 11.35 18.43V15.01H7.39C6.73 15.01 6.31 14.60 6.31 13.98Z"
        fill={color}
      />
    </Svg>
  );
}

/** m2095 PlusIcon（默认 24） */
export function PlusIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3V21M3 12H21" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** m2097 ShareIcon（默认 24） */
export function ShareIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M8 6.75L12 2.75L16 6.75" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
      <Path d="M12 3.5V14" stroke={color} strokeWidth="1.75" />
      <Path
        d="M8.00 9.75C7.54 9.75 7.30 9.75 7.11 9.78C5.76 9.95 4.70 11.01 4.53 12.36C4.5 12.55 4.5 12.79 4.5 13.25L4.5 15.45C4.5 17.13 4.5 17.97 4.83 18.61C5.11 19.18 5.57 19.64 6.14 19.92C6.78 20.25 7.62 20.25 9.3 20.25H14.7C16.38 20.25 17.22 20.25 17.86 19.92C18.43 19.64 18.89 19.18 19.17 18.61C19.5 17.97 19.5 17.13 19.5 15.45V13.25C19.5 12.79 19.5 12.55 19.47 12.36C19.30 11.01 18.24 9.95 16.89 9.78C16.70 9.75 16.46 9.75 16 9.75"
        stroke={color}
        strokeWidth="1.75"
      />
    </Svg>
  );
}

/** m2077 EyeOffIcon */
export function EyeOffIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M3 3L21 21" stroke={color} strokeWidth="1.75" />
      <Path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M4.90 8.61C4.06 9.55 3.26 10.68 2.50 12C5.30 16.90 8.75 19.12 12 19.12C12.94 19.12 13.89 18.94 14.84 18.56L16.17 19.88C14.82 20.54 13.42 20.87 12 20.88C7.76 20.88 3.73 17.90 0.73 12.42C0.59 12.16 0.59 11.84 0.73 11.58C1.62 9.95 2.61 8.54 3.66 7.37L4.90 8.61ZM12 3.12C16.24 3.13 20.27 6.10 23.27 11.58C23.41 11.84 23.41 12.16 23.27 12.42C22.38 14.05 21.39 15.45 20.34 16.63L19.10 15.39C19.94 14.45 20.74 13.32 21.50 12C18.70 7.10 15.25 4.88 12 4.88C11.06 4.88 10.11 5.06 9.16 5.44L7.83 4.12C9.17 3.46 10.58 3.12 12 3.12ZM12.62 16.33C12.42 16.36 12.21 16.38 12 16.38C9.58 16.38 7.62 14.42 7.62 12C7.62 11.79 7.64 11.58 7.67 11.38L12.62 16.33ZM12 7.62C14.42 7.63 16.38 9.58 16.38 12C16.38 12.21 16.36 12.42 16.33 12.62L11.38 7.67C11.58 7.64 11.79 7.62 12 7.62Z"
        fill={color}
      />
    </Svg>
  );
}

/** m2087 MessageFilledIcon（分享面板 Message 按钮） */
export function MessageFilledIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719" fill={color} />
    </Svg>
  );
}

/**
 * 【本版专有】微信标志（两个对话气泡），分享面板「微信」按钮用；参考版没有。
 * eyeColor：气泡里四个眼睛的颜色（绿底按钮上传按钮底色，看起来是镂空）
 */
export function WeChatIcon({ size = 24, color = '#0D0D0D', eyeColor = fixedColors.brandWechat }: Props & { eyeColor?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 3C4.86 3 1.5 5.8 1.5 9.25c0 1.98 1.1 3.74 2.83 4.89L3.6 16.5l2.73-1.38c.84.24 1.74.38 2.67.38.26 0 .52-.01.77-.03A5.6 5.6 0 0 1 9.6 14c0-3.2 3.1-5.8 6.9-5.8.2 0 .4 0 .6.02C16.4 5.25 13.03 3 9 3Z"
        fill={color}
      />
      <Path
        d="M16.5 9.4c-3.2 0-5.8 2.1-5.8 4.7s2.6 4.7 5.8 4.7c.7 0 1.37-.1 2-.29l2.2 1.1-.6-1.95c1.36-.86 2.2-2.15 2.2-3.56 0-2.6-2.6-4.7-5.8-4.7Z"
        fill={color}
      />
      <Circle cx={6.3} cy={7.6} r={0.95} fill={eyeColor} />
      <Circle cx={11.4} cy={7.6} r={0.95} fill={eyeColor} />
      <Circle cx={14.6} cy={12.9} r={0.8} fill={eyeColor} />
      <Circle cx={18.4} cy={12.9} r={0.8} fill={eyeColor} />
    </Svg>
  );
}

/** m3053 ALargeIcon（新建面板 Note 图标） */
export function ALargeIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5.54 9.40C6.16 9.40 6.60 9.73 6.84 10.36L10.08 18.96C10.09 18.98 10.09 18.99 10.10 19H8.23L7.59 17.10H3.51L2.86 19H1.00C1.00 18.99 1.01 18.98 1.01 18.96L4.26 10.36C4.50 9.71 4.94 9.40 5.54 9.40ZM3.97 15.75H7.13L5.67 11.40H5.43L3.97 15.75Z"
        fill={color}
      />
      <Path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M16.76 5C17.42 5.00 17.85 5.32 18.09 5.96L22.99 18.96C22.99 18.98 23.00 18.99 23 19H20.97L19.86 15.91H13.65L12.54 19H10.54C10.54 18.99 10.54 18.98 10.54 18.98L15.44 5.95C15.67 5.31 16.11 5 16.76 5ZM14.21 14.35H19.29L16.78 7.32H16.72L14.21 14.35Z"
        fill={color}
      />
    </Svg>
  );
}

/** 相机（本版 2026-12-02 发帖页键盘工具条「拍照」；参考版没有这个图标，按同一套线宽画的） */
export function CameraIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.88 9C3.88 7.83 4.83 6.88 6 6.88H7.6C8.0 6.88 8.37 6.66 8.56 6.31L9.22 5.07C9.4 4.72 9.78 4.5 10.17 4.5H13.83C14.22 4.5 14.6 4.72 14.78 5.07L15.44 6.31C15.63 6.66 16.0 6.88 16.4 6.88H18C19.17 6.88 20.12 7.83 20.12 9V17C20.12 18.17 19.17 19.12 18 19.12H6C4.83 19.12 3.88 18.17 3.88 17V9Z"
        stroke={color}
        strokeWidth="1.75"
      />
      <Circle cx="12" cy="13" r="3.25" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** m3015 CameraRollIcon */
export function CameraRollIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20 7H19.12V17H20H20.88V7H20ZM17 20V19.12H7V20V20.88H17V20ZM4 17H4.88V7H4H3.12V17H4ZM7 4V4.88H17V4V3.12H7V4ZM4 7H4.88C4.88 5.83 5.83 4.88 7 4.88V4V3.12C4.86 3.12 3.12 4.86 3.12 7H4ZM7 20V19.12C5.83 19.12 4.88 18.17 4.88 17H4H3.12C3.12 19.14 4.86 20.88 7 20.88V20ZM20 17H19.12C19.12 18.17 18.17 19.12 17 19.12V20V20.88C19.14 20.88 20.88 19.14 20.88 17H20ZM20 7H20.88C20.88 4.86 19.14 3.12 17 3.12V4V4.88C18.17 4.88 19.12 5.83 19.12 7H20Z"
        fill={color}
      />
      <Path
        d="M19.86 15.06C19.35 14.75 19.05 14.59 18.68 14.53C18.41 14.49 18.13 14.49 17.86 14.53C17.43 14.60 17.08 14.81 16.38 15.25C15.68 15.69 15.34 15.90 14.91 15.97C14.64 16.01 14.35 16.01 14.08 15.97C13.65 15.90 13.30 15.69 12.60 15.25C11.91 14.81 11.56 14.60 11.13 14.53C10.86 14.49 10.57 14.49 10.30 14.53C9.87 14.60 9.52 14.81 8.83 15.25C8.13 15.69 7.78 15.90 7.35 15.97C7.08 16.01 6.79 16.01 6.53 15.97C6.09 15.90 5.75 15.69 5.05 15.25C4.71 15.04 4.46 14.88 4.23 14.76"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <Circle cx="14.5" cy="9.25" r="2" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** m3017 ContactsIcon */
export function ContactsIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="10.5" cy="9.5" r="1.5" stroke={color} strokeWidth="1.75" />
      <Path d="M7.5 16.5V15.25C7.5 14.28 8.28 13.5 9.25 13.5H11.75C12.72 13.5 13.5 14.28 13.5 15.25V16.5" stroke={color} strokeWidth="1.75" />
      <Path
        d="M17.25 4.25H6.75C5.09 4.25 3.75 5.59 3.75 7.25V16.75C3.75 18.41 5.09 19.75 6.75 19.75H17.25C18.91 19.75 20.25 18.41 20.25 16.75V7.25C20.25 5.59 18.91 4.25 17.25 4.25Z"
        stroke={color}
        strokeWidth="1.75"
      />
      <Circle cx="17" cy="9" r="1" fill={color} />
      <Circle cx="17" cy="12" r="1" fill={color} />
      <Circle cx="17" cy="15" r="1" fill={color} />
    </Svg>
  );
}

/** m3014 BellIcon */
export function BellIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15.25 17.25C15.25 19.18 13.79 20.75 12 20.75C10.21 20.75 8.75 19.18 8.75 17.25" stroke={color} strokeWidth="1.75" />
      <Path
        d="M6 9.25V9.98C6 11.29 5.55 12.56 4.74 13.58L4 14.5V17H20V14.5L19.26 13.58C18.45 12.56 18 11.29 18 9.98V9.25C18 5.94 15.31 3.25 12 3.25C8.69 3.25 6 5.94 6 9.25Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** m2079 FilterIcon */
export function FilterIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M14.25 4.75C12.73 4.75 11.5 5.98 11.5 7.5C11.5 9.02 12.73 10.25 14.25 10.25C15.77 10.25 17 9.02 17 7.5C17 5.98 15.77 4.75 14.25 4.75Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="square"
        strokeLinejoin="round"
      />
      <Path
        d="M9.75 13.75C8.23 13.75 7 14.98 7 16.5C7 18.02 8.23 19.25 9.75 19.25C11.27 19.25 12.5 18.02 12.5 16.5C12.5 14.98 11.27 13.75 9.75 13.75Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="square"
        strokeLinejoin="round"
      />
      <Path d="M11.5 7.5H4" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
      <Path d="M20 7.5H17" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
      <Path d="M20 16.5H12.50" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
      <Path d="M7 16.5H4" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
    </Svg>
  );
}

/** m2106 VoiceIcon */
export function VoiceIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 8V16" stroke={color} strokeWidth="1.75" />
      <Path d="M8 3V21" stroke={color} strokeWidth="1.75" />
      <Path d="M12 9V15" stroke={color} strokeWidth="1.75" />
      <Path d="M16 6V18" stroke={color} strokeWidth="1.75" />
      <Path d="M20 10V14" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** m2071 BlockedUserIcon */
export function BlockedUserIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.75" />
      <Path d="M6 18L18 6" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** m3016 ContactUsIcon */
export function ContactUsIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.5 8.8C3.5 7.12 3.5 6.28 3.83 5.64C4.11 5.07 4.57 4.61 5.14 4.33C5.78 4 6.62 4 8.3 4H15.7C17.38 4 18.22 4 18.86 4.33C19.43 4.61 19.89 5.07 20.17 5.64C20.5 6.28 20.5 7.12 20.5 8.8V10.75V12.7C20.5 14.38 20.5 15.22 20.17 15.86C19.89 16.43 19.43 16.89 18.86 17.17C18.22 17.5 17.38 17.5 15.7 17.5H15L12 20.5L9 17.5H8.3C6.62 17.5 5.78 17.5 5.14 17.17C4.57 16.89 4.11 16.43 3.83 15.86C3.5 15.22 3.5 14.38 3.5 12.7V10.75V8.8Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="square"
        strokeLinejoin="round"
      />
      <Circle cx="8" cy="10.75" r="1.12" fill={color} />
      <Circle cx="12" cy="10.75" r="1.12" fill={color} />
      <Circle cx="16" cy="10.75" r="1.12" fill={color} />
    </Svg>
  );
}

/** m2083 GroupIcon */
export function GroupIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="8.5" cy="7.75" r="2.75" stroke={color} strokeWidth="1.75" />
      <Circle cx="17" cy="8.25" r="2.25" stroke={color} strokeWidth="1.75" />
      <Path
        d="M3 20V18.8C3 17.12 3 16.28 3.33 15.64C3.61 15.07 4.07 14.61 4.64 14.33C5.28 14 6.12 14 7.8 14H9.2C10.88 14 11.72 14 12.36 14.33C12.93 14.61 13.39 15.07 13.67 15.64C14 16.28 14 17.12 14 18.8V20"
        stroke={color}
        strokeWidth="1.75"
      />
      <Path
        d="M16.20 13.12C17.03 13.12 17.70 13.12 18.24 13.17C18.80 13.21 19.29 13.31 19.76 13.55C20.49 13.92 21.08 14.51 21.45 15.24C21.69 15.71 21.79 16.20 21.83 16.76C21.88 17.30 21.88 17.97 21.88 18.80V19H20.12V18.80C20.12 17.95 20.12 17.36 20.09 16.90C20.05 16.45 19.98 16.21 19.89 16.04C19.69 15.64 19.36 15.31 18.96 15.11C18.79 15.02 18.55 14.95 18.10 14.91C17.69 14.88 17.18 14.88 16.48 14.88C16.23 14.23 15.86 13.64 15.41 13.12H16.20Z"
        fill={color}
      />
    </Svg>
  );
}

/** m2099 SignOutIcon */
export function SignOutIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15.25 7.25L20 12L15.25 16.75" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
      <Path d="M12 4H7C5.34 4 4 5.34 4 7V17C4 18.66 5.34 20 7 20H12" stroke={color} strokeWidth="1.75" />
      <Path d="M19.5 12H10" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** m2072 CheckIcon */
export function CheckIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6.35 13.00L10.36 16.85C12.48 13.30 14.88 10 17.60 6.85" stroke={color} strokeWidth="1.78" strokeLinejoin="round" />
    </Svg>
  );
}

/** m2081 GlobalIcon */
export function GlobalIcon({ size = 24, color = '#0D0D0D', muted = false }: Props & { muted?: boolean }) {
  // m2081：muted 时整体 opacity 0.2（编辑资料页 Website 栏左侧）
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" opacity={muted ? 0.2 : 1}>
      <Path d="M12 3V21" stroke={color} strokeWidth="1.5" strokeMiterlimit="10" />
      <Path d="M3 12H21" stroke={color} strokeWidth="1.5" strokeMiterlimit="10" />
      <Path
        d="M12 21C14.49 21 16.5 16.97 16.5 12C16.5 7.03 14.49 3 12 3C9.51 3 7.5 7.03 7.5 12C7.5 16.97 9.51 21 12 21Z"
        stroke={color}
        strokeWidth="1.5"
        strokeMiterlimit="10"
        strokeLinecap="square"
      />
      <Path
        d="M12 21C16.97 21 21 16.97 21 12C21 7.03 16.97 3 12 3C7.03 3 3 7.03 3 12C3 16.97 7.03 21 12 21Z"
        stroke={color}
        strokeWidth="1.5"
        strokeMiterlimit="10"
        strokeLinecap="square"
      />
    </Svg>
  );
}

/** m2090 OrganizeIcon */
export function OrganizeIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 4H18" stroke={color} strokeWidth="1.75" />
      <Path d="M4 7.5H20" stroke={color} strokeWidth="1.75" />
      <Path
        d="M20.57 12.95C20.72 12.28 20.79 11.95 20.70 11.69C20.63 11.46 20.47 11.26 20.26 11.14C20.03 11 19.69 11 19.01 11H4.99C4.31 11 3.97 11 3.74 11.14C3.53 11.26 3.37 11.46 3.30 11.69C3.21 11.95 3.28 12.28 3.43 12.95L4.16 16.24C4.46 17.58 4.61 18.25 4.97 18.75C5.29 19.20 5.72 19.54 6.22 19.76C6.79 20 7.48 20 8.85 20H15.15C16.52 20 17.21 20 17.78 19.76C18.28 19.54 18.71 19.20 19.03 18.75C19.39 18.25 19.54 17.58 19.84 16.24L20.57 12.95Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="square"
      />
    </Svg>
  );
}

/** m2198 MagicSearchIcon */
export function MagicSearchIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M16.41 2.48C16.34 2.26 16.14 2.1 15.9 2.1C15.66 2.1 15.46 2.26 15.39 2.48C14.78 4.49 14.29 4.98 12.28 5.59C12.06 5.66 11.9 5.86 11.9 6.1C11.9 6.34 12.06 6.54 12.28 6.61C14.29 7.22 14.78 7.71 15.39 9.72C15.46 9.94 15.66 10.1 15.9 10.1C16.14 10.1 16.34 9.94 16.41 9.72C17.02 7.71 17.51 7.22 19.52 6.61C19.74 6.54 19.9 6.34 19.9 6.1C19.9 5.86 19.74 5.66 19.52 5.59C17.51 4.98 17.02 4.49 16.41 2.48Z"
        fill={color}
      />
      <Path d="M20 20L16.5 16.5" stroke={color} strokeWidth="1.75" strokeLinecap="square" />
      <Path
        d="M10 3.04C6.07 3.41 3 6.72 3 10.75C3 15.03 6.47 18.5 10.75 18.5C14.6 18.5 17.8 15.69 18.4 12"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="square"
      />
    </Svg>
  );
}

/** m2070 AddUserIcon */
export function AddUserIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="7.5" r="3.5" stroke={color} strokeWidth="1.75" />
      <Path d="M5 21V18.25C5 16.04 6.79 14.25 9 14.25H12" stroke={color} strokeWidth="1.75" />
      <Path d="M14 17H18M22 17H18M18 17V13M18 17V21" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** 本版新增（参考版没有）：元素菜单「上传者主页」。按 AddUserIcon 的头和肩，去掉加号 */
export function UserIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="7.5" r="3.5" stroke={color} strokeWidth="1.75" />
      <Path d="M5 21V18.25C5 16.04 6.79 14.25 9 14.25H15C17.21 14.25 19 16.04 19 18.25V21" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** 本版新增（参考版没有）：首页左上角打开侧边栏的三道杠（参考版 MenuIcon m2086 是两道杠的拖动把手，另有） */
export function HamburgerIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 6.5H20M4 12H20M4 17.5H20" stroke={color} strokeWidth="1.75" strokeLinecap="round" />
    </Svg>
  );
}

/** m2172 ChevronUpIcon */
export function ChevronUpIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4.25 14.75L12 7L19.75 14.75" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
    </Svg>
  );
}

/** m2962 ErrorIcon */
export function ErrorIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 11 10" fill="none">
      <Path
        d="M1.39 9.37C0.53 9.37 0 8.75 0 7.99C0 7.75 0.06 7.51 0.20 7.29L3.97 0.69C4.23 0.23 4.69 0 5.16 0C5.62 0 6.08 0.23 6.35 0.69L10.13 7.29C10.25 7.51 10.32 7.75 10.32 7.99C10.32 8.75 9.79 9.37 8.94 9.37H1.39ZM5.17 6.03C5.44 6.03 5.60 5.87 5.61 5.57L5.68 3.12C5.69 2.82 5.47 2.61 5.16 2.61C4.84 2.61 4.63 2.82 4.64 3.12L4.71 5.58C4.72 5.86 4.88 6.03 5.17 6.03ZM5.17 7.71C5.49 7.71 5.76 7.47 5.76 7.15C5.76 6.83 5.49 6.59 5.17 6.59C4.83 6.59 4.57 6.83 4.57 7.15C4.57 7.47 4.84 7.71 5.17 7.71Z"
        fill={color}
      />
    </Svg>
  );
}

/** m2092 PencilIcon */
export function PencilIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <Path
        d="M11.46 4.38L5.53 10.31L5.53 10.31C5.02 10.81 4.77 11.06 4.57 11.35C4.40 11.61 4.25 11.89 4.15 12.18C4.03 12.51 3.97 12.86 3.85 13.56L3.33 16.67L6.44 16.15C7.14 16.03 7.49 15.97 7.82 15.85C8.11 15.75 8.39 15.60 8.65 15.43C8.94 15.23 9.19 14.98 9.69 14.47L9.69 14.47L15.63 8.54C16.78 7.39 16.78 5.53 15.63 4.38C14.47 3.22 12.61 3.22 11.46 4.38Z"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M11.04 5.21L14.79 8.96" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </Svg>
  );
}

/** m2963 SpotifyIcon */
export function SpotifyIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Path
        d="M8.00 0.5C3.86 0.5 0.5 3.86 0.5 8.00C0.5 12.14 3.86 15.5 8.00 15.5C12.14 15.5 15.50 12.14 15.50 8.00C15.50 3.86 12.14 0.5 8.00 0.5ZM11.44 11.32C11.31 11.54 11.02 11.61 10.80 11.47C9.04 10.40 6.82 10.15 4.21 10.75C3.96 10.81 3.71 10.65 3.65 10.40C3.59 10.15 3.75 9.89 4.00 9.84C6.86 9.18 9.31 9.47 11.28 10.67C11.51 10.81 11.57 11.10 11.44 11.32ZM12.36 9.27C12.19 9.55 11.83 9.64 11.55 9.47C9.54 8.23 6.46 7.87 4.08 8.59C3.77 8.69 3.44 8.51 3.35 8.20C3.26 7.89 3.43 7.57 3.74 7.47C6.46 6.65 9.85 7.05 12.17 8.47C12.44 8.64 12.53 9.00 12.36 9.27ZM12.44 7.15C10.02 5.71 6.03 5.58 3.72 6.28C3.35 6.39 2.96 6.18 2.85 5.81C2.74 5.44 2.95 5.05 3.32 4.94C5.97 4.13 10.37 4.29 13.15 5.94C13.49 6.14 13.60 6.57 13.40 6.90C13.20 7.24 12.77 7.35 12.44 7.15Z"
        fill={color}
      />
    </Svg>
  );
}

/** m2101 TikTokIcon */
export function TikTokIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Path
        d="M14.54 6.66C13.20 6.66 11.97 6.24 10.96 5.52V10.75C10.96 13.38 8.83 15.5 6.21 15.5C5.23 15.5 4.32 15.20 3.57 14.70C2.30 13.85 1.46 12.40 1.46 10.75C1.46 8.13 3.59 6.01 6.21 6.01C6.43 6.01 6.65 6.02 6.86 6.05V6.63L6.86 8.68C6.65 8.61 6.43 8.58 6.20 8.58C5.00 8.58 4.03 9.55 4.03 10.75C4.03 11.59 4.52 12.33 5.23 12.69C5.52 12.83 5.85 12.92 6.20 12.92C7.40 12.92 8.37 11.95 8.37 10.75V0.5H10.96V0.83C10.97 0.93 10.98 1.03 11.00 1.12C11.18 2.15 11.79 3.02 12.64 3.55C13.21 3.91 13.87 4.09 14.54 4.09L14.54 6.66Z"
        fill={color}
      />
    </Svg>
  );
}

/** m1202 XIcon */
export function XIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Path
        d="M12.05 1.64H14.20L9.49 7.03L15.04 14.36H10.69L7.29 9.91L3.40 14.36H1.24L6.29 8.60L0.97 1.64H5.42L8.49 5.70L12.05 1.64ZM11.29 13.07H12.49L4.77 2.86H3.49L11.29 13.07Z"
        fill={color}
      />
    </Svg>
  );
}

/** m2082 GridIcon */
export function GridIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="4" y="4" width="6" height="6" rx="1.6" stroke={color} strokeWidth="1.75" />
      <Rect x="14" y="4" width="6" height="6" rx="1.6" stroke={color} strokeWidth="1.75" />
      <Rect x="4" y="14" width="6" height="6" rx="1.6" stroke={color} strokeWidth="1.75" />
      <Rect x="14" y="14" width="6" height="6" rx="1.6" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** m2086 MenuIcon */
export function MenuIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 15.25H20" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
      <Path d="M4 8H20" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    </Svg>
  );
}

/** m2191 MoveIcon */
export function MoveIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.72 18.70C4.52 18.70 4.36 18.66 4.23 18.57C4.10 18.49 4.00 18.38 3.92 18.25C3.85 18.12 3.81 17.98 3.78 17.83C3.75 17.66 3.72 17.46 3.71 17.24C3.70 17.02 3.69 16.78 3.69 16.52C3.69 14.46 4.15 12.93 5.06 11.96C5.97 10.99 7.44 10.50 9.48 10.50H15.30L17.40 10.63L14.78 8.25L12.83 6.27C12.74 6.18 12.67 6.08 12.62 5.97C12.57 5.85 12.54 5.72 12.54 5.58C12.54 5.32 12.63 5.10 12.81 4.93C12.99 4.75 13.22 4.67 13.49 4.67C13.75 4.67 13.98 4.77 14.20 4.97L19.98 10.75C20.19 10.95 20.30 11.19 20.30 11.47C20.30 11.75 20.19 11.99 19.98 12.20L14.18 17.98C13.97 18.18 13.75 18.28 13.49 18.28C13.22 18.28 12.99 18.19 12.81 18.02C12.63 17.84 12.54 17.62 12.54 17.36C12.54 17.22 12.57 17.10 12.62 16.98C12.67 16.86 12.74 16.75 12.83 16.66L14.78 14.69L17.40 12.31L15.30 12.44H9.60C8.62 12.44 7.84 12.58 7.26 12.86C6.69 13.14 6.28 13.59 6.02 14.19C5.77 14.80 5.65 15.60 5.65 16.59C5.65 16.83 5.65 17.04 5.65 17.23C5.67 17.41 5.67 17.58 5.67 17.75C5.67 18.03 5.58 18.25 5.41 18.43C5.23 18.61 5.00 18.70 4.72 18.70Z"
        fill={color}
      />
    </Svg>
  );
}

/** m2102 TrashIcon */
export function TrashIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 4.5L5.35 15.35C5.40 16.99 5.43 17.80 5.76 18.42C6.06 18.97 6.51 19.41 7.07 19.69C7.70 20 8.52 20 10.15 20H13.85C15.48 20 16.30 20 16.93 19.69C17.49 19.41 17.94 18.97 18.24 18.42C18.57 17.80 18.60 16.99 18.65 15.35L19 4.5"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <Path d="M10 8V16" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
      <Path d="M14 8V16" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
      <Path d="M3 4H21" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
      <Path d="M9 3H15" stroke={color} strokeWidth="1.75" />
    </Svg>
  );
}

/** m2062 ChevronDownIcon */
export function ChevronDownIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4.25 9.25L12 17L19.75 9.25" stroke={color} strokeWidth="1.75" strokeLinejoin="round" />
    </Svg>
  );
}

/** m2085 LinkIcon */
export function LinkIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 12 12" fill="none">
      <Path
        d="M8.38 6.63L9 6.00C9.83 5.17 9.83 3.83 9 3.00C8.17 2.17 6.83 2.17 6 3.00L5.38 3.63"
        stroke={color}
        strokeWidth="0.75"
        strokeLinecap="square"
        strokeLinejoin="round"
      />
      <Path
        d="M3.62 5.38L3.00 6C2.17 6.83 2.17 8.17 3.00 9C3.83 9.83 5.17 9.83 6.00 9L6.62 8.38"
        stroke={color}
        strokeWidth="0.75"
        strokeLinecap="square"
        strokeLinejoin="round"
      />
      <Path d="M7.12 4.88L4.88 7.12" stroke={color} strokeWidth="0.75" strokeLinecap="square" strokeLinejoin="round" />
    </Svg>
  );
}

/** m2105 VerifiedProfileIcon */
/** 金色渐变（m2105 linearGradient #FFD824 → #DCAA00），不吃 color */
export function VerifiedProfileIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="1 0 24 24" fill="none">
      <Defs>
        <LinearGradient id="verifiedProfileGold" x1="8.5" y1="4.5" x2="17.5" y2="19.5" gradientUnits="userSpaceOnUse">
          <Stop stopColor="#FFD824" />
          <Stop offset="1" stopColor="#DCAA00" />
        </LinearGradient>
      </Defs>
      <Ellipse cx="13" cy="12" rx="6.75" ry="6.63" fill="white" />
      <Path
        d="M13 2.13C14.85 2.13 16.47 3.22 17.21 4.81C17.33 4.8 17.45 4.79 17.57 4.79C20.1 4.79 22.19 6.83 22.19 9.39C22.19 10.36 21.89 11.26 21.38 12C21.89 12.74 22.19 13.63 22.19 14.61C22.19 17.17 20.1 19.2 17.57 19.2C17.45 19.2 17.33 19.2 17.21 19.19C16.47 20.78 14.85 21.88 13 21.88C11.15 21.88 9.53 20.79 8.8 19.2H8.43C5.9 19.2 3.81 17.17 3.81 14.61C3.81 13.63 4.11 12.74 4.62 12C4.11 11.26 3.81 10.36 3.81 9.39C3.81 6.83 5.9 4.79 8.43 4.79C8.55 4.79 8.67 4.8 8.79 4.81C9.53 3.22 11.15 2.13 13 2.13Z"
        fill="url(#verifiedProfileGold)"
      />
      <Path d="M8.52 12.89L11.61 15.84C13.23 13.12 15.07 10.58 17.16 8.16" stroke="white" strokeWidth="1.75" strokeLinejoin="round" />
    </Svg>
  );
}

/** 投票（2026-12-04 发布页工具栏）：三条长短不一的横条 */
export function PollIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 12 12" fill="none">
      <Path d="M2.5 3.5H8.5M2.5 6H9.5M2.5 8.5H6.5" stroke={color} strokeWidth="0.75" strokeLinecap="round" />
    </Svg>
  );
}
