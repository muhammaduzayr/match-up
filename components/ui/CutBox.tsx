// components/ui/CutBox.tsx
// The cut-corner shape of the design, with an optional gradient fill and border.
import React, { useId, useState } from "react";
import { View, StyleProp, ViewStyle, LayoutChangeEvent } from "react-native";
import Svg, { Defs, LinearGradient, Stop, Polygon } from "react-native-svg";

type Corner = "tl" | "br";

type Props = {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  cut?: number;
  corners?: Corner[];
  fill: string | readonly string[];
  edge?: string | readonly string[];
  edgeWidth?: number;
};

export function CutBox({
  children,
  style,
  cut = 16,
  corners = ["br"],
  fill,
  edge,
  edgeWidth = 2,
}: Props) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [size, setSize] = useState({ w: 0, h: 0 });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== size.w || height !== size.h) setSize({ w: width, h: height });
  };

  const { w, h } = size;
  const i = edge ? edgeWidth / 2 : 0;
  const tl = corners.includes("tl") ? cut : 0;
  const br = corners.includes("br") ? cut : 0;
  const points = `${i + tl},${i} ${w - i},${i} ${w - i},${h - i - br} ${w - i - br},${h - i} ${i},${h - i} ${i},${i + tl}`;

  const stops = (colors: readonly string[]) =>
    colors.map((c, n) => <Stop key={n} offset={n / (colors.length - 1)} stopColor={c} />);

  return (
    <View style={style} onLayout={onLayout}>
      {w > 0 && (
        <Svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0 }}>
          <Defs>
            {Array.isArray(fill) && (
              <LinearGradient id={`f${id}`} x1="0" y1="0" x2="1" y2="0.6">
                {stops(fill)}
              </LinearGradient>
            )}
            {Array.isArray(edge) && (
              <LinearGradient id={`e${id}`} x1="0" y1="0" x2="1" y2="1">
                {stops(edge)}
              </LinearGradient>
            )}
          </Defs>
          <Polygon
            points={points}
            fill={Array.isArray(fill) ? `url(#f${id})` : (fill as string)}
            stroke={edge ? (Array.isArray(edge) ? `url(#e${id})` : (edge as string)) : "none"}
            strokeWidth={edge ? edgeWidth : 0}
          />
        </Svg>
      )}
      {children}
    </View>
  );
}
