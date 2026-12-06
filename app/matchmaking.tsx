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
  BackHandler,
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
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text"; // 👈 NEW
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { BottomNav } from "../components/ui/BottomNav";
import { CutBox } from "../components/ui/CutBox";
import { RankLogo } from "../components/ui/RankLogo";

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

  // which half of the screen shows: the open lobbies or the post-a-lobby form
  const [view, setView] = useState<"list" | "form">("list");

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
  const handleSubmit = async (): Promise<boolean> => {
    if (!user) {
      Alert.alert("Login required", "Please login first.");
      return false;
    }
    if (!userRank) {
      Alert.alert("Profile not ready", "Your rank is missing.");
      return false;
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
      return true;
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Failed to save post");
      return false;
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

  const openForm = () => setView("form");
  const closeForm = () => {
    if (editingPostId) resetForm();
    setView("list");
  };
  const submitForm = async () => {
    if (await handleSubmit()) setView("list");
  };
  const editPost = (post: MatchPost) => {
    startEditPost(post);
    setView("form");
  };

  // the phone's back button closes the form before it leaves the screen
  useEffect(() => {
    if (view !== "form") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      closeForm();
      return true;
    });
    return () => sub.remove();
  });

  // your role and rank, shown on both views
  const playingAs = (
    <View style={s.playingAs}>
      <RankLogo rank={userRank} size={34} />
      <View style={{ flex: 1 }}>
        <Text style={s.kicker}>PLAYING AS</Text>
        <Text style={s.playingAsText} numberOfLines={1}>
          {userRole || "No role set"} · {userRank || "No rank set"}
        </Text>
      </View>
    </View>
  );

  const chip = (
    label: string,
    active: boolean,
    onPress: () => void,
    disabled = false
  ) => (
    <TouchableOpacity
      key={label}
      style={[s.chip, active && s.chipActive, disabled && { opacity: 0.35 }]}
      disabled={disabled}
      onPress={onPress}
      accessibilityState={{ selected: active, disabled }}
    >
      <Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );

  const form = (
    <>
      <ScreenHeader
        title={editingPostId ? "EDIT LOBBY" : "POST A LOBBY"}
        back={closeForm}
        noAlerts
      />
      {playingAs}
      {!userRole && (
        <Text style={s.warningText}>
          Set your role in Settings → Edit profile so players know your lane.
        </Text>
      )}

      <View>
        <Text style={s.section}>ROLES NEEDED</Text>
        <Text style={s.helperText}>Pick multiple roles, or choose “All roles”</Text>
        <View style={s.chipRowWrap}>
          {chip("All roles", isAllRoles, handleSelectAllRoles)}
          {selectableRoles
            .filter((r) => r !== "All roles")
            .map((role) =>
              chip(role, selectedRoles.includes(role), () => toggleRole(role), isAllRoles)
            )}
        </View>
      </View>

      <View>
        <Text style={s.section}>RANKS · {selectedRanks.length}/3</Text>
        <Text style={s.helperText}>
          {userRank
            ? "You can pick up to 3 ranks. Ranks you can't queue with are greyed out."
            : "Rank locked until profile is loaded"}
        </Text>
        <View style={s.rankGrid}>
          {RANK_OPTIONS.map((rank) => {
            const active = selectedRanks.includes(rank);
            const locked = !userRank || !allowedRanksSet.has(rank);
            const disableNew = !active && selectedRanks.length >= 3;
            return (
              <TouchableOpacity
                key={rank}
                style={[s.rankTile, active && s.rankTileOn, (locked || disableNew) && { opacity: 0.35 }]}
                disabled={locked || disableNew}
                onPress={() => toggleRank(rank)}
                accessibilityState={{ selected: active, disabled: locked || disableNew }}
              >
                <RankLogo rank={rank} size={32} />
                <Text style={[s.rankName, active && { color: C.text }]} numberOfLines={1}>
                  {rank}
                </Text>
                {locked ? (
                  <Ionicons name="lock-closed" size={14} color={C.dim} />
                ) : active ? (
                  <Ionicons name="checkmark-circle" size={18} color={C.accent} />
                ) : null}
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
      </View>

      <View>
        <Text style={s.section}>ML LOBBY LINK (OPTIONAL)</Text>
        <TextInput
          style={s.input}
          placeholder="paste your MLBB room link here"
          placeholderTextColor={C.dim}
          value={lobbyLink}
          onChangeText={setLobbyLink}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      <View>
        <Text style={s.section}>NOTE (OPTIONAL)</Text>
        <TextInput
          style={s.input}
          placeholder="e.g. Play at 9pm, need mic"
          placeholderTextColor={C.dim}
          value={notes}
          onChangeText={setNotes}
          multiline
        />
      </View>

      <TouchableOpacity onPress={submitForm} disabled={creating} style={creating && { opacity: 0.6 }}>
        <CutBox style={s.primaryBtn} cut={12} fill={C.primaryGradient}>
          {creating ? (
            <ActivityIndicator color={C.onAccent} />
          ) : (
            <Text style={s.primaryTxt}>{editingPostId ? "UPDATE LOBBY" : "POST LOBBY"}</Text>
          )}
        </CutBox>
      </TouchableOpacity>

      {editingPostId && (
        <TouchableOpacity onPress={closeForm} style={{ alignSelf: "center", padding: 8 }}>
          <Text style={{ color: C.dim, fontSize: 13 }}>Cancel editing</Text>
        </TouchableOpacity>
      )}
    </>
  );

  const list = (
    <>
      <ScreenHeader title="MATCHMAKING" back />
      <View style={s.topRow}>
        {playingAs}
        <TouchableOpacity onPress={openForm} accessibilityRole="button">
          <CutBox style={s.postBtn} cut={12} fill={C.primaryGradient}>
            <Ionicons name="add" size={18} color={C.onAccent} />
            <Text style={s.postBtnTxt}>POST A LOBBY</Text>
          </CutBox>
        </TouchableOpacity>
      </View>

      <View>
        <Text style={s.section}>LOBBIES THAT NEED</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {chip("All", !neededRoleFilter, () => setNeededRoleFilter(null))}
          {ALL_ROLES.map((r) =>
            chip(r, neededRoleFilter === r, () => setNeededRoleFilter(neededRoleFilter === r ? null : r))
          )}
        </ScrollView>
      </View>

      <Text style={s.section}>OPEN LOBBIES · {filteredPosts.length}</Text>

      {loadingPosts ? (
        <ActivityIndicator style={{ marginTop: 10 }} color={C.accent} />
      ) : filteredPosts.length === 0 ? (
        <Text style={{ color: C.dim }}>No compatible posts right now.</Text>
      ) : (
        filteredPosts.map((post) => {
          const isOwner = user && post.ownerUid === user.uid;
          const membersObj = post.members || {};
          const membersArr: Member[] = Object.values(membersObj).sort((a, b) => {
            if (a.uid === post.ownerUid) return -1;
            if (b.uid === post.ownerUid) return 1;
            return a.joinedAt - b.joinedAt;
          });
          const memberIds = Object.keys(membersObj);
          const iAmMember = user ? !!membersObj[user.uid] : false;
          const lobbyFull = memberIds.length >= 5;

          // for button: is my role even requested by this post?
          const postRequestsAll = post.roles.length === ALL_ROLES.length;
          const myRoleRequested =
            userRole && (postRequestsAll || post.roles.includes(userRole));

          const roleTaken =
            !!userRole &&
            Object.values(membersObj).some((m) => m.role && m.role === userRole);

          const canJoin = !lobbyFull && !roleTaken && myRoleRequested;

          return (
            <View key={post.id} style={s.postCard}>
              <View style={s.postHead}>
                <Text style={s.postOwner} numberOfLines={1}>
                  {post.ownerName}
                  <Text style={s.postCount}>  · {memberIds.length}/5</Text>
                </Text>
                <View style={s.postRanks}>
                  {post.ranks && post.ranks.length > 0 ? (
                    post.ranks.map((r) => (
                      <View key={r} style={s.postRank}>
                        <RankLogo rank={r} size={22} />
                        {post.ranks.length === 1 && <Text style={s.postRankTxt}>{r}</Text>}
                      </View>
                    ))
                  ) : (
                    <Text style={s.postRankTxt}>Any rank</Text>
                  )}
                </View>
              </View>
              {post.ranks && post.ranks.length > 1 && (
                <Text style={s.postMeta}>Rank: {post.ranks.join(", ")}</Text>
              )}
              <Text style={s.postMeta}>
                Needs:{" "}
                <Text style={{ color: C.text }}>
                  {post.roles.length === ALL_ROLES.length ? "All roles" : post.roles.join(", ")}
                </Text>
              </Text>
              {!!post.notes && <Text style={s.postNotes}>{post.notes}</Text>}

              {/* lobby slots */}
              <View style={s.lobbyRow}>
                {[0, 1, 2, 3, 4].map((slotIndex) => {
                  const member = membersArr[slotIndex];
                  if (member) {
                    const isOwnerSlot = member.uid === post.ownerUid;
                    return (
                      <View key={slotIndex} style={s.lobbySlotFilled}>
                        <RankLogo rank={member.rank} size={24} />
                        <Text style={s.lobbyName} numberOfLines={1}>
                          {member.name}
                        </Text>
                        <Text style={s.lobbySub} numberOfLines={1}>
                          {member.role || "—"}
                        </Text>
                        {isOwner && !isOwnerSlot && (
                          <TouchableOpacity
                            onPress={() => kickMember(post, member.uid)}
                            style={s.kickBtn}
                            accessibilityLabel={`Remove ${member.name}`}
                            hitSlop={8}
                          >
                            <Ionicons name="close" size={12} color={C.onDanger} />
                          </TouchableOpacity>
                        )}
                        {isOwnerSlot && (
                          <View style={s.ownerTag}>
                            <Text style={s.ownerTagTxt}>HOST</Text>
                          </View>
                        )}
                      </View>
                    );
                  }
                  return (
                    <View key={slotIndex} style={s.lobbySlotEmpty}>
                      <Ionicons name="person-add-outline" size={18} color={C.dim} />
                      <Text style={s.lobbySub}>open</Text>
                    </View>
                  );
                })}
              </View>

              {/* enter game / join buttons */}
              <View style={s.footerRow}>
                <TouchableOpacity style={s.chatBtn} onPress={() => openLobbyLink(post)}>
                  <Ionicons name="game-controller-outline" size={16} color={C.accent} />
                  <Text style={s.chatTxt}>ENTER GAME</Text>
                </TouchableOpacity>

                {user ? (
                  isCreator || isOwner ? (
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {isOwner && (
                        <TouchableOpacity style={s.ghostBtn} onPress={() => editPost(post)}>
                          <Text style={s.ghostTxt}>EDIT</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity style={[s.ghostBtn, { borderColor: C.danger }]} onPress={() => deletePost(post)}>
                        <Text style={[s.ghostTxt, { color: C.danger }]}>DELETE</Text>
                      </TouchableOpacity>
                    </View>
                  ) : iAmMember && !isOwner ? (
                    <TouchableOpacity style={s.ghostBtn} onPress={() => leavePost(post)}>
                      <Text style={s.ghostTxt}>LEAVE</Text>
                    </TouchableOpacity>
                  ) : !iAmMember && !isOwner ? (
                    <TouchableOpacity
                      style={[s.joinBtn, !canJoin && s.joinBtnOff]}
                      onPress={() => {
                        if (canJoin) {
                          joinPost(post);
                        }
                      }}
                    >
                      <Text style={[s.joinTxt, !canJoin && { color: C.dim }]}>
                        {lobbyFull
                          ? "FULL"
                          : !myRoleRequested
                          ? "NOT NEEDED"
                          : roleTaken
                          ? "ROLE TAKEN"
                          : `JOIN AS ${(userRole || "").toUpperCase()}`}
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
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={s.container}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {loadingProfile ? (
          <>
            <ScreenHeader title="MATCHMAKING" back />
            <View style={{ marginTop: 20, alignItems: "center" }}>
              <ActivityIndicator color={C.accent} />
              <Text style={{ marginTop: 6, color: C.dim }}>Loading your profile...</Text>
            </View>
          </>
        ) : view === "form" ? (
          form
        ) : (
          list
        )}
      </ScrollView>
      <BottomNav active="play" detail />
    </View>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: "transparent" },
    content: { padding: 18, paddingBottom: 32, gap: 14 },
    section: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: C.dim, marginBottom: 6 },
    kicker: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.5, color: C.dim },
    helperText: { fontSize: 12, color: C.dim, marginTop: -2, marginBottom: 8 },

    topRow: { flexDirection: "row", gap: 10, alignItems: "stretch" },
    playingAs: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    playingAsText: { fontFamily: fonts.bold, fontSize: 15, color: C.text },
    postBtn: {
      height: 60,
      paddingHorizontal: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    postBtnTxt: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 0.5, color: C.onAccent },

    chipRowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      height: 36,
      justifyContent: "center",
      paddingHorizontal: 14,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    chipActive: { backgroundColor: C.accentFill, borderColor: C.accentFill },
    chipText: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.5, color: C.text },
    chipTextActive: { color: C.onAccent },

    rankGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    rankTile: {
      width: "48.9%",
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 10,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    rankTileOn: { backgroundColor: C.accentSoft, borderColor: C.accent },
    rankName: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, color: C.dim },
    warningText: { marginTop: 8, fontSize: 12, color: C.danger },

    input: {
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: C.text,
      minHeight: 46,
    },
    primaryBtn: { height: 54, alignItems: "center", justifyContent: "center" },
    primaryTxt: { fontFamily: fonts.bold, fontSize: 15, letterSpacing: 0.5, color: C.onAccent },

    postCard: {
      backgroundColor: C.card,
      padding: 12,
      gap: 6,
      borderLeftWidth: 4,
      borderLeftColor: C.accent,
    },
    postHead: { flexDirection: "row", alignItems: "center", gap: 8 },
    postOwner: { flex: 1, fontFamily: fonts.bold, fontSize: 15, color: C.text },
    postCount: { fontFamily: fonts.medium, fontSize: 12, color: C.dim },
    postRanks: { flexDirection: "row", alignItems: "center", gap: 2 },
    postRank: { flexDirection: "row", alignItems: "center", gap: 4 },
    postRankTxt: { fontFamily: fonts.bold, fontSize: 12, color: C.text },
    postMeta: { fontSize: 12, color: C.dim },
    postNotes: { fontSize: 13, color: C.text },

    lobbyRow: { flexDirection: "row", gap: 6, marginTop: 4 },
    lobbySlotFilled: {
      flex: 1,
      minHeight: 72,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      padding: 4,
      backgroundColor: C.cardAlt,
    },
    lobbySlotEmpty: {
      flex: 1,
      minHeight: 72,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: C.border,
    },
    lobbyName: { fontSize: 11.5, fontFamily: fonts.semibold, color: C.text },
    lobbySub: { fontSize: 10, color: C.dim },
    ownerTag: {
      position: "absolute",
      top: 2,
      right: 2,
      backgroundColor: C.accentFill,
      paddingHorizontal: 4,
      paddingVertical: 1,
    },
    ownerTagTxt: { color: C.onAccent, fontSize: 8, fontFamily: fonts.bold },
    kickBtn: {
      position: "absolute",
      top: 2,
      right: 2,
      backgroundColor: C.danger,
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: "center",
      justifyContent: "center",
    },

    footerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 6,
    },
    chatBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 38 },
    chatTxt: { color: C.accent, fontSize: 12, fontFamily: fonts.bold, letterSpacing: 0.5 },
    ghostBtn: {
      height: 38,
      justifyContent: "center",
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: C.border,
    },
    ghostTxt: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.5, color: C.text },
    joinBtn: {
      height: 38,
      justifyContent: "center",
      paddingHorizontal: 14,
      backgroundColor: C.accentFill,
      experimental_backgroundImage: C.primaryCss,
    },
    joinBtnOff: { backgroundColor: C.cardAlt, experimental_backgroundImage: undefined },
    joinTxt: { color: C.onAccent, fontSize: 12, fontFamily: fonts.bold, letterSpacing: 0.5 },
  });
