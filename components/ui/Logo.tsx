// components/ui/Logo.tsx
// The Match-Up mark, "Face-off": a cut-corner tile split by the // slash,
// lime on one side and cyan on the other. The same shapes make the app icon.
import React from "react";
import Svg, { Polygon } from "react-native-svg";

const LEFT = "24,8 56,8 40,92 8,92 8,24";
const RIGHT = "64,8 92,8 92,76 76,92 48,92";

export function Logo({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Match-Up logo">
      <Polygon points={LEFT} fill="#C6FF3D" />
      <Polygon points={RIGHT} fill="#2EDCEB" />
    </Svg>
  );
}
