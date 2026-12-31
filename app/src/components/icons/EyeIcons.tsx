/**
 * 对应m2077 EyeOffIcon / m2078 EyeOnIcon（不是 lucide，是自绘的）。
 * 路径原样取自参考版；默认 size 24、color textPrimary。
 */
import Svg, { Circle, Path } from 'react-native-svg';
import { useUnistyles } from 'react-native-unistyles';

const EYE_OFF_SLASH = 'M3 3L21 21';
const EYE_OFF_BODY =
  'M4.90 8.61C4.06 9.55 3.26 10.68 2.50 12C5.30 16.90 8.75 19.12 12 19.12C12.94 19.12 13.89 18.94 14.84 18.56L16.17 19.88C14.82 20.54 13.42 20.87 12 20.88C7.76 20.88 3.73 17.90 0.73 12.42C0.59 12.16 0.59 11.84 0.73 11.58C1.62 9.95 2.61 8.54 3.66 7.37L4.90 8.61ZM12 3.12C16.24 3.13 20.27 6.10 23.27 11.58C23.41 11.84 23.41 12.16 23.27 12.42C22.38 14.05 21.39 15.45 20.34 16.63L19.10 15.39C19.94 14.45 20.74 13.32 21.50 12C18.70 7.10 15.25 4.88 12 4.88C11.06 4.88 10.11 5.06 9.16 5.44L7.83 4.12C9.17 3.46 10.58 3.12 12 3.12ZM12.62 16.33C12.42 16.36 12.21 16.38 12 16.38C9.58 16.38 7.62 14.42 7.62 12C7.62 11.79 7.64 11.58 7.67 11.38L12.62 16.33ZM12 7.62C14.42 7.63 16.38 9.58 16.38 12C16.38 12.21 16.36 12.42 16.33 12.62L11.38 7.67C11.58 7.64 11.79 7.62 12 7.62Z';
const EYE_ON_BODY = 'M1.5 12C7.33 1.33 16.67 1.33 22.5 12C16.67 22.67 7.33 22.67 1.5 12Z';

export type EyeIconProps = { size?: number; color?: string };

export function EyeOffIcon({ size = 24, color }: EyeIconProps) {
  const { theme } = useUnistyles();
  const stroke = color ?? theme.colors.textPrimary;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={EYE_OFF_SLASH} stroke={stroke} strokeWidth="1.75" />
      <Path fillRule="evenodd" clipRule="evenodd" d={EYE_OFF_BODY} fill={stroke} />
    </Svg>
  );
}

export function EyeOnIcon({ size = 24, color }: EyeIconProps) {
  const { theme } = useUnistyles();
  const stroke = color ?? theme.colors.textPrimary;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={EYE_ON_BODY} stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" />
      <Circle cx="12" cy="12" r="3.5" stroke={stroke} strokeWidth="1.75" />
    </Svg>
  );
}
