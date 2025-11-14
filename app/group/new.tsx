// app/groups/new.tsx
import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref, push, set, update, child } from "firebase/database";
import { rtdb } from "../../firebaseConfig";
import { useAuth } from "../../hooks/useAuth";

const C = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  text: "#1E1E1E",
  textDim: "#6F7682",
  purple: "rgba(172,101,173,1)",
  chipBg: "#EEE6FF",
  fieldBg: "#F1F1F1",
};

type Tier = "pro" | "semi-pro" | "amateur";

export default function NewSquad() {
  const router = useRouter();
  const { user } = useAuth();

  const [name, setName] = useState("");
  const [tier, setTier] = useState<Tier>("pro");
  const [saving, setSaving] = useState(false);

  const create = async () => {
    if (!user) {
      Alert.alert("Login required", "Please login first.");
      return;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert("Missing", "Please enter a squad name.");
      return;
    }

    try {
      setSaving(true);

      // Generate an ID up-front and fail early if push returns null.
      const squadsRef = ref(rtdb, "squads");
      const key = push(child(squadsRef, "_")).key;
      if (!key) {
        throw new Error("Failed to create squad id.");
      }

      // 1) Base squad object
      const squadPayload = {
        name: trimmed,
        tier,
        leaderUid: user.uid,
        createdAt: Date.now(),
        counts: { members: 1, pending: 0 },
      };

      // Write base squad
      await set(ref(rtdb, `squads/${key}`), squadPayload);

      // 2) Add leader to members
      await set(ref(rtdb, `squads/${key}/members/${user.uid}`), {
        role: "Leader",
        joinedAt: Date.now(),
      });

      // 3) Back-reference for user -> squads
      await set(ref(rtdb, `userSquads/${user.uid}/${key}`), { role: "Leader" });

      // 4) Simple tier index
      await set(ref(rtdb, `squadsByTier/${tier}/${key}`), true);

      // 5) (Optional) Keep profile.squad in sync without breaking existing logic
      await update(ref(rtdb, `profiles/${user.uid}`), { squad: trimmed });

      // ✅ Navigate to the squad detail page after successful creation
      router.replace({ pathname: "/groups/[squadId]", params: { squadId: key } });
    } catch (e: any) {
      console.log("create squad error:", e);
      const msg =
        e?.code === "PERMISSION_DENIED"
          ? "You don't have permission to create squads. Check your Realtime Database rules."
          : e?.message ?? "Could not create squad.";
      Alert.alert("Error", msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.bg }}
      behavior={Platform.select({ ios: "padding", android: undefined })}
    >
      <ScrollView contentContainerStyle={{ padding: 18 }}>
        {/* Top bar */}
        <View style={s.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="chevron-back" size={22} color={C.purple} />
            <Text style={s.backTxt}>Back</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.title}>Create squad</Text>

        <View style={s.card}>
          <Text style={s.label}>Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Your squad name"
            placeholderTextColor={C.textDim}
            style={s.input}
            autoCapitalize="words"
          />

        <Text style={[s.label, { marginTop: 12 }]}>Tier</Text>
          <View style={s.tierRow}>
            {(["pro", "semi-pro", "amateur"] as const).map((t) => {
              const active = tier === t;
              return (
                <TouchableOpacity
                  key={t}
                  style={[s.tierChip, active && { backgroundColor: C.purple }]}
                  onPress={() => setTier(t)}
                >
                  <Text style={[s.tierTxt, active && { color: "#fff" }]}>
                    {t.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[s.createBtn, saving && { opacity: 0.6 }]}
            onPress={create}
            disabled={saving}
          >
            <Ionicons name="save-outline" size={18} color="#fff" />
            <Text style={s.createTxt}>{saving ? "Creating…" : "Create"}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  topBar: { height: 42, justifyContent: "center" },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.purple, fontSize: 14 },
  title: { color: C.text, fontWeight: "700", fontSize: 18 },
  card: {
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 16,
    marginTop: 12,
  },
  label: { color: C.text, fontWeight: "500", marginBottom: 6 },
  input: {
    backgroundColor: C.fieldBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: C.text,
  },
  tierRow: { flexDirection: "row", gap: 8 },
  tierChip: {
    backgroundColor: C.chipBg,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tierTxt: { color: C.purple, fontWeight: "700", fontSize: 11 },
  createBtn: {
    backgroundColor: C.purple,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    marginTop: 16,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  createTxt: { color: "#fff", fontWeight: "700" },
});
