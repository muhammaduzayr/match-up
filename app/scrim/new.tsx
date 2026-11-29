// app/scrim/new.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ref, get, push, set, update } from "firebase/database";
import { rtdb, auth } from "../../firebaseConfig";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text, TextInput } from "../../components/ui/Text";

type SquadInfo = {
  id: string;
  name: string;
  tier?: string;
};

export default function NewScrimScreen() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const uid = auth.currentUser?.uid || null;
  const params = useLocalSearchParams<{ scrimId?: string }>();
  const editId = typeof params.scrimId === "string" ? params.scrimId : "";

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

        // Editing: prefill from the existing scrim
        if (editId) {
          const scrimSnap = await get(ref(rtdb, `scrims/${editId}`));
          const v = scrimSnap.val();
          if (!v || v.ownerLeaderUid !== uid) {
            Alert.alert("Not found", "You can only edit your own scrims.");
            router.back();
            return;
          }
          setMatchFormat(v.matchFormat || "BO3");
          setTimeText(v.timeText || "");
          setRankRequirement(v.rankRequirement || "");
          setNotes(v.notes || "");
        }
      } catch (e) {
        console.log("new scrim: load squad error", e);
        setSquad(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [uid, editId]);

  const handleCreate = async () => {
    if (!uid || !squad) return;

    if (!matchFormat.trim() || !timeText.trim() || !rankRequirement.trim()) {
      Alert.alert("Missing info", "Please fill in format, time, and rank requirement.");
      return;
    }

    try {
      setSaving(true);

      if (editId) {
        await update(ref(rtdb, `scrims/${editId}`), {
          matchFormat: matchFormat.trim(),
          timeText: timeText.trim(),
          rankRequirement: rankRequirement.trim(),
          notes: notes.trim(),
          updatedAt: Date.now(),
        });
        router.replace({ pathname: "/scrim/[scrimId]", params: { scrimId: editId } });
        return;
      }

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
        <ActivityIndicator color={C.accent} />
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
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>
          <Text style={styles.topTitle}>{editId ? "Edit scrim" : "Create scrim"}</Text>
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
            <ActivityIndicator color={C.onAccent} />
          ) : (
            <>
              <Ionicons name="checkmark" size={18} color={C.onAccent} />
              <Text style={styles.primaryBtnText}>
                {editId ? "Save changes" : "Post scrim"}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  center: { justifyContent: "center", alignItems: "center", padding: 24 },
  title: { fontSize: 22, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text, marginBottom: 8 },
  message: { textAlign: "center", color: C.dim, fontSize: 14 },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 3, color: C.accent, fontFamily: "Barlow_500Medium" },
  topTitle: { fontSize: 18, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  card: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 16,
    marginTop: 10,
  },
  label: { fontSize: 13, color: C.dim, marginBottom: 4 },
  squadName: { fontSize: 17, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  squadTier: { fontSize: 12, color: C.dim, marginTop: 2 },
  formatRow: { flexDirection: "row", gap: 8 },
  formatChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 3,
    backgroundColor: C.accentSoft,
  },
  formatChipActive: {
    backgroundColor: C.accentFill,
  },
  formatChipText: { fontSize: 13, color: C.accent, fontFamily: "Barlow_500Medium" },
  formatChipTextActive: { color: C.onAccent },
  input: {
    marginTop: 4,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: C.text,
    backgroundColor: C.card,
  },
  primaryBtn: {
    marginTop: 18,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 3,
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    gap: 8,
  },
  primaryBtnText: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },
});
