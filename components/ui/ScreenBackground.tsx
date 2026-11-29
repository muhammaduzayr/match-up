// components/ui/ScreenBackground.tsx
// The soft gradient behind every screen.
import React from "react";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "../../theme";

export function ScreenBackground({ children }: { children: React.ReactNode }) {
  const C = useTheme();
  return (
    <LinearGradient
      colors={C.screenGradient}
      locations={[0, 0.38, 0.62, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.6, y: 1 }}
      style={{ flex: 1, backgroundColor: C.bg }}
    >
      {children}
    </LinearGradient>
  );
}
