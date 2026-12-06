// app/index.tsx
import React from "react";
import { View, StyleSheet, Dimensions, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../hooks/useAuth";
import { useRouter } from "expo-router";
import { Theme, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { Logo } from "../components/ui/Logo";
import { PrimaryButton, SecondaryButton, TextLink } from "../components/ui/Auth";
import { CutBox } from "../components/ui/CutBox";
import { RankLogo } from "../components/ui/RankLogo";
import { WelcomeBackground } from "../components/ui/WelcomeBackground";
import Constants from "expo-constants";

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

  const features = [
    {
      icon: "game-controller-outline",
      title: "MATCHMAKING",
      text: "Post a lobby with the roles and ranks you need, or jump into one that needs you.",
    },
    {
      icon: "people-outline",
      title: "SQUADS",
      text: "Build your squad, and follow every MPL MY pro team with its roster and results.",
    },
    {
      icon: "trophy-outline",
      title: "SCRIMS & TOURNAMENTS",
      text: "Book practice matches against other squads and enter brackets run by organisations.",
    },
    {
      icon: "newspaper-outline",
      title: "NEWS & META",
      text: "MLBB news from trusted sites, the hero tier list and today's meta picks.",
    },
  ] as const;

  const ranks = ["Warrior", "Elite", "Grandmaster", "Epic", "Legend", "Mythic", "Mythical Honor", "Mythical Glory", "Mythical Immortal"];

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
      {/* hero: fills the first screen, moving background behind it */}
      <View style={[s.hero, { minHeight: height - 40 }]}>
        <WelcomeBackground />
        <View style={s.heroBody}>
          <Logo size={180} />
          {/* two pieces side by side: as one nested line, Android measured the
              italic font too narrow and wrapped "UP" out of sight */}
          <View style={s.titleRow} accessible accessibilityRole="header" accessibilityLabel="Match-Up">
            <Text style={s.title} numberOfLines={1}>MATCH</Text>
            <Text style={[s.title, s.titleAccent]} numberOfLines={1}>//UP</Text>
          </View>
          <Text style={s.subtitle}>
            Compete, connect, and climb to the top of the leaderboard.
          </Text>
        </View>
        <View style={s.actions}>
          <PrimaryButton label="GET STARTED" onPress={() => router.push("/signuppage")} />
          <SecondaryButton label="I already have an account" onPress={() => router.push("/loginpage")} />
          <View style={s.more}>
            <Text style={s.moreTxt}>SEE WHAT'S INSIDE</Text>
            <Ionicons name="chevron-down" size={18} color={C.dim} />
          </View>
        </View>
      </View>

      {/* what the app does */}
      <View style={s.section}>
        <Text style={s.h2}>
          WHAT YOU CAN DO<Text style={s.titleAccent}>//</Text>
        </Text>
        {features.map((f) => (
          <View key={f.title} style={s.feature}>
            <View style={s.featureIcon}>
              <Ionicons name={f.icon} size={24} color={C.accent} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.featureTitle}>{f.title}</Text>
              <Text style={s.featureTxt}>{f.text}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* every rank is welcome */}
      <View style={s.section}>
        <Text style={s.h2}>
          EVERY RANK<Text style={s.titleAccent}>//</Text>
        </Text>
        <Text style={s.featureTxt}>
          From Warrior to Mythical Immortal, lobbies only show players you can queue with.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.ranks}>
          {ranks.map((r) => (
            <View key={r} style={s.rank}>
              <RankLogo rank={r} size={52} />
              <Text style={s.rankTxt} numberOfLines={2}>{r}</Text>
            </View>
          ))}
        </ScrollView>
      </View>

      {/* last call */}
      <View style={s.section}>
        <CutBox style={s.cta} cut={20} corners={["tl", "br"]} fill={C.cardGradient} edge={C.edgeGradient}>
          <Text style={s.h2}>
            READY TO QUEUE<Text style={s.titleAccent}>?</Text>
          </Text>
          <Text style={s.featureTxt}>Make an account in a minute and find your five-stack tonight.</Text>
          <PrimaryButton label="CREATE ACCOUNT" onPress={() => router.push("/signuppage")} />
          <TextLink label="Running a team? Register your organization" onPress={() => router.push("/org-register")} />
        </CutBox>
        <View style={s.footer}>
          <TextLink label="Help & FAQs" onPress={() => router.push("/help")} />
          <Text style={s.version}>Version {Constants.expoConfig?.version}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    hero: { overflow: "hidden", justifyContent: "space-between", paddingHorizontal: 22, paddingBottom: 18 },
    heroBody: { flex: 1, justifyContent: "center", alignItems: "center", gap: 10, paddingTop: 40 },
    title: {
      fontSize: 36,
      lineHeight: 40,
      fontFamily: "BarlowCondensed_800ExtraBold_Italic",
      color: C.text,
      paddingRight: 4, // room for the italic overhang
    },
    titleRow: { flexDirection: "row", justifyContent: "center", marginTop: -24 },
    titleAccent: { color: C.accent },
    subtitle: { fontSize: 16, lineHeight: 23, color: C.text, maxWidth: 300, textAlign: "center" },
    actions: { gap: 12 },
    more: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, marginTop: 6 },
    moreTxt: { fontFamily: "Barlow_700Bold", fontSize: 12, letterSpacing: 1, color: C.dim },

    section: { paddingHorizontal: 22, paddingTop: 28, gap: 12 },
    h2: { fontFamily: "BarlowCondensed_800ExtraBold_Italic", fontSize: 30, color: C.text },
    feature: {
      flexDirection: "row",
      gap: 14,
      padding: 14,
      backgroundColor: C.card,
      borderLeftWidth: 3,
      borderLeftColor: C.accent,
    },
    featureIcon: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.accentSoft,
    },
    featureTitle: { fontFamily: "BarlowCondensed_700Bold", fontSize: 18, color: C.text },
    featureTxt: { fontSize: 14, lineHeight: 20, color: C.dim },

    ranks: { gap: 8, paddingVertical: 4 },
    rank: {
      width: 84,
      alignItems: "center",
      gap: 6,
      paddingVertical: 10,
      paddingHorizontal: 4,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    rankTxt: { fontFamily: "Barlow_600SemiBold", fontSize: 11, textAlign: "center", color: C.text },

    cta: { padding: 18, gap: 12 },
    footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 },
    version: { fontSize: 12, color: C.dim },
  });
