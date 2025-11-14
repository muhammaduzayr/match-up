// app/profile.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
} from "react-native";
import { useAuth } from "../hooks/useAuth";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ref, get } from "firebase/database";
import { rtdb } from "../firebaseConfig";

const C = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  text: "#1E1E1E",
  textDim: "#6F7682",
  purple: "rgba(172,101,173,1)",
};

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
};

type AdminRole = "creator" | "mplAdmin" | null;

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRole>(null); // 👈 NEW

  useEffect(() => {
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
  }, [user]);

  if (loading) {
    return (
      <View style={[s.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={C.purple} />
        <Text style={{ marginTop: 8, color: C.textDim }}>Loading profile…</Text>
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

  // raw squad name from profile (used for lookup)
  const rawSquadName = profile?.squad?.trim() || "";

  const squad =
    (profile?.squad && profile.squad.trim() !== ""
      ? profile.squad
      : profile?.location && profile.location.trim() !== ""
      ? profile.location
      : "") || "No squad set";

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
          <Ionicons name="chevron-back" size={22} color={C.purple} />
          <Text style={s.backTxt}>Back</Text>
        </TouchableOpacity>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {adminRole && (
            <TouchableOpacity onPress={openAdmin} style={s.adminBtn}>
              <Ionicons name="settings-outline" size={16} color="#fff" />
              <Text style={s.adminBtnTxt}>
                {adminRole === "creator" ? "Creator" : "MPL admin"}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => router.push("/profile-edit")}
            style={s.editBtn}
          >
            <Ionicons name="create-outline" size={18} color="#fff" />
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
              <Ionicons name="person-outline" size={38} color={C.purple} />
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
        {profile?.mlVerified ? (
          <Text style={{ color: "#22c55e", marginTop: 4, fontSize: 12 }}>
            ML profile verified
          </Text>
        ) : (
          <Text style={{ color: "#f97316", marginTop: 4, fontSize: 12 }}>
            Not verified
          </Text>
        )}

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
              !rawSquadName && { color: C.textDim },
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
          <Text style={{ color: C.purple, fontWeight: "500" }}>
            Open statistics
          </Text>
          <Ionicons name="chevron-forward" size={16} color={C.purple} />
        </View>
      </TouchableOpacity>

      {/* bio */}
      <View style={s.bioCard}>
        <Text style={s.bioTitle}>About / Bio</Text>
        <Text style={s.bioTxt}>{bio}</Text>
      </View>

      {/* logout */}
      <TouchableOpacity style={s.logoutBtn} onPress={logout}>
        <Ionicons name="log-out-outline" size={18} color="#fff" />
        <Text style={s.logoutTxt}>Log out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 18,
    marginBottom: 10,
    alignItems: "center",
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 3, color: C.purple, fontWeight: "500" },
  editBtn: {
    flexDirection: "row",
    backgroundColor: C.purple,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: "center",
    gap: 5,
  },
  editTxt: { color: "#fff", fontWeight: "500" },

  adminBtn: {
    flexDirection: "row",
    backgroundColor: "#4B5563",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: "center",
    gap: 4,
  },
  adminBtnTxt: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },

  headerCard: {
    backgroundColor: C.card,
    marginHorizontal: 18,
    borderRadius: 16,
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
    backgroundColor: "rgba(172,101,173,0.12)",
  },
  avatarImg: { width: 125, height: 125, borderRadius: 999 },
  avatarPlaceholder: {
    width: 110,
    height: 110,
    borderRadius: 999,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontSize: 20, fontWeight: "700", color: C.text },

  adminChip: {
    marginTop: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  creatorChip: { backgroundColor: "#FEE2E2" },
  mplChip: { backgroundColor: "#E0E7FF" },
  adminChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: C.text,
  },

  sub: { color: C.textDim, marginTop: 4 },
  rankInfoRow: { flexDirection: "row", gap: 10, marginTop: 16 },
  rankChip: {
    backgroundColor: "#F1EDFF",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 145,
  },
  rankChipLabel: { fontSize: 12, color: C.textDim, marginBottom: 4 },
  rankChipContent: { flexDirection: "row", alignItems: "center", gap: 6 },
  rankChipImg: { width: 26, height: 26 },
  rankChipValue: { fontSize: 14, fontWeight: "600", color: C.text },
  infoCard: {
    backgroundColor: C.card,
    marginHorizontal: 18,
    marginTop: 16,
    borderRadius: 16,
    padding: 16,
  },
  infoLabel: { color: C.textDim, fontSize: 13 },
  infoValue: {
    color: C.text,
    fontSize: 15,
    fontWeight: "500",
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: "rgba(0,0,0,0.05)",
    marginVertical: 10,
  },
  bioCard: {
    backgroundColor: C.card,
    marginHorizontal: 18,
    marginTop: 16,
    borderRadius: 16,
    padding: 16,
  },
  bioTitle: { fontWeight: "600", marginBottom: 6, color: C.text },
  bioTxt: { color: C.textDim, lineHeight: 20 },
  logoutBtn: {
    backgroundColor: "#E37B6A",
    marginHorizontal: 18,
    marginTop: 20,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginBottom: 30,
  },
  logoutTxt: { color: "#fff", fontWeight: "600" },
});
