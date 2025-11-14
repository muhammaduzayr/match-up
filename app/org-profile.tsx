// app/org-profile.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  Alert,
  TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ref, get, update } from "firebase/database";
import { rtdb, auth } from "../firebaseConfig";
import { signOut } from "firebase/auth";

const C = {
  bg: "#F4F5F9",
  card: "#FFFFFF",
  text: "#161721",
  dim: "#757B86",
  purple: "#AC65AD",
  border: "rgba(0,0,0,0.08)",
  soft: "#F1ECF8",
};

type Org = {
  name?: string;
  tag?: string;
  tier?: string;
  logoUrl?: string;
  logoBase64?: string;
  roster?: Record<string, { ign?: string; role?: string }>;
  stats?: {
    mplWins?: number;
    mscWins?: number;
    mSeriesWins?: number;
    otherWins?: number;
  };
};

type RosterItem = { key: string; ign: string; role: string };

export default function OrgProfile() {
  const router = useRouter();
  const { orgKey } = useLocalSearchParams();
  const key = typeof orgKey === "string" ? orgKey : "";

  const [loading, setLoading] = useState(true);
  const [org, setOrg] = useState<Org | null>(null);

  // Roster edit state
  const [editRoster, setEditRoster] = useState(false);
  const [rosterDraft, setRosterDraft] = useState<RosterItem[]>([]);

  // Stats edit state
  const [editingStats, setEditingStats] = useState(false);
  const [statsDraft, setStatsDraft] = useState({
    mplWins: 0,
    mscWins: 0,
    mSeriesWins: 0,
    otherWins: 0,
  });

  useEffect(() => {
    const load = async () => {
      try {
        if (!key) {
          setLoading(false);
          return;
        }
        const snap = await get(ref(rtdb, `orgDirectory/${key}`));
        if (!snap.exists()) {
          setOrg(null);
          return;
        }
        const data = snap.val() as Org;
        setOrg(data);

        // prime roster draft
        const items: RosterItem[] = [];
        if (data.roster) {
          Object.entries(data.roster).forEach(([rk, rv]) => {
            items.push({
              key: rk,
              ign: String(rv?.ign ?? ""),
              role: String(rv?.role ?? ""),
            });
          });
        }
        setRosterDraft(items);

        // prime stats draft
        const st = data.stats || {};
        setStatsDraft({
          mplWins: toNum(st.mplWins),
          mscWins: toNum(st.mscWins),
          mSeriesWins: toNum(st.mSeriesWins),
          otherWins: toNum(st.otherWins),
        });
      } catch (e) {
        console.log("org profile load error:", e);
        setOrg(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [key]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      router.replace("/loginpage");
    } catch (e: any) {
      Alert.alert("Error", e?.message || "Failed to log out");
    }
  };

  const logoUri = useMemo(() => {
    if (!org) return "";
    if (org.logoUrl) return org.logoUrl;
    if (org.logoBase64) return `data:image/jpeg;base64,${org.logoBase64}`;
    return "";
  }, [org]);

  // ------- ROSTER actions -------
  const addPlayer = () => {
    const nextIndex = rosterDraft.length + 1;
    setRosterDraft((prev) => [
      ...prev,
      { key: `player${nextIndex}`, ign: "", role: "" },
    ]);
  };

  const removePlayer = (idx: number) => {
    setRosterDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  const updatePlayer = (idx: number, field: "ign" | "role", val: string) => {
    setRosterDraft((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: val };
      return copy;
    });
  };

  const saveRoster = async () => {
    try {
      const obj: Record<string, { ign: string; role: string }> = {};
      rosterDraft.forEach((p, i) => {
        const k = p.key || `player${i + 1}`;
        obj[k] = { ign: p.ign.trim(), role: p.role.trim() };
      });

      await update(ref(rtdb, `orgDirectory/${key}`), {
        roster: obj,
        updatedAt: Date.now(),
      });

      setOrg((prev) => (prev ? { ...prev, roster: obj } : prev));
      setEditRoster(false);
      Alert.alert("Saved", "Roster updated.");
    } catch (e: any) {
      console.log("save roster error", e);
      Alert.alert("Error", e?.message || "Failed to save roster.");
    }
  };

  // ------- STATS actions -------
  const saveStats = async () => {
    try {
      if (!key) return;
      const safe = {
        mplWins: toNum(statsDraft.mplWins),
        mscWins: toNum(statsDraft.mscWins),
        mSeriesWins: toNum(statsDraft.mSeriesWins),
        otherWins: toNum(statsDraft.otherWins),
      };
      await update(ref(rtdb, `orgDirectory/${key}`), {
        stats: safe,
        updatedAt: Date.now(),
      });
      setOrg((p) => (p ? { ...p, stats: safe } : p));
      setEditingStats(false);
      Alert.alert("Saved", "Statistics updated.");
    } catch (e: any) {
      console.log("save stats error:", e);
      Alert.alert("Error", e?.message || "Failed to save statistics.");
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={C.purple} />
      </View>
    );
  }

  if (!org) {
    return (
      <View style={[styles.container, { padding: 16 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backRow}>
          <Ionicons name="chevron-back" size={22} color={C.purple} />
          <Text style={styles.backTxt}>Back</Text>
        </TouchableOpacity>
        <Text style={[styles.title, { marginTop: 16 }]}>Organization</Text>
        <Text style={{ marginTop: 10, color: C.dim }}>
          Organization not found. Open this screen via org login/register so it
          receives <Text style={{ fontWeight: "700" }}>orgKey</Text>.
        </Text>
      </View>
    );
  }

  const st = org.stats || {};
  const mplWins = toNum(st.mplWins);
  const mscWins = toNum(st.mscWins);
  const mSeriesWins = toNum(st.mSeriesWins);
  const otherWins = toNum(st.otherWins);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {/* header */}
        <View style={styles.headerTop}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backRow}>
            <Ionicons name="chevron-back" size={22} color={C.purple} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              router.push({ pathname: "/org-profile-edit", params: { orgKey: key } })
            }
            style={styles.editBtn}
          >
            <Ionicons name="create-outline" size={18} color="#fff" />
            <Text style={styles.editTxt}>Edit</Text>
          </TouchableOpacity>
        </View>

        {/* main org info */}
        <View style={styles.topCard}>
          <View style={styles.avatarWrap}>
            {logoUri ? (
              <Image source={{ uri: logoUri }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Ionicons name="business-outline" size={34} color={C.purple} />
              </View>
            )}
          </View>

          <Text style={styles.orgName}>{org.name || "Organization"}</Text>
          <Text style={styles.subtitle}>
            {org.tag ? `${org.tag} Team` : "MLBB organization"}
          </Text>

          <View style={styles.verifyPill}>
            <Text style={styles.verifyTxt}>
              {org.tier ? org.tier.toUpperCase() : "ORG"}
            </Text>
          </View>

          <View style={styles.topRow}>
            <View style={styles.smallCard}>
              <Text style={styles.smallLabel}>Tag</Text>
              <Text style={styles.smallValue}>{org.tag || "-"}</Text>
            </View>
            <View style={styles.smallCard}>
              <Text style={styles.smallLabel}>Tier</Text>
              <Text style={styles.smallValue}>{org.tier || "-"}</Text>
            </View>
          </View>
        </View>

        {/* ROSTER */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Roster</Text>

            {editRoster ? (
              <View style={{ flexDirection: "row" }}>
                <TouchableOpacity
                  style={styles.btnGhost}
                  onPress={() => {
                    // reset from DB snapshot and exit edit
                    const items: RosterItem[] = [];
                    if (org.roster) {
                      Object.entries(org.roster).forEach(([rk, rv]) => {
                        items.push({
                          key: rk,
                          ign: String(rv?.ign ?? ""),
                          role: String(rv?.role ?? ""),
                        });
                      });
                    }
                    setRosterDraft(items);
                    setEditRoster(false);
                  }}
                >
                  <Ionicons name="close-outline" size={18} color={C.purple} />
                  <Text style={styles.btnGhostTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnPrimary} onPress={saveRoster}>
                  <Ionicons name="save-outline" size={18} color="#fff" />
                  <Text style={styles.btnPrimaryTxt}>Save</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.btnPrimary} onPress={() => setEditRoster(true)}>
                <Ionicons name="create-outline" size={18} color="#fff" />
                <Text style={styles.btnPrimaryTxt}>Edit roster</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* two-column grid */}
          <View style={styles.grid2}>
            {(editRoster ? rosterDraft : toRosterList(org)).map((p, idx) => (
              <View key={`${p.key}-${idx}`} style={styles.rosterCard}>
                {editRoster ? (
                  <>
                    <Text style={styles.rosterLabel}>IGN</Text>
                    <TextInput
                      value={p.ign}
                      onChangeText={(t) => updatePlayer(idx, "ign", t)}
                      placeholder="Player IGN"
                      placeholderTextColor={C.dim}
                      style={styles.input}
                    />
                    <Text style={styles.rosterLabel}>Role</Text>
                    <TextInput
                      value={p.role}
                      onChangeText={(t) => updatePlayer(idx, "role", t)}
                      placeholder="Jungler / Midlaner / ..."
                      placeholderTextColor={C.dim}
                      style={styles.input}
                    />
                    <TouchableOpacity style={styles.removeBtn} onPress={() => removePlayer(idx)}>
                      <Ionicons name="trash-outline" size={16} color="#fff" />
                      <Text style={styles.removeTxt}>Remove</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <Text style={styles.ignTxt}>{p.ign || "—"}</Text>
                    <View style={styles.rolePill}>
                      <Text style={styles.roleTxt}>{p.role || "Role"}</Text>
                    </View>
                  </>
                )}
              </View>
            ))}

            {editRoster && (
              <TouchableOpacity style={[styles.rosterCard, styles.addCard]} onPress={addPlayer}>
                <Ionicons name="add-circle-outline" size={28} color={C.purple} />
                <Text style={{ color: C.purple, fontWeight: "600", marginTop: 6 }}>
                  Add player
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* STATISTICS */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Statistics</Text>
            {editingStats ? (
              <View style={{ flexDirection: "row" }}>
                <TouchableOpacity
                  style={styles.btnGhost}
                  onPress={() => {
                    setStatsDraft({ mplWins, mscWins, mSeriesWins, otherWins });
                    setEditingStats(false);
                  }}
                >
                  <Ionicons name="close-outline" size={18} color={C.purple} />
                  <Text style={styles.btnGhostTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnPrimary} onPress={saveStats}>
                  <Ionicons name="save-outline" size={18} color="#fff" />
                  <Text style={styles.btnPrimaryTxt}>Save</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.btnPrimary} onPress={() => setEditingStats(true)}>
                <Ionicons name="create-outline" size={18} color="#fff" />
                <Text style={styles.btnPrimaryTxt}>Edit stats</Text>
              </TouchableOpacity>
            )}
          </View>

          {editingStats ? (
            <>
              <View style={styles.statsRow}>
                <StatInput
                  label="MPL Wins"
                  value={statsDraft.mplWins}
                  onChange={(n) => setStatsDraft((p) => ({ ...p, mplWins: n }))}
                />
                <StatInput
                  label="MSC Wins"
                  value={statsDraft.mscWins}
                  onChange={(n) => setStatsDraft((p) => ({ ...p, mscWins: n }))}
                />
              </View>
              <View style={styles.statsRow}>
                <StatInput
                  label="M-Series Wins"
                  value={statsDraft.mSeriesWins}
                  onChange={(n) => setStatsDraft((p) => ({ ...p, mSeriesWins: n }))}
                />
                <StatInput
                  label="Other Titles"
                  value={statsDraft.otherWins}
                  onChange={(n) => setStatsDraft((p) => ({ ...p, otherWins: n }))}
                />
              </View>
            </>
          ) : (
            <>
              <View style={styles.statsRow}>
                <StatCard label="MPL Wins" value={mplWins} />
                <StatCard label="MSC Wins" value={mscWins} />
              </View>
              <View style={styles.statsRow}>
                <StatCard label="M-Series Wins" value={mSeriesWins} />
                <StatCard label="Other Titles" value={otherWins} />
              </View>
            </>
          )}
        </View>

        {/* logout */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={18} color="#fff" />
          <Text style={styles.logoutTxt}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

/* ---------------- helpers & mini components ---------------- */
function toNum(v: any) {
  const n = parseInt(String(v ?? 0), 10);
  return Number.isFinite(n) ? n : 0;
}
function toRosterList(org: Org): RosterItem[] {
  const arr: RosterItem[] = [];
  if (org.roster) {
    Object.entries(org.roster).forEach(([k, v]) =>
      arr.push({ key: k, ign: String(v?.ign ?? ""), role: String(v?.role ?? "") })
    );
  }
  return arr;
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.statCard}>
      <Ionicons name="trophy-outline" size={22} color={C.purple} />
      <Text style={styles.statTitle}>{label}</Text>
      <Text style={styles.statNum}>{value}</Text>
    </View>
  );
}

function StatInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <View style={styles.statCard}>
      <Ionicons name="trophy-outline" size={22} color={C.purple} />
      <Text style={styles.statTitle}>{label}</Text>
      <TextInput
        value={String(value)}
        onChangeText={(t) => onChange(toNum(t))}
        keyboardType="numeric"
        inputMode="numeric"
        style={styles.statInput}
        placeholder="0"
        placeholderTextColor={C.dim}
      />
    </View>
  );
}

/* ------------------------------- styles ------------------------------- */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  title: { fontSize: 24, fontWeight: "700", color: C.text },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  backRow: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 4, color: C.purple, fontSize: 15 },
  editBtn: {
    backgroundColor: C.purple,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  editTxt: { color: "#fff", fontWeight: "600" },

  topCard: {
    backgroundColor: "#fff",
    marginTop: 16,
    marginHorizontal: 16,
    borderRadius: 20,
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 40,
    paddingBottom: 20,
  },
  avatarWrap: {
    width: 118,
    height: 118,
    borderRadius: 999,
    borderWidth: 5,
    borderColor: "rgba(172, 101, 173, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: { width: 105, height: 105, borderRadius: 999 },
  avatarPlaceholder: {
    backgroundColor: "#F2E8F6",
    alignItems: "center",
    justifyContent: "center",
  },
  orgName: { marginTop: 14, fontSize: 22, fontWeight: "700", color: C.text },
  subtitle: { marginTop: 4, color: C.dim, fontSize: 14 },
  verifyPill: {
    marginTop: 8,
    backgroundColor: "#FFE6F1",
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 999,
  },
  verifyTxt: { color: "#D27C9C", fontWeight: "600" },
  topRow: { flexDirection: "row", gap: 14, marginTop: 18 },
  smallCard: {
    flex: 1,
    backgroundColor: "#F4EDFF",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  smallLabel: { fontSize: 12, color: C.dim },
  smallValue: { fontSize: 14, fontWeight: "600", color: C.text },

  sectionCard: {
    backgroundColor: "#fff",
    marginTop: 16,
    marginHorizontal: 16,
    borderRadius: 18,
    padding: 16,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: "600", color: C.text },

  // 2-column roster grid
  grid2: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  rosterCard: {
    width: "48%",
    backgroundColor: "#F8F7FC",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12,
  },
  ignTxt: { fontWeight: "700", color: C.text, marginBottom: 8 },
  rolePill: {
    alignSelf: "flex-start",
    backgroundColor: C.soft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  roleTxt: { color: C.purple, fontWeight: "600", fontSize: 12 },

  // inputs/buttons for roster edit
  rosterLabel: { fontSize: 12, color: C.dim, marginBottom: 6 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: C.text,
    marginBottom: 8,
  },
  removeBtn: {
    backgroundColor: "#E37B6A",
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  removeTxt: { color: "#fff", fontWeight: "600", fontSize: 12 },
  addCard: { alignItems: "center", justifyContent: "center" },

  // shared buttons
  btnPrimary: {
    backgroundColor: C.purple,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginLeft: 10,
  },
  btnPrimaryTxt: { color: "#fff", fontWeight: "600", fontSize: 12 },
  btnGhost: {
    backgroundColor: "#F4EDFF",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  btnGhostTxt: { color: C.purple, fontWeight: "600", fontSize: 12 },

  // stats styles
  statsRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  statCard: {
    width: "48%",
    backgroundColor: "#F8F7FC",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
  },
  statTitle: { color: C.dim, fontSize: 12, marginTop: 6, textAlign: "center" },
  statNum: { color: C.text, fontSize: 20, fontWeight: "700", marginTop: 6 },
  statInput: {
    marginTop: 6,
    width: 80,
    textAlign: "center",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    paddingVertical: 6,
    color: C.text,
    fontWeight: "700",
  },

  logoutBtn: {
    marginHorizontal: 16,
    marginTop: 18,
    backgroundColor: "#E37B6A",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 14,
  },
  logoutTxt: { color: "#fff", fontWeight: "600" },
});
