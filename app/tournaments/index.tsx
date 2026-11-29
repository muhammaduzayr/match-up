// app/tournaments/index.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref, get } from "firebase/database";
import { rtdb, auth } from "../../firebaseConfig";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text } from "../../components/ui/Text";

type T = {
  title: string;
  tier: "pro" | "semi-pro" | "amateur";
  startAt?: number;
  regCloseAt?: number;
  maxTeams: number;
  teamsCount?: number;
  teams?: Record<string, { status?: string; removed?: boolean; withdrawn?: boolean }>;
  orgKey: string;
  ownerUid: string;
  status: "draft" | "published" | "closed";
  createdAt: number;
  updatedAt: number;
};

export default function TournamentsList() {
  const C = useTheme();
  const s = useStyles(makeS);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [orgKey, setOrgKey] = useState<string | null>(null);
  const [data, setData] = useState<Record<string, T>>({});
  const [tierFilter, setTierFilter] = useState<"" | "pro" | "semi-pro" | "amateur">("");
  const [statusFilter, setStatusFilter] = useState<"" | "published" | "closed">("");

  // detect org ownership (same pattern you used in home.tsx)
  useEffect(() => {
    const checkOrg = async () => {
      const uid = auth.currentUser?.uid;
      if (!uid) {
        setOrgKey(null);
        return;
      }
      const snap = await get(ref(rtdb, "orgDirectory"));
      if (snap.exists()) {
        const all = snap.val() as Record<string, any>;
        for (const k of Object.keys(all)) {
          // only approved organisations can create tournaments
          if (all[k]?.ownerUid === uid && all[k].approved === true) {
            setOrgKey(k);
            return;
          }
        }
      }
      setOrgKey(null);
    };
    checkOrg();
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const snap = await get(ref(rtdb, "tournaments"));
      setData(snap.exists() ? (snap.val() as Record<string, T>) : {});
    } catch (e) {
      console.log("tournaments load error", e);
      setData({});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const arr = Object.entries(data).map(([id, t]) => ({ id, ...t }));
    return arr
      .filter((t) => (tierFilter ? t.tier === tierFilter : true))
      .filter((t) => (statusFilter ? t.status === statusFilter : true))
      .sort((a, b) => (a.startAt || 0) - (b.startAt || 0));
  }, [data, tierFilter, statusFilter]);

  return (
    <View style={s.container}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backRow}>
          <Ionicons name="chevron-back" size={22} color={C.accent} />
          <Text style={s.backTxt}>Back</Text>
        </TouchableOpacity>
        <Text style={s.title}>Tournaments</Text>
        {orgKey ? (
          <TouchableOpacity
            style={s.createBtn}
            onPress={() => router.push({ pathname: "/tournaments/new", params: { orgKey } })}
          >
            <Ionicons name="add" size={18} color={C.onAccent} />
            <Text style={s.createTxt}>Create</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 86 }} />
        )}
      </View>

      {/* Filters */}
      <View style={s.filters}>
        <View style={s.chipsRow}>
          <FilterChip label="All tiers" active={tierFilter === ""} onPress={() => setTierFilter("")} />
          <FilterChip label="Pro" active={tierFilter === "pro"} onPress={() => setTierFilter("pro")} />
          <FilterChip label="Semi-pro" active={tierFilter === "semi-pro"} onPress={() => setTierFilter("semi-pro")} />
          <FilterChip label="Amateur" active={tierFilter === "amateur"} onPress={() => setTierFilter("amateur")} />
        </View>
        <View style={s.chipsRow}>
          <FilterChip label="Published" active={statusFilter === "published"} onPress={() => setStatusFilter("published")} />
          <FilterChip label="Closed" active={statusFilter === "closed"} onPress={() => setStatusFilter("closed")} />
          <FilterChip label="All statuses" active={statusFilter === ""} onPress={() => setStatusFilter("")} />
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1, justifyContent: "center" }}>
          <ActivityIndicator color={C.accent} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />
          }
        >
          {filtered.length === 0 ? (
            <Text style={{ textAlign: "center", color: C.dim, marginTop: 24 }}>
              No tournaments yet.
            </Text>
          ) : (
            filtered.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={s.card}
                onPress={() => router.push({ pathname: "/tournaments/[tid]", params: { tid: t.id } })}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={s.cardTitle}>{t.title}</Text>
                  <TierPill tier={t.tier} />
                </View>
                <Text style={s.subTxt}>{formatDate(t.startAt)} • {slotsText(
                  Object.values(t.teams || {}).filter(
                    (tm) => tm?.status === "accepted" && !tm.removed && !tm.withdrawn
                  ).length,
                  t.maxTeams
                )}</Text>
                <Text style={s.mutedTxt}>
                  {t.status === "published" && !(t.regCloseAt && Date.now() > t.regCloseAt)
                    ? "Open for registration"
                    : t.status === "published" || t.status === "closed"
                    ? "Registration closed"
                    : "Draft"}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

function TierPill({ tier }: { tier: T["tier"] }) {
  const C = useTheme();
  const map: any = { "pro": "#EBD3FF", "semi-pro": "#E7FFF1", "amateur": "#FFF6E3" };
  const txt: any = { "pro": "#6E3EA1", "semi-pro": "#0F9155", "amateur": "#B06A00" };
  return (
    <View style={{ backgroundColor: map[tier] || C.accentSoft, borderRadius: 3, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ color: txt[tier] || C.text, fontFamily: "Barlow_600SemiBold", fontSize: 12 }}>{tier.toUpperCase()}</Text>
    </View>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const s = useStyles(makeS);
  return (
    <TouchableOpacity onPress={onPress} style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipTxt, active && s.chipTxtActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function slotsText(count = 0, max = 0) {
  if (!max) return "Slots";
  return `${count}/${max} slots`;
}

function formatDate(ts?: number) {
  if (!ts) return "TBA";
  const d = new Date(ts);
  return d.toLocaleDateString();
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  header: { paddingTop: 12, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  backRow: { flexDirection: "row", alignItems: "center" },
  backTxt: { color: C.accent, marginLeft: 4 },
  title: { fontSize: 20, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  createBtn: { backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 3, flexDirection: "row", alignItems: "center", gap: 6 },
  createTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },

  filters: { paddingHorizontal: 16, paddingTop: 10 },
  chipsRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  chip: { backgroundColor: C.accentSoft, borderRadius: 3, paddingHorizontal: 12, paddingVertical: 6 },
  chipActive: { backgroundColor: C.accentFill },
  chipTxt: { color: C.text, fontSize: 12 },
  chipTxtActive: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },

  card: { backgroundColor: C.card, borderRadius: 3, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: C.border },
  cardTitle: { fontSize: 18, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  subTxt: { marginTop: 6, color: C.text },
  mutedTxt: { color: C.dim, fontSize: 12, marginTop: 2 },
});
