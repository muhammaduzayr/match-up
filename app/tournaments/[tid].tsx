// app/tournaments/[tid].tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { rtdb, auth } from "../../firebaseConfig";
import {
  ref,
  get,
  update,
  push,
  runTransaction,
  remove,
  onValue,
  off,
} from "firebase/database";
import { useAuth } from "../../hooks/useAuth";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text, TextInput } from "../../components/ui/Text";
import { getMlBadge } from "../../utils/mlVerification";

type T = {
  title: string;
  tier: "pro" | "semi-pro" | "amateur";
  startAt?: number;
  regCloseAt?: number;
  maxTeams: number;
  teamsCount?: number;
  status: "draft" | "published" | "closed";
  format?: string;
  prize?: string;
  rulesText?: string;
  requireOwnerVerified?: boolean;
  orgKey: string;
  ownerUid: string;
};

type Team = {
  leaderUid: string;
  teamName: string;
  members?: Array<{ ign: string; role?: string; mlId?: string }>;
  joinedAt: number;
  withdrawn?: boolean;
  removed?: boolean;
  status?: "pending" | "accepted";
};

export default function TournamentDetail() {
  const C = useTheme();
  const s = useStyles(makeS);
  const router = useRouter();
  const { tid } = useLocalSearchParams<{ tid: string }>();
  const [loading, setLoading] = useState(true);
  const [t, setT] = useState<T | null>(null);
  const [teams, setTeams] = useState<Record<string, Team>>({});
  const uid = auth.currentUser?.uid || null;

  const { adminRole } = useAuth();
  const isCreator = adminRole === "creator";

  // join form
  const [teamName, setTeamName] = useState("");
  const [ign1, setIgn1] = useState("");
  const [joining, setJoining] = useState(false);

  // subscribe so UI updates after actions
  useEffect(() => {
    const tRef = ref(rtdb, `tournaments/${tid}`);
    const unsub = onValue(
      tRef,
      (snap) => {
        if (!snap.exists()) {
          setT(null);
          setTeams({});
          setLoading(false);
          return;
        }
        const val = snap.val();
        setT(val as T);
        setTeams((val.teams as Record<string, Team>) || {});
        setLoading(false);
      },
      (e) => {
        console.log("load tournament error", e);
        setLoading(false);
      }
    );
    return () => off(tRef);
  }, [tid]);

  const isOwner = useMemo(() => {
    return !!(t && uid && t.ownerUid === uid);
  }, [t, uid]);

  // my active (not removed, not withdrawn) team
  const myTeamId = useMemo(() => {
    if (!uid) return null;
    for (const [id, tm] of Object.entries(teams || {})) {
      if (tm.leaderUid === uid && !tm.removed && !tm.withdrawn) return id;
    }
    return null;
  }, [teams, uid]);

  // a team I withdrew earlier, reused when I rejoin
  const myWithdrawnTeamId = useMemo(() => {
    if (!uid) return null;
    for (const [id, tm] of Object.entries(teams || {})) {
      if (tm.leaderUid === uid && !tm.removed && tm.withdrawn) return id;
    }
    return null;
  }, [teams, uid]);

  const acceptedCount = countAccepted(teams);
  const regClosedByDate = !!t?.regCloseAt && Date.now() > t.regCloseAt;
  const registrationOpen = t?.status === "published" && !regClosedByDate;

  const join = async () => {
    if (!uid) {
      Alert.alert("Login required", "Please login first.");
      return;
    }
    if (!t) return;
    if (!registrationOpen) {
      Alert.alert("Closed", "Registration for this tournament is closed.");
      return;
    }
    if (!teamName.trim() || !ign1.trim()) {
      Alert.alert("Missing", "Please fill team name and captain IGN.");
      return;
    }
    if (myTeamId) {
      Alert.alert("Already joined", "You already registered a team here.");
      return;
    }
    try {
      setJoining(true);
      if (t.requireOwnerVerified) {
        const me = (await get(ref(rtdb, `profiles/${uid}`))).val();
        if (getMlBadge(me) !== "owner") {
          Alert.alert(
            "Owner verified only",
            "This tournament needs an Owner verified captain. Request it on Edit Profile."
          );
          return;
        }
      }
      const teamRef = myWithdrawnTeamId
        ? ref(rtdb, `tournaments/${tid}/teams/${myWithdrawnTeamId}`)
        : push(ref(rtdb, `tournaments/${tid}/teams`));
      await update(teamRef, {
        leaderUid: uid,
        teamName: teamName.trim(),
        members: [{ ign: ign1.trim() }],
        joinedAt: Date.now(),
        status: "pending",
        withdrawn: false,
      } as Team);
      setTeamName("");
      setIgn1("");
      Alert.alert("Registered", "Your team is pending approval.");
    } catch (e: any) {
      console.log("join error", e);
      Alert.alert("Error", e?.message || "Could not join.");
    } finally {
      setJoining(false);
    }
  };

  // user withdraw (works for pending and accepted)
  // (the slot count is derived from teams, so no counter to adjust here)
  const withdrawMyTeam = async () => {
    if (!uid || !myTeamId || !t) return;
    try {
      await update(ref(rtdb, `tournaments/${tid}/teams/${myTeamId}`), {
        withdrawn: true,
        status: "pending",
      });
      Alert.alert("Withdrawn", "You have withdrawn from this tournament.");
    } catch (e: any) {
      console.log("withdraw error", e);
      Alert.alert("Error", e?.message || "Could not withdraw.");
    }
  };

  // owner accepts a team (increments accepted count if not full)
  const ownerAcceptTeam = async (teamId: string) => {
    if (!isOwner || !t) return;
    const tm = teams[teamId];
    if (!tm || tm.removed || tm.withdrawn) return;
    if (tm.status === "accepted") return;

    try {
      // Count and accept in one transaction so two accepts can't overfill
      const res = await runTransaction(
        ref(rtdb, `tournaments/${tid}`),
        (cur) => {
          if (!cur) return cur;
          const team = cur.teams?.[teamId];
          if (!team || team.removed || team.withdrawn) return;
          if (team.status === "accepted") return;
          const c = countAccepted(cur.teams);
          if (cur.maxTeams && c >= cur.maxTeams) return;
          team.status = "accepted";
          cur.teamsCount = c + 1;
          return cur;
        },
        { applyLocally: false }
      );
      if (!res.committed) {
        Alert.alert("Full", "All slots are taken.");
      }
    } catch (e: any) {
      console.log("accept error", e);
      Alert.alert("Error", "Could not accept right now.");
    }
  };

  // owner removes a team (decrements if previously accepted)
  const ownerRemoveTeam = async (teamId: string) => {
    if (!isOwner || !t) return;
    const tm = teams[teamId];
    if (!tm) return;
    try {
      await update(ref(rtdb, `tournaments/${tid}/teams/${teamId}`), {
        removed: true,
        status: "pending",
      });
      await update(ref(rtdb, `tournaments/${tid}`), {
        teamsCount: countAccepted({ ...teams, [teamId]: { ...tm, removed: true } }),
      });
    } catch (e: any) {
      console.log("remove error", e);
      Alert.alert("Error", e?.message || "Could not remove team.");
    }
  };

  const closeRegistration = async () => {
    if (!isOwner) return;
    await update(ref(rtdb, `tournaments/${tid}`), {
      status: "closed",
      updatedAt: Date.now(),
    });
  };

  // real delete from DB – creator only
  const deleteTournament = async () => {
    if (!isCreator) return;
    try {
      await remove(ref(rtdb, `tournaments/${tid}`));
      Alert.alert("Deleted", "Tournament deleted.");
      router.replace("/tournaments");
    } catch (e: any) {
      console.log("tournament delete error", e);
      Alert.alert("Error", e?.message || "Could not delete tournament.");
    }
  };

  if (loading) {
    return (
      <View style={[s.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={C.accent} />
      </View>
    );
  }

  if (!t) {
    return (
      <View style={[s.container, { padding: 16 }]}>
        <TouchableOpacity onPress={() => router.back()} style={s.backRow}>
          <Ionicons name="chevron-back" size={22} color={C.accent} />
          <Text style={s.backTxt}>Back</Text>
        </TouchableOpacity>
        <Text style={[s.title, { marginTop: 16 }]}>Tournament not found</Text>
      </View>
    );
  }

  const slots = `${acceptedCount}/${t.maxTeams} slots`;

  return (
    <View style={s.container}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140 }}>
        <View style={s.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={s.backRow}>
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={s.backTxt}>Back</Text>
          </TouchableOpacity>
          <Text style={s.title}>{t.title}</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={s.card}>
          <Text style={s.muted}>Tier</Text>
          <Text style={s.big}>{t.tier.toUpperCase()}</Text>

          <View style={{ height: 10 }} />
          <Text style={s.muted}>Start</Text>
          <Text style={s.big}>
            {t.startAt ? new Date(t.startAt).toLocaleDateString() : "TBA"}
          </Text>

          <View style={{ height: 10 }} />
          <Text style={s.muted}>Registration</Text>
          <Text style={s.big}>
            {registrationOpen ? "Open" : "Closed"} • {slots}
          </Text>

          {!!t.requireOwnerVerified && (
            <>
              <View style={{ height: 10 }} />
              <Text style={s.muted}>Who can register</Text>
              <Text style={s.big}>Owner verified captains only</Text>
            </>
          )}

          {!!t.format && (
            <>
              <View style={{ height: 10 }} />
              <Text style={s.muted}>Format</Text>
              <Text style={s.big}>{t.format}</Text>
            </>
          )}

          {!!t.prize && (
            <>
              <View style={{ height: 10 }} />
              <Text style={s.muted}>Prize</Text>
              <Text style={s.big}>{t.prize}</Text>
            </>
          )}

          {!!t.rulesText && (
            <>
              <View style={{ height: 10 }} />
              <Text style={s.muted}>Rules</Text>
              <Text style={s.big}>{t.rulesText}</Text>
            </>
          )}
        </View>

        {/* Teams */}
        <View style={s.card}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text style={[s.muted, { marginBottom: 6 }]}>Teams</Text>
            <Text style={{ color: C.dim }}>
              {Object.keys(teams || {}).length}
            </Text>
          </View>

          {Object.keys(teams || {}).length === 0 ? (
            <Text style={{ color: C.dim }}>No teams yet.</Text>
          ) : (
            Object.entries(teams)
              .filter(([, tm]) => !tm.removed)
              .map(([id, tm]) => (
                <View key={id} style={s.teamRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.text, fontFamily: "Barlow_700Bold" }}>
                      {tm.teamName}
                    </Text>
                    <View style={{ marginTop: 4 }}>
                      <StatusPill
                        status={tm.status}
                        withdrawn={tm.withdrawn}
                      />
                    </View>
                  </View>

                  {isOwner ? (
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {tm.status !== "accepted" && !tm.withdrawn && (
                        <SmallBtn
                          label="Accept"
                          icon="checkmark"
                          onPress={() => ownerAcceptTeam(id)}
                        />
                      )}
                      <SmallBtn
                        label="Remove"
                        icon="trash"
                        danger
                        onPress={() => ownerRemoveTeam(id)}
                      />
                    </View>
                  ) : tm.leaderUid === uid && !tm.withdrawn ? (
                    <SmallBtn
                      label="Withdraw"
                      icon="close"
                      danger
                      onPress={withdrawMyTeam}
                    />
                  ) : null}
                </View>
              ))
          )}
        </View>

        {/* Owner / creator controls */}
        {(isOwner || isCreator) && (
          <View style={{ flexDirection: "row", gap: 10 }}>
            {t.status !== "closed" && isOwner && (
              <TouchableOpacity style={s.primaryBtn} onPress={closeRegistration}>
                <Ionicons name="lock-closed-outline" size={18} color={C.onAccent} />
                <Text style={s.primaryTxt}>Close registration</Text>
              </TouchableOpacity>
            )}
            {isCreator && (
              <TouchableOpacity style={[s.dangerBtn]} onPress={deleteTournament}>
                <Ionicons name="trash-outline" size={18} color={C.onDanger} />
                <Text style={[s.primaryTxt, { color: C.onDanger }]}>Delete</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Join area for normal users */}
        {!isOwner &&
          !isCreator &&
          registrationOpen &&
          !myTeamId && (
            <View style={s.card}>
              <Text style={[s.muted, { marginBottom: 6 }]}>
                Join tournament
              </Text>
              <TextInput
                value={teamName}
                onChangeText={setTeamName}
                placeholder="Team name"
                style={s.input}
              />
              <TextInput
                value={ign1}
                onChangeText={setIgn1}
                placeholder="Captain IGN"
                style={s.input}
              />
              <TouchableOpacity
                style={[s.primaryBtn, joining && { opacity: 0.6 }]}
                onPress={join}
                disabled={joining}
              >
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color={C.onAccent}
                />
                <Text style={s.primaryTxt}>
                  {joining ? "Joining..." : "Join"}
                </Text>
              </TouchableOpacity>
            </View>
          )}
      </ScrollView>
    </View>
  );
}

// accepted teams that are still in (not removed or withdrawn)
function countAccepted(teams?: Record<string, Team> | null) {
  return Object.values(teams || {}).filter(
    (tm) => tm?.status === "accepted" && !tm.removed && !tm.withdrawn
  ).length;
}

function StatusPill({
  status,
  withdrawn,
}: {
  status?: "pending" | "accepted";
  withdrawn?: boolean;
}) {
  const C = useTheme();
  if (withdrawn) {
    return (
      <View
        style={{
          backgroundColor: C.dangerBg, experimental_backgroundImage: undefined,
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: 3,
        }}
      >
        <Text
          style={{
            color: C.danger,
            fontFamily: "Barlow_700Bold",
            fontSize: 12,
          }}
        >
          WITHDRAWN
        </Text>
      </View>
    );
  }
  if (status === "accepted") {
    return (
      <View
        style={{
          backgroundColor: C.successBg, experimental_backgroundImage: undefined,
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: 3,
        }}
      >
        <Text
          style={{
            color: C.success,
            fontFamily: "Barlow_700Bold",
            fontSize: 12,
          }}
        >
          ACCEPTED
        </Text>
      </View>
    );
  }
  return (
    <View
      style={{
        backgroundColor: C.warnBg, experimental_backgroundImage: undefined,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 3,
      }}
    >
      <Text
        style={{
          color: C.warn,
          fontFamily: "Barlow_700Bold",
          fontSize: 12,
        }}
      >
        PENDING
      </Text>
    </View>
  );
}

function SmallBtn({
  label,
  icon,
  onPress,
  danger,
}: {
  label: string;
  icon: any;
  onPress: () => void;
  danger?: boolean;
}) {
  const C = useTheme();
  const s = useStyles(makeS);
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[s.smallBtn, danger && { backgroundColor: C.danger, experimental_backgroundImage: undefined }]}
    >
      <Ionicons name={icon} size={14} color={danger ? C.onDanger : C.onAccent} />
      <Text style={[s.smallBtnTxt, danger && { color: C.onDanger }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  backRow: { flexDirection: "row", alignItems: "center" },
  backTxt: { color: C.accent, marginLeft: 4 },
  title: { fontSize: 20, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  card: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12,
  },
  big: { color: C.text, fontFamily: "Barlow_600SemiBold" },
  muted: { color: C.dim, fontSize: 12 },
  teamRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  input: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 3,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: C.text,
    marginTop: 8,
  },
  primaryBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    borderRadius: 3,
    paddingVertical: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    flex: 1,
  },
  dangerBtn: {
    backgroundColor: C.danger, experimental_backgroundImage: undefined,
    borderRadius: 3,
    paddingVertical: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    flex: 1,
  },
  primaryTxt: { color: C.onAccent, fontFamily: "Barlow_700Bold" },
  smallBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  smallBtnTxt: { color: C.onAccent, fontFamily: "Barlow_700Bold", fontSize: 12 },
});
