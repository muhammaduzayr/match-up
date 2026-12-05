// app/groups/[squadId].tsx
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
import { useAuth } from "../../hooks/useAuth";
import { ref, get, set, update } from "firebase/database";
import { rtdb } from "../../firebaseConfig";
import { notifySquadJoinAccepted } from "../../utils/notifications";
import { useNames } from "../../utils/useNames";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text } from "../../components/ui/Text"; // 👈 NEW

type SquadMemberMeta = {
  role?: "leader" | "member";
};

type SquadData = {
  name: string;
  tier?: string; // AMATEUR, SEMI PRO, etc
  leaderUid: string;
  members?: Record<string, SquadMemberMeta>;
  requests?: Record<string, { message?: string }>;
};

type JoinRequest = {
  uid: string;
  message?: string;
};

type RosterMember = {
  uid: string;
  displayName: string;
  playerRole: string; // role from user profile (jungler, etc)
  squadRole: "Leader" | "Member"; // role inside squad
};

export default function SquadDetailScreen() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const { squadId } = useLocalSearchParams<{ squadId: string }>();
  const { user } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [squad, setSquad] = useState<SquadData | null>(null);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [roster, setRoster] = useState<RosterMember[]>([]); // enriched roster

  const isLeader = !!user && !!squad && squad.leaderUid === user.uid;
  const nameOf = useNames(requests.map((r) => r.uid));

  const loadRosterProfiles = useCallback(
    async (members: Record<string, SquadMemberMeta> | undefined) => {
      if (!members) {
        setRoster([]);
        return;
      }

      const entries = Object.entries(
        members
      ) as [string, SquadMemberMeta][];

      const fullRoster: RosterMember[] = await Promise.all(
        entries.map(async ([uid, meta]) => {
          let displayName = uid.slice(0, 6) + "...";
          let playerRole = "—";

          try {
            // try profiles/{uid} first
            const profileRef = ref(rtdb, `profiles/${uid}`);
            const profileSnap = await get(profileRef);

            if (profileSnap.exists()) {
              const profile = profileSnap.val() as {
                displayName?: string;
                role?: string;
              };

              if (
                profile.displayName &&
                profile.displayName.trim() !== ""
              ) {
                displayName = profile.displayName.trim();
              }
              if (profile.role && profile.role.trim() !== "") {
                playerRole = profile.role.trim();
              }
            } else {
              // optional fallback: users/{uid}
              const userSnap = await get(ref(rtdb, `users/${uid}`));
              if (userSnap.exists()) {
                const u = userSnap.val() as {
                  displayName?: string;
                  role?: string;
                };
                if (u.displayName && u.displayName.trim() !== "") {
                  displayName = u.displayName.trim();
                }
                if (u.role && u.role.trim() !== "") {
                  playerRole = u.role.trim();
                }
              }
            }
          } catch (e) {
            console.log("load roster profile error", e);
          }

          const squadRole =
            meta.role?.toLowerCase() === "leader"
              ? "Leader"
              : "Member";

          return {
            uid,
            displayName,
            playerRole,
            squadRole,
          };
        })
      );

      setRoster(fullRoster);
    },
    []
  );

  const loadSquad = useCallback(async () => {
    if (!squadId) return;
    setLoading(true);
    try {
      const snap = await get(ref(rtdb, `squads/${squadId}`));
      if (!snap.exists()) {
        Alert.alert("Not found", "This squad no longer exists.");
        router.back();
        return;
      }

      const data = snap.val() as SquadData;
      setSquad(data);

      // requests
      const reqs: JoinRequest[] = data.requests
        ? Object.entries(data.requests).map(([uid, value]) => ({
            uid,
            message: (value as any)?.message ?? "",
          }))
        : [];
      setRequests(reqs);

      // load roster with profile names & roles
      await loadRosterProfiles(data.members || {});
    } catch (e) {
      console.log("load squad error", e);
      Alert.alert("Error", "Could not load squad data.");
    } finally {
      setLoading(false);
    }
  }, [squadId, router, loadRosterProfiles]);

  useEffect(() => {
    loadSquad();
  }, [loadSquad]);

  const handleRespondToRequest = async (
    requestUid: string,
    accept: boolean
  ) => {
    if (!squadId || !user || !isLeader) return;

    setSaving(true);
    try {
      const squadRef = ref(rtdb, `squads/${squadId}`);

      // build updates
      const updates: any = {};
      updates[`requests/${requestUid}`] = null;
      if (accept) {
        updates[`members/${requestUid}`] = {
          role: "Member",
          joinedAt: Date.now(),
        };
      }

      await update(squadRef, updates);
      if (accept) {
        await set(ref(rtdb, `userSquads/${requestUid}/${squadId}`), {
          role: "Member",
        });
      }

      setRequests((prev) =>
        prev.filter((r) => r.uid !== requestUid)
      );

      if (accept) {
        const newMembers = {
          ...(squad?.members || {}),
          [requestUid]: { role: "member" as const },
        };

        const newSquad = {
          ...(squad as SquadData),
          members: newMembers,
        };

        setSquad(newSquad);

        // reload roster so the new member shows with username + role
        await loadRosterProfiles(newMembers);

        // 🔔 Notify player that their request was accepted (detail screen path)
        await notifySquadJoinAccepted({
          playerUid: requestUid,
          squadId: String(squadId),
          squadName: squad?.name,
        });
      }
    } catch (e) {
      console.log("respond request error", e);
      Alert.alert("Error", "Could not update request right now.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !squad) {
    return (
      <View
        style={[
          styles.container,
          { justifyContent: "center" },
        ]}
      >
        <ActivityIndicator color={C.accent} />
        <Text
          style={{ marginTop: 8, color: C.dim }}
        >
          Loading squad…
        </Text>
      </View>
    );
  }

  const membersCount = roster.length;
  const pendingCount = requests.length;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 32 }}
    >
      {/* top bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
        >
          <Ionicons
            name="chevron-back"
            size={22}
            color={C.accent}
          />
          <Text style={styles.backTxt}>Back</Text>
        </TouchableOpacity>

        {isLeader && (
          <View style={styles.leaderPill}>
            <Ionicons
              name="shield-checkmark-outline"
              size={16}
              color={C.onAccent}
            />
            <Text style={styles.leaderPillText}>Leader</Text>
          </View>
        )}
      </View>

      {/* header card */}
      <View style={styles.headerCard}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.squadName}>{squad.name}</Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              {squad.tier && (
                <View style={styles.tierChip}>
                  <Text style={styles.tierChipText}>
                    {squad.tier.toUpperCase()}
                  </Text>
                </View>
              )}
              <Text style={styles.membersMeta}>
                {membersCount}{" "}
                {membersCount === 1 ? "member" : "members"} ·{" "}
                {pendingCount} pending
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* roster section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Roster</Text>

        <View style={styles.rosterRow}>
          {roster.map((m) => (
            <TouchableOpacity
              key={m.uid}
              style={styles.memberCard}
              activeOpacity={0.7}
              onPress={() =>
                router.push({
                  pathname: "/profile-view/[uid]",
                  params: { uid: m.uid },
                })
              }
            >
              <Text style={styles.memberName}>{m.displayName}</Text>
              <Text style={styles.memberGameRole}>
                {m.playerRole}
              </Text>

              <View
                style={[
                  styles.memberRoleChip,
                  m.squadRole === "Leader" &&
                    styles.memberRoleChipLeader,
                ]}
              >
                <Text
                  style={[
                    styles.memberRoleChipText,
                    m.squadRole === "Leader" &&
                      styles.memberRoleChipLeaderText,
                  ]}
                >
                  {m.squadRole}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
          {roster.length === 0 && (
            <Text style={styles.emptyText}>No members yet.</Text>
          )}
        </View>
      </View>

      {/* requests section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Requests</Text>

        {requests.length === 0 && (
          <Text style={styles.emptyText}>
            No requests right now.
          </Text>
        )}

        {requests.map((req) => (
          <View key={req.uid} style={styles.requestCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.requestTitle}>
                {nameOf(req.uid)}
              </Text>
              {req.message ? (
                <Text style={styles.requestMessage}>
                  {req.message}
                </Text>
              ) : null}
            </View>

            {isLeader && (
              <View style={styles.requestActions}>
                <TouchableOpacity
                  style={[
                    styles.reqBtn,
                    styles.reqBtnAccept,
                  ]}
                  disabled={saving}
                  onPress={() =>
                    handleRespondToRequest(req.uid, true)
                  }
                >
                  <Text style={styles.reqBtnTextAccept}>
                    Accept
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.reqBtn,
                    styles.reqBtnReject,
                  ]}
                  disabled={saving}
                  onPress={() =>
                    handleRespondToRequest(req.uid, false)
                  }
                >
                  <Text style={styles.reqBtnTextReject}>
                    Reject
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 18,
    marginBottom: 10,
    alignItems: "center",
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: {
    marginLeft: 3,
    color: C.accent,
    fontFamily: "Barlow_500Medium",
  },
  leaderPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.accentFill,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 3,
    gap: 6,
  },
  leaderPillText: {
    color: C.onAccent,
    fontFamily: "Barlow_600SemiBold",
    fontSize: 13,
  },
  headerCard: {
    backgroundColor: C.card,
    marginHorizontal: 18,
    borderRadius: 3,
    padding: 18,
  },
  squadName: {
    fontSize: 22,
    fontFamily: "BarlowCondensed_800ExtraBold_Italic",
    color: C.text,
    marginBottom: 4,
  },
  tierChip: {
    backgroundColor: C.cardAlt,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 3,
  },
  tierChipText: {
    fontSize: 12,
    fontFamily: "Barlow_600SemiBold",
    color: C.accent,
  },
  membersMeta: {
    fontSize: 13,
    color: C.dim,
  },
  section: {
    marginTop: 18,
    marginHorizontal: 18,
  },
  sectionTitle: {
    fontSize: 19,
    fontFamily: "BarlowCondensed_700Bold",
    color: C.text,
    marginBottom: 10,
  },
  rosterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  memberCard: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 12,
    width: "48%",
  },
  memberName: {
    fontSize: 17,
    fontFamily: "BarlowCondensed_700Bold",
    color: C.text,
  },
  memberGameRole: {
    fontSize: 13,
    color: C.dim,
    marginTop: 2,
    marginBottom: 8,
  },
  memberRoleChip: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 3,
    backgroundColor: C.cardAlt,
  },
  memberRoleChipText: {
    fontSize: 12,
    color: C.accent,
    fontFamily: "Barlow_500Medium",
  },
  memberRoleChipLeader: {
    backgroundColor: C.accentFill,
  },
  memberRoleChipLeaderText: {
    color: C.onAccent,
  },
  emptyText: {
    marginTop: 4,
    color: C.dim,
    fontSize: 13,
  },
  requestCard: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 14,
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  requestTitle: {
    fontFamily: "Barlow_600SemiBold",
    color: C.text,
  },
  requestMessage: {
    fontSize: 13,
    color: C.dim,
    marginTop: 2,
  },
  requestActions: {
    flexDirection: "row",
    gap: 6,
  },
  reqBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 3,
  },
  reqBtnAccept: {
    backgroundColor: C.successBg,
  },
  reqBtnReject: {
    backgroundColor: C.dangerBg, experimental_backgroundImage: undefined,
  },
  reqBtnTextAccept: {
    color: C.success,
    fontSize: 12,
    fontFamily: "Barlow_600SemiBold",
  },
  reqBtnTextReject: {
    color: C.danger,
    fontSize: 12,
    fontFamily: "Barlow_600SemiBold",
  },
});
