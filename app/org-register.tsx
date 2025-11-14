// app/org-register.tsx
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { rtdb, auth } from "../firebaseConfig";
import { ref, set } from "firebase/database";
import { createUserWithEmailAndPassword } from "firebase/auth";

const C = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  text: "#1E1E1E",
  dim: "#6F7682",
  purple: "rgba(172,101,173,1)",
  border: "rgba(0,0,0,0.05)",
};

export default function OrgRegister() {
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

    try {
      setLoading(true);

      // 1) Create account (this signs the user in)
      const cred = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      // 2) Canonical org key = slug
      const slug = teamName.trim().toLowerCase().replace(/\s+/g, "-");

      // 3) Create org record ONLY under /orgDirectory/<slug>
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

      await set(ref(rtdb, `orgDirectory/${slug}`), orgPayload);

      Alert.alert("Success", "Organization registered.", [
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
          <Ionicons name="chevron-back" size={22} color={C.purple} />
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
            style={[s.tagBtn, tag === "MPL MY" && { backgroundColor: C.purple }]}
          >
            <Text style={[s.tagTxt, tag === "MPL MY" && { color: "#fff" }]}>
              MPL MY
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTag("MAL")}
            style={[s.tagBtn, tag === "MAL" && { backgroundColor: C.purple }]}
          >
            <Text style={[s.tagTxt, tag === "MAL" && { color: "#fff" }]}>
              MAL
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={[s.label, { marginTop: 14 }]}>Tier (auto)</Text>
        <TextInput
          style={[s.input, { backgroundColor: "#F0EDF4" }]}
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
          <Ionicons name="add" size={16} color="#fff" />
          <Text style={s.primaryTxt}>{loading ? "Registering..." : "Register"}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  topBar: { paddingHorizontal: 16, paddingTop: 14, marginBottom: 10 },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.purple, fontWeight: "500" },
  card: { backgroundColor: C.card, borderRadius: 20, marginHorizontal: 16, padding: 16, gap: 12 },
  title: { fontSize: 20, fontWeight: "700", color: C.text },
  subtitle: { color: C.dim, fontSize: 13, marginBottom: 6 },
  label: { fontSize: 12, color: C.text, fontWeight: "500" },
  input: {
    backgroundColor: "#F8F8FA",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: C.text,
  },
  row: { flexDirection: "row", gap: 10, marginTop: 4 },
  tagBtn: { flex: 1, backgroundColor: "#F1EDF9", borderRadius: 999, paddingVertical: 8, alignItems: "center" },
  tagTxt: { color: C.text, fontSize: 12.5, fontWeight: "500" },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8F8FA",
    borderWidth: 1, borderColor: C.border, borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 9,
  },
  inputFlex: { flex: 1, color: C.text, fontSize: 14 },
  primaryBtn: {
    marginTop: 18, backgroundColor: C.purple, height: 44, borderRadius: 999,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
  },
  primaryTxt: { color: "#fff", fontWeight: "600" },
});
