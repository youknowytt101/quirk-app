/**
 * 2026-11-25 用户要求加的社交账号图标（本版自有，参考版没有）：Facebook、Telegram、QQ、与你。
 * 和 WeChatIcon 一样单色填充、16×16 画布，镂空部分用遮罩挖，同屏多个时遮罩 id 用 useId 区分。
 * Facebook 圆底挖 f、Telegram 圆底挖纸飞机是按标志手画的简化版；QQ 用 Simple Icons 的官方剪影；
 * 与你（yuni，云存储 IM）后面一个气泡、前面一个带尾巴的气泡挖笑脸。
 */
import { useId } from 'react';
import Svg, { Circle, Defs, G, Mask, Path, Rect } from 'react-native-svg';

type Props = { size?: number; color?: string };

/** useId 带冒号，url(#…) 里不能用 */
function useMaskId(prefix: string) {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

export function FacebookIcon({ size = 24, color = '#0D0D0D' }: Props) {
  const mask = useMaskId('fb');
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Defs>
        <Mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="16" height="16">
          <Rect x="0" y="0" width="16" height="16" fill="#FFFFFF" />
          <Path
            d="M10.9 5.3H9.7C9.2 5.3 9.0 5.6 9.0 6.1V7.4H10.9L10.6 9.3H9.0V16H6.9V9.3H5.4V7.4H6.9V5.8C6.9 4.2 7.8 3.3 9.3 3.3C10.0 3.3 10.6 3.4 10.9 3.4Z"
            fill="#000000"
          />
        </Mask>
      </Defs>
      <Circle cx="8" cy="8" r="7.5" fill={color} mask={`url(#${mask})`} />
    </Svg>
  );
}

export function TelegramIcon({ size = 24, color = '#0D0D0D' }: Props) {
  const mask = useMaskId('tg');
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Defs>
        <Mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="16" height="16">
          <Rect x="0" y="0" width="16" height="16" fill="#FFFFFF" />
          <Path
            d="M3.5 7.8L11.6 4.6C12.0 4.45 12.35 4.7 12.25 5.2L10.9 11.5C10.8 11.95 10.5 12.05 10.15 11.85L8.2 10.4L7.25 11.3C7.15 11.4 7.0 11.5 6.8 11.5L6.95 9.35L10.65 6.0C10.85 5.8 10.6 5.7 10.35 5.9L5.8 8.75L3.85 8.15C3.4 8.0 3.4 7.85 3.5 7.8Z"
            fill="#000000"
          />
        </Mask>
      </Defs>
      <Circle cx="8" cy="8" r="7.5" fill={color} mask={`url(#${mask})`} />
    </Svg>
  );
}

/**
 * QQ：Simple Icons「Tencent QQ」企鹅剪影（simple-icons 13.21.0 icons/tencentqq.svg，CC0），原样 24×24 路径。
 * 2026-11-25 用户说之前手画的企鹅不对，按官方标志换掉。
 */
export function QQIcon({ size = 24, color = '#0D0D0D' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={QQ_PATH} fill={color} />
    </Svg>
  );
}

const QQ_PATH =
  'M21.395 15.035a40 40 0 0 0-.803-2.264l-1.079-2.695c.001-.032.014-.562.014-.836C19.526 4.632 17.351 0 12 0S4.474 4.632 4.474 9.241c0 .274.013.804.014.836l-1.08 2.695a39 39 0 0 0-.802 2.264c-1.021 3.283-.69 4.643-.438 4.673.54.065 2.103-2.472 2.103-2.472 0 1.469.756 3.387 2.394 4.771-.612.188-1.363.479-1.845.835-.434.32-.379.646-.301.778.343.578 5.883.369 7.482.189 1.6.18 7.14.389 7.483-.189.078-.132.132-.458-.301-.778-.483-.356-1.233-.646-1.846-.836 1.637-1.384 2.393-3.302 2.393-4.771 0 0 1.563 2.537 2.103 2.472.251-.03.581-1.39-.438-4.673';

/** 与你：后面的气泡被前面的气泡外扩一圈挖开，前面的气泡挖笑脸 */
export function YuniIcon({ size = 24, color = '#0D0D0D' }: Props) {
  const backMask = useMaskId('yn-back');
  const frontMask = useMaskId('yn-front');
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Defs>
        <Mask id={backMask} maskUnits="userSpaceOnUse" x="0" y="0" width="16" height="16">
          <Rect x="0" y="0" width="16" height="16" fill="#FFFFFF" />
          <Rect x="3.6" y="3.6" width="12.2" height="11.2" rx="3.6" fill="#000000" />
        </Mask>
        <Mask id={frontMask} maskUnits="userSpaceOnUse" x="0" y="0" width="16" height="16">
          <Rect x="0" y="0" width="16" height="16" fill="#FFFFFF" />
          <Path d="M7.6 9.6Q9.7 11.6 11.8 9.6" stroke="#000000" strokeWidth="1.1" strokeLinecap="round" fill="none" />
        </Mask>
      </Defs>
      <G mask={`url(#${backMask})`}>
        <Rect x="0.5" y="1.2" width="9.2" height="8.0" rx="2.8" fill={color} />
        <Path d="M1.6 7.6L0.4 10.4L3.6 8.6Z" fill={color} />
      </G>
      <G mask={`url(#${frontMask})`}>
        <Rect x="4.4" y="4.4" width="10.6" height="9.6" rx="3.0" fill={color} />
        <Path d="M13.6 11.2L15.6 13.4L12.4 13.2Z" fill={color} />
      </G>
    </Svg>
  );
}
