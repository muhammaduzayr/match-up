// theme/index.tsx
// One place for colours, gradients, fonts and the light/dark setting.
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Appearance, useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

type Gradient = readonly [string, string, ...string[]];

const dark = {
  mode: "dark" as "dark" | "light",
  bg: "#0A0D0C",
  card: "#141917",
  cardAlt: "#1D2420",
  border: "#2C3630",
  text: "#F2F5F0",
  dim: "#A9B5AD",
  accent: "#C6FF3D", // accent text, icons, outlines
  accentFill: "#C6FF3D", // filled buttons and chips
  accentSoft: "rgba(198,255,61,0.13)",
  onAccent: "#10140A", // text on any filled colour
  onDanger: "#10140A", // text on a solid red fill
  danger: "#FF8585",
  dangerBg: "rgba(255,90,90,0.15)",
  success: "#5CE6A0",
  successBg: "rgba(92,230,160,0.15)",
  warn: "#FFC766",
  warnBg: "rgba(255,199,102,0.15)",
  overlay: "rgba(0,0,0,0.65)",
  screenGradient: ["#17280F", "#0A0D0C", "#0A0D0C", "#08201F"] as Gradient,
  primaryGradient: ["#C6FF3D", "#63F5A0", "#2EDCEB"] as Gradient,
  cardGradient: ["#34531A", "#16211A", "#0E3336"] as Gradient,
  tileGradient: ["#1F2E1C", "#121716"] as Gradient,
  edgeGradient: ["#C6FF3D", "#2F4A2A", "#22D3EE"] as Gradient,
  // the primary gradient as a style value, for experimental_backgroundImage
  primaryCss: "linear-gradient(100deg, #C6FF3D 0%, #63F5A0 52%, #2EDCEB 100%)",
};

const light: typeof dark = {
  mode: "light",
  bg: "#F5F7F2",
  card: "#FFFFFF",
  cardAlt: "#EAEFE4",
  border: "#D3DCCB",
  text: "#10140F",
  dim: "#55605A",
  accent: "#3D6300",
  accentFill: "#B8F218",
  accentSoft: "rgba(92,148,0,0.13)",
  onAccent: "#10140A",
  onDanger: "#FFFFFF",
  danger: "#B4232F",
  dangerBg: "#FBE4E6",
  success: "#0C6B40",
  successBg: "#DDF5E8",
  warn: "#8A5000",
  warnBg: "#FFF0D6",
  overlay: "rgba(0,0,0,0.45)",
  screenGradient: ["#E4F8BC", "#F5F7F2", "#F5F7F2", "#D9F4F4"],
  primaryGradient: ["#BEF825", "#62EE9C", "#45D8EC"],
  cardGradient: ["#DDFA9C", "#FFFFFF", "#CDF5F7"],
  tileGradient: ["#F0FBD9", "#FFFFFF"],
  edgeGradient: ["#8CCB12", "#D5E5C6", "#14B8C8"],
  primaryCss: "linear-gradient(100deg, #BEF825 0%, #62EE9C 52%, #45D8EC 100%)",
};

export type Theme = typeof dark;

export const fonts = {
  regular: "Barlow_400Regular",
  medium: "Barlow_500Medium",
  semibold: "Barlow_600SemiBold",
  bold: "Barlow_700Bold",
  heading: "BarlowCondensed_700Bold",
  title: "BarlowCondensed_800ExtraBold",
  titleItalic: "BarlowCondensed_800ExtraBold_Italic",
};

export type ThemePreference = "system" | "light" | "dark";
const STORAGE_KEY = "matchup.theme";

type ThemeContextValue = {
  theme: Theme;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: dark,
  preference: "system",
  setPreference: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [preference, setPref] = useState<ThemePreference>("system");

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => {
        if (v === "light" || v === "dark" || v === "system") setPref(v);
      })
      .catch(() => {});
  }, []);

  // keeps alerts, pickers and the keyboard in the same mode as the app
  useEffect(() => {
    // (not available in a web browser)
    Appearance.setColorScheme?.(preference === "system" ? "unspecified" : preference);
  }, [preference]);

  const value = useMemo(() => {
    const mode = preference === "system" ? (system === "light" ? "light" : "dark") : preference;
    return {
      theme: mode === "light" ? light : dark,
      preference,
      setPreference: (p: ThemePreference) => {
        setPref(p);
        AsyncStorage.setItem(STORAGE_KEY, p).catch(() => {});
      },
    };
  }, [preference, system]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext).theme;
}

export function useThemePreference() {
  const { preference, setPreference, theme } = useContext(ThemeContext);
  return { preference, setPreference, mode: theme.mode };
}

// Builds each stylesheet once per theme, then reuses it on every render
const styleCache = new WeakMap<Function, WeakMap<Theme, unknown>>();

export function useStyles<T>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  let byTheme = styleCache.get(factory);
  if (!byTheme) {
    byTheme = new WeakMap();
    styleCache.set(factory, byTheme);
  }
  let styles = byTheme.get(theme) as T | undefined;
  if (!styles) {
    styles = factory(theme);
    byTheme.set(theme, styles);
  }
  return styles;
}
