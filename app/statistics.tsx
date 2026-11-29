// app/statistics.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref as dbRef, onValue } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { useAuth } from "../hooks/useAuth";
import { LOCAL_HERO_ICONS } from "../utils/heroIcons";
import { Theme, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";

// local hero icons

type MlStat = {
  matches?: number | string | null;
  winRate?: string | number | null;
  mvp?: number | string | null;
};

type FavHero = {
  name: string;
  matches: number | string | null;
  winRate: number | string | null;
  iconUrl?: string;
  complete?: boolean;
};

export default function StatisticsScreen() {
  const C = useTheme();
  const s = useStyles(makeS);
  const router = useRouter();
  const { user } = useAuth();

  const [current, setCurrent] = useState<MlStat>({});
  const [allSeason, setAllSeason] = useState<MlStat>({});
  const [heroes, setHeroes] = useState<FavHero[]>([]);

  useEffect(() => {
    if (!user) return;

    const profileRef = dbRef(rtdb, `profiles/${user.uid}`);
    const unsub = onValue(profileRef, (snap) => {
      if (!snap.exists()) return;
      const val = snap.val();

      if (val.mlStats?.current) setCurrent(val.mlStats.current);
      else setCurrent({});

      if (val.mlStats?.all) setAllSeason(val.mlStats.all);
      else setAllSeason({});

      if (Array.isArray(val.mlFavouriteHeroes)) {
        setHeroes(val.mlFavouriteHeroes);
      } else {
        setHeroes([]);
      }
    });

    return () => unsub();
  }, [user]);

  const formatNum = (v: any) => (v ? String(v) : "0");
  const formatWinRate = (v: any) => {
    if (!v) return "0%";
    const s = String(v);
    return s.endsWith("%") ? s : s + "%";
  };

  const visibleHeroes = heroes.filter((h) => {
    if (h.complete === false) return false;
    if (!h.matches || !h.winRate) return false;
    const m = Number(h.matches);
    return !isNaN(m) && m > 0 && h.winRate !== "0%" && h.winRate !== "0";
  });

  return (
    <ScrollView style={s.container} contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={s.header}>
        <Ionicons name="chevron-back" size={22} color={C.accent} onPress={() => router.back()} />
        <Text style={s.headerTitle}>Statistics</Text>
        <View style={{ width: 22 }} />
      </View>

      {/* current season */}
      <View style={s.card}>
        <Text style={s.sectionTitle}>Current season</Text>
        <View style={s.row}>
          <View style={[s.statBox, { backgroundColor: C.dangerBg }]}>
            <Text style={s.statLabel}>Matches</Text>
            <Text style={s.statValue}>{formatNum(current.matches)}</Text>
          </View>
          <View style={[s.statBox, { backgroundColor: C.successBg, experimental_backgroundImage: undefined }]}>
            <Text style={s.statLabel}>Win rate</Text>
            <Text style={s.statValue}>{formatWinRate(current.winRate)}</Text>
          </View>
          <View style={[s.statBox, { backgroundColor: C.accentSoft, experimental_backgroundImage: undefined }]}>
            <Text style={s.statLabel}>MVP</Text>
            <Text style={s.statValue}>{formatNum(current.mvp)}</Text>
          </View>
        </View>
      </View>

      {/* all seasons */}
      <View style={s.card}>
        <Text style={s.sectionTitle}>All seasons</Text>
        <View style={s.row}>
          <View style={[s.statBox, { backgroundColor: C.dangerBg }]}>
            <Text style={s.statLabel}>Matches</Text>
            <Text style={s.statValue}>{formatNum(allSeason.matches)}</Text>
          </View>
          <View style={[s.statBox, { backgroundColor: C.successBg, experimental_backgroundImage: undefined }]}>
            <Text style={s.statLabel}>Win rate</Text>
            <Text style={s.statValue}>{formatWinRate(allSeason.winRate)}</Text>
          </View>
          <View style={[s.statBox, { backgroundColor: C.accentSoft, experimental_backgroundImage: undefined }]}>
            <Text style={s.statLabel}>MVP</Text>
            <Text style={s.statValue}>{formatNum(allSeason.mvp)}</Text>
          </View>
        </View>
      </View>

      {/* favourite heroes */}
      <View style={s.card}>
        <Text style={s.sectionTitle}>Top 3 favourite heroes</Text>
        {visibleHeroes.length === 0 ? (
          <Text style={s.emptyText}>No hero with complete info found in screenshot.</Text>
        ) : (
          visibleHeroes.map((h, idx) => {
            const heroKey = h.name?.toLowerCase?.() ?? "";
            const localIcon = LOCAL_HERO_ICONS[heroKey];
            const src = localIcon ? localIcon : h.iconUrl ? { uri: h.iconUrl } : null;

            return (
              <View key={idx} style={s.heroRowCard}>
                {src ? (
                  <Image source={src} style={s.heroImg} />
                ) : (
                  <View style={s.heroFallback}>
                    <Text style={s.heroFallbackText}>
                      {h.name?.charAt(0)?.toUpperCase() || "?"}
                    </Text>
                  </View>
                )}
                <View style={s.heroTextContainer}>
                  <Text style={s.heroName}>{h.name}</Text>
                  <Text style={s.heroSub}>
                    Matches: {formatNum(h.matches)} | Win rate: {formatWinRate(h.winRate)}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 8,
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 20,
    fontFamily: "BarlowCondensed_700Bold",
    color: C.text,
  },
  card: {
    backgroundColor: C.card,
    marginHorizontal: 18,
    marginTop: 14,
    borderRadius: 3,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 17,
    fontFamily: "BarlowCondensed_700Bold",
    marginBottom: 12,
    color: C.text,
  },
  row: { flexDirection: "row", gap: 10 },
  statBox: {
    flex: 1,
    borderRadius: 3,
    paddingVertical: 16,
    paddingHorizontal: 10,
  },
  statLabel: { fontSize: 12, color: C.text },
  statValue: {
    fontSize: 22,
    fontFamily: "BarlowCondensed_800ExtraBold_Italic",
    marginTop: 6,
    color: C.text,
  },
  emptyText: { fontSize: 12, color: C.dim },

  /* hero section styling */
  heroRowCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.accentSoft,
    borderRadius: 3,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 10,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  heroImg: {
    width: 58,
    height: 58,
    borderRadius: 3,
    resizeMode: "contain",
    marginRight: 10,
  },
  heroFallback: {
    width: 58,
    height: 58,
    borderRadius: 3,
    backgroundColor: C.accentFill,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  heroFallbackText: { color: C.onAccent, fontFamily: "BarlowCondensed_700Bold", fontSize: 18 },
  heroTextContainer: { flex: 1 },
  heroName: { fontSize: 17, fontFamily: "BarlowCondensed_700Bold", textTransform: "capitalize" },
  heroSub: { fontSize: 12, color: C.dim, marginTop: 4 },
});
