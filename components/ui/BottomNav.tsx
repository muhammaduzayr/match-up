// components/ui/BottomNav.tsx
// The one bottom bar: Home, Play, Squads, News, Profile.
// From Home a tab opens on top; between tabs the new tab replaces the old one,
// and Home always goes back to the Home already in the stack.
import React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Theme, fonts, useStyles, useTheme } from "../../theme";
import { Text } from "./Text";
import { openMyProfile } from "../../utils/myProfile";

export type Tab = "home" | "play" | "squads" | "news" | "profile";

const TABS: { id: Tab; label: string; icon: keyof typeof Ionicons.glyphMap; href?: string }[] = [
  { id: "home", label: "HOME", icon: "home-outline", href: "/home" },
  { id: "play", label: "PLAY", icon: "game-controller-outline", href: "/play" },
  { id: "squads", label: "SQUADS", icon: "people-outline", href: "/group" },
  { id: "news", label: "NEWS", icon: "newspaper-outline", href: "/news" },
  { id: "profile", label: "PROFILE", icon: "person-outline" },
];

/**
 * `active` lights up a tab. A screen inside a tab (Matchmaking inside Play) also
 * passes `detail`, so tapping its own tab goes back to that tab.
 */
export function BottomNav({ active, detail }: { active?: Tab; detail?: boolean }) {
  const router = useRouter();
  const C = useTheme();
  const s = useStyles(makeS);
  const onHome = active === "home" && !detail;

  const open = (tab: (typeof TABS)[number]) => {
    if (tab.id === active && !detail) return;
    if (tab.id === active && tab.href) {
      router.dismissTo(tab.href as any);
      return;
    }
    if (tab.id === "home") {
      router.dismissTo("/home");
      return;
    }
    const go = (href: any) => (onHome ? router.push(href) : router.replace(href));
    if (tab.id === "profile") {
      openMyProfile(router, go);
      return;
    }
    go(tab.href);
  };

  return (
    <View style={s.bar} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.id === active;
        return (
          <Pressable
            key={t.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
            onPress={() => open(t)}
            style={({ pressed }) => [s.tab, on && s.tabOn, pressed && { opacity: 0.7 }]}
          >
            <Ionicons
              name={on ? (t.icon.replace("-outline", "") as any) : t.icon}
              size={22}
              color={on ? C.accent : C.dim}
            />
            <Text style={[s.label, on && { color: C.accent }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    bar: {
      height: 68,
      flexDirection: "row",
      backgroundColor: C.mode === "dark" ? "#0F1312" : C.card,
      borderTopWidth: 1,
      borderTopColor: C.border,
    },
    tab: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 3,
      borderTopWidth: 3,
      borderTopColor: "transparent",
    },
    tabOn: { borderTopColor: C.accent },
    label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.5, color: C.dim },
  });
