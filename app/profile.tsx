// app/profile.tsx
import React, { useCallback, useState } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
} from "react-native";
import { useAuth } from "../hooks/useAuth";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ref, get } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { findUserSquad, SquadRef } from "../utils/squads";
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { MlBadge } from "../components/MlBadge";
import { CutBox } from "../components/ui/CutBox";
import { RankLogo } from "../components/ui/RankLogo";
import { ScreenHeader, IconButton } from "../components/ui/ScreenHeader";
import { BottomNav } from "../components/ui/BottomNav";


type ProfileData = {
  displayName?: string;
  mlRank?: string;
  highestRank?: string;
  mlId?: string;
  squad?: string;
  bio?: string;
  location?: string;
  avatarUrl?: string;
  role?: string;
  mlVerified?: boolean;
  verifiedMlId?: string;
  verifiedServerId?: string;
  mlServerId?: string;
  ownerVerified?: string;
};

type AdminRole = "creator" | "mplAdmin" | null;

export default function ProfileScreen() {
  const C = useTheme();
  const s = useStyles(makeS);
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [mySquad, setMySquad] = useState<SquadRef | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRole>(null); // 👈 NEW

  // reload each time the screen comes back, e.g. after editing or verifying
  useFocusEffect(useCallback(() => {
    const load = async () => {
      if (!user) {
        setLoading(false);
        return;
      }
      try {
        // load profile (original logic)
        const profileSnap = await get(ref(rtdb, `profiles/${user.uid}`));
        if (profileSnap.exists()) {
          setProfile(profileSnap.val() as ProfileData);
        } else {
          const snap = await get(ref(rtdb, `users/${user.uid}`));
          if (snap.exists()) {
            setProfile(snap.val() as ProfileData);
          } else {
            setProfile(null);
          }
        }

        try {
          setMySquad(await findUserSquad(user.uid));
        } catch (e) {
          console.log("profile squad lookup error", e);
        }

        // load admin role (ADDITIVE)
        try {
          const roleSnap = await get(ref(rtdb, `adminRoles/${user.uid}`));
          if (roleSnap.exists()) {
            const val = roleSnap.val() as any;
            const role: AdminRole =
              typeof val === "string"
                ? (val as AdminRole)
                : (val?.role as AdminRole) ?? null;
            if (role === "creator" || role === "mplAdmin") {
              setAdminRole(role);
            } else {
              setAdminRole(null);
            }
          } else {
            setAdminRole(null);
          }
        } catch (e) {
          console.log("profile adminRoles read error", e);
          setAdminRole(null);
        }
      } catch (e) {
        console.log("profile load error", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user]));

  if (loading) {
    return (
      <View style={[s.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={C.accent} />
        <Text style={{ marginTop: 8, color: C.dim }}>Loading profile…</Text>
      </View>
    );
  }

  const displayName =
    profile?.displayName && profile.displayName.trim().length > 0
      ? profile.displayName
      : "Player";

  const currentRank =
    profile?.mlRank && profile.mlRank.trim() !== "" ? profile.mlRank : "—";

  const highestRank =
    profile?.highestRank && profile.highestRank.trim() !== ""
      ? profile.highestRank
      : "—";

  const mlId =
    profile?.mlId && profile.mlId.trim() !== "" ? profile.mlId : "—";

  // squad comes from real membership; profile.squad is only a fallback
  const rawSquadName = mySquad?.name || profile?.squad?.trim() || "";

  const squad =
    (rawSquadName ||
      (profile?.location && profile.location.trim() !== ""
        ? profile.location
        : "")) || "No squad set";

  const bio =
    profile?.bio && profile.bio.trim() !== "" ? profile.bio : "No bio yet.";

  const role =
    profile?.role && profile.role.trim() !== "" ? profile.role : "—";

  // 👉 When user taps the "Squad" row
  const handleOpenSquad = async () => {
    if (!rawSquadName) {
      // nothing to open
      return;
    }

    if (mySquad) {
      router.push({
        pathname: "/group/[squadId]",
        params: { squadId: mySquad.id },
      });
      return;
    }

    try {
      const snap = await get(ref(rtdb, "squads"));
      if (!snap.exists()) {
        Alert.alert("Not found", "This squad is not registered in the squads list yet.");
        return;
      }

      const all = snap.val() as Record<string, any>;
      const entry = Object.entries(all).find(([_, value]) => {
        const n = (value as any)?.name ?? "";
        return n.trim().toLowerCase() === rawSquadName.toLowerCase();
      });

      if (!entry) {
        Alert.alert(
          "Not found",
          "This squad name doesn’t match any registered squad. Ask your leader to create it in Groups."
        );
        return;
      }

      const [squadId] = entry;

      // IMPORTANT: folder is app/group/[squadId].tsx  (singular "group")
      router.push({
        pathname: "/group/[squadId]",
        params: { squadId },
      });
    } catch (e) {
      console.log("open squad error", e);
      Alert.alert("Error", "Could not open this squad right now.");
    }
  };

  const openAdmin = () => {
    if (adminRole) {
      router.push("/admin");
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={s.container} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title="PROFILE"
          right={
            <>
              {adminRole && (
                <TouchableOpacity onPress={openAdmin} style={s.adminBtn}>
                  <Ionicons name="shield-checkmark-outline" size={16} color={C.onAccent} />
                  <Text style={s.adminBtnTxt}>
                    {adminRole === "creator" ? "Creator" : "MPL admin"}
                  </Text>
                </TouchableOpacity>
              )}
              <IconButton icon="settings-outline" label="Settings" onPress={() => router.push("/settings")} />
            </>
          }
        />

        {/* who you are */}
        <CutBox style={s.headerCard} cut={18} corners={["tl", "br"]} fill={C.cardGradient} edge={C.edgeGradient}>
          {profile?.avatarUrl ? (
            <Image source={{ uri: profile.avatarUrl }} style={s.avatarImg} resizeMode="cover" />
          ) : (
            <View style={[s.avatarImg, s.avatarPlaceholder]}>
              <Ionicons name="person-outline" size={32} color={C.accent} />
            </View>
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.name} numberOfLines={1}>{displayName}</Text>
            {adminRole && (
              <View style={[s.adminChip, adminRole === "creator" ? s.creatorChip : s.mplChip]}>
                <Text style={s.adminChipText}>
                  {adminRole === "creator" ? "Creator" : "MPL admin"}
                </Text>
              </View>
            )}
            <Text style={s.sub}>ML ID {mlId}</Text>
            <MlBadge profile={profile} />
          </View>
        </CutBox>

        {/* rank, peak and role */}
        <View style={s.statRow}>
          <View style={s.stat}>
            <Text style={s.statLabel}>RANK</Text>
            <View style={s.statValueRow}>
              <RankLogo rank={profile?.mlRank} size={28} />
              <Text style={s.statValue} numberOfLines={2}>{currentRank}</Text>
            </View>
          </View>
          <View style={s.stat}>
            <Text style={s.statLabel}>PEAK</Text>
            <View style={s.statValueRow}>
              <RankLogo rank={profile?.highestRank} size={28} />
              <Text style={s.statValue} numberOfLines={2}>{highestRank}</Text>
            </View>
          </View>
          <View style={s.stat}>
            <Text style={s.statLabel}>ROLE</Text>
            <Text style={s.statValue} numberOfLines={2}>{role}</Text>
          </View>
        </View>

        {/* squad and statistics */}
        <View>
          <Text style={s.section}>MY ACTIVITY</Text>
          <TouchableOpacity onPress={handleOpenSquad} activeOpacity={0.7} style={s.row}>
            <Ionicons name="people-outline" size={20} color={C.accent} />
            <Text style={s.rowLabel}>Squad</Text>
            <Text style={[s.rowValue, !rawSquadName && { color: C.dim }]} numberOfLines={1}>
              {squad}
            </Text>
            {!!rawSquadName && <Ionicons name="chevron-forward" size={18} color={C.dim} />}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push("/statistics")} activeOpacity={0.7} style={s.row}>
            <Ionicons name="stats-chart-outline" size={20} color={C.accent} />
            <Text style={s.rowLabel}>Statistics</Text>
            <Text style={s.rowValue}>Season & top heroes</Text>
            <Ionicons name="chevron-forward" size={18} color={C.dim} />
          </TouchableOpacity>
        </View>

        {/* bio */}
        <View>
          <Text style={s.section}>ABOUT</Text>
          <View style={s.bioCard}>
            <Text style={s.bioTxt}>{bio}</Text>
          </View>
        </View>
      </ScrollView>
      <BottomNav active="profile" />
    </View>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: "transparent" },
    content: { padding: 18, paddingBottom: 32, gap: 16 },

    adminBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      height: 36,
      paddingHorizontal: 10,
      backgroundColor: C.accentFill,
    },
    adminBtnTxt: { color: C.onAccent, fontSize: 12, fontFamily: fonts.bold },

    headerCard: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
    avatarImg: { width: 72, height: 72, borderRadius: 8, backgroundColor: C.cardAlt },
    avatarPlaceholder: { alignItems: "center", justifyContent: "center" },
    name: { fontSize: 26, fontFamily: fonts.titleItalic, color: C.text },
    adminChip: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 2 },
    creatorChip: { backgroundColor: C.dangerBg },
    mplChip: { backgroundColor: C.accentSoft },
    adminChipText: { fontSize: 11, fontFamily: fonts.bold, color: C.text },
    sub: { color: C.dim, fontSize: 13 },

    statRow: { flexDirection: "row", gap: 8 },
    stat: {
      flex: 1,
      padding: 10,
      gap: 6,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    statLabel: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.5, color: C.dim },
    statValueRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    statValue: { flexShrink: 1, fontFamily: fonts.heading, fontSize: 16, color: C.text },

    section: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: C.dim, marginBottom: 6 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 50,
      paddingHorizontal: 14,
      backgroundColor: C.card,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
    },
    rowLabel: { fontFamily: fonts.medium, fontSize: 15, color: C.text },
    rowValue: { flex: 1, textAlign: "right", fontFamily: fonts.semibold, fontSize: 13, color: C.text },
    bioCard: { backgroundColor: C.card, padding: 14 },
    bioTxt: { color: C.dim, lineHeight: 20 },
  });
