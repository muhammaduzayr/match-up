// app/org-register.tsx
import React, { useState, useEffect } from "react";
import { View, TouchableOpacity, StyleSheet, Alert } from "react-native";
import { useRouter } from "expo-router";
import { rtdb, auth } from "../firebaseConfig";
import { ref, get, runTransaction } from "firebase/database";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { AuthLayout, AuthField, ShowPassword, PrimaryButton } from "../components/ui/Auth";

export default function OrgRegister() {
  const C = useTheme();
  const s = useStyles(makeS);
  const router = useRouter();

  const [teamName, setTeamName] = useState("");
  const [tag, setTag] = useState<"MPL MY" | "MAL">("MPL MY");
  const [tier, setTier] = useState("pro");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setTier(tag === "MPL MY" ? "pro" : "semi-pro");
  }, [tag]);

  const handleSubmit = async () => {
    if (!teamName.trim()) {
      Alert.alert("Missing", "Please enter team name.");
      return;
    }
    if (!email.trim() || !password.trim()) {
      Alert.alert("Missing", "Please enter email and password.");
      return;
    }

    // Canonical org key = slug (strip characters Firebase keys can't hold)
    const slug = teamName
      .trim()
      .toLowerCase()
      .replace(/[.#$\[\]\/]/g, "")
      .replace(/\s+/g, "-");
    if (!slug) {
      Alert.alert("Invalid", "Please enter a valid team name.");
      return;
    }

    try {
      setLoading(true);

      // 1) Make sure the name is free before creating an account
      const existing = await get(ref(rtdb, `orgDirectory/${slug}`));
      if (existing.exists()) {
        Alert.alert("Name taken", "An organization with this name already exists.");
        return;
      }

      // 2) Create account (this signs the user in)
      const cred = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      // 3) Create org record ONLY under /orgDirectory/<slug>, never overwriting
      const orgPayload = {
        ownerUid: cred.user.uid,
        name: teamName.trim(),
        tag,
        tier,
        logoUrl: "",
        roster: {},
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      const tx = await runTransaction(ref(rtdb, `orgDirectory/${slug}`), (cur) =>
        cur === null ? orgPayload : undefined
      );
      if (!tx.committed) {
        Alert.alert("Name taken", "An organization with this name already exists.");
        return;
      }

      Alert.alert("Success", "Organization registered. It shows as pending until an admin approves it.", [
        {
          text: "OK",
          onPress: () =>
            router.replace({ pathname: "/org-profile", params: { orgKey: slug } }),
        },
      ]);
    } catch (err: any) {
      console.log("org register error:", err);
      Alert.alert("Error", err?.message ?? "Failed to register org.");
    } finally {
      setLoading(false);
    }
  };

  const tagOption = (value: "MPL MY" | "MAL") => {
    const on = tag === value;
    return (
      <TouchableOpacity
        key={value}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        onPress={() => setTag(value)}
        style={[s.tagBtn, on && s.tagBtnOn]}
      >
        <Text style={[s.tagTxt, on && { color: C.onAccent }]}>{value}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <AuthLayout
      title="REGISTER TEAM"
      subtitle="Create an organization account for your team."
      onBack={() => router.back()}
      footer={
        <Text style={{ color: C.dim, fontSize: 14 }}>
          Already registered?{" "}
          <Text
            onPress={() => router.push("/org-login")}
            style={{ color: C.accent, fontFamily: "Barlow_700Bold" }}
          >
            Log in
          </Text>
        </Text>
      }
    >
      <AuthField
        label="TEAM NAME"
        icon="shield-outline"
        placeholder="e.g. SRG OG"
        value={teamName}
        onChangeText={setTeamName}
      />

      <View style={{ gap: 6 }}>
        <Text style={s.label}>LEAGUE</Text>
        <View style={s.row} accessibilityRole="radiogroup">
          {tagOption("MPL MY")}
          {tagOption("MAL")}
        </View>
        <Text style={s.hint}>Tier: {tier} (set by the league)</Text>
      </View>

      <AuthField
        label="EMAIL"
        icon="mail-outline"
        placeholder="org@example.com"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoCorrect={false}
      />
      <AuthField
        label="PASSWORD"
        icon="lock-closed-outline"
        placeholder="Your password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!showPwd}
        autoCapitalize="none"
        autoCorrect={false}
        right={<ShowPassword shown={showPwd} onToggle={() => setShowPwd((p) => !p)} />}
      />

      <PrimaryButton
        label={loading ? "REGISTERING..." : "REGISTER"}
        onPress={handleSubmit}
        loading={loading}
      />
    </AuthLayout>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    label: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: C.dim },
    row: { flexDirection: "row", gap: 8 },
    tagBtn: {
      flex: 1,
      height: 48,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    tagBtnOn: { backgroundColor: C.accentFill, borderColor: C.accentFill },
    tagTxt: { fontFamily: fonts.bold, fontSize: 14, letterSpacing: 0.5, color: C.text },
    hint: { fontSize: 12, color: C.dim },
  });
