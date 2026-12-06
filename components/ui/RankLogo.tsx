// components/ui/RankLogo.tsx
// A rank's logo at any size. A rank without a logo file (Master) gets a dashed circle.
import React from "react";
import { Image, View } from "react-native";
import { useTheme } from "../../theme";
import { RANK_LOGOS, isKnownRank } from "../../utils/ranks";

export function RankLogo({
  rank,
  size = 24,
  dim = false,
}: {
  rank?: string | null;
  size?: number;
  dim?: boolean;
}) {
  const C = useTheme();
  if (!rank || !isKnownRank(rank)) return null;
  const logo = RANK_LOGOS[rank];
  if (logo) {
    return (
      <Image
        source={logo}
        style={{ width: size, height: size, opacity: dim ? 0.4 : 1 }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View
      style={{
        width: size - 4,
        height: size - 4,
        margin: 2,
        borderRadius: size,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: C.dim,
        opacity: dim ? 0.4 : 1,
      }}
    />
  );
}
