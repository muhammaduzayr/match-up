// app/profile-view/[uid].tsx
import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  Image,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ref, get } from "firebase/database";
import { rtdb } from "../../firebaseConfig";
import { findUserSquad, SquadRef } from "../../utils/squads";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text } from "../../components/ui/Text";
import { MlBadge } from "../../components/MlBadge";

const RANK_LOGOS: Record<string, any> = {
  Warrior: require("../../assets/images/warrior.png"),
  Elite: require("../../assets/images/elite.png"),
  Grandmaster: require("../../assets/images/grandmaster.png"),
  Epic: require("../../assets/images/epic.png"),
  Legend: require("../../assets/images/legend.png"),
  Mythic: require("../../assets/images/mythic.png"),
  "Mythical Honor": require("../../assets/images/mythical-honor.png"),
  "Mythical Glory": require("../../assets/images/mythical-glory.png"),
  "Mythical Immortal": require("../../assets/images/mythical-immortal.png"),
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

export default function ProfileViewScreen() {
  const C = useTheme();
  const s = useStyles(makeS);
  const { uid } = useLocalSearchParams<{ uid: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [theirSquad, setTheirSquad] = useState<SquadRef | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!uid) {
        setLoading(false);
        return;
      }
      try {
        const profileSnap = await get(ref(rtdb, `profiles/${uid}`));
        if (profileSnap.exists()) {
          setProfile(profileSnap.val() as ProfileData);
        } else {
          const snap = await get(ref(rtdb, `users/${uid}`));
          if (snap.exists()) {
            setProfile(snap.val() as ProfileData);
          } else {
            setProfile(null);
          }
        }
        try {
          setTheirSquad(await findUserSquad(uid));
        } catch (e) {
          console.log("profile view squad lookup error", e);
        }
      } catch (e) {
        console.log("profile view load error", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [uid]);

  if (loading) {
    return (
      <View style={[s.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={C.accent} />
        <Text style={{ marginTop: 8, color: C.dim }}>Loading profile…</Text>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={[s.container, { justifyContent: "center", padding: 24 }]}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtnTop}>
          <Ionicons name="chevron-back" size={22} color={C.accent} />
          <Text style={s.backTxt}>Back</Text>
        </TouchableOpacity>
        <Text style={{ marginTop: 16, color: C.text, fontSize: 16 }}>
          This player’s profile could not be found.
        </Text>
      </View>
    );
  }

  const displayName =
    profile.displayName && profile.displayName.trim().length > 0
      ? profile.displayName
      : "Player";

  const currentRank =
    profile.mlRank && profile.mlRank.trim() !== "" ? profile.mlRank : "—";

  const highestRank =
    profile.highestRank && profile.highestRank.trim() !== ""
      ? profile.highestRank
      : "—";

  const mlId =
    profile.mlId && profile.mlId.trim() !== "" ? profile.mlId : "—";

  const squad =
    (theirSquad
      ? theirSquad.name
      : profile.squad && profile.squad.trim() !== ""
      ? profile.squad
      : profile.location && profile.location.trim() !== ""
      ? profile.location
      : "") || "No squad set";

  const bio =
    profile.bio && profile.bio.trim() !== "" ? profile.bio : "No bio yet.";

  const currentLogo =
    profile.mlRank && RANK_LOGOS[profile.mlRank]
      ? RANK_LOGOS[profile.mlRank]
      : null;

  const highestLogo =
    profile.highestRank && RANK_LOGOS[profile.highestRank]
      ? RANK_LOGOS[profile.highestRank]
      : null;

  const role =
    profile.role && profile.role.trim() !== "" ? profile.role : "—";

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
      </View>

      {/* header */}
      <View style={s.headerCard}>
        <View style={s.avatarHolder}>
          <View style={s.avatarCircleBg} />
          {profile.avatarUrl ? (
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

        <Text style={s.infoLabel}>Squad</Text>
        <Text style={s.infoValue}>{squad}</Text>

        <View style={s.divider} />

        <Text style={s.infoLabel}>Role</Text>
        <Text style={s.infoValue}>{role}</Text>
      </View>

      {/* bio */}
      <View style={s.bioCard}>
        <Text style={s.bioTitle}>About / Bio</Text>
        <Text style={s.bioTxt}>{bio}</Text>
      </View>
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
  backBtnTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 3, color: C.accent, fontFamily: "Barlow_500Medium" },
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
});
