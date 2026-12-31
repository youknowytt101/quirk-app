/**
 * 对应m2136/m2137（lucide-react-native 的 createLucideIcon 和默认属性）。
 * 默认：size 24、strokeWidth 2、stroke currentColor、fill none、viewBox "0 0 24 24"、
 * strokeLinecap/strokeLinejoin round。
 */
import type { Ref } from 'react';
import Svg, { Circle, Path, Rect, type SvgProps } from 'react-native-svg';

export type IconNode = (
  | [tag: 'path', attrs: { d: string }]
  | [tag: 'circle', attrs: { cx: string; cy: string; r: string }]
  | [tag: 'rect', attrs: { x: string; y: string; width: string; height: string; rx?: string; ry?: string }]
)[];

export type LucideProps = SvgProps & {
  ref?: Ref<Svg>;
  size?: number;
  color?: string;
  strokeWidth?: number;
  absoluteStrokeWidth?: boolean;
};

export function createLucideIcon(name: string, nodes: IconNode) {
  function Icon({ ref, color = 'currentColor', size = 24, strokeWidth = 2, absoluteStrokeWidth, ...rest }: LucideProps) {
    const stroke = absoluteStrokeWidth ? (Number(strokeWidth) * 24) / Number(size) : strokeWidth;
    return (
      <Svg
        ref={ref}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...rest}
      >
        {nodes.map((node, index) =>
          node[0] === 'circle' ? (
            <Circle key={index} cx={node[1].cx} cy={node[1].cy} r={node[1].r} />
          ) : node[0] === 'rect' ? (
            <Rect key={index} x={node[1].x} y={node[1].y} width={node[1].width} height={node[1].height} rx={node[1].rx} ry={node[1].ry} />
          ) : (
            <Path key={index} d={node[1].d} />
          ),
        )}
      </Svg>
    );
  }
  Icon.displayName = name;
  return Icon;
}
