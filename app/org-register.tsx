// app/org-register.tsx
import React, { useState, useEffect } from "react";
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { rtdb, auth } from "../firebaseConfig";
import { ref, get, runTransaction } from "firebase/database";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";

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

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={{ paddingBottom: 40 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.accent} />
          <Text style={s.backTxt}>Back</Text>
        </TouchableOpacity>
      </View>

      <View style={s.card}>
        <Text style={s.title}>Register Organization</Text>
        <Text style={s.subtitle}>Mark this account as a team / org.</Text>

        <Text style={s.label}>Team name</Text>
        <TextInput
          style={s.input}
          placeholder="e.g. SRG OG"
          placeholderTextColor={C.dim}
          value={teamName}
          onChangeText={setTeamName}
        />

        <Text style={[s.label, { marginTop: 14 }]}>Tag</Text>
        <View style={s.row}>
          <TouchableOpacity
            onPress={() => setTag("MPL MY")}
            style={[s.tagBtn, tag === "MPL MY" && { backgroundColor: C.accentFill }]}
          >
            <Text style={[s.tagTxt, tag === "MPL MY" && { color: C.onAccent }]}>
              MPL MY
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTag("MAL")}
            style={[s.tagBtn, tag === "MAL" && { backgroundColor: C.accentFill }]}
          >
            <Text style={[s.tagTxt, tag === "MAL" && { color: C.onAccent }]}>
              MAL
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={[s.label, { marginTop: 14 }]}>Tier (auto)</Text>
        <TextInput
          style={[s.input, { backgroundColor: C.accentSoft, experimental_backgroundImage: undefined }]}
          value={tier}
          editable={false}
        />

        <Text style={[s.label, { marginTop: 14 }]}>Email</Text>
        <View style={s.inputRow}>
          <Ionicons name="mail-outline" size={18} color={C.dim} style={{ marginRight: 6 }} />
          <TextInput
            style={s.inputFlex}
            placeholder="org@example.com"
            placeholderTextColor={C.dim}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoCorrect={false}
          />
        </View>

        <Text style={[s.label, { marginTop: 14 }]}>Password</Text>
        <View style={s.inputRow}>
          <Ionicons name="lock-closed-outline" size={18} color={C.dim} style={{ marginRight: 6 }} />
          <TextInput
            style={s.inputFlex}
            placeholder="••••••••"
            placeholderTextColor={C.dim}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPwd}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity onPress={() => setShowPwd((p) => !p)}>
            <Ionicons name={showPwd ? "eye-off-outline" : "eye-outline"} size={18} color={C.dim} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[s.primaryBtn, loading && { opacity: 0.6 }]}
          disabled={loading}
          onPress={handleSubmit}
        >
          <Ionicons name="add" size={16} color={C.onAccent} />
          <Text style={s.primaryTxt}>{loading ? "Registering..." : "Register"}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  topBar: { paddingHorizontal: 16, paddingTop: 14, marginBottom: 10 },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.accent, fontFamily: "Barlow_500Medium" },
  card: { backgroundColor: C.card, borderRadius: 3, marginHorizontal: 16, padding: 16, gap: 12 },
  title: { fontSize: 22, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text },
  subtitle: { color: C.dim, fontSize: 13, marginBottom: 6 },
  label: { fontSize: 12, color: C.text, fontFamily: "Barlow_500Medium" },
  input: {
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: C.text,
  },
  row: { flexDirection: "row", gap: 10, marginTop: 4 },
  tagBtn: { flex: 1, backgroundColor: C.cardAlt, borderRadius: 3, paddingVertical: 8, alignItems: "center" },
  tagTxt: { color: C.text, fontSize: 12.5, fontFamily: "Barlow_500Medium" },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.cardAlt,
    borderWidth: 1, borderColor: C.border, borderRadius: 3,
    paddingHorizontal: 12, paddingVertical: 9,
  },
  inputFlex: { flex: 1, color: C.text, fontSize: 14 },
  primaryBtn: {
    marginTop: 18, backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss, height: 44, borderRadius: 3,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
  },
  primaryTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },
});
