import Svg, { Polyline } from 'react-native-svg';

export type SparklineProps = {
  data: number[];
  color: string;
  width?: number;
  height?: number;
  strokeWidth?: number;
};

/** A tiny trend line for stat tiles — no axes, just the shape of the numbers. */
export function Sparkline({
  data,
  color,
  width = 56,
  height = 22,
  strokeWidth = 2.4,
}: SparklineProps) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pad = strokeWidth;
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = pad + (1 - (v - min) / range) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <Svg width={width} height={height}>
      <Polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
