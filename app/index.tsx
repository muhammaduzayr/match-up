// app/index.tsx
import React from "react";
import { View, StyleSheet, Dimensions } from "react-native";
import { useAuth } from "../hooks/useAuth";
import { useRouter } from "expo-router";
import { Theme, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { Logo } from "../components/ui/Logo";
import { PrimaryButton, SecondaryButton, TextLink } from "../components/ui/Auth";

const { height } = Dimensions.get("window");

export default function IndexScreen() {
  const s = useStyles(makeS);
  const C = useTheme();
  const { user, loading } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    if (loading) return;
    if (user) {
      router.replace("/home");
    }
  }, [loading, user, router]);

  const points = [
    ["Fill a 5-stack for ranked in minutes", C.primaryGradient[0]],
    ["Scrims and tournaments for your squad", C.primaryGradient[1]],
    ["MPL MY teams and the latest MLBB news", C.primaryGradient[2]],
  ] as const;

  return (
    <View style={s.container}>
      {/* faint mark behind the hero */}
      <View style={s.watermark} pointerEvents="none">
        <Logo size={330} />
      </View>

      <View style={s.hero}>
        <Logo size={96} />
        <Text style={s.title}>
          MATCH<Text style={s.titleAccent}>//UP</Text>
        </Text>
        <Text style={s.subtitle}>
          Compete, connect, and climb to the top of the leaderboard.
        </Text>
        <View style={s.points}>
          {points.map(([label, color]) => (
            <View key={label} style={s.point}>
              <View style={[s.dot, { backgroundColor: color }]} />
              <Text style={s.pointTxt}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={s.actions}>
        <PrimaryButton label="GET STARTED" onPress={() => router.push("/signuppage")} />
        <SecondaryButton label="I already have an account" onPress={() => router.push("/loginpage")} />
        <View style={s.footer}>
          <TextLink label="Help & FAQs" onPress={() => router.push("/help")} />
          <Text style={s.version}>Version 1.1.1</Text>
        </View>
      </View>
    </View>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: "transparent",
      paddingHorizontal: 22,
      paddingBottom: 18,
      overflow: "hidden",
    },
    watermark: { position: "absolute", right: -90, top: height * 0.08, opacity: 0.07 },
    hero: { flex: 1, justifyContent: "center", gap: 14 },
    title: {
      fontSize: 54,
      lineHeight: 56,
      fontFamily: "BarlowCondensed_800ExtraBold_Italic",
      color: C.text,
      marginTop: 8,
    },
    titleAccent: { color: C.accent },
    subtitle: { fontSize: 17, lineHeight: 24, color: C.dim, maxWidth: 300 },
    points: { gap: 10, marginTop: 8 },
    point: { flexDirection: "row", alignItems: "center", gap: 10 },
    dot: { width: 8, height: 8 },
    pointTxt: { fontFamily: "Barlow_600SemiBold", fontSize: 14, color: C.text },
    actions: { gap: 12 },
    footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },
    version: { fontSize: 12, color: C.dim },
  });
