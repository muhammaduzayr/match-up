// app/groups/index.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ref, set, remove, onValue, off, push, update, child } from "firebase/database";
import { rtdb } from "../../firebaseConfig";
import { useAuth } from "../../hooks/useAuth";
import { useRouter } from "expo-router";

const C = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  text: "#1E1E1E",
  textDim: "#6F7682",
  purple: "rgba(172,101,173,1)",
  border: "rgba(0,0,0,0.06)",
  chip: "#F1EDFF",
  chip2: "#EEE6FF",
  fieldBg: "#F1F1F1",
  dangerBg: "#FBE9E9",
  dangerTxt: "#A34A4A",
  successBg: "#E8FBF0",
  successTxt: "#1E8E4E",
};

type Squad = {
  name: string;
  tier: "pro" | "semi-pro" | "amateur";
  leaderUid: string;
  counts?: { members?: number; pending?: number };
  members?: Record<string, { role?: string; joinedAt?: number }>;
  requests?: Record<string, { status?: string; requestedAt?: number }>;
};

const TIERS: Array<Squad["tier"] | "all"> = ["all", "pro", "semi-pro", "amateur"];

export default function GroupsIndex() {
  const { user } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [squads, setSquads] = useState<Record<string, Squad>>({});
  const [myMembership, setMyMembership] = useState<Record<string, { role?: string }>>({});
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState<"all" | Squad["tier"]>("all");

  // Inline create sheet
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTier, setNewTier] = useState<Squad["tier"]>("pro");
  const [justCreatedId, setJustCreatedId] = useState<string | null>(null);

  // Inline detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Squad | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // List of squads (live)
  useEffect(() => {
    const r = ref(rtdb, "squads");
    const cb = onValue(
      r,
      (snap) => {
        const val = (snap.exists() ? snap.val() : {}) as Record<string, Squad>;
        setSquads(val || {});
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => {
      try { off(r, "value", cb as any); } catch {}
    };
  }, []);

  // My membership (live)
  useEffect(() => {
    if (!user) {
      setMyMembership({});
      return;
    }
    const r = ref(rtdb, `userSquads/${user.uid}`);
    const cb = onValue(r, (snap) => {
      const val = (snap.exists() ? snap.val() : {}) as Record<string, { role?: string }>;
      setMyMembership(val || {});
    });
    return () => {
      try { off(r, "value", cb as any); } catch {}
    };
  }, [user]);

  // Load a squad into the detail modal (live)
  useEffect(() => {
    if (!detailId) return;
    setDetailLoading(true);
    const r = ref(rtdb, `squads/${detailId}`);
    const cb = onValue(
      r,
      (snap) => {
        const val = (snap.exists() ? snap.val() : null) as Squad | null;
        setDetail(val);
        setDetailLoading(false);
      },
      () => setDetailLoading(false)
    );
    return () => {
      try { off(r, "value", cb as any); } catch {}
    };
  }, [detailId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.entries(squads)
      .filter(([_, s]) => (tier === "all" ? true : s?.tier === tier))
      .filter(([_, s]) => {
        const nm = s?.name || "";
        return q ? nm.toLowerCase().includes(q) : true;
      });
  }, [squads, tier, query]);

  const isLeader = (squad?: Squad | null) => !!user && !!squad && squad.leaderUid === user.uid;

  // actions
  const join = async (squadId: string) => {
    if (!user) {
      Alert.alert("Login required", "Please login first.");
      return;
    }
    try {
      await set(ref(rtdb, `squads/${squadId}/requests/${user.uid}`), {
        status: "pending",
        requestedAt: Date.now(),
      });
      Alert.alert("Requested", "Your request was sent to the squad leader.");
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not send request.");
    }
  };

  const unjoin = async (squadId: string) => {
    if (!user) return;
    try {
      await remove(ref(rtdb, `squads/${squadId}/members/${user.uid}`));
      await remove(ref(rtdb, `userSquads/${user.uid}/${squadId}`));
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not leave squad.");
    }
  };

  const acceptRequest = async (squadId: string, uid: string) => {
    if (!user) return;
    const s = squads[squadId] || detail;
    if (!s || s.leaderUid !== user.uid) return;
    try {
      await set(ref(rtdb, `squads/${squadId}/members/${uid}`), {
        role: "Member",
        joinedAt: Date.now(),
      });
      await set(ref(rtdb, `userSquads/${uid}/${squadId}`), { role: "Member" });
      await remove(ref(rtdb, `squads/${squadId}/requests/${uid}`));
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not accept.");
    }
  };

  const removeRequest = async (squadId: string, uid: string) => {
    if (!user) return;
    const s = squads[squadId] || detail;
    if (!s || s.leaderUid !== user.uid) return;
    try {
      await remove(ref(rtdb, `squads/${squadId}/requests/${uid}`));
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not remove request.");
    }
  };

  // delete squad (leader only) — used by modal and list card
  const deleteSquad = (squadId: string) => {
    if (!user) return;
    const s = squads[squadId] || detail;
    if (!s || s.leaderUid !== user.uid) return;

    Alert.alert(
      "Delete squad?",
      "This will remove the squad and its requests/members under /squads. Other users' backrefs under /userSquads will remain due to rules.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await remove(ref(rtdb, `squads/${squadId}`));
              if (s.tier) {
                await remove(ref(rtdb, `squadsByTier/${s.tier}/${squadId}`));
              }
              await remove(ref(rtdb, `userSquads/${user.uid}/${squadId}`)); // leader's backref
              setDetailOpen(false);
              setDetailId(null);
              setJustCreatedId(null);
              Alert.alert("Deleted", "Squad deleted.");
            } catch (e: any) {
              Alert.alert("Error", e?.message ?? "Could not delete squad.");
            }
          },
        },
      ]
    );
  };

  // inline create
  const createInline = async () => {
    if (!user) {
      Alert.alert("Login required", "Please login first.");
      return;
    }
    const trimmed = newName.trim();
    if (!trimmed) {
      Alert.alert("Missing", "Please enter a squad name.");
      return;
    }

    try {
      setCreating(true);
      const squadsRef = ref(rtdb, "squads");
      const key = push(child(squadsRef, "_")).key;
      if (!key) throw new Error("Failed to create squad id.");

      const payload = {
        name: trimmed,
        tier: newTier,
        leaderUid: user.uid,
        createdAt: Date.now(),
        counts: { members: 1, pending: 0 },
      };

      await set(ref(rtdb, `squads/${key}`), payload);
      await set(ref(rtdb, `squads/${key}/members/${user.uid}`), {
        role: "Leader",
        joinedAt: Date.now(),
      });
      await set(ref(rtdb, `userSquads/${user.uid}/${key}`), { role: "Leader" });
      await set(ref(rtdb, `squadsByTier/${newTier}/${key}`), true);
      await update(ref(rtdb, `profiles/${user.uid}`), { squad: trimmed });

      setShowCreate(false);
      setJustCreatedId(key);
      setNewName("");

      // open detail modal for the new squad (no navigation)
      setDetailId(key);
      setDetailOpen(true);
    } catch (e: any) {
      const msg =
        e?.code === "PERMISSION_DENIED"
          ? "Permission denied by Realtime Database rules."
          : e?.message ?? "Could not create squad.";
      Alert.alert("Error", msg);
    } finally {
      setCreating(false);
    }
  };

  const openDetail = (id: string) => {
    setDetailId(id);
    setDetailOpen(true);
  };

  const closeDetail = () => {
    setDetailOpen(false);
    setTimeout(() => setDetailId(null), 150);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40 }}>
        {/* Back button */}
        <View style={s.topBar}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={s.backBtn}
          >
            <Ionicons name="chevron-back" size={22} color={C.purple} />
            <Text style={s.backTxt}>Back</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.title}>Squads</Text>

        {/* Filters */}
        <View style={s.filters}>
          {TIERS.map((t) => (
            <TouchableOpacity
              key={t}
              style={[s.chip, tier === t && { backgroundColor: C.purple }]}
              onPress={() => setTier(t)}
            >
              <Text style={[s.chipTxt, tier === t && { color: "#fff" }]}>
                {t === "all" ? "All" : t.replace("-", " ")}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Search */}
        <View style={s.searchBox}>
          <Ionicons name="search" size={16} color={C.textDim} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search squad"
            placeholderTextColor={C.textDim}
            style={{ flex: 1, marginLeft: 8, color: C.text }}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>

        {/* Open inline Create sheet */}
        <TouchableOpacity style={s.createBtn} onPress={() => setShowCreate(true)}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={s.createTxt}>Create squad</Text>
        </TouchableOpacity>

        {loading ? (
          <ActivityIndicator color={C.purple} style={{ marginTop: 18 }} />
        ) : filtered.length === 0 ? (
          <Text style={{ color: C.textDim, marginTop: 12 }}>No squads found.</Text>
        ) : (
          filtered.map(([id, sData]) => {
            const isMember = !!myMembership[id];
            const members = sData?.counts?.members ?? (sData?.members ? Object.keys(sData.members).length : 0);
            const pending = sData?.counts?.pending ?? (sData?.requests ? Object.keys(sData.requests).length : 0);
            const highlight = justCreatedId === id;
            const iAmLeader = !!user && sData?.leaderUid === user.uid;

            return (
              <View key={id} style={[squadStyles.card, highlight && { borderColor: C.purple, borderWidth: 2 }]}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={squadStyles.name}>{sData?.name || "Unnamed squad"}</Text>
                    <View style={squadStyles.row}>
                      <View style={squadStyles.tierChip}>
                        <Text style={squadStyles.tierTxt}>{(sData?.tier || "amateur").toUpperCase()}</Text>
                      </View>
                      <Text style={squadStyles.meta}>
                        {members} {members === 1 ? "member" : "members"} · {pending} pending
                      </Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    {iAmLeader && (
                      <TouchableOpacity
                        onPress={() => deleteSquad(id)}
                        style={squadStyles.trashIconBtn}
                        accessibilityLabel="Delete squad"
                      >
                        <Ionicons name="trash-outline" size={18} color={C.dangerTxt} />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => openDetail(id)} accessibilityRole="button" accessibilityLabel="Open squad">
                      <Ionicons name="chevron-forward" size={20} color={C.textDim} />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                  {isMember ? (
                    <TouchableOpacity style={squadStyles.secondary} onPress={() => unjoin(id)}>
                      <Text style={squadStyles.secondaryTxt}>Unjoin</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity style={squadStyles.primary} onPress={() => join(id)}>
                      <Text style={squadStyles.primaryTxt}>Request to join</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* --------------- Create Squad Sheet (no navigation) --------------- */}
      {showCreate && (
        <KeyboardAvoidingView
          behavior={Platform.select({ ios: "padding", android: undefined })}
          style={sheet.wrap}
        >
          <TouchableOpacity style={sheet.backdrop} activeOpacity={1} onPress={() => setShowCreate(false)} />
          <View style={sheet.card}>
            <View style={sheet.header}>
              <Text style={sheet.title}>Create squad</Text>
              <TouchableOpacity onPress={() => setShowCreate(false)}>
                <Ionicons name="close" size={20} color={C.textDim} />
              </TouchableOpacity>
            </View>

            <Text style={sheet.label}>Name</Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Your squad name"
              placeholderTextColor={C.textDim}
              style={sheet.input}
              autoCapitalize="words"
            />

            <Text style={[sheet.label, { marginTop: 12 }]}>Tier</Text>
            <View style={sheet.tierRow}>
              {(["pro", "semi-pro", "amateur"] as const).map((t) => {
                const active = newTier === t;
                return (
                  <TouchableOpacity
                    key={t}
                    style={[sheet.tierChip, active && { backgroundColor: C.purple }]}
                    onPress={() => setNewTier(t)}
                  >
                    <Text style={[sheet.tierTxt, active && { color: "#fff" }]}>{t.toUpperCase()}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity style={[sheet.createBtn, creating && { opacity: 0.6 }]} disabled={creating} onPress={createInline}>
              <Ionicons name="save-outline" size={18} color="#fff" />
              <Text style={sheet.createTxt}>{creating ? "Creating…" : "Create"}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}

      {/* --------------- Squad Detail Modal (no navigation) --------------- */}
      <Modal visible={detailOpen} animationType="slide" onRequestClose={closeDetail}>
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          <View style={detailS.topBar}>
            <TouchableOpacity onPress={closeDetail} style={detailS.backBtn}>
              <Ionicons name="chevron-back" size={22} color={C.purple} />
              <Text style={detailS.backTxt}>Back</Text>
            </TouchableOpacity>

            {!!detail && isLeader(detail) && (
              <TouchableOpacity onPress={() => deleteSquad(detailId!)} style={detailS.trashBtn}>
                <Ionicons name="trash-outline" size={20} color={C.dangerTxt} />
              </TouchableOpacity>
            )}
          </View>

          {detailLoading || !detailId ? (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              <ActivityIndicator color={C.purple} />
              <Text style={{ marginTop: 6, color: C.textDim }}>Loading squad…</Text>
            </View>
          ) : !detail ? (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: C.textDim }}>Squad not found.</Text>
            </View>
          ) : (
            <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40 }}>
              {/* header card */}
              <View style={detailS.headerCard}>
                <View>
                  <Text style={detailS.name}>{detail.name}</Text>
                  <View style={{ flexDirection: "row", marginTop: 6, alignItems: "center", gap: 10 }}>
                    <View style={squadStyles.tierChip}>
                      <Text style={squadStyles.tierTxt}>{detail.tier.toUpperCase()}</Text>
                    </View>
                    <Text style={squadStyles.meta}>
                      {(detail.counts?.members ?? (detail.members ? Object.keys(detail.members).length : 0))} members ·{" "}
                      {(detail.counts?.pending ?? (detail.requests ? Object.keys(detail.requests).length : 0))} pending
                    </Text>
                  </View>
                </View>
              </View>

              {/* members */}
              <View style={detailS.card}>
                <Text style={detailS.title}>Members</Text>
                {detail.members && Object.keys(detail.members).length > 0 ? (
                  Object.entries(detail.members).map(([uid, m]) => (
                    <View key={uid} style={detailS.row}>
                      <View>
                        <Text style={detailS.rowName}>{uid}</Text>
                        <Text style={detailS.rowSub}>{m.role || "Member"}</Text>
                      </View>
                      {detail.leaderUid === uid && (
                        <View style={detailS.leaderPill}>
                          <Text style={detailS.leaderTxt}>Leader</Text>
                        </View>
                      )}
                    </View>
                  ))
                ) : (
                  <Text style={{ color: C.textDim }}>No members yet.</Text>
                )}

                {!!user && detail.members?.[user.uid] && (
                  <TouchableOpacity style={[detailS.leaveBtn, { marginTop: 12 }]} onPress={() => unjoin(detailId!)}>
                    <Text style={detailS.leaveTxt}>Leave squad</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* requests — leader only */}
              {isLeader(detail) && (
                <View style={detailS.card}>
                  <Text style={detailS.title}>Join requests</Text>
                  {detail.requests && Object.keys(detail.requests).length > 0 ? (
                    Object.entries(detail.requests).map(([uid, r]) => (
                      <View key={uid} style={detailS.reqRow}>
                        <View>
                          <Text style={detailS.rowName}>{uid}</Text>
                          <Text style={detailS.rowSub}>{r.status || "pending"}</Text>
                        </View>
                        <View style={{ flexDirection: "row", gap: 6 }}>
                          <TouchableOpacity style={detailS.acceptBtn} onPress={() => acceptRequest(detailId!, uid)}>
                            <Text style={detailS.acceptTxt}>Accept</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={detailS.removeBtn} onPress={() => removeRequest(detailId!, uid)}>
                            <Text style={detailS.removeTxt}>Remove</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  ) : (
                    <Text style={{ color: C.textDim }}>No pending requests.</Text>
                  )}
                </View>
              )}

              {isLeader(detail) && (
                <TouchableOpacity style={detailS.deleteBigBtn} onPress={() => deleteSquad(detailId!)}>
                  <Ionicons name="trash-outline" size={18} color="#fff" />
                  <Text style={detailS.deleteBigTxt}>Delete squad</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          )}
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  topBar: { height: 42, justifyContent: "center" },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.purple, fontSize: 14 },
  title: { fontSize: 20, fontWeight: "700", color: C.text, marginBottom: 12 },
  filters: { flexDirection: "row", gap: 8, marginBottom: 10, flexWrap: "wrap" },
  chip: {
    backgroundColor: C.chip,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipTxt: { color: C.purple, fontWeight: "600" },
  searchBox: {
    backgroundColor: C.fieldBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  createBtn: {
    alignSelf: "flex-start",
    backgroundColor: C.purple,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    gap: 6,
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  createTxt: { color: "#fff", fontWeight: "600" },
});

// rest of squadStyles, sheet, detailS stay exactly the same as in your file
const squadStyles = StyleSheet.create({
  card: {
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: C.border,
  },
  name: { fontSize: 16, fontWeight: "700", color: C.text },
  row: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 },
  tierChip: { backgroundColor: C.chip2, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  tierTxt: { color: C.purple, fontWeight: "700", fontSize: 11 },
  meta: { color: C.textDim, fontSize: 12 },
  primary: { backgroundColor: C.purple, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  primaryTxt: { color: "#fff", fontWeight: "700" },
  secondary: { backgroundColor: C.dangerBg, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  secondaryTxt: { color: C.dangerTxt, fontWeight: "700" },
  trashIconBtn: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: "#FFF0F0",
  },
});

const sheet = StyleSheet.create({
  wrap: { position: "absolute", inset: 0, justifyContent: "flex-end" } as any,
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.25)" },
  card: { backgroundColor: "#fff", padding: 16, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  title: { fontSize: 16, fontWeight: "700", color: C.text },
  label: { color: C.text, fontWeight: "500", marginTop: 6, marginBottom: 6 },
  input: { backgroundColor: C.fieldBg, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: C.text },
  tierRow: { flexDirection: "row", gap: 8, marginTop: 2 },
  tierChip: { backgroundColor: C.chip2, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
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

const detailS = StyleSheet.create({
  topBar: {
    height: 42,
    justifyContent: "space-between",
    paddingHorizontal: 12,
    backgroundColor: C.bg,
    flexDirection: "row",
    alignItems: "center",
  },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.purple, fontSize: 14 },
  trashBtn: { padding: 6, borderRadius: 10, backgroundColor: "#FFF0F0" },
  headerCard: { backgroundColor: C.card, borderRadius: 16, padding: 16, marginBottom: 10, marginHorizontal: 18 },
  name: { fontSize: 18, fontWeight: "700", color: C.text },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16, marginTop: 12, marginHorizontal: 18 },
  title: { fontWeight: "700", color: C.text, marginBottom: 8 },
  row: {
    backgroundColor: "#FAFAFD",
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  reqRow: {
    backgroundColor: "#FAFAFD",
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowName: { color: C.text, fontWeight: "600" },
  rowSub: { color: C.textDim, fontSize: 12, marginTop: 2 },
  leaderPill: { backgroundColor: C.successBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  leaderTxt: { color: C.successTxt, fontWeight: "700", fontSize: 11 },
  leaveBtn: { backgroundColor: C.dangerBg, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, alignSelf: "flex-start" },
  leaveTxt: { color: C.dangerTxt, fontWeight: "700" },
  acceptBtn: { backgroundColor: C.purple, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  acceptTxt: { color: "#fff", fontWeight: "700" },
  removeBtn: { backgroundColor: "#EFE7F5", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  removeTxt: { color: C.text, fontWeight: "700" },
  deleteBigBtn: {
    backgroundColor: "#EF4444",
    marginTop: 18,
    marginHorizontal: 18,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  deleteBigTxt: { color: "#fff", fontWeight: "700" },
});
