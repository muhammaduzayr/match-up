// app/org-profile.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ref, get, update } from "firebase/database";
import { rtdb, auth } from "../firebaseConfig";
import { signOut } from "firebase/auth";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";
import { ThemeSwitch } from "../components/ui/ThemeSwitch";
import { FeedbackLink } from "../components/FeedbackLink";

type Org = {
  name?: string;
  tag?: string;
  tier?: string;
  logoUrl?: string;
  logoBase64?: string;
  roster?: Record<string, { ign?: string; role?: string }>;
  approved?: boolean;
  stats?: {
    mplWins?: number;
    mscWins?: number;
    mSeriesWins?: number;
    otherWins?: number;
  };
};

type RosterItem = { key: string; ign: string; role: string };

export default function OrgProfile() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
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
    setRosterDraft((prev) => {
      // pick the first playerN key not already used, so no row is overwritten
      const used = new Set(prev.map((p) => p.key));
      let n = prev.length + 1;
      while (used.has(`player${n}`)) n++;
      return [...prev, { key: `player${n}`, ign: "", role: "" }];
    });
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
        if (!p.ign.trim() && !p.role.trim()) return; // skip blank rows
        let k = p.key || `player${i + 1}`;
        while (obj[k]) k = `${k}_`; // never let two rows share a key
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
        <ActivityIndicator color={C.accent} />
      </View>
    );
  }

  if (!org) {
    return (
      <View style={[styles.container, { padding: 16 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backRow}>
          <Ionicons name="chevron-back" size={22} color={C.accent} />
          <Text style={styles.backTxt}>Back</Text>
        </TouchableOpacity>
        <Text style={[styles.title, { marginTop: 16 }]}>Organization</Text>
        <Text style={{ marginTop: 10, color: C.dim }}>
          Organization not found. Open this screen via org login/register so it
          receives <Text style={{ fontFamily: "Barlow_700Bold" }}>orgKey</Text>.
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
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              router.push({ pathname: "/org-profile-edit", params: { orgKey: key } })
            }
            style={styles.editBtn}
          >
            <Ionicons name="create-outline" size={18} color={C.onAccent} />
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
                <Ionicons name="business-outline" size={34} color={C.accent} />
              </View>
            )}
          </View>

          <Text style={styles.orgName}>{org.name || "Organization"}</Text>
          <Text style={styles.subtitle}>
            {org.tag ? `${org.tag} Team` : "MLBB organization"}
          </Text>
          {org.approved !== true && (
            <Text style={{ color: C.warn, fontSize: 12, marginTop: 2 }}>Pending approval</Text>
          )}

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
                  <Ionicons name="close-outline" size={18} color={C.accent} />
                  <Text style={styles.btnGhostTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnPrimary} onPress={saveRoster}>
                  <Ionicons name="save-outline" size={18} color={C.onAccent} />
                  <Text style={styles.btnPrimaryTxt}>Save</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.btnPrimary} onPress={() => setEditRoster(true)}>
                <Ionicons name="create-outline" size={18} color={C.onAccent} />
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
                      <Ionicons name="trash-outline" size={16} color={C.onAccent} />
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
                <Ionicons name="add-circle-outline" size={28} color={C.accent} />
                <Text style={{ color: C.accent, fontFamily: "Barlow_600SemiBold", marginTop: 6 }}>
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
                  <Ionicons name="close-outline" size={18} color={C.accent} />
                  <Text style={styles.btnGhostTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnPrimary} onPress={saveStats}>
                  <Ionicons name="save-outline" size={18} color={C.onAccent} />
                  <Text style={styles.btnPrimaryTxt}>Save</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.btnPrimary} onPress={() => setEditingStats(true)}>
                <Ionicons name="create-outline" size={18} color={C.onAccent} />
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

        <FeedbackLink from="org-profile" />
        <ThemeSwitch />

        {/* logout */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={18} color={C.onDanger} />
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
  const C = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.statCard}>
      <Ionicons name="trophy-outline" size={22} color={C.accent} />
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
  const C = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.statCard}>
      <Ionicons name="trophy-outline" size={22} color={C.accent} />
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
const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  title: { fontSize: 26, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  backRow: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 4, color: C.accent, fontSize: 15 },
  editBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 3,
  },
  editTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },

  topCard: {
    backgroundColor: C.card,
    marginTop: 16,
    marginHorizontal: 16,
    borderRadius: 3,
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
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: { width: 105, height: 105, borderRadius: 999 },
  avatarPlaceholder: {
    backgroundColor: C.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  orgName: { marginTop: 14, fontSize: 24, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text },
  subtitle: { marginTop: 4, color: C.dim, fontSize: 14 },
  verifyPill: {
    marginTop: 8,
    backgroundColor: C.dangerBg,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 3,
  },
  verifyTxt: { color: C.danger, fontFamily: "Barlow_600SemiBold" },
  topRow: { flexDirection: "row", gap: 14, marginTop: 18 },
  smallCard: {
    flex: 1,
    backgroundColor: C.accentSoft,
    borderRadius: 3,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  smallLabel: { fontSize: 12, color: C.dim },
  smallValue: { fontSize: 14, fontFamily: "Barlow_600SemiBold", color: C.text },

  sectionCard: {
    backgroundColor: C.card,
    marginTop: 16,
    marginHorizontal: 16,
    borderRadius: 3,
    padding: 16,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 18, fontFamily: "BarlowCondensed_700Bold", color: C.text },

  // 2-column roster grid
  grid2: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  rosterCard: {
    width: "48%",
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    padding: 12,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12,
  },
  ignTxt: { fontFamily: "Barlow_700Bold", color: C.text, marginBottom: 8 },
  rolePill: {
    alignSelf: "flex-start",
    backgroundColor: C.accentSoft,
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  roleTxt: { color: C.accent, fontFamily: "Barlow_600SemiBold", fontSize: 12 },

  // inputs/buttons for roster edit
  rosterLabel: { fontSize: 12, color: C.dim, marginBottom: 6 },
  input: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: C.text,
    marginBottom: 8,
  },
  removeBtn: {
    backgroundColor: C.danger, experimental_backgroundImage: undefined,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 3,
  },
  removeTxt: { color: C.onDanger, fontFamily: "Barlow_600SemiBold", fontSize: 12 },
  addCard: { alignItems: "center", justifyContent: "center" },

  // shared buttons
  btnPrimary: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 3,
    marginLeft: 10,
  },
  btnPrimaryTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold", fontSize: 12 },
  btnGhost: {
    backgroundColor: C.accentSoft,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 3,
  },
  btnGhostTxt: { color: C.accent, fontFamily: "Barlow_600SemiBold", fontSize: 12 },

  // stats styles
  statsRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  statCard: {
    width: "48%",
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
  },
  statTitle: { color: C.dim, fontSize: 12, marginTop: 6, textAlign: "center" },
  statNum: { color: C.text, fontSize: 22, fontFamily: "BarlowCondensed_800ExtraBold_Italic", marginTop: 6 },
  statInput: {
    marginTop: 6,
    width: 80,
    textAlign: "center",
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 3,
    paddingVertical: 6,
    color: C.text,
    fontFamily: "Barlow_700Bold",
  },

  logoutBtn: {
    marginHorizontal: 16,
    marginTop: 18,
    backgroundColor: C.danger,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 3,
  },
  logoutTxt: { color: C.onDanger, fontFamily: "Barlow_600SemiBold" },
});
