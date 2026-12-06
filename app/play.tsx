// app/play.tsx
// The Play tab: everything you can join, in one place.
import React from "react";
import { View, Pressable, ScrollView, StyleSheet } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { CutBox } from "../components/ui/CutBox";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { BottomNav } from "../components/ui/BottomNav";

export default function PlayScreen() {
  const router = useRouter();
  const C = useTheme();
  const s = useStyles(makeS);

  const tiles = [
    {
      label: "SCRIMS",
      sub: "Practice matches between squads",
      icon: "sword-cross",
      path: "/scrim",
    },
    {
      label: "TOURNAMENTS",
      sub: "Brackets run by organisations",
      icon: "trophy-outline",
      path: "/tournaments",
    },
  ] as const;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="PLAY" />
        <Text style={s.intro}>Everything you can join, in one place.</Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/matchmaking")}
          style={({ pressed }) => pressed && s.pressed}
        >
          <CutBox style={s.hero} cut={20} fill={C.primaryGradient}>
            <Text style={s.heroKicker}>MATCHMAKING</Text>
            <Text style={s.heroTitle}>FIND RANKED SQUAD</Text>
            <View style={s.heroRow}>
              <Text style={s.heroSub}>Join an open lobby or post your own. 5v5, full comms.</Text>
              <MaterialCommunityIcons name="chevron-double-right" size={34} color={C.onAccent} />
            </View>
          </CutBox>
        </Pressable>

        <View style={s.tiles}>
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              accessibilityRole="button"
              onPress={() => router.push(t.path)}
              style={({ pressed }) => [{ flex: 1 }, pressed && s.pressed]}
            >
              <LinearGradient colors={C.tileGradient} style={s.tile}>
                <MaterialCommunityIcons name={t.icon} size={30} color={C.accent} />
                <Text style={s.tileLabel}>{t.label}</Text>
                <Text style={s.tileSub}>{t.sub}</Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/scrim/new")}
          style={({ pressed }) => [s.row, pressed && s.pressed]}
        >
          <Ionicons name="add-circle-outline" size={22} color={C.accent} />
          <Text style={s.rowText}>Book a scrim for your squad</Text>
          <Ionicons name="chevron-forward" size={18} color={C.dim} />
        </Pressable>
      </ScrollView>
      <BottomNav active="play" />
    </View>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    content: { padding: 18, paddingBottom: 32, gap: 14 },
    pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
    intro: { color: C.dim, fontSize: 14, marginTop: -4 },
    hero: { padding: 18, gap: 4 },
    heroKicker: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: C.onAccent },
    heroTitle: { fontFamily: fonts.titleItalic, fontSize: 30, color: C.onAccent },
    heroRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    heroSub: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, color: C.onAccent },
    tiles: { flexDirection: "row", gap: 10 },
    tile: {
      minHeight: 140,
      padding: 14,
      gap: 6,
      borderTopWidth: 2,
      borderTopColor: C.accent,
    },
    tileLabel: { fontFamily: fonts.titleItalic, fontSize: 20 },
    tileSub: { fontSize: 12, color: C.dim, lineHeight: 16 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      minHeight: 52,
      paddingHorizontal: 14,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    rowText: { flex: 1, fontFamily: fonts.semibold, fontSize: 15 },
  });
