// app/tournaments/new.tsx
import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ref, push, set, update } from "firebase/database";
import { rtdb, auth } from "../../firebaseConfig";

const C = {
  bg: "#F5F3F8",
  card: "#FFFFFF",
  text: "#222",
  dim: "#6F7080",
  purple: "#9B4B9C",
  border: "#E6DFEE",
  chipBg: "#EFE9F5",
};

export default function NewTournament() {
  const router = useRouter();
  const { orgKey } = useLocalSearchParams<{ orgKey: string }>();
  const [title, setTitle] = useState("");
  const [tier, setTier] = useState<"pro" | "semi-pro" | "amateur">("amateur");
  const [maxTeams, setMaxTeams] = useState("16");
  const [startAt, setStartAt] = useState("");
  const [regCloseAt, setRegCloseAt] = useState("");
  const [format, setFormat] = useState("BO3");
  const [prize, setPrize] = useState("");
  const [rulesText, setRulesText] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid || !orgKey) {
      Alert.alert("Not allowed", "Only organization owners can create tournaments.");
      return;
    }
    if (!title.trim()) {
      Alert.alert("Missing", "Please enter a title.");
      return;
    }
    const max = parseInt(maxTeams || "0", 10) || 0;
    const start = safeDate(startAt);
    const reg = safeDate(regCloseAt);

    try {
      setSaving(true);
      const col = ref(rtdb, "tournaments");
      const node = push(col);
      const now = Date.now();
      const tid = node.key!;
      await set(node, {
        title: title.trim(),
        tier,
        startAt: start,
        regCloseAt: reg,
        maxTeams: max,
        teamsCount: 0,
        status: "published",
        format,
        prize,
        rulesText,
        orgKey,
        ownerUid: uid,
        createdAt: now,
        updatedAt: now,
      });
      // backlink under org if you want (optional)
      await update(ref(rtdb, `orgDirectory/${orgKey}/tournaments`), { [tid]: true });

      Alert.alert("Created", "Tournament published.");
      router.replace({ pathname: "/tournaments/[tid]", params: { tid } });
    } catch (e: any) {
      console.log("tournament create error", e);
      Alert.alert("Error", e?.message || "Failed to create.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.container}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()} style={s.backRow}>
            <Ionicons name="chevron-back" size={22} color={C.purple} />
            <Text style={s.backTxt}>Back</Text>
          </TouchableOpacity>
          <Text style={s.title}>New tournament</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={s.card}>
          <Text style={s.label}>Title</Text>
          <TextInput value={title} onChangeText={setTitle} placeholder="MPL Trial Cup" style={s.input} />

          <Text style={[s.label, { marginTop: 10 }]}>Tier</Text>
          <View style={s.chipsRow}>
            <Chip label="Pro" active={tier === "pro"} onPress={() => setTier("pro")} />
            <Chip label="Semi-pro" active={tier === "semi-pro"} onPress={() => setTier("semi-pro")} />
            <Chip label="Amateur" active={tier === "amateur"} onPress={() => setTier("amateur")} />
          </View>

          <Text style={[s.label, { marginTop: 10 }]}>Max teams</Text>
          <TextInput value={maxTeams} onChangeText={setMaxTeams} keyboardType="numeric" style={s.input} />

          <Text style={[s.label, { marginTop: 10 }]}>Start date (YYYY-MM-DD)</Text>
          <TextInput value={startAt} onChangeText={setStartAt} placeholder="2025-12-31" style={s.input} />

          <Text style={[s.label, { marginTop: 10 }]}>Registration closes (YYYY-MM-DD)</Text>
          <TextInput value={regCloseAt} onChangeText={setRegCloseAt} placeholder="2025-12-15" style={s.input} />

          <Text style={[s.label, { marginTop: 10 }]}>Format</Text>
          <TextInput value={format} onChangeText={setFormat} placeholder="BO3 / BO5" style={s.input} />

          <Text style={[s.label, { marginTop: 10 }]}>Prize</Text>
          <TextInput value={prize} onChangeText={setPrize} placeholder="$500 + merch" style={s.input} />

          <Text style={[s.label, { marginTop: 10 }]}>Rules (short)</Text>
          <TextInput value={rulesText} onChangeText={setRulesText} placeholder="No smurfing, etc." style={[s.input, { height: 90 }]} multiline />

          <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.6 }]} onPress={save} disabled={saving}>
            <Ionicons name="save-outline" size={18} color="#fff" />
            <Text style={s.saveTxt}>{saving ? "Saving..." : "Publish"}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipTxt, active && s.chipTxtActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function safeDate(s: string) {
  if (!s) return 0;
  const [y, m, d] = s.split("-").map((x) => parseInt(x, 10));
  if (!y || !m || !d) return 0;
  const t = new Date(y, m - 1, d).getTime();
  return Number.isFinite(t) ? t : 0;
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  backRow: { flexDirection: "row", alignItems: "center" },
  backTxt: { color: C.purple, marginLeft: 4 },
  title: { fontSize: 18, fontWeight: "700", color: C.text },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.border },
  label: { fontSize: 12, color: C.dim, marginBottom: 6 },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: C.text },
  chipsRow: { flexDirection: "row", gap: 8 },
  chip: { backgroundColor: C.chipBg, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipActive: { backgroundColor: C.purple },
  chipTxt: { color: C.text, fontSize: 12 },
  chipTxtActive: { color: "#fff", fontWeight: "600" },
  saveBtn: { marginTop: 14, backgroundColor: C.purple, borderRadius: 12, paddingVertical: 12, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 },
  saveTxt: { color: "#fff", fontWeight: "700" },
});
