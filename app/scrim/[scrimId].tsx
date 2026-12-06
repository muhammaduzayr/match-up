// app/scrim/[scrimId].tsx
import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ref, get, update, remove, set } from "firebase/database";
import { rtdb, auth } from "../../firebaseConfig";
import {
  notifyScrimRequest,
  notifyScrimAccepted,
} from "../../utils/notifications";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text } from "../../components/ui/Text";
import { RankLogo } from "../../components/ui/RankLogo";
import { rankIn } from "../../utils/ranks";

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

type SquadInfo = {
  id: string;
  name: string;
  tier?: string;
};

export default function ScrimDetailScreen() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const { scrimId } = useLocalSearchParams<{ scrimId: string }>();
  const router = useRouter();
  const uid = auth.currentUser?.uid || null;

  const [loading, setLoading] = useState(true);
  const [scrim, setScrim] = useState<ScrimData | null>(null);
  const [ownerSquad, setOwnerSquad] = useState<SquadInfo | null>(null);
  const [myLeaderSquad, setMyLeaderSquad] = useState<SquadInfo | null>(null);
  const [requestSquads, setRequestSquads] = useState<
    { squadId: string; name: string }[]
  >([]);
  const [saving, setSaving] = useState(false);

  const isOwner = !!scrim && uid === scrim.ownerLeaderUid;

  const loadLeaderSquad = useCallback(async () => {
    if (!uid) {
      setMyLeaderSquad(null);
      return;
    }
    try {
      const snap = await get(ref(rtdb, "squads"));
      if (!snap.exists()) {
        setMyLeaderSquad(null);
        return;
      }
      const all = snap.val() as Record<string, any>;
      const entry = Object.entries(all).find(
        ([, value]) => (value as any)?.leaderUid === uid
      );
      if (!entry) {
        setMyLeaderSquad(null);
        return;
      }
      const [id, value] = entry;
      setMyLeaderSquad({
        id,
        name: (value as any)?.name ?? "My squad",
        tier: (value as any)?.tier ?? "",
      });
    } catch (e) {
      console.log("scrim detail: leader squad error", e);
      setMyLeaderSquad(null);
    }
  }, [uid]);

  const loadScrim = useCallback(async () => {
    if (!scrimId) return;
    try {
      const snap = await get(ref(rtdb, `scrims/${scrimId}`));
      if (!snap.exists()) {
        Alert.alert("Not found", "This scrim post no longer exists.");
        router.back();
        return;
      }
      const data = snap.val() as ScrimData;
      setScrim(data);

      // load owner squad
      try {
        const ownerSnap = await get(ref(rtdb, `squads/${data.ownerSquadId}`));
        if (ownerSnap.exists()) {
          const v = ownerSnap.val() as any;
          setOwnerSquad({
            id: data.ownerSquadId,
            name: v.name ?? data.ownerSquadName ?? "Host squad",
            tier: v.tier ?? "",
          });
        } else {
          setOwnerSquad({
            id: data.ownerSquadId,
            name: data.ownerSquadName ?? "Host squad",
          });
        }
      } catch (e) {
        console.log("scrim detail: owner squad load error", e);
        setOwnerSquad({
          id: data.ownerSquadId,
          name: data.ownerSquadName ?? "Host squad",
        });
      }

      // load request squads names
      if (data.requests && Object.keys(data.requests).length > 0) {
        try {
          const squadsSnap = await get(ref(rtdb, "squads"));
          if (squadsSnap.exists()) {
            const all = squadsSnap.val() as Record<string, any>;
            const list = Object.keys(data.requests).map((squadId) => ({
              squadId,
              name:
                all[squadId]?.name ??
                squadId.slice(0, 6) + "...",
            }));
            setRequestSquads(list);
          } else {
            const list = Object.keys(data.requests).map((squadId) => ({
              squadId,
              name: squadId.slice(0, 6) + "...",
            }));
            setRequestSquads(list);
          }
        } catch (e) {
          console.log("scrim detail: request squads error", e);
        }
      } else {
        setRequestSquads([]);
      }
    } catch (e) {
      console.log("scrim detail: scrim load error", e);
      Alert.alert("Error", "Could not load this scrim.");
      router.back();
    }
  }, [scrimId, router]);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      await loadLeaderSquad();
      await loadScrim();
      setLoading(false);
    };
    run();
  }, [loadLeaderSquad, loadScrim]);

  const mySquadId = myLeaderSquad?.id ?? null;
  const myAlreadyRequested =
    !!scrim && !!mySquadId && !!scrim.requests && !!scrim.requests[mySquadId];

  const isOpen = (scrim?.status ?? "open") === "open";

  const handleJoin = async () => {
    if (!uid || !scrimId || !mySquadId || !isOpen || !scrim) return;

    try {
      setSaving(true);
      const reqRef = ref(
        rtdb,
        `scrims/${scrimId}/requests/${mySquadId}`
      );
      await set(reqRef, {
        leaderUid: uid,
        createdAt: Date.now(),
      });

      // 🔔 Notify scrim owner that a new squad requested this scrim
      try {
        await notifyScrimRequest({
          targetLeaderUid: scrim.ownerLeaderUid,
          scrimId: scrimId,
          fromSquadId: mySquadId,
          fromSquadName: myLeaderSquad?.name,
        });
      } catch (e) {
        console.log("scrim detail: notifyScrimRequest error", e);
      }

      await loadScrim();
    } catch (e) {
      console.log("scrim detail: join error", e);
      Alert.alert("Error", "Could not request this scrim right now.");
    } finally {
      setSaving(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!scrimId || !mySquadId) return;
    try {
      setSaving(true);
      await remove(
        ref(rtdb, `scrims/${scrimId}/requests/${mySquadId}`)
      );
      await loadScrim();
    } catch (e) {
      console.log("scrim detail: cancel request error", e);
      Alert.alert("Error", "Could not cancel your request.");
    } finally {
      setSaving(false);
    }
  };

  const handleAccept = async (squadId: string) => {
    if (!scrimId || !scrim || !isOwner) return;
    try {
      setSaving(true);

      // Grab challenger leader UID before we modify DB
      const challengerLeaderUid =
        scrim.requests && scrim.requests[squadId]
          ? scrim.requests[squadId].leaderUid
          : null;

      const scrimRef = ref(rtdb, `scrims/${scrimId}`);
      await update(scrimRef, {
        status: "matched",
        opponentSquadId: squadId,
      });
      await remove(
        ref(rtdb, `scrims/${scrimId}/requests/${squadId}`)
      );

      // 🔔 Notify challenger leader that their scrim request was accepted
      if (challengerLeaderUid) {
        try {
          await notifyScrimAccepted({
            challengerLeaderUid,
            scrimId,
            vsSquadName: ownerSquad?.name,
          });
        } catch (e) {
          console.log("scrim detail: notifyScrimAccepted error", e);
        }
      }

      await loadScrim();
    } catch (e) {
      console.log("scrim detail: accept error", e);
      Alert.alert("Error", "Could not accept this opponent.");
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async (squadId: string) => {
    if (!scrimId || !scrim || !isOwner) return;
    try {
      setSaving(true);
      await remove(
        ref(rtdb, `scrims/${scrimId}/requests/${squadId}`)
      );
      await loadScrim();
    } catch (e) {
      console.log("scrim detail: reject error", e);
      Alert.alert("Error", "Could not reject this request.");
    } finally {
      setSaving(false);
    }
  };

  const handleCancelScrim = () => {
    if (!scrimId || !scrim || !isOwner) return;
    Alert.alert("Cancel scrim?", "Other squads will no longer be able to request it.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel scrim",
        style: "destructive",
        onPress: async () => {
          try {
            setSaving(true);
            await update(ref(rtdb, `scrims/${scrimId}`), {
              status: "cancelled",
              updatedAt: Date.now(),
            });
            await loadScrim();
          } catch (e) {
            console.log("scrim detail: cancel error", e);
            Alert.alert("Error", "Could not cancel this scrim.");
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  };

  if (!uid) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>Scrim detail</Text>
        <Text style={styles.message}>You must be logged in to view scrims.</Text>
      </View>
    );
  }

  if (loading || !scrim) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={C.accent} />
        <Text style={[styles.message, { marginTop: 8 }]}>Loading scrim…</Text>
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
          <Text style={styles.topTitle}>Scrim detail</Text>
          <View style={{ width: 60 }} />
        </View>

        {/* host info */}
        <View style={styles.card}>
          <Text style={styles.hostLabel}>Host squad</Text>
          <Text style={styles.hostName}>
            {ownerSquad?.name ?? scrim.ownerSquadName ?? "Host squad"}
          </Text>
          {!!ownerSquad?.tier && (
            <Text style={styles.hostTier}>{ownerSquad.tier}</Text>
          )}

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Format</Text>
              <Text style={styles.metaValue}>{scrim.matchFormat}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Rank</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <RankLogo rank={rankIn(scrim.rankRequirement)} size={24} />
                <Text style={[styles.metaValue, { flexShrink: 1 }]}>{scrim.rankRequirement}</Text>
              </View>
            </View>
          </View>

          <View style={{ marginTop: 10 }}>
            <Text style={styles.metaLabel}>Time</Text>
            <Text style={styles.metaValue}>{scrim.timeText}</Text>
          </View>

          {scrim.notes ? (
            <View style={{ marginTop: 10 }}>
              <Text style={styles.metaLabel}>Notes</Text>
              <Text style={styles.notesText}>{scrim.notes}</Text>
            </View>
          ) : null}

          <View style={styles.statusRow}>
            <Text style={styles.metaLabel}>Status</Text>
            <View style={styles.statusPill}>
              <Text style={styles.statusText}>
                {isOpen ? "Open" : scrim.status ?? "Unknown"}
              </Text>
            </View>
          </View>
        </View>

        {/* actions for non-owner leader */}
        {!isOwner && myLeaderSquad && (
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>Your squad</Text>
            <Text style={styles.metaValue}>{myLeaderSquad.name}</Text>
            {myAlreadyRequested ? (
              <>
                <Text style={[styles.metaLabel, { marginTop: 6 }]}>
                  You have requested this scrim.
                </Text>
                <TouchableOpacity
                  style={[styles.secondaryBtn, saving && { opacity: 0.7 }]}
                  onPress={handleCancelRequest}
                  disabled={saving}
                >
                  <Text style={styles.secondaryBtnText}>Cancel request</Text>
                </TouchableOpacity>
              </>
            ) : isOpen ? (
              <TouchableOpacity
                style={[styles.primaryBtn, saving && { opacity: 0.7 }]}
                onPress={handleJoin}
                disabled={saving}
              >
                <Ionicons name="game-controller-outline" size={18} color={C.onAccent} />
                <Text style={styles.primaryBtnText}>Request scrim</Text>
              </TouchableOpacity>
            ) : (
              <Text style={[styles.metaLabel, { marginTop: 6 }]}>
                This scrim is already matched.
              </Text>
            )}
          </View>
        )}

        {/* requests list for owner */}
        {isOwner && (
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>Requests</Text>
            {requestSquads.length === 0 ? (
              <Text style={styles.metaLabel}>No requests yet.</Text>
            ) : (
              requestSquads.map((r) => (
                <View key={r.squadId} style={styles.requestRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.metaValue}>{r.name}</Text>
                    <Text style={styles.metaLabel}>
                      Squad ID: {r.squadId.slice(0, 8)}…
                    </Text>
                  </View>
                  {isOpen ? (
                    <View style={styles.requestActions}>
                      <TouchableOpacity
                        style={[styles.acceptBtn, saving && { opacity: 0.7 }]}
                        onPress={() => handleAccept(r.squadId)}
                        disabled={saving}
                      >
                        <Text style={styles.acceptText}>Accept</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.rejectBtn, saving && { opacity: 0.7 }]}
                        onPress={() => handleReject(r.squadId)}
                        disabled={saving}
                      >
                        <Text style={styles.rejectText}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              ))
            )}
          </View>
        )}

        {isOwner && scrim.status !== "cancelled" && (
          <TouchableOpacity
            style={[styles.secondaryBtn, saving && { opacity: 0.7 }]}
            onPress={handleCancelScrim}
            disabled={saving}
          >
            <Text style={styles.secondaryBtnText}>Cancel scrim</Text>
          </TouchableOpacity>
        )}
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
  hostLabel: { fontSize: 13, color: C.dim, marginBottom: 4 },
  hostName: { fontSize: 18, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  hostTier: { fontSize: 12, color: C.dim, marginTop: 2 },
  metaRow: { flexDirection: "row", marginTop: 10, gap: 16 },
  metaItem: { flex: 1 },
  metaLabel: { fontSize: 12, color: C.dim },
  metaValue: { fontSize: 13, fontFamily: "Barlow_500Medium", color: C.text, marginTop: 2 },
  notesText: { fontSize: 13, color: C.text, marginTop: 2 },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 3,
    backgroundColor: C.accentSoft,
  },
  statusText: { fontSize: 11, color: C.accent, fontFamily: "Barlow_500Medium" },
  sectionLabel: { fontSize: 14, fontFamily: "Barlow_600SemiBold", color: C.text, marginBottom: 6 },
  primaryBtn: {
    marginTop: 10,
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
  secondaryBtn: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
  },
  secondaryBtnText: { color: C.dim, fontFamily: "Barlow_500Medium", fontSize: 13 },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "BarlowCondensed_700Bold",
    color: C.text,
    marginTop: 6,
    marginBottom: 6,
  },
  requestRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    gap: 8,
  },
  requestActions: {
    flexDirection: "row",
    gap: 6,
  },
  acceptBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 3,
    backgroundColor: C.successBg,
  },
  acceptText: { color: C.success, fontSize: 12, fontFamily: "Barlow_600SemiBold" },
  rejectBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 3,
    backgroundColor: C.dangerBg, experimental_backgroundImage: undefined,
  },
  rejectText: { color: C.danger, fontSize: 12, fontFamily: "Barlow_600SemiBold" },
});
