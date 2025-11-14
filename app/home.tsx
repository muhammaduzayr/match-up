// app/home.tsx
import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref, get } from "firebase/database";
import { rtdb, auth } from "../firebaseConfig";

const C = {
  bg: "#F5F3F8",
  card: "#FFFFFF",
  text: "#222",
  dim: "#6F7080",
  purple: "#9B4B9C",
  purpleSoft: "rgba(155, 75, 156, 0.15)",
  border: "#E6DFEE",
};

type MetaHero = {
  name: string;
  role: string;
};

export default function Home() {
  const router = useRouter();

  const [orgKey, setOrgKey] = useState<string | null>(null);
  const [orgName, setOrgName] = useState<string>("");

  // meta heroes (for "Today's meta heroes" row)
  const [metaHeroes, setMetaHeroes] = useState<MetaHero[]>([]);

  useEffect(() => {
    const checkOrgOwnership = async () => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;

      try {
        const snap = await get(ref(rtdb, "orgDirectory"));
        if (!snap.exists()) {
          setOrgKey(null);
          setOrgName("");
          return;
        }
        const all = snap.val() as Record<string, any>;
        for (const k of Object.keys(all)) {
          if (all[k]?.ownerUid === uid) {
            setOrgKey(k);
            setOrgName(all[k]?.name ?? "");
            return;
          }
        }
        setOrgKey(null);
        setOrgName("");
      } catch (e) {
        console.log("home: orgDirectory read error", e);
        setOrgKey(null);
      }
    };
    checkOrgOwnership();
  }, []);

  // load meta heroes from RTDB (metaHeroes/current)
  useEffect(() => {
    const loadMetaHeroes = async () => {
      try {
        const snap = await get(ref(rtdb, "metaHeroes/current"));
        if (!snap.exists()) {
          // fallback to your old hardcoded heroes
          setMetaHeroes([
            { name: "Chou", role: "Roam" },
            { name: "Valentina", role: "Mid" },
            { name: "Fredrinn", role: "Jungle" },
          ]);
          return;
        }

        const data = snap.val() as {
          roles?: Record<string, string[]>;
        };

        const rolesObj = data.roles || {};
        const collected: MetaHero[] = [];

        Object.entries(rolesObj).forEach(([roleName, heroList]) => {
          if (Array.isArray(heroList)) {
            heroList.forEach((hero) => {
              if (typeof hero === "string" && hero.trim()) {
                collected.push({
                  name: hero.trim(),
                  role: roleName,
                });
              }
            });
          }
        });

        if (collected.length === 0) {
          // again, fallback if nothing useful
          setMetaHeroes([
            { name: "Chou", role: "Roam" },
            { name: "Valentina", role: "Mid" },
            { name: "Fredrinn", role: "Jungle" },
          ]);
        } else {
          setMetaHeroes(collected);
        }
      } catch (e) {
        console.log("home: metaHeroes load error", e);
        // on error, fallback to static heroes
        setMetaHeroes([
          { name: "Chou", role: "Roam" },
          { name: "Valentina", role: "Mid" },
          { name: "Fredrinn", role: "Jungle" },
        ]);
      }
    };

    loadMetaHeroes();
  }, []);

  const routeToProfile = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      router.push("/loginpage");
      return;
    }

    try {
      if (orgKey) {
        router.push({ pathname: "/org-profile", params: { orgKey } });
        return;
      }
      const snap = await get(ref(rtdb, "orgDirectory"));
      if (snap.exists()) {
        const all = snap.val() as Record<string, any>;
        for (const k of Object.keys(all)) {
          if (all[k]?.ownerUid === uid) {
            router.push({ pathname: "/org-profile", params: { orgKey: k } });
            return;
          }
        }
      }
      router.push("/profile");
    } catch (e) {
      console.log("home: routeToProfile error", e);
      router.push("/profile");
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        {!!orgKey && (
          <Text style={{ color: "green", marginBottom: 10 }}>
            Logged in as organization{orgName ? `: ${orgName}` : ""}
          </Text>
        )}

        {/* Rank card */}
        <View style={styles.rankCard}>
          <View>
            <Text style={styles.smallLabel}>Current rank</Text>
            <Text style={styles.rankTitle}>Epic / Mythic soon 🔥</Text>
            <Text style={styles.rankHint}>Keep 3-win streak to advance</Text>
          </View>
          <View style={styles.rankBadge}>
            <Ionicons name="shield-checkmark" size={26} color="#fff" />
          </View>
        </View>

        <Text style={styles.sectionTitle}>What do you want to do?</Text>
        <View style={styles.grid}>
          <TouchableOpacity style={styles.actionCard} onPress={() => router.push("/matchmaking")}>
            <View style={styles.iconCircle}>
              <Ionicons name="people-outline" size={18} color={C.purple} />
            </View>
            <Text style={styles.actionTitle}>Find ranked squad</Text>
            <Text style={styles.actionSub}>5v5 / full comms</Text>
          </TouchableOpacity>

          {/* MLBB News card (replaces Need tank/support) */}
          <TouchableOpacity style={styles.actionCard} onPress={() => router.push("/news")}>
            <View style={styles.iconCircle}>
              <Ionicons name="newspaper-outline" size={18} color={C.purple} />
            </View>
            <Text style={styles.actionTitle}>MLBB News</Text>
            <Text style={styles.actionSub}>Official & MPL updates</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionCard} onPress={() => router.push("/tournaments")}>
            <View style={styles.iconCircle}>
              <Ionicons name="add-outline" size={18} color={C.purple} />
            </View>
            <Text style={styles.actionTitle}>Tournaments</Text>
            <Text style={styles.actionSub}>Join to improve your skills</Text>
          </TouchableOpacity>

          {/* Scrim / custom */}
          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => router.push("/scrim")}
          >
            <View style={styles.iconCircle}>
              <Ionicons name="game-controller-outline" size={18} color={C.purple} />
            </View>
            <Text style={styles.actionTitle}>Scrim / custom</Text>
            <Text style={styles.actionSub}>For practice</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Today’s meta heroes</Text>
        <View style={styles.metaRow}>
          {(metaHeroes.slice(0, 3) as MetaHero[]).map((h, idx) => (
            <View style={styles.metaChip} key={`${h.name}-${idx}`}>
              <Text style={styles.metaName}>{h.name}</Text>
              <Text style={styles.metaRole}>{h.role}</Text>
            </View>
          ))}
        </View>

        <View style={styles.openHeader}>
          <Text style={styles.sectionTitle}>Open ML squads</Text>
          <View style={styles.onlinePill}>
            <Text style={styles.onlineTxt}>online</Text>
          </View>
        </View>

        {/* Placeholder squads */}
        <View style={styles.squadCard}>
          <Text style={styles.squadTitle}>Ranked push (Mythic 1200+)</Text>
          <Text style={styles.squadSub}>Need Roam / Gold</Text>
          <Text style={styles.squadMuted}>Leader: KOHAL_12</Text>
          <TouchableOpacity style={styles.joinBtn}>
            <Text style={styles.joinTxt}>Join</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.squadCard}>
          <Text style={styles.squadTitle}>Tournament prep Friday</Text>
          <Text style={styles.squadSub}>Need Mid, must have mic</Text>
          <Text style={styles.squadMuted}>Leader: MLBB_Aries</Text>
          <TouchableOpacity style={styles.joinBtn}>
            <Text style={styles.joinTxt}>Join</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Bottom navigation bar */}
      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.tabItem}>
          <Ionicons name="home" size={22} color={C.purple} />
          <Text style={[styles.tabLabel, { color: C.purple }]}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabItem} onPress={() => router.push("/group")}>
          <Ionicons name="people-outline" size={22} color={C.dim} />
          <Text style={styles.tabLabel}>Groups</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.fab}>
          <Ionicons name="add" size={30} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabItem}>
          <Ionicons name="notifications-outline" size={22} color={C.dim} />
          <Text style={styles.tabLabel}>Alerts</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabItem} onPress={routeToProfile}>
          <Ionicons name="person-outline" size={22} color={C.dim} />
          <Text style={styles.tabLabel}>Me</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  rankCard: {
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  smallLabel: { fontSize: 12, color: C.dim },
  rankTitle: { fontSize: 20, fontWeight: "600", color: C.text, marginTop: 4 },
  rankHint: { fontSize: 12, color: C.dim, marginTop: 2 },
  rankBadge: {
    width: 66,
    height: 66,
    borderRadius: 20,
    backgroundColor: C.purple,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: { fontSize: 16, fontWeight: "600", color: C.text, marginTop: 10, marginBottom: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  actionCard: { width: "47%", backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 10 },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: C.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  actionTitle: { fontSize: 14, fontWeight: "600", color: C.text },
  actionSub: { fontSize: 11, color: C.dim },
  metaRow: { flexDirection: "row", gap: 10 },
  metaChip: {
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#EFE9F5",
  },
  metaName: { fontWeight: "600", color: C.text },
  metaRole: { fontSize: 11, color: C.dim },
  openHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 16 },
  onlinePill: { backgroundColor: "#ede3ff", paddingHorizontal: 14, paddingVertical: 4, borderRadius: 999 },
  onlineTxt: { color: C.purple, fontSize: 12, fontWeight: "500" },
  squadCard: { backgroundColor: "#fff", borderRadius: 16, padding: 14, marginTop: 10 },
  squadTitle: { fontWeight: "600", color: C.text },
  squadSub: { fontSize: 12, color: C.dim, marginTop: 2 },
  squadMuted: { fontSize: 11, color: "#B3A3C2", marginTop: 4 },
  joinBtn: {
    marginTop: 10,
    backgroundColor: C.purple,
    paddingHorizontal: 22,
    paddingVertical: 8,
    borderRadius: 999,
    alignSelf: "flex-end",
  },
  joinTxt: { color: "#fff", fontWeight: "600" },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 72,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#E8E2EC",
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
  },
  tabItem: { alignItems: "center", justifyContent: "center", gap: 2, width: 60 },
  tabLabel: { fontSize: 11, color: C.dim },
  fab: {
    width: 66,
    height: 66,
    borderRadius: 999,
    backgroundColor: C.purple,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -46,
  },
});
