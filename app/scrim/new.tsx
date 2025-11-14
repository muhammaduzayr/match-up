// app/scrim/new.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  ScrollView,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref, get, push, set } from "firebase/database";
import { rtdb, auth } from "../../firebaseConfig";

const C = {
  bg: "#F5F3F8",
  card: "#FFFFFF",
  text: "#222",
  dim: "#6F7080",
  purple: "#9B4B9C",
  purpleSoft: "rgba(155, 75, 156, 0.12)",
};

type SquadInfo = {
  id: string;
  name: string;
  tier?: string;
};

export default function NewScrimScreen() {
  const router = useRouter();
  const uid = auth.currentUser?.uid || null;

  const [loading, setLoading] = useState(true);
  const [squad, setSquad] = useState<SquadInfo | null>(null);
  const [matchFormat, setMatchFormat] = useState("BO3");
  const [timeText, setTimeText] = useState("");
  const [rankRequirement, setRankRequirement] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (!uid) {
        setLoading(false);
        return;
      }
      try {
        const snap = await get(ref(rtdb, "squads"));
        if (!snap.exists()) {
          setSquad(null);
        } else {
          const all = snap.val() as Record<string, any>;
          const entry = Object.entries(all).find(
            ([, value]) => (value as any)?.leaderUid === uid
          );
          if (!entry) {
            setSquad(null);
          } else {
            const [id, value] = entry;
            setSquad({
              id,
              name: (value as any)?.name ?? "My squad",
              tier: (value as any)?.tier ?? "",
            });
          }
        }
      } catch (e) {
        console.log("new scrim: load squad error", e);
        setSquad(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [uid]);

  const handleCreate = async () => {
    if (!uid || !squad) return;

    if (!matchFormat.trim() || !timeText.trim() || !rankRequirement.trim()) {
      Alert.alert("Missing info", "Please fill in format, time, and rank requirement.");
      return;
    }

    try {
      setSaving(true);
      const parentRef = ref(rtdb, "scrims");
      const scrimRef = push(parentRef);
      const createdAt = Date.now();

      await set(scrimRef, {
        ownerSquadId: squad.id,
        ownerSquadName: squad.name,
        ownerLeaderUid: uid,
        matchFormat: matchFormat.trim(),
        timeText: timeText.trim(),
        rankRequirement: rankRequirement.trim(),
        notes: notes.trim(),
        status: "open",
        createdAt,
      });

      const scrimId = scrimRef.key;
      if (scrimId) {
        router.replace({ pathname: "/scrim/[scrimId]", params: { scrimId } });
      } else {
        router.replace("/scrim");
      }
    } catch (e) {
      console.log("new scrim: create error", e);
      Alert.alert("Error", "Could not create scrim right now.");
    } finally {
      setSaving(false);
    }
  };

  if (!uid) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>Create scrim</Text>
        <Text style={styles.message}>You must be logged in to create a scrim.</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={C.purple} />
        <Text style={[styles.message, { marginTop: 8 }]}>Loading squad…</Text>
      </View>
    );
  }

  if (!squad) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>Create scrim</Text>
        <Text style={styles.message}>
          You need to be a squad leader to create a scrim post.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 18,
          paddingTop: 18,
          paddingBottom: 32,
        }}
      >
        {/* top bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color={C.purple} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>
          <Text style={styles.topTitle}>Create scrim</Text>
          <View style={{ width: 60 }} />
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Hosting squad</Text>
          <Text style={styles.squadName}>{squad.name}</Text>
          {!!squad.tier && <Text style={styles.squadTier}>{squad.tier}</Text>}
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Match format</Text>
          <View style={styles.formatRow}>
            {["BO1", "BO3", "BO5"].map((fmt) => {
              const active = matchFormat === fmt;
              return (
                <TouchableOpacity
                  key={fmt}
                  style={[
                    styles.formatChip,
                    active && styles.formatChipActive,
                  ]}
                  onPress={() => setMatchFormat(fmt)}
                >
                  <Text
                    style={[
                      styles.formatChipText,
                      active && styles.formatChipTextActive,
                    ]}
                  >
                    {fmt}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.label, { marginTop: 14 }]}>Time</Text>
          <TextInput
            style={styles.input}
            placeholder="Example: Tonight 9 PM, GMT+8"
            placeholderTextColor={C.dim}
            value={timeText}
            onChangeText={setTimeText}
          />

          <Text style={[styles.label, { marginTop: 14 }]}>Rank requirement</Text>
          <TextInput
            style={styles.input}
            placeholder="Example: Mythic 1200+, full comms"
            placeholderTextColor={C.dim}
            value={rankRequirement}
            onChangeText={setRankRequirement}
          />

          <Text style={[styles.label, { marginTop: 14 }]}>Notes (optional)</Text>
          <TextInput
            style={[styles.input, { height: 80, textAlignVertical: "top" }]}
            multiline
            placeholder="Any extra rules or expectations."
            placeholderTextColor={C.dim}
            value={notes}
            onChangeText={setNotes}
          />
        </View>

        <TouchableOpacity
          style={[styles.primaryBtn, saving && { opacity: 0.7 }]}
          onPress={handleCreate}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="checkmark" size={18} color="#fff" />
              <Text style={styles.primaryBtnText}>Post scrim</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  center: { justifyContent: "center", alignItems: "center", padding: 24 },
  title: { fontSize: 20, fontWeight: "700", color: C.text, marginBottom: 8 },
  message: { textAlign: "center", color: C.dim, fontSize: 14 },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 3, color: C.purple, fontWeight: "500" },
  topTitle: { fontSize: 16, fontWeight: "600", color: C.text },
  card: {
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    marginTop: 10,
  },
  label: { fontSize: 13, color: C.dim, marginBottom: 4 },
  squadName: { fontSize: 15, fontWeight: "600", color: C.text },
  squadTier: { fontSize: 12, color: C.dim, marginTop: 2 },
  formatRow: { flexDirection: "row", gap: 8 },
  formatChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: C.purpleSoft,
  },
  formatChipActive: {
    backgroundColor: C.purple,
  },
  formatChipText: { fontSize: 13, color: C.purple, fontWeight: "500" },
  formatChipTextActive: { color: "#fff" },
  input: {
    marginTop: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E3D7F0",
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: C.text,
    backgroundColor: "#fff",
  },
  primaryBtn: {
    marginTop: 18,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: C.purple,
    gap: 8,
  },
  primaryBtnText: { color: "#fff", fontWeight: "600" },
});
