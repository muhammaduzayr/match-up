// app/groups/index.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  ref,
  set,
  get,
  remove,
  onValue,
  off,
  push,
  update,
  child,
} from "firebase/database";
import { rtdb } from "../../firebaseConfig";
import { useAuth } from "../../hooks/useAuth";
import { useRouter } from "expo-router";
import {
  notifySquadJoinRequest,
  notifySquadJoinAccepted,
} from "../../utils/notifications";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text, TextInput } from "../../components/ui/Text";
import { CutBox } from "../../components/ui/CutBox";
import { ScreenBackground } from "../../components/ui/ScreenBackground";
import { useCached } from "../../utils/useCached";
import { useNames } from "../../utils/useNames"; // 👈 NEW

type Squad = {
  name: string;
  tier: "pro" | "semi-pro" | "amateur";
  leaderUid: string;
  counts?: { members?: number; pending?: number };
  members?: Record<string, { role?: string; joinedAt?: number }>;
  requests?: Record<string, { status?: string; requestedAt?: number }>;
};

// Approved pro organisations (e.g. the MPL MY teams) listed with the squads
type ProOrg = {
  key: string;
  name: string;
  shortName: string;
  league: string;
  logoUrl: string;
  placement: string;
};

function toProOrgs(all: Record<string, any> | null): ProOrg[] {
  if (!all) return [];
  return Object.entries(all)
    .filter(([, o]) => o?.approved === true && o?.tier === "pro")
    .map(([key, o]) => {
      // newest season's placement, e.g. "Champion"
      const seasons = Object.entries(o.seasons || {}).sort(
        ([a], [b]) => (parseInt(b.replace(/\D/g, ""), 10) || 0) - (parseInt(a.replace(/\D/g, ""), 10) || 0)
      );
      const latest = seasons[0];
      const placement =
        latest && (latest[1] as any)?.placement
          ? `S${latest[0].replace(/\D/g, "")}: ${(latest[1] as any).placement}`
          : "";
      return {
        key,
        name: String(o.name || key),
        shortName: String(o.shortName || ""),
        league: String(o.tag || ""),
        logoUrl:
          (typeof o.logoUrl === "string" && o.logoUrl) ||
          (typeof o.logoBase64 === "string" && o.logoBase64
            ? `data:image/jpeg;base64,${o.logoBase64}`
            : ""),
        placement,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

const TIERS: Array<Squad["tier"] | "all"> = [
  "all",
  "pro",
  "semi-pro",
  "amateur",
];

export default function GroupsIndex() {
  const C = useTheme();
  const s = useStyles(makeS);
  const squadStyles = useStyles(makeSquadStyles);
  const sheet = useStyles(makeSheet);
  const detailS = useStyles(makeDetailS);
  const orgS = useStyles(makeOrgS);
  const { user } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  // saved list shows immediately, then the live one replaces it
  const [squads, setSquads] = useCached<Record<string, Squad>>("squads", {});
  const [myMembership, setMyMembership] = useState<
    Record<string, { role?: string }>
  >({});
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
  // names for everyone in the open squad
  const nameOf = useNames([
    ...Object.keys(detail?.members ?? {}),
    ...Object.keys(detail?.requests ?? {}),
  ]);

  // List of squads (live)
  useEffect(() => {
    const r = ref(rtdb, "squads");
    const cb = onValue(
      r,
      (snap) => {
        const val = (snap.exists() ? snap.val() : {}) as Record<
          string,
          Squad
        >;
        setSquads(val || {});
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => {
      try {
        off(r, "value", cb as any);
      } catch {}
    };
  }, [setSquads]);

  // Pro organisations (live); orgDirectory is public
  const [proOrgs, setProOrgs] = useCached<ProOrg[]>("proOrgs", []);
  useEffect(() => {
    const r = ref(rtdb, "orgDirectory");
    const cb = onValue(
      r,
      (snap) => setProOrgs(toProOrgs(snap.exists() ? snap.val() : null)),
      (e) => console.log("squads: orgDirectory read error", e)
    );
    return () => {
      try {
        off(r, "value", cb as any);
      } catch {}
    };
  }, [setProOrgs]);

  // My membership (live)
  useEffect(() => {
    if (!user) {
      setMyMembership({});
      return;
    }
    const r = ref(rtdb, `userSquads/${user.uid}`);
    const cb = onValue(r, (snap) => {
      const val = (snap.exists()
        ? snap.val()
        : {}) as Record<string, { role?: string }>;
      setMyMembership(val || {});
    });
    return () => {
      try {
        off(r, "value", cb as any);
      } catch {}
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
      try {
        off(r, "value", cb as any);
      } catch {}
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

  const filteredOrgs = useMemo(() => {
    if (tier !== "all" && tier !== "pro") return [];
    const q = query.trim().toLowerCase();
    return proOrgs.filter(
      (o) =>
        !q ||
        o.name.toLowerCase().includes(q) ||
        o.shortName.toLowerCase().includes(q)
    );
  }, [proOrgs, tier, query]);

  const isLeader = (squad?: Squad | null) =>
    !!user && !!squad && squad.leaderUid === user.uid;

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

      // 🔔 Notify squad leader about join request (if we know them)
      const s = squads[squadId];
      const leaderUid = s?.leaderUid;
      if (leaderUid && leaderUid !== user.uid) {
        const requesterName =
          user.displayName || user.email || undefined;
        await notifySquadJoinRequest({
          leaderUid,
          squadId,
          squadName: s?.name,
          requesterUid: user.uid,
          requesterName,
        });
      }

      Alert.alert(
        "Requested",
        "Your request was sent to the squad leader."
      );
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not send request.");
    }
  };

  const unjoin = async (squadId: string) => {
    if (!user) return;
    const s = squads[squadId] || (detailId === squadId ? detail : null);
    if (s?.leaderUid === user.uid) {
      Alert.alert(
        "You're the leader",
        "A leader can't leave their own squad. Delete the squad instead."
      );
      return;
    }
    try {
      await remove(ref(rtdb, `squads/${squadId}/members/${user.uid}`));
      await remove(ref(rtdb, `userSquads/${user.uid}/${squadId}`));
      await clearProfileSquad(s?.name);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not leave squad.");
    }
  };

  // Clear profiles/{me}.squad if it still points at the squad being left
  const clearProfileSquad = async (squadName?: string) => {
    if (!user || !squadName) return;
    try {
      const snap = await get(ref(rtdb, `profiles/${user.uid}/squad`));
      const cur = (snap.val() as string | null)?.trim().toLowerCase();
      if (cur && cur === squadName.trim().toLowerCase()) {
        await update(ref(rtdb, `profiles/${user.uid}`), { squad: "" });
      }
    } catch (e) {
      console.log("clear profile squad error", e);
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
      await set(ref(rtdb, `userSquads/${uid}/${squadId}`), {
        role: "Member",
      });
      await remove(ref(rtdb, `squads/${squadId}/requests/${uid}`));

      // 🔔 Notify player that they were accepted
      await notifySquadJoinAccepted({
        playerUid: uid,
        squadId,
        squadName: s.name,
      });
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
              // tier index first: the rules check the squad's leader, which
              // is gone once the squad itself is removed
              if (s.tier) {
                await remove(
                  ref(rtdb, `squadsByTier/${s.tier}/${squadId}`)
                );
              }
              await remove(ref(rtdb, `squads/${squadId}`));
              await remove(
                ref(rtdb, `userSquads/${user.uid}/${squadId}`)
              ); // leader's backref
              await clearProfileSquad(s.name);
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
      };

      await set(ref(rtdb, `squads/${key}`), payload);
      await set(ref(rtdb, `squads/${key}/members/${user.uid}`), {
        role: "Leader",
        joinedAt: Date.now(),
      });
      await set(ref(rtdb, `userSquads/${user.uid}/${key}`), {
        role: "Leader",
      });
      await set(ref(rtdb, `squadsByTier/${newTier}/${key}`), true);
      await update(ref(rtdb, `profiles/${user.uid}`), {
        squad: trimmed,
      });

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
    <View style={{ flex: 1 }}>
      <FlatList
        data={filtered}
        keyExtractor={([id]) => id}
        contentContainerStyle={{ padding: 18, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={6}
        windowSize={7}
        ListHeaderComponent={
          <>
            {/* Back button */}
            <View style={s.topBar}>
              <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
                <Ionicons
                  name="chevron-back"
                  size={22}
                  color={C.accent}
                />
                <Text style={s.backTxt}>Back</Text>
              </TouchableOpacity>
            </View>

            <Text style={s.title}>
              SQUADS<Text style={{ color: C.accent }}>//</Text>
            </Text>

            {/* Filters */}
            <View style={s.filters}>
              {TIERS.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[
                    s.chip,
                    tier === t && {
                      backgroundColor: C.accentFill,
                      experimental_backgroundImage: C.primaryCss,
                    },
                  ]}
                  onPress={() => setTier(t)}
                >
                  <Text
                    style={[
                      s.chipTxt,
                      tier === t && { color: C.onAccent },
                    ]}
                  >
                    {(t === "all" ? "All" : t.replace("-", " ")).toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Search */}
            <View style={s.searchBox}>
              <Ionicons name="search" size={16} color={C.dim} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search squad"
                placeholderTextColor={C.dim}
                style={{ flex: 1, marginLeft: 8, color: C.text }}
                autoCorrect={false}
                autoCapitalize="none"
              />
            </View>

            {/* Open inline Create sheet */}
            <TouchableOpacity onPress={() => setShowCreate(true)}>
              <CutBox style={s.createBtn} cut={14} fill={C.primaryGradient}>
                <Ionicons name="add" size={20} color={C.onAccent} />
                <Text style={s.createTxt}>CREATE SQUAD</Text>
              </CutBox>
            </TouchableOpacity>

            {/* Pro organisations */}
            {filteredOrgs.length > 0 && (
              <>
                <Text style={orgS.sectionTitle}>PRO TEAMS</Text>
                {filteredOrgs.map((o) => (
                  <TouchableOpacity
                    key={o.key}
                    style={[squadStyles.card, orgS.card]}
                    onPress={() =>
                      router.push({ pathname: "/org-profile", params: { orgKey: o.key } })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${o.name}`}
                  >
                    {o.logoUrl ? (
                      <Image source={{ uri: o.logoUrl }} style={orgS.logo} />
                    ) : (
                      <View style={[orgS.logo, orgS.logoEmpty]}>
                        <Ionicons name="shield-outline" size={22} color={C.accent} />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={squadStyles.name}>{o.name}</Text>
                      <View style={squadStyles.row}>
                        <View style={squadStyles.tierChip}>
                          <Text style={squadStyles.tierTxt}>PRO</Text>
                        </View>
                        <Text style={squadStyles.meta} numberOfLines={1}>
                          {[o.league, o.shortName, o.placement].filter(Boolean).join(" · ")}
                        </Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={C.dim} />
                  </TouchableOpacity>
                ))}
                <Text style={orgS.sectionTitle}>PLAYER SQUADS</Text>
              </>
            )}
          </>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={C.accent} style={{ marginTop: 18 }} />
          ) : (
            <Text style={{ color: C.dim, marginTop: 12 }}>No squads found.</Text>
          )
        }
        renderItem={({ item: [id, sData] }) => {
            const isMember = !!myMembership[id];
            // counted live from the data; stored counts were never kept up to date
            const members = sData?.members
              ? Object.keys(sData.members).length
              : 0;
            const pending = sData?.requests
              ? Object.keys(sData.requests).length
              : 0;
            const highlight = justCreatedId === id;
            const iAmLeader =
              !!user && sData?.leaderUid === user.uid;

            return (
              <View
                style={[
                  squadStyles.card,
                  highlight && {
                    borderColor: C.accent,
                    borderWidth: 2,
                  },
                ]}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={squadStyles.name}>
                      {sData?.name || "Unnamed squad"}
                    </Text>
                    <View style={squadStyles.row}>
                      <View style={squadStyles.tierChip}>
                        <Text style={squadStyles.tierTxt}>
                          {(sData?.tier || "amateur").toUpperCase()}
                        </Text>
                      </View>
                      <Text style={squadStyles.meta}>
                        {members}{" "}
                        {members === 1 ? "member" : "members"} ·{" "}
                        {pending} pending
                      </Text>
                    </View>
                  </View>

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    {iAmLeader && (
                      <TouchableOpacity
                        onPress={() => deleteSquad(id)}
                        style={squadStyles.trashIconBtn}
                        accessibilityLabel="Delete squad"
                      >
                        <Ionicons
                          name="trash-outline"
                          size={18}
                          color={C.danger}
                        />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={() => openDetail(id)}
                      accessibilityRole="button"
                      accessibilityLabel="Open squad"
                    >
                      <Ionicons
                        name="chevron-forward"
                        size={20}
                        color={C.dim}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <View
                  style={{
                    flexDirection: "row",
                    gap: 10,
                    marginTop: 12,
                  }}
                >
                  {iAmLeader ? null : isMember ? (
                    <TouchableOpacity
                      style={squadStyles.secondary}
                      onPress={() => unjoin(id)}
                    >
                      <Text style={squadStyles.secondaryTxt}>
                        Unjoin
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={squadStyles.primary}
                      onPress={() => join(id)}
                    >
                      <Text style={squadStyles.primaryTxt}>
                        Request to join
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
        }}
      />

      {/* --------------- Create Squad Sheet (no navigation) --------------- */}
      {showCreate && (
        <KeyboardAvoidingView
          behavior={Platform.select({
            ios: "padding",
            android: undefined,
          })}
          style={sheet.wrap}
        >
          <TouchableOpacity
            style={sheet.backdrop}
            activeOpacity={1}
            onPress={() => setShowCreate(false)}
          />
          <View style={sheet.card}>
            <View style={sheet.header}>
              <Text style={sheet.title}>Create squad</Text>
              <TouchableOpacity
                onPress={() => setShowCreate(false)}
              >
                <Ionicons
                  name="close"
                  size={20}
                  color={C.dim}
                />
              </TouchableOpacity>
            </View>

            <Text style={sheet.label}>Name</Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Your squad name"
              placeholderTextColor={C.dim}
              style={sheet.input}
              autoCapitalize="words"
            />

            <Text style={[sheet.label, { marginTop: 12 }]}>
              Tier
            </Text>
            <View style={sheet.tierRow}>
              {(["pro", "semi-pro", "amateur"] as const).map((t) => {
                const active = newTier === t;
                return (
                  <TouchableOpacity
                    key={t}
                    style={[
                      sheet.tierChip,
                      active && { backgroundColor: C.accentFill },
                    ]}
                    onPress={() => setNewTier(t)}
                  >
                    <Text
                      style={[
                        sheet.tierTxt,
                        active && { color: C.onAccent },
                      ]}
                    >
                      {t.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={[
                sheet.createBtn,
                creating && { opacity: 0.6 },
              ]}
              disabled={creating}
              onPress={createInline}
            >
              <Ionicons
                name="save-outline"
                size={18}
                color={C.onAccent}
              />
              <Text style={sheet.createTxt}>
                {creating ? "Creating…" : "Create"}
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}

      {/* --------------- Squad Detail Modal (no navigation) --------------- */}
      <Modal
        visible={detailOpen}
        animationType="slide"
        onRequestClose={closeDetail}
      >
        <ScreenBackground>
          <View style={detailS.topBar}>
            <TouchableOpacity
              onPress={closeDetail}
              style={detailS.backBtn}
            >
              <Ionicons
                name="chevron-back"
                size={22}
                color={C.accent}
              />
              <Text style={detailS.backTxt}>Back</Text>
            </TouchableOpacity>

            {!!detail && isLeader(detail) && (
              <TouchableOpacity
                onPress={() => deleteSquad(detailId!)}
                style={detailS.trashBtn}
              >
                <Ionicons
                  name="trash-outline"
                  size={20}
                  color={C.danger}
                />
              </TouchableOpacity>
            )}
          </View>

          {detailLoading || !detailId ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ActivityIndicator color={C.accent} />
              <Text
                style={{ marginTop: 6, color: C.dim }}
              >
                Loading squad…
              </Text>
            </View>
          ) : !detail ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: C.dim }}>
                Squad not found.
              </Text>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={{
                padding: 18,
                paddingBottom: 40,
              }}
            >
              {/* header card */}
              <View style={detailS.headerCard}>
                <View>
                  <Text style={detailS.name}>{detail.name}</Text>
                  <View
                    style={{
                      flexDirection: "row",
                      marginTop: 6,
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <View style={squadStyles.tierChip}>
                      <Text style={squadStyles.tierTxt}>
                        {detail.tier.toUpperCase()}
                      </Text>
                    </View>
                    <Text style={squadStyles.meta}>
                      {detail.members
                        ? Object.keys(detail.members).length
                        : 0}{" "}
                      members ·{" "}
                      {detail.requests
                        ? Object.keys(detail.requests).length
                        : 0}{" "}
                      pending
                    </Text>
                  </View>
                </View>
              </View>

              {/* members */}
              <View style={detailS.card}>
                <Text style={detailS.title}>Members</Text>
                {detail.members &&
                Object.keys(detail.members).length > 0 ? (
                  Object.entries(detail.members).map(([uid, m]) => (
                    <View key={uid} style={detailS.row}>
                      <View>
                        <Text style={detailS.rowName}>{nameOf(uid)}</Text>
                        <Text style={detailS.rowSub}>
                          {m.role || "Member"}
                        </Text>
                      </View>
                      {detail.leaderUid === uid && (
                        <View style={detailS.leaderPill}>
                          <Text style={detailS.leaderTxt}>
                            Leader
                          </Text>
                        </View>
                      )}
                    </View>
                  ))
                ) : (
                  <Text style={{ color: C.dim }}>
                    No members yet.
                  </Text>
                )}

                {!!user && detail.members?.[user.uid] && !isLeader(detail) && (
                  <TouchableOpacity
                    style={[
                      detailS.leaveBtn,
                      { marginTop: 12 },
                    ]}
                    onPress={() => unjoin(detailId!)}
                  >
                    <Text style={detailS.leaveTxt}>Leave squad</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* requests — leader only */}
              {isLeader(detail) && (
                <View style={detailS.card}>
                  <Text style={detailS.title}>Join requests</Text>
                  {detail.requests &&
                  Object.keys(detail.requests).length > 0 ? (
                    Object.entries(detail.requests).map(
                      ([uid, r]) => (
                        <View key={uid} style={detailS.reqRow}>
                          <View>
                            <Text style={detailS.rowName}>{nameOf(uid)}</Text>
                            <Text style={detailS.rowSub}>
                              {r.status || "pending"}
                            </Text>
                          </View>
                          <View
                            style={{
                              flexDirection: "row",
                              gap: 6,
                            }}
                          >
                            <TouchableOpacity
                              style={detailS.acceptBtn}
                              onPress={() =>
                                acceptRequest(detailId!, uid)
                              }
                            >
                              <Text style={detailS.acceptTxt}>
                                Accept
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={detailS.removeBtn}
                              onPress={() =>
                                removeRequest(detailId!, uid)
                              }
                            >
                              <Text style={detailS.removeTxt}>
                                Remove
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      )
                    )
                  ) : (
                    <Text style={{ color: C.dim }}>
                      No pending requests.
                    </Text>
                  )}
                </View>
              )}

              {isLeader(detail) && (
                <TouchableOpacity
                  style={detailS.deleteBigBtn}
                  onPress={() => deleteSquad(detailId!)}
                >
                  <Ionicons
                    name="trash-outline"
                    size={18}
                    color={C.onDanger}
                  />
                  <Text style={detailS.deleteBigTxt}>
                    Delete squad
                  </Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          )}
        </ScreenBackground>
      </Modal>
    </View>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    topBar: { height: 42, justifyContent: "center" },
    backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
    backTxt: { color: C.accent, fontSize: 14 },
    title: { fontSize: 40, fontFamily: "BarlowCondensed_800ExtraBold_Italic", marginBottom: 10 },
    filters: { flexDirection: "row", gap: 6, marginBottom: 12 },
    chip: {
      flex: 1,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    chipTxt: { fontFamily: "BarlowCondensed_700Bold", fontSize: 15 },
    searchBox: {
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: 12,
      height: 48,
      flexDirection: "row",
      alignItems: "center",
    },
    createBtn: {
      height: 52,
      marginTop: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    createTxt: { color: C.onAccent, fontFamily: "BarlowCondensed_800ExtraBold_Italic", fontSize: 21 },
  });

const makeSquadStyles = (C: Theme) =>
  StyleSheet.create({
  card: {
    backgroundColor: C.card,
    padding: 14,
    marginTop: 12,
    borderLeftWidth: 4,
    borderColor: C.accent,
  },
  name: { fontSize: 21, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 6,
  },
  tierChip: {
    backgroundColor: C.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 3,
  },
  tierTxt: { color: C.accent, fontFamily: "Barlow_700Bold", fontSize: 11 },
  meta: { color: C.dim, fontSize: 12 },
  primary: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 3,
  },
  primaryTxt: { color: C.onAccent, fontFamily: "Barlow_700Bold" },
  secondary: {
    backgroundColor: C.dangerBg, experimental_backgroundImage: undefined,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 3,
  },
  secondaryTxt: { color: C.danger, fontFamily: "Barlow_700Bold" },
  trashIconBtn: {
    padding: 6,
    borderRadius: 3,
    backgroundColor: C.dangerBg,
  },
});

const makeSheet = (C: Theme) =>
  StyleSheet.create({
  wrap: {
    position: "absolute",
    inset: 0,
    justifyContent: "flex-end",
  } as any,
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: C.overlay,
  },
  card: {
    backgroundColor: C.card,
    padding: 16,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  title: { fontSize: 18, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  label: {
    color: C.text,
    fontFamily: "Barlow_500Medium",
    marginTop: 6,
    marginBottom: 6,
  },
  input: {
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: C.text,
  },
  tierRow: { flexDirection: "row", gap: 8, marginTop: 2 },
  tierChip: {
    backgroundColor: C.accentSoft,
    borderRadius: 3,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tierTxt: { color: C.accent, fontFamily: "Barlow_700Bold", fontSize: 11 },
  createBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    marginTop: 16,
    borderRadius: 3,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  createTxt: { color: C.onAccent, fontFamily: "Barlow_700Bold" },
});

const makeDetailS = (C: Theme) =>
  StyleSheet.create({
  topBar: {
    height: 42,
    justifyContent: "space-between",
    paddingHorizontal: 12,
    backgroundColor: "transparent",
    flexDirection: "row",
    alignItems: "center",
  },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.accent, fontSize: 14 },
  trashBtn: {
    padding: 6,
    borderRadius: 3,
    backgroundColor: C.dangerBg,
  },
  headerCard: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 16,
    marginBottom: 10,
    marginHorizontal: 18,
  },
  name: { fontSize: 20, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  card: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 16,
    marginTop: 12,
    marginHorizontal: 18,
  },
  title: { fontFamily: "Barlow_700Bold", color: C.text, marginBottom: 8 },
  row: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  reqRow: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "spaceBetween",
  } as any,
  rowName: { color: C.text, fontFamily: "Barlow_600SemiBold" },
  rowSub: { color: C.dim, fontSize: 12, marginTop: 2 },
  leaderPill: {
    backgroundColor: C.successBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 3,
  },
  leaderTxt: {
    color: C.success,
    fontFamily: "Barlow_700Bold",
    fontSize: 11,
  },
  leaveBtn: {
    backgroundColor: C.dangerBg, experimental_backgroundImage: undefined,
    borderRadius: 3,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignSelf: "flex-start",
  },
  leaveTxt: { color: C.danger, fontFamily: "Barlow_700Bold" },
  acceptBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 3,
  },
  acceptTxt: { color: C.onAccent, fontFamily: "Barlow_700Bold" },
  removeBtn: {
    backgroundColor: C.accentSoft, experimental_backgroundImage: undefined,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 3,
  },
  removeTxt: { color: C.text, fontFamily: "Barlow_700Bold" },
  deleteBigBtn: {
    backgroundColor: C.danger, experimental_backgroundImage: undefined,
    marginTop: 18,
    marginHorizontal: 18,
    borderRadius: 3,
    paddingVertical: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  deleteBigTxt: { color: C.onDanger, fontFamily: "Barlow_700Bold" },
});

const makeOrgS = (C: Theme) =>
  StyleSheet.create({
  sectionTitle: {
    marginTop: 18,
    color: C.dim,
    fontFamily: "Barlow_700Bold",
    fontSize: 12,
    letterSpacing: 1,
  },
  card: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { width: 46, height: 46, borderRadius: 3 },
  logoEmpty: { backgroundColor: C.accentSoft, alignItems: "center", justifyContent: "center" },
});
