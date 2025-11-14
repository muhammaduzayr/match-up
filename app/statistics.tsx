// app/statistics.tsx
import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref as dbRef, onValue } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { useAuth } from "../hooks/useAuth";

const C = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  text: "#1E1E1E",
  dim: "#6F7682",
  red: "#E9AFA9",
  green: "#CFE9CB",
  purple: "#CFCDF6",
};

// local hero icons
const LOCAL_HERO_ICONS: Record<string, any> = {
 chip: require("../assets/hero-icons/chip.png"),
  gloo: require("../assets/hero-icons/gloo.png"),
  alpha: require("../assets/hero-icons/alpha.png"),
  "lapu-lapu": require("../assets/hero-icons/lapu-lapu.png"),
  kaja: require("../assets/hero-icons/kaja.png"),
  masha: require("../assets/hero-icons/masha.png"),
  phoveus: require("../assets/hero-icons/phoveus.png"),
  aulus: require("../assets/hero-icons/aulus.png"),
  kalea: require("../assets/hero-icons/kalea.png"),
  lukas: require("../assets/hero-icons/lukas.png"),
  suyou: require("../assets/hero-icons/suyou.png"),
  lylia: require("../assets/hero-icons/lylia.png"),
  zhuxin: require("../assets/hero-icons/zhuxin.png"),
  zetian: require("../assets/hero-icons/zetian.png"),
  obsidia: require("../assets/hero-icons/obsidia.png"),
  fanny: require("../assets/hero-icons/fanny.png"),
  hayabusa: require("../assets/hero-icons/hayabusa.png"),
  gusion: require("../assets/hero-icons/gusion.png"),
  lancelot: require("../assets/hero-icons/lancelot.png"),
  selena: require("../assets/hero-icons/selena.png"),
  helcurt: require("../assets/hero-icons/helcurt.png"),
  karina: require("../assets/hero-icons/karina.png"),
  natalia: require("../assets/hero-icons/natalia.png"),
  saber: require("../assets/hero-icons/saber.png"),
  hanzo: require("../assets/hero-icons/hanzo.png"),
  ling: require("../assets/hero-icons/ling.png"),
  benedetta: require("../assets/hero-icons/benedetta.png"),
  aamon: require("../assets/hero-icons/aamon.png"),
  joy: require("../assets/hero-icons/joy.png"),
  nolan: require("../assets/hero-icons/nolan.png"),
  aldous: require("../assets/hero-icons/aldous.png"),
  alucard: require("../assets/hero-icons/alucard.png"),
  argus: require("../assets/hero-icons/argus.png"),
  badang: require("../assets/hero-icons/badang.png"),
  balmond: require("../assets/hero-icons/balmond.png"),
  bane: require("../assets/hero-icons/bane.png"),
  chou: require("../assets/hero-icons/chou.png"),
  dyrroth: require("../assets/hero-icons/dyrroth.png"),
  freya: require("../assets/hero-icons/freya.png"),
  guinevere: require("../assets/hero-icons/guinevere.png"),
  hilda: require("../assets/hero-icons/hilda.png"),
  jawhead: require("../assets/hero-icons/jawhead.png"),
  khaleed: require("../assets/hero-icons/khaleed.png"),
  leomord: require("../assets/hero-icons/leomord.png"),
  martis: require("../assets/hero-icons/martis.png"),
  minsitthar: require("../assets/hero-icons/minsitthar.png"),
  paquito: require("../assets/hero-icons/paquito.png"),
  ruby: require("../assets/hero-icons/ruby.png"),
  silvanna: require("../assets/hero-icons/silvanna.png"),
  sun: require("../assets/hero-icons/sun.png"),
  thamuz: require("../assets/hero-icons/thamuz.png"),
  terizla: require("../assets/hero-icons/terizla.png"),
  "x-borg": require("../assets/hero-icons/x-borg.png"),
  "yu-zhong": require("../assets/hero-icons/yu-zhong.png"),
  zilong: require("../assets/hero-icons/zilong.png"),
  julian: require("../assets/hero-icons/julian.png"),
  yin: require("../assets/hero-icons/yin.png"),
  arlott: require("../assets/hero-icons/arlott.png"),
  cici: require("../assets/hero-icons/cici.png"),
  akai: require("../assets/hero-icons/akai.png"),
  atlas: require("../assets/hero-icons/atlas.png"),
  barats: require("../assets/hero-icons/barats.png"),
  baxia: require("../assets/hero-icons/baxia.png"),
  edith: require("../assets/hero-icons/edith.png"),
  franco: require("../assets/hero-icons/franco.png"),
  gatotkaca: require("../assets/hero-icons/gatotkaca.png"),
  grock: require("../assets/hero-icons/grock.png"),
  hylos: require("../assets/hero-icons/hylos.png"),
  johnson: require("../assets/hero-icons/johnson.png"),
  khufra: require("../assets/hero-icons/khufra.png"),
  lolita: require("../assets/hero-icons/lolita.png"),
  minotaur: require("../assets/hero-icons/minotaur.png"),
  tigreal: require("../assets/hero-icons/tigreal.png"),
  uranus: require("../assets/hero-icons/uranus.png"),
  belerick: require("../assets/hero-icons/belerick.png"),
  fredrinn: require("../assets/hero-icons/fredrinn.png"),
  alice: require("../assets/hero-icons/alice.png"),
  aurora: require("../assets/hero-icons/aurora.png"),
  cecilion: require("../assets/hero-icons/cecilion.png"),
  "change": require("../assets/hero-icons/change.png"),
  cyclops: require("../assets/hero-icons/cyclops.png"),
  eudora: require("../assets/hero-icons/eudora.png"),
  esmeralda: require("../assets/hero-icons/esmeralda.png"),
  gord: require("../assets/hero-icons/gord.png"),
  harith: require("../assets/hero-icons/harith.png"),
  harley: require("../assets/hero-icons/harley.png"),
  kadita: require("../assets/hero-icons/kadita.png"),
  kagura: require("../assets/hero-icons/kagura.png"),
  lunox: require("../assets/hero-icons/lunox.png"),
  "luo-yi": require("../assets/hero-icons/luo-yi.png"),
  nana: require("../assets/hero-icons/nana.png"),
  odette: require("../assets/hero-icons/odette.png"),
  pharsa: require("../assets/hero-icons/pharsa.png"),
  valir: require("../assets/hero-icons/valir.png"),
  valentina: require("../assets/hero-icons/valentina.png"),
  vexana: require("../assets/hero-icons/vexana.png"),
  yve: require("../assets/hero-icons/yve.png"),
  zhask: require("../assets/hero-icons/zhask.png"),
  xavier: require("../assets/hero-icons/xavier.png"),
  novaria: require("../assets/hero-icons/novaria.png"),
  bruno: require("../assets/hero-icons/bruno.png"),
  brody: require("../assets/hero-icons/brody.png"),
  beatrix: require("../assets/hero-icons/beatrix.png"),
  claude: require("../assets/hero-icons/claude.png"),
  clint: require("../assets/hero-icons/clint.png"),
  granger: require("../assets/hero-icons/granger.png"),
  hanabi: require("../assets/hero-icons/hanabi.png"),
  irithel: require("../assets/hero-icons/irithel.png"),
  karrie: require("../assets/hero-icons/karrie.png"),
  kimmy: require("../assets/hero-icons/kimmy.png"),
  layla: require("../assets/hero-icons/layla.png"),
  lesley: require("../assets/hero-icons/lesley.png"),
  melissa: require("../assets/hero-icons/melissa.png"),
  miya: require("../assets/hero-icons/miya.png"),
  moskov: require("../assets/hero-icons/moskov.png"),
  natan: require("../assets/hero-icons/natan.png"),
  "popol-and-kupa": require("../assets/hero-icons/popol-and-kupa.png"),
  roger: require("../assets/hero-icons/roger.png"),
  wanwan: require("../assets/hero-icons/wanwan.png"),
  "yi-sun-shin": require("../assets/hero-icons/yi-sun-shin.png"),
  ixia: require("../assets/hero-icons/ixia.png"),
  angela: require("../assets/hero-icons/angela.png"),
  carmilla: require("../assets/hero-icons/carmilla.png"),
  diggie: require("../assets/hero-icons/diggie.png"),
  estes: require("../assets/hero-icons/estes.png"),
  faramis: require("../assets/hero-icons/faramis.png"),
  floryn: require("../assets/hero-icons/floryn.png"),
  rafaela: require("../assets/hero-icons/rafaela.png"),
  mathilda: require("../assets/hero-icons/mathilda.png"),
};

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
        <Ionicons name="chevron-back" size={22} color="#A35AC7" onPress={() => router.back()} />
        <Text style={s.headerTitle}>Statistics</Text>
        <View style={{ width: 22 }} />
      </View>

      {/* current season */}
      <View style={s.card}>
        <Text style={s.sectionTitle}>Current season</Text>
        <View style={s.row}>
          <View style={[s.statBox, { backgroundColor: C.red }]}>
            <Text style={s.statLabel}>Matches</Text>
            <Text style={s.statValue}>{formatNum(current.matches)}</Text>
          </View>
          <View style={[s.statBox, { backgroundColor: C.green }]}>
            <Text style={s.statLabel}>Win rate</Text>
            <Text style={s.statValue}>{formatWinRate(current.winRate)}</Text>
          </View>
          <View style={[s.statBox, { backgroundColor: C.purple }]}>
            <Text style={s.statLabel}>MVP</Text>
            <Text style={s.statValue}>{formatNum(current.mvp)}</Text>
          </View>
        </View>
      </View>

      {/* all seasons */}
      <View style={s.card}>
        <Text style={s.sectionTitle}>All seasons</Text>
        <View style={s.row}>
          <View style={[s.statBox, { backgroundColor: C.red }]}>
            <Text style={s.statLabel}>Matches</Text>
            <Text style={s.statValue}>{formatNum(allSeason.matches)}</Text>
          </View>
          <View style={[s.statBox, { backgroundColor: C.green }]}>
            <Text style={s.statLabel}>Win rate</Text>
            <Text style={s.statValue}>{formatWinRate(allSeason.winRate)}</Text>
          </View>
          <View style={[s.statBox, { backgroundColor: C.purple }]}>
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

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F6F7FB" },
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
    fontSize: 18,
    fontWeight: "600",
    color: "#1E1E1E",
  },
  card: {
    backgroundColor: "#fff",
    marginHorizontal: 18,
    marginTop: 14,
    borderRadius: 16,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 12,
    color: "#1E1E1E",
  },
  row: { flexDirection: "row", gap: 10 },
  statBox: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 10,
  },
  statLabel: { fontSize: 12, color: "#4A4A4A" },
  statValue: {
    fontSize: 20,
    fontWeight: "700",
    marginTop: 6,
    color: "#1E1E1E",
  },
  emptyText: { fontSize: 12, color: "#6F7682" },

  /* hero section styling */
  heroRowCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F2EAFF",
    borderRadius: 16,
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
    borderRadius: 10,
    resizeMode: "contain",
    marginRight: 10,
  },
  heroFallback: {
    width: 58,
    height: 58,
    borderRadius: 10,
    backgroundColor: "#A35AC7",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  heroFallbackText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  heroTextContainer: { flex: 1 },
  heroName: { fontSize: 15, fontWeight: "600", textTransform: "capitalize" },
  heroSub: { fontSize: 12, color: "#6F7682", marginTop: 4 },
});
