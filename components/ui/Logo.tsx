// components/ui/Logo.tsx
// The Match-Up crest: a cut-corner shield with an inner ring and an M,
// in the lime-to-cyan gradient. The same shapes make the app icon (assets/icon.png).
import React, { useId } from "react";
import Svg, { Defs, LinearGradient, Stop, Path } from "react-native-svg";

// outer shield minus the gap = the ring
const RING = "M26.0,6.0 L90.0,6.0 L90.0,56.0 L50.0,95.0 L10.0,56.0 L10.0,22.0 Z M28.1,11.0 L85.0,11.0 L85.0,53.9 L50.0,88.0 L15.0,53.9 L15.0,24.1 Z";
// inner shield with the M cut out
const CORE = "M29.5,14.5 L81.5,14.5 L81.5,52.4 L50.0,83.1 L18.5,52.4 L18.5,25.5 Z M27.0,64.0 L27.0,24.0 L38.0,24.0 L50.0,41.0 L62.0,24.0 L73.0,24.0 L73.0,64.0 L63.0,64.0 L63.0,43.0 L54.0,56.0 L46.0,56.0 L37.0,43.0 L37.0,64.0 Z";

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
      <Path d={RING} fill={`url(#${id})`} fillRule="evenodd" />
      <Path d={CORE} fill={`url(#${id})`} fillRule="evenodd" />
    </Svg>
  );
}
