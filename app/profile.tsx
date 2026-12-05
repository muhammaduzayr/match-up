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
import { Theme, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { MlBadge } from "../components/MlBadge";
import { ThemeSwitch } from "../components/ui/ThemeSwitch";
import { FeedbackLink } from "../components/FeedbackLink";

const RANK_LOGOS: Record<string, any> = {
  Warrior: require("../assets/images/warrior.png"),
  Elite: require("../assets/images/elite.png"),
  Grandmaster: require("../assets/images/grandmaster.png"),
  Epic: require("../assets/images/epic.png"),
  Legend: require("../assets/images/legend.png"),
  Mythic: require("../assets/images/mythic.png"),
  "Mythical Honor": require("../assets/images/mythical-honor.png"),
  "Mythical Glory": require("../assets/images/mythical-glory.png"),
  "Mythical Immortal": require("../assets/images/mythical-immortal.png"),
};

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
  const { user, logout } = useAuth();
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

  const currentLogo =
    profile?.mlRank && RANK_LOGOS[profile.mlRank]
      ? RANK_LOGOS[profile.mlRank]
      : null;

  const highestLogo =
    profile?.highestRank && RANK_LOGOS[profile.highestRank]
      ? RANK_LOGOS[profile.highestRank]
      : null;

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
    <ScrollView
      style={s.container}
      contentContainerStyle={{ paddingBottom: 28 }}
    >
      {/* top bar */}
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.accent} />
          <Text style={s.backTxt}>Back</Text>
        </TouchableOpacity>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {adminRole && (
            <TouchableOpacity onPress={openAdmin} style={s.adminBtn}>
              <Ionicons name="settings-outline" size={16} color={C.onAccent} />
              <Text style={s.adminBtnTxt}>
                {adminRole === "creator" ? "Creator" : "MPL admin"}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => router.push("/profile-edit")}
            style={s.editBtn}
          >
            <Ionicons name="create-outline" size={18} color={C.onAccent} />
            <Text style={s.editTxt}>Edit</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* header */}
      <View style={s.headerCard}>
        <View style={s.avatarHolder}>
          <View style={s.avatarCircleBg} />
          {profile?.avatarUrl ? (
            <Image
              source={{ uri: profile.avatarUrl }}
              style={s.avatarImg}
              resizeMode="cover"
            />
          ) : (
            <View style={s.avatarPlaceholder}>
              <Ionicons name="person-outline" size={38} color={C.accent} />
            </View>
          )}
        </View>
        <Text style={s.name}>{displayName}</Text>

        {adminRole && (
          <View
            style={[
              s.adminChip,
              adminRole === "creator" ? s.creatorChip : s.mplChip,
            ]}
          >
            <Text style={s.adminChipText}>
              {adminRole === "creator" ? "Creator" : "MPL admin"}
            </Text>
          </View>
        )}

        <Text style={s.sub}>Mobile Legends player</Text>
        <MlBadge profile={profile} />

        <View style={s.rankInfoRow}>
          <View style={s.rankChip}>
            <Text style={s.rankChipLabel}>Current rank</Text>
            <View style={s.rankChipContent}>
              {currentLogo ? (
                <Image source={currentLogo} style={s.rankChipImg} />
              ) : null}
              <Text style={s.rankChipValue}>{currentRank}</Text>
            </View>
          </View>

          <View style={s.rankChip}>
            <Text style={s.rankChipLabel}>Highest rank</Text>
            <View style={s.rankChipContent}>
              {highestLogo ? (
                <Image source={highestLogo} style={s.rankChipImg} />
              ) : null}
              <Text style={s.rankChipValue}>{highestRank}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* info */}
      <View style={s.infoCard}>
        <Text style={s.infoLabel}>ML ID</Text>
        <Text style={s.infoValue}>{mlId}</Text>

        <View style={s.divider} />

        {/* Squad row is tappable */}
        <TouchableOpacity onPress={handleOpenSquad} activeOpacity={0.7}>
          <Text style={s.infoLabel}>Squad</Text>
          <Text
            style={[
              s.infoValue,
              !rawSquadName && { color: C.dim },
            ]}
          >
            {squad}
          </Text>
        </TouchableOpacity>

        <View style={s.divider} />

        <Text style={s.infoLabel}>Role</Text>
        <Text style={s.infoValue}>{role}</Text>
      </View>

      {/* statistics card (replacing favourite heroes) */}
      <TouchableOpacity
        style={s.bioCard}
        onPress={() => router.push("/statistics")}
      >
        <Text style={s.bioTitle}>Statistics</Text>
        <Text style={s.bioTxt}>
          View your current season / all seasons stats and top 3 heroes.
        </Text>
        <View
          style={{ flexDirection: "row", marginTop: 10, alignItems: "center" }}
        >
          <Text style={{ color: C.accent, fontFamily: "Barlow_500Medium" }}>
            Open statistics
          </Text>
          <Ionicons name="chevron-forward" size={16} color={C.accent} />
        </View>
      </TouchableOpacity>

      {/* bio */}
      <View style={s.bioCard}>
        <Text style={s.bioTitle}>About / Bio</Text>
        <Text style={s.bioTxt}>{bio}</Text>
      </View>

      <FeedbackLink from="profile" />
      <ThemeSwitch />

      {/* logout */}
      <TouchableOpacity style={s.logoutBtn} onPress={logout}>
        <Ionicons name="log-out-outline" size={18} color={C.onDanger} />
        <Text style={s.logoutTxt}>Log out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 18,
    marginBottom: 10,
    alignItems: "center",
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 3, color: C.accent, fontFamily: "Barlow_500Medium" },
  editBtn: {
    flexDirection: "row",
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 3,
    alignItems: "center",
    gap: 5,
  },
  editTxt: { color: C.onAccent, fontFamily: "Barlow_500Medium" },

  adminBtn: {
    flexDirection: "row",
    backgroundColor: C.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 3,
    alignItems: "center",
    gap: 4,
  },
  adminBtnTxt: {
    color: C.onAccent,
    fontSize: 12,
    fontFamily: "Barlow_600SemiBold",
  },

  headerCard: {
    backgroundColor: C.card,
    marginHorizontal: 18,
    borderRadius: 3,
    padding: 20,
    alignItems: "center",
  },
  avatarHolder: {
    width: 150,
    height: 150,
    marginBottom: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarCircleBg: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 999,
    backgroundColor: C.accentSoft,
  },
  avatarImg: { width: 125, height: 125, borderRadius: 999 },
  avatarPlaceholder: {
    width: 110,
    height: 110,
    borderRadius: 999,
    backgroundColor: C.card,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontSize: 22, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text },

  adminChip: {
    marginTop: 4,
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  creatorChip: { backgroundColor: C.dangerBg },
  mplChip: { backgroundColor: C.accentSoft },
  adminChipText: {
    fontSize: 11,
    fontFamily: "Barlow_700Bold",
    color: C.text,
  },

  sub: { color: C.dim, marginTop: 4 },
  rankInfoRow: { flexDirection: "row", gap: 10, marginTop: 16 },
  rankChip: {
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 145,
  },
  rankChipLabel: { fontSize: 12, color: C.dim, marginBottom: 4 },
  rankChipContent: { flexDirection: "row", alignItems: "center", gap: 6 },
  rankChipImg: { width: 26, height: 26 },
  rankChipValue: { fontSize: 14, fontFamily: "Barlow_600SemiBold", color: C.text },
  infoCard: {
    backgroundColor: C.card,
    marginHorizontal: 18,
    marginTop: 16,
    borderRadius: 3,
    padding: 16,
  },
  infoLabel: { color: C.dim, fontSize: 13 },
  infoValue: {
    color: C.text,
    fontSize: 15,
    fontFamily: "Barlow_500Medium",
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 10,
  },
  bioCard: {
    backgroundColor: C.card,
    marginHorizontal: 18,
    marginTop: 16,
    borderRadius: 3,
    padding: 16,
  },
  bioTitle: { fontFamily: "Barlow_600SemiBold", marginBottom: 6, color: C.text },
  bioTxt: { color: C.dim, lineHeight: 20 },
  logoutBtn: {
    backgroundColor: C.danger,
    marginHorizontal: 18,
    marginTop: 20,
    borderRadius: 3,
    paddingVertical: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginBottom: 30,
  },
  logoutTxt: { color: C.onDanger, fontFamily: "Barlow_600SemiBold" },
});
