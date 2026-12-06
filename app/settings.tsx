// app/settings.tsx
// Account, appearance, support and log out, for players and organization owners.
// Everything here used to sit at the bottom of the profile screens.
import React, { useEffect, useState } from "react";
import { View, Pressable, ScrollView, StyleSheet, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import Constants from "expo-constants";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../firebaseConfig";
import { useAuth } from "../hooks/useAuth";
import { Theme, ThemePreference, fonts, useStyles, useTheme, useThemePreference } from "../theme";
import { Text } from "../components/ui/Text";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { BottomNav } from "../components/ui/BottomNav";
import { OrgSummary, findMyOrg } from "../utils/myProfile";

const THEMES: { id: ThemePreference; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "system", label: "SYSTEM", icon: "phone-portrait-outline" },
  { id: "light", label: "LIGHT", icon: "sunny-outline" },
  { id: "dark", label: "DARK", icon: "moon-outline" },
];

function Row({
  label,
  value,
  icon,
  onPress,
}: {
  label: string;
  value?: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  const C = useTheme();
  const s = useStyles(makeS);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icon} size={20} color={C.accent} />
      <Text style={s.rowLabel}>{label}</Text>
      {!!value && <Text style={s.rowValue}>{value}</Text>}
      <Ionicons name="chevron-forward" size={18} color={C.dim} />
    </Pressable>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const C = useTheme();
  const s = useStyles(makeS);
  const { user, logout } = useAuth();
  const { preference, setPreference } = useThemePreference();
  const [org, setOrg] = useState<OrgSummary | null>(null);

  // organization owners edit their organization instead of a player profile
  useEffect(() => {
    if (!user) return;
    findMyOrg(user.uid)
      .then(setOrg)
      .catch((e) => console.log("settings: orgDirectory read error", e));
  }, [user]);

  const editProfile = () => {
    if (org) router.push({ pathname: "/org-profile-edit", params: { orgKey: org.key } });
    else router.push("/profile-edit");
  };

  const changePassword = () => {
    const email = auth.currentUser?.email;
    if (!email) {
      Alert.alert("No email", "This account has no email address to send a reset link to.");
      return;
    }
    Alert.alert("Change password", `Send a password reset link to ${email}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Send",
        onPress: async () => {
          try {
            await sendPasswordResetEmail(auth, email);
            Alert.alert("Email sent", "Check your inbox for the reset link.");
          } catch (e) {
            console.log("settings: password reset error", e);
            Alert.alert("Error", "Could not send the reset email. Try again.");
          }
        },
      },
    ]);
  };

  const doLogout = async () => {
    try {
      await logout();
      if (org) router.replace("/loginpage");
    } catch (e: any) {
      Alert.alert("Error", e?.message || "Failed to log out");
    }
  };

  const version = Constants.expoConfig?.version ?? "";

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="SETTINGS" back noAlerts />

        <View>
          <Text style={s.section}>ACCOUNT</Text>
          <Row
            icon="create-outline"
            label={org ? "Edit organization" : "Edit profile & ML ID"}
            onPress={editProfile}
          />
          <Row icon="key-outline" label="Change password" onPress={changePassword} />
        </View>

        <View>
          <Text style={s.section}>APPEARANCE</Text>
          <View style={s.themeRow} accessibilityRole="radiogroup">
            {THEMES.map((t) => {
              const on = preference === t.id;
              return (
                <Pressable
                  key={t.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setPreference(t.id)}
                  style={[s.themeOpt, on && s.themeOn]}
                >
                  <Ionicons name={t.icon} size={20} color={on ? C.onAccent : C.dim} />
                  <Text style={[s.themeLabel, on && { color: C.onAccent }]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={s.hint}>System follows your phone's light or dark setting.</Text>
        </View>

        <View>
          <Text style={s.section}>SUPPORT</Text>
          <Row icon="help-circle-outline" label="Help & FAQs" onPress={() => router.push("/help")} />
          <Row
            icon="chatbubble-ellipses-outline"
            label="Send feedback"
            onPress={() => router.push({ pathname: "/feedback", params: { from: "settings" } })}
          />
          <View style={s.row}>
            <Ionicons name="information-circle-outline" size={20} color={C.accent} />
            <Text style={s.rowLabel}>About Match-Up</Text>
            {!!version && <Text style={s.rowValue}>v{version}</Text>}
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={doLogout}
          style={({ pressed }) => [s.logout, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="log-out-outline" size={18} color={C.danger} />
          <Text style={s.logoutText}>LOG OUT</Text>
        </Pressable>
      </ScrollView>
      <BottomNav active="profile" detail />
    </View>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    content: { padding: 18, paddingBottom: 32, gap: 18 },
    section: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: C.dim, marginBottom: 6 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 50,
      paddingHorizontal: 14,
      backgroundColor: C.card,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
    },
    rowLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 15 },
    rowValue: { fontFamily: fonts.semibold, fontSize: 13, color: C.dim },
    themeRow: { flexDirection: "row", gap: 6 },
    themeOpt: {
      flex: 1,
      height: 64,
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    themeOn: {
      backgroundColor: C.accentFill,
      experimental_backgroundImage: C.primaryCss,
      borderColor: "transparent",
    },
    themeLabel: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.5, color: C.dim },
    hint: { fontSize: 12, color: C.dim, marginTop: 6 },
    logout: {
      height: 48,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      borderWidth: 1,
      borderColor: C.danger,
    },
    logoutText: { fontFamily: fonts.bold, fontSize: 14, letterSpacing: 0.5, color: C.danger },
  });
