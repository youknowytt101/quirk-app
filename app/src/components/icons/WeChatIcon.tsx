/**
 * 微信图标：本版自有（参考版没有微信社交账号）。两个对话气泡，大的在左上、小的在右下，
 * 眼睛和两个气泡之间的缝用遮罩挖空，单色填充，和 SvgIcons 里的 Instagram / TikTok 等同一套用法。
 */
import { useId } from 'react';
import Svg, { Circle, Defs, Ellipse, G, Mask, Path, Rect } from 'react-native-svg';

type Props = { size?: number; color?: string };

export function WeChatIcon({ size = 24, color = '#0D0D0D' }: Props) {
  // 同屏多个图标时遮罩 id 不撞；useId 带冒号，url(#…) 里不能用
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bigMask = `wechat-big-${id}`;
  const smallMask = `wechat-small-${id}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Defs>
        <Mask id={bigMask} maskUnits="userSpaceOnUse" x="0" y="0" width="16" height="16">
          <Rect x="0" y="0" width="16" height="16" fill="#FFFFFF" />
          <Ellipse cx="10.9" cy="10.2" rx="5.6" ry="4.8" fill="#000000" />
          <Circle cx="4.3" cy="5.2" r="0.8" fill="#000000" />
          <Circle cx="8.3" cy="5.2" r="0.8" fill="#000000" />
        </Mask>
        <Mask id={smallMask} maskUnits="userSpaceOnUse" x="0" y="0" width="16" height="16">
          <Rect x="0" y="0" width="16" height="16" fill="#FFFFFF" />
          <Circle cx="9.4" cy="9.4" r="0.65" fill="#000000" />
          <Circle cx="12.4" cy="9.4" r="0.65" fill="#000000" />
        </Mask>
      </Defs>
      <G mask={`url(#${bigMask})`}>
        <Ellipse cx="6.3" cy="6.4" rx="5.8" ry="4.9" fill={color} />
        <Path d="M2.9 9.8L2.3 12.2L5.0 10.9Z" fill={color} />
      </G>
      <G mask={`url(#${smallMask})`}>
        <Ellipse cx="10.9" cy="10.2" rx="4.6" ry="3.8" fill={color} />
        <Path d="M13.8 12.9L14.3 14.9L12.1 13.7Z" fill={color} />
      </G>
    </Svg>
  );
}
