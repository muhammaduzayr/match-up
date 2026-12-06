// app/org-profile.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ref, get, update } from "firebase/database";
import { rtdb, auth } from "../firebaseConfig";
import { signOut } from "firebase/auth";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";
import { ThemeSwitch } from "../components/ui/ThemeSwitch";
import { FeedbackLink } from "../components/FeedbackLink";

type PlayerStats = {
  kills?: number;
  deaths?: number;
  assists?: number;
  matches?: number;
  savage?: number;
  maniac?: number;
};

type RosterEntry = {
  ign?: string;
  role?: string;
  // filled in for teams imported from the MPL MY site
  playStyle?: string;
  secondRole?: string;
  previousTeam?: string;
  seasonStats?: PlayerStats;
};

type Match = {
  stage: string;
  date: string;
  time?: string | null;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  result: "win" | "loss";
};

type SeasonSummary = {
  regularSeason?: { wins: number; losses: number };
  playoffs?: { wins: number; losses: number } | null;
  placement?: string;
  matches?: Match[];
};

type Org = {
  name?: string;
  tag?: string;
  tier?: string;
  shortName?: string;
  logoUrl?: string;
  logoBase64?: string;
  slogan?: string;
  description?: string;
  socials?: Record<string, string>;
  staff?: Record<string, { name?: string; role?: string }>;
  achievements?: Record<string, string>;
  seasons?: Record<string, SeasonSummary>;
  importedFrom?: string;
  roster?: Record<string, RosterEntry>;
  approved?: boolean;
  ownerUid?: string;
  stats?: {
    mplWins?: number;
    mscWins?: number;
    mSeriesWins?: number;
    otherWins?: number;
  };
};

// `extra` keeps the imported details (play style, stats...) through a roster save
type RosterItem = { key: string; ign: string; role: string; extra?: RosterEntry };

export default function OrgProfile() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { orgKey } = useLocalSearchParams();
  const key = typeof orgKey === "string" ? orgKey : "";

  const [loading, setLoading] = useState(true);
  const [org, setOrg] = useState<Org | null>(null);

  // Roster edit state
  const [editRoster, setEditRoster] = useState(false);
  const [rosterDraft, setRosterDraft] = useState<RosterItem[]>([]);

  // Stats edit state
  const [editingStats, setEditingStats] = useState(false);
  const [statsDraft, setStatsDraft] = useState({
    mplWins: 0,
    mscWins: 0,
    mSeriesWins: 0,
    otherWins: 0,
  });

  useEffect(() => {
    const load = async () => {
      try {
        if (!key) {
          setLoading(false);
          return;
        }
        const snap = await get(ref(rtdb, `orgDirectory/${key}`));
        if (!snap.exists()) {
          setOrg(null);
          return;
        }
        const data = snap.val() as Org;
        setOrg(data);

        setRosterDraft(toRosterList(data));

        // prime stats draft
        const st = data.stats || {};
        setStatsDraft({
          mplWins: toNum(st.mplWins),
          mscWins: toNum(st.mscWins),
          mSeriesWins: toNum(st.mSeriesWins),
          otherWins: toNum(st.otherWins),
        });
      } catch (e) {
        console.log("org profile load error:", e);
        setOrg(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [key]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      router.replace("/loginpage");
    } catch (e: any) {
      Alert.alert("Error", e?.message || "Failed to log out");
    }
  };

  const logoUri = useMemo(() => {
    if (!org) return "";
    if (org.logoUrl) return org.logoUrl;
    if (org.logoBase64) return `data:image/jpeg;base64,${org.logoBase64}`;
    return "";
  }, [org]);

  // ------- ROSTER actions -------
  const addPlayer = () => {
    setRosterDraft((prev) => {
      // pick the first playerN key not already used, so no row is overwritten
      const used = new Set(prev.map((p) => p.key));
      let n = prev.length + 1;
      while (used.has(`player${n}`)) n++;
      return [...prev, { key: `player${n}`, ign: "", role: "" }];
    });
  };

  const removePlayer = (idx: number) => {
    setRosterDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  const updatePlayer = (idx: number, field: "ign" | "role", val: string) => {
    setRosterDraft((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: val };
      return copy;
    });
  };

  const saveRoster = async () => {
    try {
      const obj: Record<string, RosterEntry> = {};
      rosterDraft.forEach((p, i) => {
        if (!p.ign.trim() && !p.role.trim()) return; // skip blank rows
        let k = p.key || `player${i + 1}`;
        while (obj[k]) k = `${k}_`; // never let two rows share a key
        obj[k] = { ...p.extra, ign: p.ign.trim(), role: p.role.trim() };
      });

      await update(ref(rtdb, `orgDirectory/${key}`), {
        roster: obj,
        updatedAt: Date.now(),
      });

      setOrg((prev) => (prev ? { ...prev, roster: obj } : prev));
      setEditRoster(false);
      Alert.alert("Saved", "Roster updated.");
    } catch (e: any) {
      console.log("save roster error", e);
      Alert.alert("Error", e?.message || "Failed to save roster.");
    }
  };

  // ------- STATS actions -------
  const saveStats = async () => {
    try {
      if (!key) return;
      const safe = {
        mplWins: toNum(statsDraft.mplWins),
        mscWins: toNum(statsDraft.mscWins),
        mSeriesWins: toNum(statsDraft.mSeriesWins),
        otherWins: toNum(statsDraft.otherWins),
      };
      await update(ref(rtdb, `orgDirectory/${key}`), {
        stats: safe,
        updatedAt: Date.now(),
      });
      setOrg((p) => (p ? { ...p, stats: safe } : p));
      setEditingStats(false);
      Alert.alert("Saved", "Statistics updated.");
    } catch (e: any) {
      console.log("save stats error:", e);
      Alert.alert("Error", e?.message || "Failed to save statistics.");
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={C.accent} />
      </View>
    );
  }

  if (!org) {
    return (
      <View style={[styles.container, { padding: 16 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backRow}>
          <Ionicons name="chevron-back" size={22} color={C.accent} />
          <Text style={styles.backTxt}>Back</Text>
        </TouchableOpacity>
        <Text style={[styles.title, { marginTop: 16 }]}>Organization</Text>
        <Text style={{ marginTop: 10, color: C.dim }}>
          Organization not found. Open this screen via org login/register so it
          receives <Text style={{ fontFamily: "Barlow_700Bold" }}>orgKey</Text>.
        </Text>
      </View>
    );
  }

  const st = org.stats || {};
  const mplWins = toNum(st.mplWins);
  const mscWins = toNum(st.mscWins);
  const mSeriesWins = toNum(st.mSeriesWins);
  const otherWins = toNum(st.otherWins);
  const hasStats = mplWins + mscWins + mSeriesWins + otherWins > 0;

  // Anyone can open a team from the Squads page; only its owner gets the
  // edit buttons, theme switch and logout
  const isOwner = !!auth.currentUser && auth.currentUser.uid === org.ownerUid;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {/* header */}
        <View style={styles.headerTop}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backRow}>
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>

          {isOwner && (
            <TouchableOpacity
              onPress={() =>
                router.push({ pathname: "/org-profile-edit", params: { orgKey: key } })
              }
              style={styles.editBtn}
            >
              <Ionicons name="create-outline" size={18} color={C.onAccent} />
              <Text style={styles.editTxt}>Edit</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* main org info */}
        <View style={styles.topCard}>
          <View style={styles.avatarWrap}>
            {logoUri ? (
              <Image source={{ uri: logoUri }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Ionicons name="business-outline" size={34} color={C.accent} />
              </View>
            )}
          </View>

          <Text style={styles.orgName}>{org.name || "Organization"}</Text>
          <Text style={styles.subtitle}>
            {org.tag ? `${org.tag} Team` : "MLBB organization"}
            {org.shortName ? `  ·  ${org.shortName}` : ""}
          </Text>
          {org.approved !== true && (
            <Text style={{ color: C.warn, fontSize: 12, marginTop: 2 }}>Pending approval</Text>
          )}

          <View style={styles.verifyPill}>
            <Text style={styles.verifyTxt}>
              {org.tier ? org.tier.toUpperCase() : "ORG"}
            </Text>
          </View>

          <View style={styles.topRow}>
            <View style={styles.smallCard}>
              <Text style={styles.smallLabel}>Tag</Text>
              <Text style={styles.smallValue}>{org.tag || "-"}</Text>
            </View>
            <View style={styles.smallCard}>
              <Text style={styles.smallLabel}>Tier</Text>
              <Text style={styles.smallValue}>{org.tier || "-"}</Text>
            </View>
          </View>
        </View>

        {/* ABOUT (imported teams have a slogan, description and socials) */}
        {(org.slogan || org.description || org.socials) && (
          <View style={styles.sectionCard}>
            <Text style={[styles.sectionTitle, { marginBottom: 8 }]}>About</Text>
            {!!org.slogan && <Text style={styles.slogan}>“{org.slogan}”</Text>}
            {!!org.description && <Text style={styles.bodyTxt}>{org.description}</Text>}
            {org.socials && (
              <View style={styles.socialRow}>
                {Object.entries(org.socials).map(([site, url]) => (
                  <TouchableOpacity
                    key={site}
                    style={styles.socialBtn}
                    onPress={() => openLink(url)}
                    accessibilityLabel={`Open ${site}`}
                  >
                    <Ionicons name={socialIcon(site)} size={18} color={C.accent} />
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!!org.importedFrom && (
              <TouchableOpacity onPress={() => openLink(org.importedFrom!)}>
                <Text style={styles.sourceTxt}>
                  Info from the official MPL MY website. Tap to view the source.
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* ACHIEVEMENTS */}
        {org.achievements && Object.keys(org.achievements).length > 0 && (
          <View style={styles.sectionCard}>
            <Text style={[styles.sectionTitle, { marginBottom: 8 }]}>Achievements</Text>
            {Object.entries(org.achievements).map(([k, text]) => (
              <View key={k} style={styles.listRow}>
                <Ionicons name="trophy" size={16} color={C.accent} />
                <Text style={styles.listTxt}>{text}</Text>
              </View>
            ))}
          </View>
        )}

        {/* ROSTER */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Roster</Text>

            {editRoster ? (
              <View style={{ flexDirection: "row" }}>
                <TouchableOpacity
                  style={styles.btnGhost}
                  onPress={() => {
                    // reset from DB snapshot and exit edit
                    setRosterDraft(toRosterList(org));
                    setEditRoster(false);
                  }}
                >
                  <Ionicons name="close-outline" size={18} color={C.accent} />
                  <Text style={styles.btnGhostTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnPrimary} onPress={saveRoster}>
                  <Ionicons name="save-outline" size={18} color={C.onAccent} />
                  <Text style={styles.btnPrimaryTxt}>Save</Text>
                </TouchableOpacity>
              </View>
            ) : isOwner ? (
              <TouchableOpacity style={styles.btnPrimary} onPress={() => setEditRoster(true)}>
                <Ionicons name="create-outline" size={18} color={C.onAccent} />
                <Text style={styles.btnPrimaryTxt}>Edit roster</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {/* two-column grid */}
          <View style={styles.grid2}>
            {(editRoster ? rosterDraft : toRosterList(org)).map((p, idx) => (
              <View key={`${p.key}-${idx}`} style={styles.rosterCard}>
                {editRoster ? (
                  <>
                    <Text style={styles.rosterLabel}>IGN</Text>
                    <TextInput
                      value={p.ign}
                      onChangeText={(t) => updatePlayer(idx, "ign", t)}
                      placeholder="Player IGN"
                      placeholderTextColor={C.dim}
                      style={styles.input}
                    />
                    <Text style={styles.rosterLabel}>Role</Text>
                    <TextInput
                      value={p.role}
                      onChangeText={(t) => updatePlayer(idx, "role", t)}
                      placeholder="Jungler / Midlaner / ..."
                      placeholderTextColor={C.dim}
                      style={styles.input}
                    />
                    <TouchableOpacity style={styles.removeBtn} onPress={() => removePlayer(idx)}>
                      <Ionicons name="trash-outline" size={16} color={C.onAccent} />
                      <Text style={styles.removeTxt}>Remove</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <Text style={styles.ignTxt}>{p.ign || "—"}</Text>
                    <View style={styles.rolePill}>
                      <Text style={styles.roleTxt}>{p.role || "Role"}</Text>
                    </View>
                    <PlayerDetails p={p.extra} />
                  </>
                )}
              </View>
            ))}

            {editRoster && (
              <TouchableOpacity style={[styles.rosterCard, styles.addCard]} onPress={addPlayer}>
                <Ionicons name="add-circle-outline" size={28} color={C.accent} />
                <Text style={{ color: C.accent, fontFamily: "Barlow_600SemiBold", marginTop: 6 }}>
                  Add player
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* STAFF */}
        {org.staff && Object.keys(org.staff).length > 0 && (
          <View style={styles.sectionCard}>
            <Text style={[styles.sectionTitle, { marginBottom: 8 }]}>Staff</Text>
            {Object.entries(org.staff).map(([k, s]) => (
              <View key={k} style={styles.listRow}>
                <Ionicons name="clipboard-outline" size={16} color={C.accent} />
                <Text style={styles.listTxt}>
                  <Text style={{ fontFamily: "Barlow_700Bold" }}>{s?.name || "—"}</Text>
                  {s?.role ? `  ·  ${s.role}` : ""}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* SEASON RESULTS */}
        {org.seasons &&
          Object.entries(org.seasons)
            .sort(([a], [b]) => seasonNum(b) - seasonNum(a))
            .map(([sk, season]) => (
              <SeasonCard
                key={sk}
                title={`MPL MY Season ${seasonNum(sk)}`}
                season={season}
                ownTag={org.shortName}
              />
            ))}

        {/* STATISTICS (visitors only see it once there are titles to show) */}
        {(isOwner || hasStats) && (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Statistics</Text>
            {editingStats ? (
              <View style={{ flexDirection: "row" }}>
                <TouchableOpacity
                  style={styles.btnGhost}
                  onPress={() => {
                    setStatsDraft({ mplWins, mscWins, mSeriesWins, otherWins });
                    setEditingStats(false);
                  }}
                >
                  <Ionicons name="close-outline" size={18} color={C.accent} />
                  <Text style={styles.btnGhostTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnPrimary} onPress={saveStats}>
                  <Ionicons name="save-outline" size={18} color={C.onAccent} />
                  <Text style={styles.btnPrimaryTxt}>Save</Text>
                </TouchableOpacity>
              </View>
            ) : isOwner ? (
              <TouchableOpacity style={styles.btnPrimary} onPress={() => setEditingStats(true)}>
                <Ionicons name="create-outline" size={18} color={C.onAccent} />
                <Text style={styles.btnPrimaryTxt}>Edit stats</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {editingStats ? (
            <>
              <View style={styles.statsRow}>
                <StatInput
                  label="MPL Wins"
                  value={statsDraft.mplWins}
                  onChange={(n) => setStatsDraft((p) => ({ ...p, mplWins: n }))}
                />
                <StatInput
                  label="MSC Wins"
                  value={statsDraft.mscWins}
                  onChange={(n) => setStatsDraft((p) => ({ ...p, mscWins: n }))}
                />
              </View>
              <View style={styles.statsRow}>
                <StatInput
                  label="M-Series Wins"
                  value={statsDraft.mSeriesWins}
                  onChange={(n) => setStatsDraft((p) => ({ ...p, mSeriesWins: n }))}
                />
                <StatInput
                  label="Other Titles"
                  value={statsDraft.otherWins}
                  onChange={(n) => setStatsDraft((p) => ({ ...p, otherWins: n }))}
                />
              </View>
            </>
          ) : (
            <>
              <View style={styles.statsRow}>
                <StatCard label="MPL Wins" value={mplWins} />
                <StatCard label="MSC Wins" value={mscWins} />
              </View>
              <View style={styles.statsRow}>
                <StatCard label="M-Series Wins" value={mSeriesWins} />
                <StatCard label="Other Titles" value={otherWins} />
              </View>
            </>
          )}
        </View>
        )}

        <FeedbackLink from="org-profile" />
        {isOwner && (
          <>
            <ThemeSwitch />
            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={18} color={C.onDanger} />
              <Text style={styles.logoutTxt}>Logout</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
}

/* ---------------- helpers & mini components ---------------- */
function toNum(v: any) {
  const n = parseInt(String(v ?? 0), 10);
  return Number.isFinite(n) ? n : 0;
}
function toRosterList(org: Org): RosterItem[] {
  const arr: RosterItem[] = [];
  if (org.roster) {
    Object.entries(org.roster).forEach(([k, v]) =>
      arr.push({ key: k, ign: String(v?.ign ?? ""), role: String(v?.role ?? ""), extra: v || {} })
    );
  }
  return arr;
}

function seasonNum(key: string) {
  return parseInt(key.replace(/\D/g, ""), 10) || 0;
}

function openLink(url: string) {
  Linking.openURL(url).catch(() => Alert.alert("Can't open link", url));
}

function socialIcon(site: string): React.ComponentProps<typeof Ionicons>["name"] {
  switch (site) {
    case "facebook": return "logo-facebook";
    case "instagram": return "logo-instagram";
    case "tiktok": return "logo-tiktok";
    case "youtube": return "logo-youtube";
    case "twitter":
    case "x": return "logo-twitter";
    default: return "link-outline";
  }
}

// Play style, 2nd role, previous team and season stats, when the org has them
function PlayerDetails({ p }: { p?: RosterEntry }) {
  const styles = useStyles(makeStyles);
  if (!p) return null;
  const s = p.seasonStats;
  const lines = [
    p.playStyle,
    p.secondRole && `2nd role: ${p.secondRole}`,
    p.previousTeam && `Prev: ${p.previousTeam}`,
  ].filter(Boolean) as string[];
  if (!lines.length && !s) return null;
  return (
    <View style={{ marginTop: 8 }}>
      {lines.map((l) => (
        <Text key={l} style={styles.playerMeta} numberOfLines={1}>{l}</Text>
      ))}
      {s && s.matches != null && (
        <Text style={styles.playerStats}>
          K/D/A {s.kills ?? 0}/{s.deaths ?? 0}/{s.assists ?? 0}  ·  {s.matches} games
        </Text>
      )}
    </View>
  );
}

const MATCHES_PREVIEW = 5;

function SeasonCard({
  title,
  season,
  ownTag,
}: {
  title: string;
  season: SeasonSummary;
  ownTag?: string;
}) {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const [showAll, setShowAll] = useState(false);
  const matches = season.matches || [];
  // newest first
  const ordered = [...matches].reverse();
  const shown = showAll ? ordered : ordered.slice(0, MATCHES_PREVIEW);
  const rec = (r?: { wins: number; losses: number } | null) => (r ? `${r.wins}-${r.losses}` : "—");

  return (
    <View style={styles.sectionCard}>
      <Text style={[styles.sectionTitle, { marginBottom: 8 }]}>{title}</Text>
      <View style={styles.topRow}>
        <View style={[styles.smallCard, styles.smallCardTight]}>
          <Text style={styles.smallLabel}>Placement</Text>
          <Text style={styles.smallValue}>{season.placement || "—"}</Text>
        </View>
        <View style={[styles.smallCard, styles.smallCardTight]}>
          <Text style={styles.smallLabel}>Regular season</Text>
          <Text style={styles.smallValue}>{rec(season.regularSeason)}</Text>
        </View>
        <View style={[styles.smallCard, styles.smallCardTight]}>
          <Text style={styles.smallLabel}>Playoffs</Text>
          <Text style={styles.smallValue}>{rec(season.playoffs)}</Text>
        </View>
      </View>

      {shown.length > 0 && <Text style={[styles.smallLabel, { marginTop: 14 }]}>Matches</Text>}
      {shown.map((m, i) => {
        const isHome = !ownTag || m.home === ownTag;
        const opponent = isHome ? m.away : m.home;
        const own = isHome ? m.homeScore : m.awayScore;
        const opp = isHome ? m.awayScore : m.homeScore;
        const win = m.result === "win";
        return (
          <View key={`${m.date}-${i}`} style={styles.matchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.matchOpp}>vs {opponent}</Text>
              <Text style={styles.matchMeta}>
                {m.stage}  ·  {m.date}
              </Text>
            </View>
            <Text style={styles.matchScore}>
              {own}-{opp}
            </Text>
            <View style={[styles.resultPill, { backgroundColor: win ? C.successBg : C.dangerBg }]}>
              <Text style={[styles.resultTxt, { color: win ? C.success : C.danger }]}>
                {win ? "W" : "L"}
              </Text>
            </View>
          </View>
        );
      })}
      {matches.length > MATCHES_PREVIEW && (
        <TouchableOpacity onPress={() => setShowAll((v) => !v)} style={{ marginTop: 10 }}>
          <Text style={styles.showAllTxt}>
            {showAll ? "Show fewer" : `Show all ${matches.length} matches`}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.statCard}>
      <Ionicons name="trophy-outline" size={22} color={C.accent} />
      <Text style={styles.statTitle}>{label}</Text>
      <Text style={styles.statNum}>{value}</Text>
    </View>
  );
}

function StatInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.statCard}>
      <Ionicons name="trophy-outline" size={22} color={C.accent} />
      <Text style={styles.statTitle}>{label}</Text>
      <TextInput
        value={String(value)}
        onChangeText={(t) => onChange(toNum(t))}
        keyboardType="numeric"
        inputMode="numeric"
        style={styles.statInput}
        placeholder="0"
        placeholderTextColor={C.dim}
      />
    </View>
  );
}

/* ------------------------------- styles ------------------------------- */
const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  title: { fontSize: 26, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  backRow: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 4, color: C.accent, fontSize: 15 },
  editBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 3,
  },
  editTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },

  topCard: {
    backgroundColor: C.card,
    marginTop: 16,
    marginHorizontal: 16,
    borderRadius: 3,
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 40,
    paddingBottom: 20,
  },
  avatarWrap: {
    width: 118,
    height: 118,
    borderRadius: 999,
    borderWidth: 5,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: { width: 105, height: 105, borderRadius: 999 },
  avatarPlaceholder: {
    backgroundColor: C.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  orgName: { marginTop: 14, fontSize: 24, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text },
  subtitle: { marginTop: 4, color: C.dim, fontSize: 14 },
  verifyPill: {
    marginTop: 8,
    backgroundColor: C.dangerBg,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 3,
  },
  verifyTxt: { color: C.danger, fontFamily: "Barlow_600SemiBold" },
  topRow: { flexDirection: "row", gap: 14, marginTop: 18 },
  smallCard: {
    flex: 1,
    backgroundColor: C.accentSoft,
    borderRadius: 3,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  smallCardTight: { paddingHorizontal: 10 },
  smallLabel: { fontSize: 12, color: C.dim },
  smallValue: { fontSize: 14, fontFamily: "Barlow_600SemiBold", color: C.text },

  sectionCard: {
    backgroundColor: C.card,
    marginTop: 16,
    marginHorizontal: 16,
    borderRadius: 3,
    padding: 16,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 18, fontFamily: "BarlowCondensed_700Bold", color: C.text },

  // 2-column roster grid
  grid2: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  rosterCard: {
    width: "48%",
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    padding: 12,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12,
  },
  ignTxt: { fontFamily: "Barlow_700Bold", color: C.text, marginBottom: 8 },
  rolePill: {
    alignSelf: "flex-start",
    backgroundColor: C.accentSoft,
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  roleTxt: { color: C.accent, fontFamily: "Barlow_600SemiBold", fontSize: 12 },
  playerMeta: { color: C.dim, fontSize: 11.5, marginTop: 2 },
  playerStats: { color: C.text, fontSize: 11.5, marginTop: 4, fontFamily: "Barlow_600SemiBold" },

  // about / lists
  slogan: { color: C.accent, fontFamily: "Barlow_600SemiBold", fontStyle: "italic", marginBottom: 8 },
  bodyTxt: { color: C.text, fontSize: 13.5, lineHeight: 20 },
  socialRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  socialBtn: {
    width: 38,
    height: 38,
    borderRadius: 3,
    backgroundColor: C.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  sourceTxt: { color: C.dim, fontSize: 11.5, marginTop: 12, textDecorationLine: "underline" },
  listRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 5 },
  listTxt: { color: C.text, fontSize: 13.5, flex: 1 },

  // season results
  matchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  matchOpp: { color: C.text, fontFamily: "Barlow_700Bold" },
  matchMeta: { color: C.dim, fontSize: 11.5, marginTop: 1 },
  matchScore: { color: C.text, fontFamily: "BarlowCondensed_700Bold", fontSize: 18 },
  resultPill: { width: 26, height: 22, borderRadius: 3, alignItems: "center", justifyContent: "center" },
  resultTxt: { fontFamily: "Barlow_700Bold", fontSize: 12 },
  showAllTxt: { color: C.accent, fontFamily: "Barlow_600SemiBold", fontSize: 13 },

  // inputs/buttons for roster edit
  rosterLabel: { fontSize: 12, color: C.dim, marginBottom: 6 },
  input: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: C.text,
    marginBottom: 8,
  },
  removeBtn: {
    backgroundColor: C.danger, experimental_backgroundImage: undefined,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 3,
  },
  removeTxt: { color: C.onDanger, fontFamily: "Barlow_600SemiBold", fontSize: 12 },
  addCard: { alignItems: "center", justifyContent: "center" },

  // shared buttons
  btnPrimary: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 3,
    marginLeft: 10,
  },
  btnPrimaryTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold", fontSize: 12 },
  btnGhost: {
    backgroundColor: C.accentSoft,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 3,
  },
  btnGhostTxt: { color: C.accent, fontFamily: "Barlow_600SemiBold", fontSize: 12 },

  // stats styles
  statsRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  statCard: {
    width: "48%",
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
  },
  statTitle: { color: C.dim, fontSize: 12, marginTop: 6, textAlign: "center" },
  statNum: { color: C.text, fontSize: 22, fontFamily: "BarlowCondensed_800ExtraBold_Italic", marginTop: 6 },
  statInput: {
    marginTop: 6,
    width: 80,
    textAlign: "center",
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 3,
    paddingVertical: 6,
    color: C.text,
    fontFamily: "Barlow_700Bold",
  },

  logoutBtn: {
    marginHorizontal: 16,
    marginTop: 18,
    backgroundColor: C.danger,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 3,
  },
  logoutTxt: { color: C.onDanger, fontFamily: "Barlow_600SemiBold" },
});
