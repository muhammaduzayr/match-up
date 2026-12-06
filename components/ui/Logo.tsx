// components/ui/Logo.tsx
// The Match-Up mark: a lime-to-cyan cut-corner tile with M//.
// The same shapes make the app icon (assets/icon.png).
import React, { useId } from "react";
import Svg, { Defs, LinearGradient, Stop, Polygon } from "react-native-svg";

export function Logo({ size = 56 }: { size?: number }) {
  const id = "logo" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Match-Up logo">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0.2" x2="1" y2="0.8">
          <Stop offset="0" stopColor="#C6FF3D" />
          <Stop offset="0.52" stopColor="#63F5A0" />
          <Stop offset="1" stopColor="#2EDCEB" />
        </LinearGradient>
      </Defs>
      <Polygon points="18.0,0.0 100.0,0.0 100.0,82.0 82.0,100.0 0.0,100.0 0.0,18.0" fill={`url(#${id})`} />
      <Polygon points="6.0,72.0 14.0,28.0 26.0,28.0 31.7,46.0 44.0,28.0 56.0,28.0 48.0,72.0 38.0,72.0 42.7,46.0 32.0,61.0 26.0,61.0 20.7,46.0 16.0,72.0" fill="#10140A" />
      <Polygon points="56.0,72.0 68.0,28.0 76.0,28.0 64.0,72.0" fill="#10140A" />
      <Polygon points="70.0,72.0 82.0,28.0 90.0,28.0 78.0,72.0" fill="#10140A" />
    </Svg>
  );
}
