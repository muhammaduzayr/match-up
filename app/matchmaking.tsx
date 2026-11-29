// app/matchmaking.tsx
import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAuth } from "../hooks/useAuth";
import { rtdb } from "../firebaseConfig";
import {
  ref as dbRef,
  get,
  push,
  set,
  update,
  onValue,
  remove,
} from "firebase/database";
import { notifyMatchmakingJoin } from "../utils/notifications";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text"; // 👈 NEW

const ALL_ROLES = ["Jungler", "Midlaner", "Explaner", "Goldlaner", "Roamer"];

const RANK_OPTIONS = [
  "Warrior",
  "Elite",
  "Master",
  "Grandmaster",
  "Epic",
  "Legend",
  "Mythic",
  "Mythical Honor",
  "Mythical Glory",
  "Mythical Immortal",
];

const LOW_TIERS = ["Warrior", "Elite", "Master", "Grandmaster"];
const HIGH_MYTHICAL = [
  "Mythic",
  "Mythical Honor",
  "Mythical Glory",
  "Mythical Immortal",
];

// posts older than 2h won't be shown
const MAX_POST_AGE_MS = 2 * 60 * 60 * 1000;

type Member = {
  uid: string;
  name: string;
  role?: string | null;
  rank?: string | null;
  joinedAt: number;
};

type MatchPost = {
  id: string;
  ownerUid: string;
  ownerName: string;
  roles: string[];
  ranks: string[];
  notes: string;
  createdAt: number;
  lobbyLink?: string;
  members?: Record<string, Member>;
};

export default function MatchmakingScreen() {
  const C = useTheme();
  const s = useStyles(makeS);
  const router = useRouter();
  const { user, adminRole } = useAuth();
  const isCreator = adminRole === "creator";

  // profile
  const [userRole, setUserRole] = useState<string | null>(null);
  const [userRank, setUserRank] = useState<string | null>(null);
  const [userDisplayName, setUserDisplayName] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  // form state
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [selectedRanks, setSelectedRanks] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [lobbyLink, setLobbyLink] = useState("");

  // warnings
  const [showLimitWarning, setShowLimitWarning] = useState(false);

  // posts
  const [posts, setPosts] = useState<MatchPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);

  // create / edit state
  const [creating, setCreating] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingOriginalCreatedAt, setEditingOriginalCreatedAt] =
    useState<number | null>(null);

  // extra filter for list
  const [neededRoleFilter, setNeededRoleFilter] =
    useState<string | null>(null);

  // load profile
  useEffect(() => {
    const loadProfile = async () => {
      if (!user) {
        setLoadingProfile(false);
        return;
      }
      try {
        const snap = await get(dbRef(rtdb, `profiles/${user.uid}`));
        if (snap.exists()) {
          const data = snap.val();
          const cleanedRole =
            typeof data.role === "string" ? data.role.trim() : "";
          const cleanedRank =
            typeof data.mlRank === "string" ? data.mlRank.trim() : null;
          const displayName =
            typeof data.displayName === "string"
              ? data.displayName.trim()
              : null;
          setUserRole(cleanedRole || null);
          setUserRank(cleanedRank || null);
          setUserDisplayName(displayName);
        } else {
          setUserRole(null);
          setUserRank(null);
          setUserDisplayName(null);
        }
      } catch (err) {
        console.log("matchmaking profile load err:", err);
        setUserRole(null);
        setUserRank(null);
        setUserDisplayName(null);
      } finally {
        setLoadingProfile(false);
      }
    };
    loadProfile();
  }, [user]);

  // listen to posts
  useEffect(() => {
    const postsRef = dbRef(rtdb, "matchmaking/posts");
    const unsub = onValue(postsRef, (snap) => {
      if (!snap.exists()) {
        setPosts([]);
        setLoadingPosts(false);
        return;
      }
      const val = snap.val() as Record<string, any>;
      const arr: MatchPost[] = Object.keys(val)
        .map((id) => ({ id, ...val[id] }))
        .sort((a, b) => b.createdAt - a.createdAt);
      setPosts(arr);
      setLoadingPosts(false);
    });

    return () => unsub();
  }, []);

  // roles list for form
  const selectableRoles = useMemo(() => {
    if (!userRole) return ["All roles", ...ALL_ROLES];
    const others = ALL_ROLES.filter((r) => r !== userRole);
    return ["All roles", ...others];
  }, [userRole]);

  const isAllRoles = selectedRoles.length === ALL_ROLES.length;

  const handleSelectAllRoles = () => {
    if (isAllRoles) {
      setSelectedRoles([]);
    } else {
      setSelectedRoles([...ALL_ROLES]);
    }
  };

  const toggleRole = (role: string) => {
    if (isAllRoles) return;
    setSelectedRoles((prev) => {
      if (prev.includes(role)) {
        return prev.filter((r) => r !== role);
      }
      const next = [...prev, role];
      if (next.length === ALL_ROLES.length) {
        return [...ALL_ROLES];
      }
      return next;
    });
  };

  // allowed ranks based on user rank
  const allowedRanks: string[] = useMemo(() => {
    if (!userRank) return [];
    if (LOW_TIERS.includes(userRank)) {
      return [...LOW_TIERS, "Epic"];
    }
    if (userRank === "Epic") {
      return [...LOW_TIERS, "Epic", "Legend", ...HIGH_MYTHICAL];
    }
    if (userRank === "Legend") {
      return ["Epic", "Legend", ...HIGH_MYTHICAL];
    }
    if (HIGH_MYTHICAL.includes(userRank)) {
      return ["Epic", "Legend", ...HIGH_MYTHICAL];
    }
    return [];
  }, [userRank]);

  const allowedRanksSet = new Set(allowedRanks);

  const toggleRank = (rank: string) => {
    if (!userRank) return;
    if (!allowedRanksSet.has(rank)) return;

    setSelectedRanks((prev) => {
      if (prev.includes(rank)) {
        const next = prev.filter((r) => r !== rank);

        if (showLimitWarning) {
          const stillMythical = next.some((r) =>
            HIGH_MYTHICAL.includes(r)
          );
          const stillEpic = next.includes("Epic");
          if (!stillMythical && !stillEpic) {
            setShowLimitWarning(false);
          }
        }

        return next;
      }

      if (prev.length >= 3) return prev;

      const next = [...prev, rank];

      if (userRank === "Epic" && HIGH_MYTHICAL.includes(rank)) {
        setShowLimitWarning(true);
      }
      if (HIGH_MYTHICAL.includes(userRank) && rank === "Epic") {
        setShowLimitWarning(true);
      }

      return next;
    });
  };

  const resetForm = () => {
    setSelectedRoles([]);
    setSelectedRanks([]);
    setNotes("");
    setLobbyLink("");
    setShowLimitWarning(false);
    setEditingPostId(null);
    setEditingOriginalCreatedAt(null);
  };

  // create or update post
  const handleSubmit = async () => {
    if (!user) {
      Alert.alert("Login required", "Please login first.");
      return;
    }
    if (!userRank) {
      Alert.alert("Profile not ready", "Your rank is missing.");
      return;
    }

    const finalRoles =
      isAllRoles || selectedRoles.length === 0
        ? [...ALL_ROLES]
        : selectedRoles;

    try {
      setCreating(true);
      const postsRef = dbRef(rtdb, "matchmaking/posts");

      if (editingPostId) {
        const postRef = dbRef(
          rtdb,
          `matchmaking/posts/${editingPostId}`
        );
        // update, not set: members who joined meanwhile must not be wiped
        await update(postRef, {
          ownerName: userDisplayName || user.email || "Unknown player",
          roles: finalRoles,
          ranks: selectedRanks,
          notes: notes.trim(),
          lobbyLink: lobbyLink.trim(),
          updatedAt: Date.now(),
        });
        resetForm();
      } else {
        // create new and auto-add owner
        const newRef = push(postsRef);
        const ownerMember: Member = {
          uid: user.uid,
          name: userDisplayName || user.email || "Unknown player",
          role: userRole,
          rank: userRank,
          joinedAt: Date.now(),
        };
        const payload = {
          ownerUid: user.uid,
          ownerName: userDisplayName || user.email || "Unknown player",
          roles: finalRoles,
          ranks: selectedRanks,
          notes: notes.trim(),
          lobbyLink: lobbyLink.trim(),
          createdAt: Date.now(),
          members: {
            [user.uid]: ownerMember,
          },
        };
        await set(newRef, payload);
        setNotes("");
        setLobbyLink("");
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Failed to save post");
    } finally {
      setCreating(false);
    }
  };

  // edit post
  const startEditPost = (post: MatchPost) => {
    if (!user || post.ownerUid !== user.uid) return;

    if (post.roles.length === ALL_ROLES.length) {
      setSelectedRoles([...ALL_ROLES]);
    } else {
      setSelectedRoles(post.roles);
    }
    setSelectedRanks(post.ranks || []);
    setNotes(post.notes || "");
    setLobbyLink(post.lobbyLink || "");
    setEditingPostId(post.id);
    setEditingOriginalCreatedAt(post.createdAt);

    if (
      userRank === "Epic" &&
      (post.ranks || []).some((r) => HIGH_MYTHICAL.includes(r))
    ) {
      setShowLimitWarning(true);
    } else if (
      userRank &&
      HIGH_MYTHICAL.includes(userRank) &&
      (post.ranks || []).includes("Epic")
    ) {
      setShowLimitWarning(false);
    } else {
      setShowLimitWarning(false);
    }
  };

  // delete post (owner or creator)
  const deletePost = async (post: MatchPost) => {
    if (!user || (!isCreator && post.ownerUid !== user.uid)) return;
    Alert.alert("Delete post", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await remove(dbRef(rtdb, `matchmaking/posts/${post.id}`));
            if (editingPostId === post.id) {
              resetForm();
            }
          } catch (err: any) {
            Alert.alert("Error", err?.message ?? "Failed to delete");
          }
        },
      },
    ]);
  };

  // join lobby
  const joinPost = async (post: MatchPost) => {
    if (!user) {
      Alert.alert("Login required", "Please login first.");
      return;
    }

    // must have role in profile
    if (!userRole) {
      Alert.alert(
        "Set your role first",
        "Go to profile and choose your ML role before joining a lobby."
      );
      return;
    }

    const members = post.members || {};
    const memberCount = Object.keys(members).length;
    if (memberCount >= 5) {
      Alert.alert("Lobby full", "This lobby already has 5 players.");
      return;
    }
    if (members[user.uid]) {
      return;
    }

    // must match what owner posted
    const postRequestsAll = post.roles.length === ALL_ROLES.length;
    if (!postRequestsAll && !post.roles.includes(userRole)) {
      Alert.alert(
        "Role not needed",
        `This lobby is looking for: ${post.roles.join(", ")}.`
      );
      return;
    }

    // block if lobby already has someone with same role
    const sameRoleExists = Object.values(members).some(
      (m) => m.role && m.role === userRole
    );
    if (sameRoleExists) {
      Alert.alert(
        "Role already taken",
        `This lobby already has a ${userRole}.`
      );
      return;
    }

    try {
      const newMember: Member = {
        uid: user.uid,
        name: userDisplayName || user.email || "Unknown player",
        role: userRole,
        rank: userRank,
        joinedAt: Date.now(),
      };
      await set(
        dbRef(rtdb, `matchmaking/posts/${post.id}/members/${user.uid}`),
        newMember
      );

      // 👇 NEW: notify post owner that someone joined
      if (post.ownerUid !== user.uid) {
        await notifyMatchmakingJoin({
          ownerUid: post.ownerUid,
          postId: post.id,
          requesterUid: user.uid,
          requesterName:
            userDisplayName || user.email || "Unknown player",
        });
      }
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Failed to join");
    }
  };

  // leave lobby
  const leavePost = async (post: MatchPost) => {
    if (!user) return;
    if (post.ownerUid === user.uid) {
      Alert.alert(
        "Can't leave",
        "You are the owner. Delete the post instead."
      );
      return;
    }
    try {
      await remove(
        dbRef(rtdb, `matchmaking/posts/${post.id}/members/${user.uid}`)
      );
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Failed to leave");
    }
  };

  // owner kick
  const kickMember = async (post: MatchPost, targetUid: string) => {
    if (!user || post.ownerUid !== user.uid) return;
    if (targetUid === post.ownerUid) return;
    try {
      await remove(
        dbRef(rtdb, `matchmaking/posts/${post.id}/members/${targetUid}`)
      );
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Failed to kick");
    }
  };

  // open lobby link
  const openLobbyLink = (post: MatchPost) => {
    if (!post.lobbyLink) {
      Alert.alert("No lobby link", "Owner has not shared MLBB lobby link yet.");
      return;
    }
    const url = post.lobbyLink.trim();
    Linking.openURL(url).catch(() => {
      Alert.alert("Error", "Cannot open this link.");
    });
  };

  // filter + sort posts
  const filteredPosts = useMemo(() => {
    const now = Date.now();
    const base = posts.filter((post) => {
      // 1. expiry
      if (now - post.createdAt > MAX_POST_AGE_MS) {
        return false;
      }

      // 2. rank compatibility
      if (userRank && allowedRanks.length > 0) {
        if (post.ranks && post.ranks.length > 0) {
          const ok = post.ranks.some((r) => allowedRanksSet.has(r));
          if (!ok) return false;
        }
      }

      // 3. role-needed filter on UI
      if (neededRoleFilter) {
        const members = post.members || {};
        const roleAlreadyInLobby = Object.values(members).some(
          (m) => m.role && m.role === neededRoleFilter
        );
        if (roleAlreadyInLobby) {
          return false;
        }
      }

      return true;
    });

    return base.sort((a, b) => {
      // my posts first
      const aMine = user && a.ownerUid === user.uid ? 1 : 0;
      const bMine = user && b.ownerUid === user.uid ? 1 : 0;
      if (aMine !== bMine) return bMine - aMine;

      // then not full first
      const aMembers = a.members ? Object.keys(a.members).length : 0;
      const bMembers = b.members ? Object.keys(b.members).length : 0;
      const aFull = aMembers >= 5 ? 1 : 0;
      const bFull = bMembers >= 5 ? 1 : 0;
      if (aFull !== bFull) return aFull - bFull;

      // newest
      return b.createdAt - a.createdAt;
    });
  }, [
    posts,
    user,
    userRank,
    allowedRanks,
    allowedRanksSet,
    neededRoleFilter,
  ]);

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={{ paddingBottom: 30 }}
      showsVerticalScrollIndicator={false}
    >
      {/* top bar */}
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.accent} />
          <Text style={s.backTxt}>Back</Text>
        </TouchableOpacity>
        <Text style={s.title}>Matchmaking</Text>
        <View style={{ width: 40 }} />
      </View>

      {loadingProfile ? (
        <View style={{ marginTop: 20, alignItems: "center" }}>
          <ActivityIndicator color={C.accent} />
          <Text style={{ marginTop: 6, color: C.dim }}>
            Loading your profile...
          </Text>
        </View>
      ) : (
        <>
          {/* form card */}
          <View style={s.card}>
            <Text style={s.label}>Role preference</Text>
            <Text style={s.helperText}>
              Pick multiple roles, or choose “All roles”
            </Text>

            <View style={s.chipRowWrap}>
              <TouchableOpacity
                style={[s.chip, isAllRoles && s.chipActive]}
                onPress={handleSelectAllRoles}
              >
                <Text
                  style={[s.chipText, isAllRoles && s.chipTextActive]}
                >
                  All roles
                </Text>
              </TouchableOpacity>

              {selectableRoles
                .filter((r) => r !== "All roles")
                .map((role) => {
                  const active = selectedRoles.includes(role);
                  return (
                    <TouchableOpacity
                      key={role}
                      style={[
                        s.chip,
                        active && s.chipActive,
                        isAllRoles && { opacity: 0.35 },
                      ]}
                      disabled={isAllRoles}
                      onPress={() => toggleRole(role)}
                    >
                      <Text
                        style={[s.chipText, active && s.chipTextActive]}
                      >
                        {role}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
            </View>

            {/* rank section */}
            <Text style={[s.label, { marginTop: 16 }]}>
              Rank preferences
            </Text>
            <Text style={s.helperText}>
              {userRank
                ? "You can pick up to 3 ranks"
                : "Rank locked until profile is loaded"}
            </Text>
            <View style={s.chipRowWrap}>
              {RANK_OPTIONS.map((rank) => {
                const active = selectedRanks.includes(rank);
                const locked =
                  !userRank || !allowedRanksSet.has(rank);
                const disableNew = !active && selectedRanks.length >= 3;
                return (
                  <TouchableOpacity
                    key={rank}
                    style={[
                      s.chip,
                      active && s.chipActive,
                      (locked || disableNew) && { opacity: 0.35 },
                    ]}
                    disabled={locked || disableNew}
                    onPress={() => toggleRank(rank)}
                  >
                    <Text
                      style={[s.chipText, active && s.chipTextActive]}
                    >
                      {rank}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {showLimitWarning && (
              <Text style={s.warningText}>
                {userRank === "Epic"
                  ? "You only can play 10 games per day with Mythic / Mythicals."
                  : "You only can play 10 games per day with Epic."}
              </Text>
            )}

            {/* lobby link */}
            <Text style={[s.label, { marginTop: 16 }]}>
              ML lobby link (optional)
            </Text>
            <TextInput
              style={s.input}
              placeholder="paste your MLBB room link here"
              placeholderTextColor={C.dim}
              value={lobbyLink}
              onChangeText={setLobbyLink}
            />

            <Text style={[s.label, { marginTop: 16 }]}>
              Notes (optional)
            </Text>
            <TextInput
              style={s.input}
              placeholder="e.g. Play at 9pm, need mic"
              placeholderTextColor={C.dim}
              value={notes}
              onChangeText={setNotes}
              multiline
            />

            <TouchableOpacity
              style={[s.primaryBtn, creating && { opacity: 0.6 }]}
              onPress={handleSubmit}
              disabled={creating}
            >
              {creating ? (
                <ActivityIndicator color={C.onAccent} />
              ) : (
                <>
                  <Ionicons name="add" size={16} color={C.onAccent} />
                  <Text style={s.primaryTxt}>
                    {editingPostId
                      ? "Update matchmaking post"
                      : "Create matchmaking post"}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            {editingPostId && (
              <TouchableOpacity
                onPress={resetForm}
                style={{ marginTop: 10, alignSelf: "center" }}
              >
                <Text style={{ color: C.dim, fontSize: 12 }}>
                  Cancel editing
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* role-needed filter */}
          <Text style={s.sectionTitle}>Open matchmaking posts</Text>
          <View style={[s.chipRowWrap, { marginBottom: 10 }]}>
            <TouchableOpacity
              style={[
                s.chip,
                !neededRoleFilter && { backgroundColor: C.accentFill },
              ]}
              onPress={() => setNeededRoleFilter(null)}
            >
              <Text
                style={[
                  s.chipText,
                  !neededRoleFilter && { color: C.onAccent },
                ]}
              >
                All
              </Text>
            </TouchableOpacity>
            {ALL_ROLES.map((r) => (
              <TouchableOpacity
                key={r}
                style={[
                  s.chip,
                  neededRoleFilter === r && { backgroundColor: C.accentFill },
                ]}
                onPress={() =>
                  setNeededRoleFilter(neededRoleFilter === r ? null : r)
                }
              >
                <Text
                  style={[
                    s.chipText,
                    neededRoleFilter === r && { color: C.onAccent },
                  ]}
                >
                  {r}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* list */}
          {loadingPosts ? (
            <ActivityIndicator style={{ marginTop: 10 }} color={C.accent} />
          ) : filteredPosts.length === 0 ? (
            <Text style={{ color: C.dim, marginTop: 6 }}>
              No compatible posts right now.
            </Text>
          ) : (
            filteredPosts.map((post) => {
              const isOwner = user && post.ownerUid === user.uid;
              const membersObj = post.members || {};
              const membersArr: Member[] = Object.values(membersObj).sort(
                (a, b) => {
                  if (a.uid === post.ownerUid) return -1;
                  if (b.uid === post.ownerUid) return 1;
                  return a.joinedAt - b.joinedAt;
                }
              );
              const memberIds = Object.keys(membersObj);
              const iAmMember = user ? !!membersObj[user.uid] : false;
              const lobbyFull = memberIds.length >= 5;

              // for button: is my role even requested by this post?
              const postRequestsAll =
                post.roles.length === ALL_ROLES.length;
              const myRoleRequested =
                userRole &&
                (postRequestsAll || post.roles.includes(userRole));

              const roleTaken =
                !!userRole &&
                Object.values(membersObj).some(
                  (m) => m.role && m.role === userRole
                );

              return (
                <View key={post.id} style={s.postCard}>
                  <Text style={s.postTitle}>
                    {post.roles.length === ALL_ROLES.length
                      ? "All roles"
                      : post.roles.join(", ")}
                  </Text>
                  <Text style={s.postMeta}>
                    {post.ranks && post.ranks.length > 0
                      ? `Rank: ${post.ranks.join(", ")}`
                      : "Rank: any"}
                  </Text>
                  {!!post.notes && (
                    <Text style={s.postNotes}>{post.notes}</Text>
                  )}
                  <Text style={s.postOwner}>by {post.ownerName}</Text>
                  <Text style={s.slotsText}>
                    {memberIds.length}/5 players
                  </Text>

                  {/* lobby slots */}
                  <View style={s.lobbyRow}>
                    {[0, 1, 2, 3, 4].map((slotIndex) => {
                      const member = membersArr[slotIndex];
                      if (member) {
                        const isOwnerSlot = member.uid === post.ownerUid;
                        return (
                          <View key={slotIndex} style={s.lobbySlotFilled}>
                            <Text style={s.lobbyName} numberOfLines={1}>
                              {member.name}
                            </Text>
                            <Text style={s.lobbySub}>
                              {member.rank || "—"} | {member.role || "—"}
                            </Text>
                            {isOwner && !isOwnerSlot && (
                              <TouchableOpacity
                                onPress={() =>
                                  kickMember(post, member.uid)
                                }
                                style={s.kickBtn}
                              >
                                <Ionicons
                                  name="close"
                                  size={14}
                                  color={C.onDanger}
                                />
                              </TouchableOpacity>
                            )}
                            {isOwnerSlot && (
                              <View style={s.ownerTag}>
                                <Text style={s.ownerTagTxt}>Host</Text>
                              </View>
                            )}
                          </View>
                        );
                      } else {
                        return (
                          <View
                            key={slotIndex}
                            style={s.lobbySlotEmpty}
                          >
                            <Ionicons
                              name="person-add"
                              size={20}
                              color={C.dim}
                            />
                          </View>
                        );
                      }
                    })}
                  </View>

                  {/* chat / join buttons */}
                  <View style={s.footerRow}>
                    <TouchableOpacity
                      style={s.chatBtn}
                      onPress={() => openLobbyLink(post)}
                    >
                      <Ionicons
                        name="game-controller"
                        size={14}
                        color={C.accent}
                      />
                      <Text style={s.chatTxt}>Enter Game</Text>
                    </TouchableOpacity>

                    {user ? (
                      isCreator || isOwner ? (
                        <TouchableOpacity
                          style={[
                            s.joinBtn,
                            { backgroundColor: C.dangerBg, experimental_backgroundImage: undefined },
                          ]}
                          onPress={() => deletePost(post)}
                        >
                          <Text
                            style={{
                              color: C.danger,
                              fontSize: 12.5,
                              fontFamily: "Barlow_500Medium",
                            }}
                          >
                            Delete
                          </Text>
                        </TouchableOpacity>
                      ) : iAmMember && !isOwner ? (
                        <TouchableOpacity
                          style={s.joinBtn}
                          onPress={() => leavePost(post)}
                        >
                          <Text style={s.joinTxt}>Leave</Text>
                        </TouchableOpacity>
                      ) : !iAmMember && !isOwner ? (
                        <TouchableOpacity
                          style={[
                            s.joinBtn,
                            (lobbyFull ||
                              roleTaken ||
                              !myRoleRequested) && {
                              backgroundColor: C.cardAlt, experimental_backgroundImage: undefined,
                            },
                          ]}
                          onPress={() => {
                            if (
                              !lobbyFull &&
                              !roleTaken &&
                              myRoleRequested
                            ) {
                              joinPost(post);
                            }
                          }}
                        >
                          <Text style={s.joinTxt}>
                            {lobbyFull
                              ? "Full"
                              : !myRoleRequested
                              ? "Not needed"
                              : roleTaken
                              ? "Role taken"
                              : "Join"}
                          </Text>
                        </TouchableOpacity>
                      ) : null
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </>
      )}
    </ScrollView>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
    paddingHorizontal: 18,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 16,
    marginBottom: 14,
  },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.accent, fontFamily: "Barlow_500Medium" },
  title: { fontSize: 18, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  card: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 16,
    marginBottom: 16,
  },
  label: { fontSize: 12, color: C.text, fontFamily: "Barlow_500Medium" },
  helperText: { fontSize: 11, color: C.dim, marginTop: 2 },
  chipRowWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  chip: {
    backgroundColor: C.cardAlt,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 3,
  },
  chipActive: {
    backgroundColor: C.accentFill,
  },
  chipText: { fontSize: 12, color: C.text },
  chipTextActive: { color: C.onAccent },
  warningText: {
    marginTop: 8,
    fontSize: 11,
    color: C.danger,
  },
  input: {
    marginTop: 6,
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: C.text,
    minHeight: 44,
  },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    height: 42,
    borderRadius: 3,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  primaryTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },
  sectionTitle: {
    fontSize: 17,
    fontFamily: "BarlowCondensed_700Bold",
    color: C.text,
    marginBottom: 6,
  },
  postCard: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 14,
    marginBottom: 10,
  },
  postTitle: { fontSize: 14.5, fontFamily: "Barlow_600SemiBold", color: C.text },
  postMeta: { fontSize: 12, color: C.dim, marginTop: 2 },
  postNotes: { fontSize: 12.5, color: C.text, marginTop: 6 },
  postOwner: { fontSize: 11, color: C.dim, marginTop: 6, marginBottom: 2 },
  slotsText: {
    fontSize: 11,
    color: C.dim,
    marginBottom: 4,
  },
  lobbyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
    marginTop: 4,
  },
  lobbySlotFilled: {
    flex: 1,
    backgroundColor: C.accentSoft,
    borderRadius: 3,
    padding: 6,
    position: "relative",
    minHeight: 60,
  },
  lobbySlotEmpty: {
    flex: 1,
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 60,
  },
  lobbyName: {
    fontSize: 11.5,
    fontFamily: "Barlow_600SemiBold",
    color: C.text,
  },
  lobbySub: {
    fontSize: 10,
    color: C.dim,
    marginTop: 2,
  },
  ownerTag: {
    position: "absolute",
    top: 4,
    right: 4,
    backgroundColor: C.accentFill,
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  ownerTagTxt: { color: C.onAccent, fontSize: 9 },
  kickBtn: {
    position: "absolute",
    top: 4,
    right: 4,
    backgroundColor: C.danger,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
  },
  chatBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  chatTxt: {
    color: C.accent,
    fontSize: 12,
    fontFamily: "Barlow_500Medium",
  },
  joinBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 3,
  },
  joinTxt: { color: C.onAccent, fontSize: 12.5, fontFamily: "Barlow_500Medium" },
});
