// components/ui/Logo.tsx
// The Match-Up mark, "Link": two cut-corner links locked together, lime and
// cyan, for players connecting. The same shapes make the app icon.
import React, { useId } from "react";
import Svg, { Defs, ClipPath, Polygon, Path } from "react-native-svg";

// each link is its outline with the middle cut out
const CYAN_LINK = "M72.1,26.0 L96.1,50.0 L72.1,74.0 L57.9,74.0 L33.9,50.0 L57.9,26.0 Z M67.8,35.9 L82.0,50.0 L67.8,64.1 L62.2,64.1 L48.0,50.0 L62.2,35.9 Z";
const LIME_LINK = "M42.1,26.0 L66.1,50.0 L42.1,74.0 L27.9,74.0 L3.9,50.0 L27.9,26.0 Z M37.8,35.9 L52.0,50.0 L37.8,64.1 L32.2,64.1 L18.0,50.0 L32.2,35.9 Z";
// where the cyan link passes back over the lime one
const CYAN_OVER = "48.0,50.0 64.0,50.0 64.0,88.0 48.0,88.0";

export function Logo({ size = 56 }: { size?: number }) {
  const id = "link" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Match-Up logo">
      <Defs>
        <ClipPath id={id}>
          <Polygon points={CYAN_OVER} />
        </ClipPath>
      </Defs>
      <Path d={CYAN_LINK} fill="#2EDCEB" fillRule="evenodd" />
      <Path d={LIME_LINK} fill="#C6FF3D" fillRule="evenodd" />
      <Path d={CYAN_LINK} fill="#2EDCEB" fillRule="evenodd" clipPath={`url(#${id})`} />
    </Svg>
  );
}
