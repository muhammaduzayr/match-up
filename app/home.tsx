// app/home.tsx
import React, { memo, useCallback, useEffect } from "react";
import { View, StyleSheet, Pressable, FlatList, Image } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import {
  ref,
  get,
  limitToLast,
  onValue,
  orderByKey,
  query,
  DataSnapshot,
} from "firebase/database";
import { rtdb, auth } from "../firebaseConfig";
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { CutBox } from "../components/ui/CutBox";
import { useCached } from "../utils/useCached";
import { LOCAL_HERO_ICONS } from "../utils/heroIcons";
import { RANK_LOGOS } from "../utils/ranks";
import { OrgSummary, findMyOrg, openMyProfile } from "../utils/myProfile";
import { BottomNav } from "../components/ui/BottomNav";
import { ScreenHeader } from "../components/ui/ScreenHeader";

// Each post can carry a whole image, so only fetch the newest ones
const FEED_LIMIT = 20;


type MetaHero = {
  name: string;
  role: string;
};

type PlayerSummary = {
  displayName: string;
  mlId: string;
  currentRank: string;
  highestRank: string;
  mainRole?: string;
  avatarUrl?: string;
};


type ActivityPost = {
  id: string;
  authorUid?: string;
  authorName?: string;
  authorType?: string;
  authorAvatarUrl?: string;
  text?: string;
  imageUrl?: string;
  createdAt?: number;
};

const DEFAULT_META: MetaHero[] = [
  { name: "Chou", role: "Roam" },
  { name: "Valentina", role: "Mid" },
  { name: "Fredrinn", role: "Jungle" },
];

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");


// helper to make role label nice
const prettyRoleName = (key: string) => {
  const k = key.toLowerCase();
  if (k === "jungler") return "Jungler";
  if (k === "roamer") return "Roamer";
  if (k === "midlaner") return "Midlaner";
  if (k === "explaner") return "Explaner";
  if (k === "goldlaner") return "Goldlaner";
  return key;
};

const heroIcon = (name: string) => {
  // file names: "Chang'e" -> change, "X.Borg" -> x-borg, "Yu Zhong" -> yu-zhong
  const key = name.toLowerCase().replace(/['’]/g, "").replace(/[.\s]+/g, "-");
  return LOCAL_HERO_ICONS[key];
};

const getAuthorTag = (post: ActivityPost) => {
  const t = (post.authorType || "").toLowerCase();
  if (t === "org") return "Organization";
  if (t === "mpladmin") return "MPL admin";
  if (t === "creator") return "Creator";
  return "Player";
};

// Memoised so scrolling doesn't redraw posts that haven't changed
const PostCard = memo(function PostCard({
  post,
  onOpen,
}: {
  post: ActivityPost;
  onOpen: (id: string) => void;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.post}>
      <View style={styles.postHeader}>
        {post.authorAvatarUrl ? (
          <Image source={{ uri: post.authorAvatarUrl }} style={styles.postAvatar} />
        ) : (
          <View style={styles.postAvatar}>
            <Text style={styles.postInitial}>
              {(post.authorName || "?").charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.postAuthor}>{post.authorName || "Unknown player"}</Text>
          <Text style={styles.postTag}>{getAuthorTag(post)}</Text>
        </View>
      </View>

      {!!post.text && <Text style={styles.postText}>{post.text}</Text>}
      {!!post.imageUrl && (
        <Image source={{ uri: post.imageUrl }} style={styles.postImage} resizeMode="cover" />
      )}

      <Pressable style={styles.postFooter} onPress={() => onOpen(post.id)}>
        <Text style={styles.postFooterText}>View comments</Text>
      </Pressable>
    </View>
  );
});

function SectionTitle({ title, right }: { title: string; right?: string }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionLine} />
      {!!right && <Text style={styles.sectionRight}>{right}</Text>}
    </View>
  );
}

export default function Home() {
  const router = useRouter();
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const uid = auth.currentUser?.uid ?? "guest";

  // saved values show immediately, then get replaced by fresh ones
  const [org, setOrg] = useCached<OrgSummary | null>(`org.${uid}`, null);
  const [player, setPlayer] = useCached<PlayerSummary | null>(`player.${uid}`, null);
  const [metaHeroes, setMetaHeroes] = useCached<MetaHero[]>("meta", []);
  const [posts, setPosts] = useCached<ActivityPost[] | null>(`feed.${uid}`, null);

  useEffect(() => {
    if (!auth.currentUser) return;
    findMyOrg(auth.currentUser.uid)
      .then(setOrg)
      .catch((e) => console.log("home: orgDirectory read error", e));
  }, [setOrg]);

  // load player profile summary for top card
  useEffect(() => {
    const me = auth.currentUser?.uid;
    if (!me) return;

    const applyProfile = async (profileSnap: DataSnapshot) => {
      try {
        let data: any | null = null;

        if (profileSnap.exists()) {
          data = profileSnap.val();
        } else {
          const userSnap = await get(ref(rtdb, `users/${me}`));
          if (userSnap.exists()) data = userSnap.val();
        }

        if (!data) {
          setPlayer(null);
          return;
        }

        setPlayer({
          displayName: str(data.displayName) || "Player",
          mlId: str(data.mlId) || "—",
          currentRank: str(data.mlRank) || "—",
          highestRank: str(data.highestRank) || "—",
          mainRole: str(data.role) || undefined,
          avatarUrl: str(data.avatarUrl) || undefined,
        });
      } catch (e) {
        console.log("home: load profile summary error", e);
      }
    };

    // Live, so signup and profile edits show without reopening the app
    return onValue(ref(rtdb, `profiles/${me}`), applyProfile, (e) =>
      console.log("home: profile listen error", e)
    );
  }, [setPlayer]);

  // load meta heroes from RTDB (metaHeroes/current)
  useEffect(() => {
    const loadMetaHeroes = async () => {
      try {
        const snap = await get(ref(rtdb, "metaHeroes/current"));
        if (!snap.exists()) {
          setMetaHeroes(DEFAULT_META);
          return;
        }

        const data = snap.val() as {
          roles?: Record<string, string[]>;
          heroes?: string[];
        };

        const collected: MetaHero[] = [];

        // new format: roles: { jungler: [...], roamer: [...], ... }
        if (data.roles && typeof data.roles === "object") {
          Object.entries(data.roles).forEach(([roleKey, heroList]) => {
            if (Array.isArray(heroList)) {
              heroList.forEach((hero) => {
                if (str(hero)) {
                  collected.push({ name: str(hero), role: prettyRoleName(roleKey) });
                }
              });
            }
          });
        }

        // old fallback format: heroes: [...]
        if (collected.length === 0 && Array.isArray(data.heroes)) {
          const defaultRoles = ["Roam", "Mid", "Jungle", "Exp", "Gold"];
          data.heroes.forEach((hero, idx) => {
            if (str(hero)) {
              collected.push({ name: str(hero), role: defaultRoles[idx] || "Meta" });
            }
          });
        }

        setMetaHeroes(collected.length ? collected : DEFAULT_META);
      } catch (e) {
        console.log("home: metaHeroes load error", e);
      }
    };

    loadMetaHeroes();
  }, [setMetaHeroes]);

  // load activity posts each time Home comes back into view
  useFocusEffect(
    useCallback(() => {
      const loadActivity = async () => {
        try {
          const snap = await get(
            query(ref(rtdb, "activityPosts"), orderByKey(), limitToLast(FEED_LIMIT))
          );
          const all = (snap.val() || {}) as Record<string, any>;
          const list: ActivityPost[] = Object.entries(all).map(([id, v]) => ({
            id,
            authorUid: typeof v.authorUid === "string" ? v.authorUid : undefined,
            authorName: typeof v.authorName === "string" ? v.authorName : "Unknown player",
            authorType: typeof v.authorType === "string" ? v.authorType : undefined,
            authorAvatarUrl: str(v.authorAvatarUrl) || undefined,
            text: typeof v.text === "string" ? v.text : undefined,
            imageUrl: str(v.imageUrl) || undefined,
            createdAt: typeof v.createdAt === "number" ? v.createdAt : 0,
          }));

          list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          setPosts(list);
        } catch (e) {
          console.log("home: load activity error", e);
        }
      };

      loadActivity();
    }, [setPosts])
  );

  const openPost = useCallback(
    (postId: string) => router.push({ pathname: "/post-detail", params: { postId } }),
    [router]
  );

  const routeToProfile = () => openMyProfile(router, undefined, org);


  // ----- top card values (organization or player) -----
  const name = org ? org.name || "Organization" : player?.displayName || "Player";
  const rank = player?.currentRank && player.currentRank !== "—" ? player.currentRank : "";
  const peak = player?.highestRank && player.highestRank !== "—" ? player.highestRank : "";
  const picture = org ? org.logoUrl : player?.avatarUrl;
  const rankLogo = !org && rank ? RANK_LOGOS[rank] : undefined;
  const subLine = org
    ? "Manage roster, scrims and stats"
    : player?.mlId && player.mlId !== "—"
    ? `ML ID ${player.mlId}${peak ? ` · Peak: ${peak}` : ""}`
    : "Tap to update your profile";
  const mainTag = org
    ? org.approved
      ? org.tag || "ORGANIZATION"
      : "PENDING APPROVAL"
    : rank || "UNRANKED";
  const secondTag = org ? org.tier : player?.mainRole;

  const header = (
    <View style={styles.header}>
      <ScreenHeader title="MATCH" suffix="UP" />

      <Pressable onPress={routeToProfile}>
        <CutBox
          style={styles.playerCard}
          cut={20}
          corners={["tl", "br"]}
          fill={C.cardGradient}
          edge={C.edgeGradient}
        >
          {picture ? (
            <View>
              <Image source={{ uri: picture }} style={styles.picture} />
              {!!rankLogo && <Image source={rankLogo} style={styles.rankCorner} />}
            </View>
          ) : rankLogo ? (
            <Image source={rankLogo} style={styles.rankBig} resizeMode="contain" />
          ) : (
            <View style={[styles.picture, styles.center]}>
              <Ionicons name={org ? "business" : "person"} size={32} color={C.accent} />
            </View>
          )}
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={styles.playerName} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.playerSub}>{subLine}</Text>
            <View style={styles.tagRow}>
              <Text style={styles.tagSolid}>{mainTag.toUpperCase()}</Text>
              {!!secondTag && <Text style={styles.tagLine}>{secondTag.toUpperCase()}</Text>}
            </View>
          </View>
        </CutBox>
      </Pressable>

      <Pressable
        onPress={() => router.push("/matchmaking")}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <CutBox style={styles.cta} cut={20} fill={C.primaryGradient}>
          <View>
            <Text style={styles.ctaTitle}>FIND RANKED SQUAD</Text>
            <Text style={styles.ctaSub}>5v5 · full comms</Text>
          </View>
          <MaterialCommunityIcons name="chevron-double-right" size={34} color={C.onAccent} />
        </CutBox>
      </Pressable>

      <SectionTitle title="META HEROES" right="TODAY" />
      <FlatList
        horizontal
        data={metaHeroes}
        keyExtractor={(h, i) => `${h.name}-${i}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
        renderItem={({ item }) => {
          const icon = heroIcon(item.name);
          return (
            <View style={styles.hero}>
              {icon ? (
                <Image source={icon} style={styles.heroImage} />
              ) : (
                <View style={[styles.heroImage, styles.center]}>
                  <Ionicons name="person" size={28} color={C.dim} />
                </View>
              )}
              <View style={styles.heroText}>
                <Text style={styles.heroName} numberOfLines={1}>
                  {item.name.toUpperCase()}
                </Text>
                <Text style={styles.heroRole}>{item.role}</Text>
              </View>
            </View>
          );
        }}
      />

      <SectionTitle title="ACTIVITY" />
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={posts ?? []}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <PostCard post={item} onOpen={openPost} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {posts === null
              ? "Loading posts…"
              : "No activity yet. Share your first post with the + button."}
          </Text>
        }
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        initialNumToRender={4}
        windowSize={7}
      />

      {/* New post */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New post"
        onPress={() => router.push("/create-post")}
        style={({ pressed }) => [styles.fabWrap, pressed && styles.pressed]}
      >
        <CutBox style={styles.fab} cut={14} corners={["tl", "br"]} fill={C.primaryGradient}>
          <Ionicons name="add" size={32} color={C.onAccent} />
        </CutBox>
      </Pressable>

      <BottomNav active="home" />
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
    content: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 96, gap: 10 },
    header: { gap: 14, marginBottom: 4 },
    center: { alignItems: "center", justifyContent: "center" },
    pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },


    playerCard: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
    picture: { width: 76, height: 76, borderRadius: 8, backgroundColor: C.cardAlt },
    rankCorner: { position: "absolute", width: 34, height: 34, right: -8, bottom: -8 },
    rankBig: { width: 84, height: 84 },
    playerName: { fontFamily: fonts.titleItalic, fontSize: 26 },
    playerSub: { fontSize: 12, color: C.dim },
    tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    tagSolid: {
      fontFamily: fonts.title,
      fontSize: 14,
      paddingHorizontal: 10,
      paddingVertical: 1,
      backgroundColor: C.mode === "dark" ? C.accentFill : C.text,
      color: C.mode === "dark" ? C.onAccent : "#C6FF3D",
    },
    tagLine: {
      fontFamily: fonts.heading,
      fontSize: 14,
      paddingHorizontal: 10,
      borderWidth: 1,
      borderColor: C.border,
    },

    cta: {
      minHeight: 74,
      paddingHorizontal: 20,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    ctaTitle: { fontFamily: fonts.titleItalic, fontSize: 27, color: C.onAccent },
    ctaSub: { fontFamily: fonts.semibold, fontSize: 12, color: C.onAccent },


    sectionRow: { flexDirection: "row", alignItems: "center", gap: 10 },
    sectionTitle: { fontFamily: fonts.titleItalic, fontSize: 18 },
    sectionLine: { flex: 1, height: 1, backgroundColor: C.border },
    sectionRight: { fontFamily: fonts.semibold, fontSize: 12, color: C.accent },

    hero: {
      width: 84,
      backgroundColor: C.card,
      borderBottomWidth: 3,
      borderBottomColor: C.accent,
    },
    heroImage: { width: 84, height: 84, backgroundColor: C.cardAlt },
    heroText: { paddingHorizontal: 6, paddingVertical: 4 },
    heroName: { fontFamily: fonts.heading, fontSize: 14 },
    heroRole: { fontSize: 11, color: C.dim },

    empty: { color: C.dim, fontSize: 13 },
    post: { backgroundColor: C.card, padding: 14, gap: 10 },
    postHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
    postAvatar: {
      width: 38,
      height: 38,
      backgroundColor: C.accentSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    postInitial: { fontFamily: fonts.title, fontSize: 18, color: C.accent },
    postAuthor: { fontFamily: fonts.semibold, fontSize: 14 },
    postTag: { fontSize: 11, color: C.dim },
    postText: { fontSize: 14, lineHeight: 20 },
    postImage: { width: "100%", height: 190, backgroundColor: C.cardAlt },
    postFooter: { paddingVertical: 4 },
    postFooterText: { fontFamily: fonts.semibold, fontSize: 13, color: C.accent },

    fabWrap: { position: "absolute", right: 18, bottom: 68 + 14 },
    fab: { width: 58, height: 58, alignItems: "center", justifyContent: "center" },
  });
