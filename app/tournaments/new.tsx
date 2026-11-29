// app/tournaments/new.tsx
import React, { useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ref, push, set, update } from "firebase/database";
import { rtdb, auth } from "../../firebaseConfig";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text, TextInput } from "../../components/ui/Text";

export default function NewTournament() {
  const C = useTheme();
  const s = useStyles(makeS);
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
  const [ownerOnly, setOwnerOnly] = useState(false);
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
    // registration stays open until the end of the chosen day
    const regDay = safeDate(regCloseAt);
    const reg = regDay ? regDay + 24 * 60 * 60 * 1000 - 1 : 0;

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
        requireOwnerVerified: ownerOnly,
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
      Alert.alert(
        "Error",
        /permission/i.test(e?.message ?? "")
          ? "Only an approved organisation can create tournaments."
          : e?.message || "Failed to create."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.container}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()} style={s.backRow}>
            <Ionicons name="chevron-back" size={22} color={C.accent} />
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

          <Text style={[s.label, { marginTop: 10 }]}>Who can register</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Chip label="Any player" active={!ownerOnly} onPress={() => setOwnerOnly(false)} />
            <Chip label="Owner verified captains" active={ownerOnly} onPress={() => setOwnerOnly(true)} />
          </View>

          <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.6 }]} onPress={save} disabled={saving}>
            <Ionicons name="save-outline" size={18} color={C.onAccent} />
            <Text style={s.saveTxt}>{saving ? "Saving..." : "Publish"}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const s = useStyles(makeS);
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

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  backRow: { flexDirection: "row", alignItems: "center" },
  backTxt: { color: C.accent, marginLeft: 4 },
  title: { fontSize: 20, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  card: { backgroundColor: C.card, borderRadius: 3, padding: 14, borderWidth: 1, borderColor: C.border },
  label: { fontSize: 12, color: C.dim, marginBottom: 6 },
  input: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 3, paddingHorizontal: 12, paddingVertical: 10, color: C.text },
  chipsRow: { flexDirection: "row", gap: 8 },
  chip: { backgroundColor: C.accentSoft, borderRadius: 3, paddingHorizontal: 12, paddingVertical: 6 },
  chipActive: { backgroundColor: C.accentFill },
  chipTxt: { color: C.text, fontSize: 12 },
  chipTxtActive: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },
  saveBtn: { marginTop: 14, backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss, borderRadius: 3, paddingVertical: 12, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 },
  saveTxt: { color: C.onAccent, fontFamily: "Barlow_700Bold" },
});
