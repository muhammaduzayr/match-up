// app/scrim/index.tsx
import React, { useState, useCallback } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { ref, get, remove } from "firebase/database";
import { rtdb, auth } from "../../firebaseConfig";
import { useAuth } from "../../hooks/useAuth";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text } from "../../components/ui/Text";
import { RankLogo } from "../../components/ui/RankLogo";
import { rankIn } from "../../utils/ranks";

type SquadInfo = {
  id: string;
  name: string;
  tier?: string;
};

type ScrimData = {
  ownerSquadId: string;
  ownerSquadName?: string;
  ownerLeaderUid: string;
  matchFormat: string;
  timeText: string;
  rankRequirement: string;
  notes?: string;
  status?: "open" | "matched" | "cancelled" | "completed";
  opponentSquadId?: string;
  createdAt?: number;
  requests?: Record<
    string,
    {
      leaderUid: string;
      createdAt?: number;
    }
  >;
};

type Scrim = ScrimData & { id: string };

export default function ScrimIndexScreen() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { adminRole } = useAuth();
  const isCreator = adminRole === "creator";

  const [loading, setLoading] = useState(true);
  const [isOrg, setIsOrg] = useState(false);
  const [leaderSquad, setLeaderSquad] = useState<SquadInfo | null>(null);
  const [myScrims, setMyScrims] = useState<Scrim[]>([]);
  const [openScrims, setOpenScrims] = useState<Scrim[]>([]);

  const uid = auth.currentUser?.uid || null;

  const loadOrgStatus = useCallback(async () => {
    if (!uid) {
      setIsOrg(false);
      return;
    }
    try {
      const snap = await get(ref(rtdb, "orgDirectory"));
      if (!snap.exists()) {
        setIsOrg(false);
        return;
      }
      const all = snap.val() as Record<string, any>;
      const asOrg = Object.values(all).some(
        (org: any) => org?.ownerUid === uid
      );
      setIsOrg(asOrg);
    } catch (e) {
      console.log("scrim index: orgDirectory error", e);
      setIsOrg(false);
    }
  }, [uid]);

  const loadLeaderSquad = useCallback(async () => {
    if (!uid) {
      setLeaderSquad(null);
      return;
    }
    try {
      const snap = await get(ref(rtdb, "squads"));
      if (!snap.exists()) {
        setLeaderSquad(null);
        return;
      }
      const all = snap.val() as Record<string, any>;
      const entry = Object.entries(all).find(
        ([, value]) => (value as any)?.leaderUid === uid
      );
      if (!entry) {
        setLeaderSquad(null);
        return;
      }
      const [id, value] = entry;
      setLeaderSquad({
        id,
        name: (value as any)?.name ?? "My squad",
        tier: (value as any)?.tier ?? "",
      });
    } catch (e) {
      console.log("scrim index: squads load error", e);
      setLeaderSquad(null);
    }
  }, [uid]);

  const loadScrims = useCallback(
    async (leaderUid: string | null) => {
      try {
        const snap = await get(ref(rtdb, "scrims"));
        if (!snap.exists()) {
          setMyScrims([]);
          setOpenScrims([]);
          return;
        }
        const all = snap.val() as Record<string, ScrimData>;
        const list: Scrim[] = Object.entries(all).map(([id, value]) => ({
          id,
          ...value,
        }));

        const my = leaderUid
          ? list.filter((s) => s.ownerLeaderUid === leaderUid)
          : [];
        const open = list.filter(
          (s) =>
            (s.status ?? "open") === "open" &&
            (!leaderUid || s.ownerLeaderUid !== leaderUid)
        );

        // sort newest first
        my.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
        open.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

        setMyScrims(my);
        setOpenScrims(open);
      } catch (e) {
        console.log("scrim index: scrims load error", e);
        setMyScrims([]);
        setOpenScrims([]);
      }
    },
    []
  );

  // reload each time this screen comes back into view
  useFocusEffect(
    useCallback(() => {
      const run = async () => {
        await loadOrgStatus();
        await loadLeaderSquad();
        await loadScrims(uid);
        setLoading(false);
      };
      run();
    }, [uid, loadOrgStatus, loadLeaderSquad, loadScrims])
  );

  const handleCreateScrim = () => {
    if (!leaderSquad) return;
    router.push({
      pathname: "/scrim/new",
    });
  };

  const handleOpenScrim = (id: string) => {
    router.push({
      pathname: "/scrim/[scrimId]",
      params: { scrimId: id },
    });
  };

  const handleEditScrim = (id: string) => {
    router.push({
      pathname: "/scrim/new",
      params: { scrimId: id },
    });
  };

  const handleDeleteScrim = (id: string) => {
    const isMine = myScrims.some((s) => s.id === id);
    if (!isCreator && !isMine) return;
    Alert.alert("Delete scrim?", "This will remove the scrim post.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await remove(ref(rtdb, `scrims/${id}`));
            await loadScrims(uid);
          } catch (e) {
            console.log("scrim index: delete error", e);
            Alert.alert("Error", "Could not delete scrim.");
          }
        },
      },
    ]);
  };

  if (!uid) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>Scrims</Text>
        <Text style={styles.message}>You need to log in to use scrims.</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={C.accent} />
        <Text style={[styles.message, { marginTop: 8 }]}>Loading scrims…</Text>
      </View>
    );
  }

  if (isOrg) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>Scrims</Text>
        <Text style={styles.message}>
          Scrim / custom is only available for normal player accounts, not
          organization logins.
        </Text>
      </View>
    );
  }

  if (!leaderSquad) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>Scrims</Text>
        <Text style={styles.message}>
          You must be a squad leader to create or join scrim matches. Create a
          squad or ask your leader to handle scrims.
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
        {/* top bar with back button */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backBtn}
          >
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.title}>Scrim / custom</Text>

        <View style={styles.squadCard}>
          <Text style={styles.squadName}>{leaderSquad.name}</Text>
          {!!leaderSquad.tier && (
            <Text style={styles.squadTier}>{leaderSquad.tier}</Text>
          )}
          <Text style={styles.squadHint}>You are the leader of this squad.</Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleCreateScrim}
          >
            <Ionicons name="add" size={18} color={C.onAccent} />
            <Text style={styles.primaryBtnText}>Create scrim post</Text>
          </TouchableOpacity>
        </View>

        {/* My scrims */}
        <Text style={styles.sectionTitle}>My scrim posts</Text>
        {myScrims.length === 0 ? (
          <Text style={styles.emptyText}>You haven’t posted any scrims yet.</Text>
        ) : (
          myScrims.map((s) => (
            <View key={s.id} style={styles.scrimCard}>
              <TouchableOpacity
                style={{ flex: 1 }}
                activeOpacity={0.8}
                onPress={() => handleOpenScrim(s.id)}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <RankLogo rank={rankIn(s.rankRequirement)} size={22} />
                  <Text style={[styles.scrimTitle, { flexShrink: 1 }]}>
                    {s.matchFormat} · {s.rankRequirement}
                  </Text>
                </View>
                <Text style={styles.scrimLine}>{s.timeText}</Text>
                {s.notes ? (
                  <Text style={styles.scrimNotes} numberOfLines={1}>
                    {s.notes}
                  </Text>
                ) : null}
              </TouchableOpacity>

              <View style={{ alignItems: "flex-end", marginLeft: 8 }}>
                <View style={styles.statusPill}>
                  <Text style={styles.statusText}>
                    {{ open: "Open", matched: "Matched", cancelled: "Cancelled", completed: "Completed" }[
                      s.status ?? "open"
                    ]}
                  </Text>
                </View>

                <View style={styles.scrimActionsRow}>
                  <TouchableOpacity
                    style={styles.scrimActionBtn}
                    onPress={() => handleEditScrim(s.id)}
                  >
                    <Text style={styles.scrimActionText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.scrimActionBtn, styles.scrimDeleteBtn]}
                    onPress={() => handleDeleteScrim(s.id)}
                  >
                    <Text
                      style={[
                        styles.scrimActionText,
                        styles.scrimDeleteText,
                      ]}
                    >
                      Delete
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))
        )}

        {/* Open scrims */}
        <Text style={styles.sectionTitle}>Open scrims from other squads</Text>
        {openScrims.length === 0 ? (
          <Text style={styles.emptyText}>No open scrims right now.</Text>
        ) : (
          openScrims.map((s) => (
            <View key={s.id} style={styles.scrimCard}>
              <TouchableOpacity
                style={{ flex: 1 }}
                activeOpacity={0.8}
                onPress={() =>
                  router.push({
                    pathname: "/scrim/[scrimId]",
                    params: { scrimId: s.id },
                  })
                }
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <RankLogo rank={rankIn(s.rankRequirement)} size={22} />
                  <Text style={[styles.scrimTitle, { flexShrink: 1 }]}>
                    {s.matchFormat} · {s.rankRequirement}
                  </Text>
                </View>
                <Text style={styles.scrimLine}>{s.timeText}</Text>
                <Text style={styles.scrimLine}>
                  Host: {s.ownerSquadName || s.ownerSquadId.slice(0, 6) + "..."}
                </Text>
              </TouchableOpacity>
              <View style={{ alignItems: "flex-end", marginLeft: 8 }}>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={C.dim}
                  style={{ marginBottom: 4 }}
                />
                {isCreator && (
                  <TouchableOpacity
                    style={[styles.scrimActionBtn, styles.scrimDeleteBtn]}
                    onPress={() => handleDeleteScrim(s.id)}
                  >
                    <Text
                      style={[
                        styles.scrimActionText,
                        styles.scrimDeleteText,
                      ]}
                    >
                      Delete
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  center: { justifyContent: "center", alignItems: "center", padding: 24 },
  topBar: {
    height: 42,
    justifyContent: "center",
    marginBottom: 4,
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 3, color: C.accent, fontFamily: "Barlow_500Medium" },
  title: { fontSize: 22, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text, marginBottom: 8 },
  message: { textAlign: "center", color: C.dim, fontSize: 14 },
  squadCard: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 16,
    marginTop: 10,
    marginBottom: 20,
  },
  squadName: { fontSize: 18, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  squadTier: { fontSize: 13, color: C.dim, marginTop: 2 },
  squadHint: { fontSize: 12, color: C.dim, marginTop: 6 },
  primaryBtn: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 3,
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    gap: 6,
  },
  primaryBtnText: { color: C.onAccent, fontFamily: "Barlow_600SemiBold", fontSize: 13 },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "BarlowCondensed_700Bold",
    color: C.text,
    marginTop: 6,
    marginBottom: 6,
  },
  emptyText: { fontSize: 13, color: C.dim, marginBottom: 10 },
  scrimCard: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 14,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  scrimTitle: { fontSize: 14, fontFamily: "Barlow_600SemiBold", color: C.text },
  scrimLine: { fontSize: 12, color: C.dim, marginTop: 2 },
  scrimNotes: { fontSize: 11, color: C.dim, marginTop: 2 },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 3,
    backgroundColor: C.accentSoft,
    marginBottom: 4,
  },
  statusText: { color: C.accent, fontSize: 11, fontFamily: "Barlow_500Medium" },
  scrimActionsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  scrimActionBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 3,
    backgroundColor: C.cardAlt,
  },
  scrimDeleteBtn: {
    backgroundColor: C.dangerBg, experimental_backgroundImage: undefined,
  },
  scrimActionText: {
    fontSize: 11,
    fontFamily: "Barlow_600SemiBold",
    color: C.accent,
  },
  scrimDeleteText: {
    color: C.danger,
  },
});
