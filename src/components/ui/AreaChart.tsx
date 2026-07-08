import { useId, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

export type AreaChartProps = {
  data: number[];
  color: string;
  height?: number;
};

/** A responsive area chart with a soft gradient fill and an emphasized endpoint. */
export function AreaChart({ data, color, height = 92 }: AreaChartProps) {
  const [width, setWidth] = useState(0);
  const gradientId = `area-${useId().replace(/:/g, '')}`;
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const ready = width > 0 && data.length > 1;

  let linePath = '';
  let areaPath = '';
  let endX = 0;
  let endY = 0;

  if (ready) {
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const pad = 6;
    const pts = data.map((v, i) => ({
      x: (i / (data.length - 1)) * width,
      y: pad + (1 - (v - min) / range) * (height - pad * 2),
    }));
    linePath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    endX = last.x;
    endY = last.y;
    areaPath = `${linePath} L ${last.x.toFixed(1)} ${height} L ${first.x.toFixed(1)} ${height} Z`;
  }

  return (
    <View onLayout={onLayout} style={{ height }}>
      {ready ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.3} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={areaPath} fill={`url(#${gradientId})`} />
          <Path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx={endX} cy={endY} r={4} fill={color} />
        </Svg>
      ) : null}
    </View>
  );
}
