// app/meta.tsx
// Opened from Home's meta heroes: every hero's tier with win, ban and pick rates, and the
// patch notes (buffs, nerfs, adjustments, new heroes and the rest). Data: utils/heroMeta.ts.
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, SectionList, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { HeroIcon } from "../components/HeroIcon";
import { useCached } from "../utils/useCached";
import {
  ChangeType,
  HeroChange,
  LANES,
  LiveMeta,
  Patch,
  PatchSummary,
  RankedHero,
  TIERS,
  TIER_COLORS,
  formatDay,
  loadLiveMeta,
  loadPatch,
  loadPatchList,
  patchKey,
} from "../utils/heroMeta";

const CHANGE_LABEL: Record<ChangeType, string> = { buff: "BUFF", nerf: "NERF", adjust: "ADJUSTED" };
const CHANGE_ICON = { buff: "arrow-up", nerf: "arrow-down", adjust: "swap-vertical" } as const;

function ChangeTag({ type }: { type: ChangeType }) {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const [color, backgroundColor] =
    type === "buff" ? [C.success, C.successBg] : type === "nerf" ? [C.danger, C.dangerBg] : [C.warn, C.warnBg];
  return (
    <View style={[styles.tag, { backgroundColor }]}>
      <Ionicons name={CHANGE_ICON[type]} size={11} color={color} />
      <Text style={[styles.tagText, { color }]}>{CHANGE_LABEL[type]}</Text>
    </View>
  );
}

function Chips<T extends string>({
  options,
  value,
  onPick,
}: {
  options: { value: T; label: string }[];
  value: T;
  onPick: (v: T) => void;
}) {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 6 }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.chip, on && { backgroundColor: C.accentFill, borderColor: C.accentFill }]}
            onPress={() => onPick(o.value)}
          >
            <Text style={[styles.chipText, on && { color: C.onAccent }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function Credit({ label, url }: { label: string; url?: string }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="link"
      disabled={!url}
      hitSlop={10}
      onPress={() => Linking.openURL(url!).catch(() => {})}
    >
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
}

// what changed for one hero: the reason, then each skill's old and new values
function ChangeDetails({ change }: { change: HeroChange }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={{ gap: 10 }}>
      {!!change.note && <Text style={styles.body}>{change.note}</Text>}
      {(change.parts ?? []).map((part, i) => (
        <View key={i} style={{ gap: 6 }}>
          {!!part.name && <Text style={styles.partName}>{part.name}</Text>}
          {(part.changes ?? []).map((c, j) => (
            <View key={j} style={styles.change}>
              {c.label ? (
                <>
                  <Text style={styles.small}>{c.label}</Text>
                  <Text style={styles.before}>Before: {c.before || "none"}</Text>
                  <Text style={styles.after}>Now: {c.after || "none"}</Text>
                </>
              ) : (
                <Text style={styles.body}>{c.text}</Text>
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

// ---------- tier list ----------
function HeroRow({
  hero,
  change,
  patch,
  open,
  onToggle,
}: {
  hero: RankedHero;
  change?: HeroChange;
  patch: string;
  open: boolean;
  onToggle: () => void;
}) {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.card}>
      <Pressable
        style={styles.cardHead}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <HeroIcon name={hero.name} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.nameRow}>
            <Text style={styles.heroName}>{hero.name}</Text>
            {!!change && <ChangeTag type={change.type} />}
          </View>
          <Text style={styles.small}>{(hero.lanes ?? []).join(" / ")}</Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={styles.win}>{hero.win.toFixed(1)}%</Text>
          <Text style={styles.small}>win rate</Text>
        </View>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={C.dim} />
      </Pressable>
      {open && (
        <View style={styles.opened}>
          <View style={{ flexDirection: "row", gap: 24 }}>
            {[
              ["Tier", hero.tier],
              ["Ban rate", `${hero.ban.toFixed(1)}%`],
              ["Pick rate", `${hero.pick.toFixed(1)}%`],
            ].map(([label, value]) => (
              <View key={label}>
                <Text style={styles.small}>{label}</Text>
                <Text style={styles.statValue}>{value}</Text>
              </View>
            ))}
          </View>
          {!!hero.fewGames && (
            <Text style={styles.small}>Few games were played with this hero, so its tier is less certain.</Text>
          )}
          {change ? (
            <>
              <Text style={styles.partName}>Changed in patch {patch}</Text>
              <ChangeDetails change={change} />
            </>
          ) : (
            <Text style={styles.small}>No change listed in patch {patch}.</Text>
          )}
        </View>
      )}
    </View>
  );
}

function TierList({
  live,
  changes,
  wanted,
}: {
  live: LiveMeta;
  changes: Map<string, HeroChange>;
  wanted?: string;
}) {
  const styles = useStyles(makeStyles);
  const [lane, setLane] = useState<string>("All");
  const [open, setOpen] = useState<string | null>(null);
  const [wantedOpen, setWantedOpen] = useState(true);
  // the hero tapped on Home comes first, already open
  const picked = live.heroes.find((h) => h.name === wanted);

  const sections = useMemo(
    () =>
      TIERS.map((tier) => ({
        tier,
        data: live.heroes.filter((h) => h.tier === tier && (lane === "All" || h.lanes?.includes(lane))),
      })).filter((s) => s.data.length),
    [live, lane]
  );

  return (
    <SectionList
      sections={sections}
      keyExtractor={(h) => h.slug}
      extraData={[open, changes]}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={styles.content}
      initialNumToRender={12}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Text style={styles.small}>
            Patch {live.patch}. Rates measured {formatDay(live.measuredAt)}.
          </Text>
          {!!picked && (
            <HeroRow
              hero={picked}
              change={changes.get(picked.name)}
              patch={live.patch}
              open={wantedOpen}
              onToggle={() => setWantedOpen((v) => !v)}
            />
          )}
          <Chips
            options={["All", ...LANES].map((l) => ({ value: l, label: l === "All" ? "All lanes" : l }))}
            value={lane}
            onPick={setLane}
          />
        </View>
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.tierHead}>
          <Text style={[styles.tierBadge, { backgroundColor: TIER_COLORS[section.tier] }]}>{section.tier}</Text>
          <Text style={styles.small}>
            {section.data.length} {section.data.length === 1 ? "hero" : "heroes"}
          </Text>
          <View style={styles.line} />
        </View>
      )}
      renderItem={({ item }) => (
        <HeroRow
          hero={item}
          change={changes.get(item.name)}
          patch={live.patch}
          open={open === item.slug}
          onToggle={() => setOpen((v) => (v === item.slug ? null : item.slug))}
        />
      )}
      ListFooterComponent={
        <View style={styles.credit}>
          <Text style={styles.small}>
            MLBBDex, a fan site, works out the tiers from each hero's win rate and ban rate in ranked games.
          </Text>
          <Credit label="Tier list by MLBBDex" url="https://mlbbdex.com/en/tier-list" />
        </View>
      }
    />
  );
}

// ---------- patch notes ----------
function Fold({
  title,
  left,
  right,
  children,
}: {
  title: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card}>
      <Pressable
        style={styles.cardHead}
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        {left}
        <Text style={[styles.heroName, { flex: 1 }]}>{title}</Text>
        {right}
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={C.dim} />
      </Pressable>
      {open && <View style={styles.opened}>{children}</View>}
    </View>
  );
}

function PatchNotes({ list }: { list: PatchSummary[] }) {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const [key, setKey] = useState((list.find((p) => !p.advanced) ?? list[0]).key);
  const [patch, setPatch] = useCached<Patch | null>(`patch.${key}`, null);
  const [failed, setFailed] = useState(false);
  const [type, setType] = useState<"all" | ChangeType>("all");
  const info = list.find((p) => p.key === key) ?? list[0];

  useEffect(() => {
    let current = true;
    setFailed(false);
    loadPatch(key)
      .then((p) => {
        if (!current) return;
        if (p) setPatch(p);
        else setFailed(true);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [key, setPatch]);

  // while switching, the previous patch is still in state for a moment
  const shown = patch && patch.version === info.version ? patch : null;
  const all = shown?.changes ?? [];
  const changes = all.filter((c) => type === "all" || c.type === type);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Chips
        options={list.map((p) => ({ value: p.key, label: p.advanced ? `${p.version} (test)` : p.version }))}
        value={key}
        onPick={(k) => {
          setKey(k);
          setType("all");
        }}
      />
      <View>
        <Text style={styles.patchTitle}>PATCH {info.version}</Text>
        <Text style={styles.small}>{formatDay(info.date)}</Text>
      </View>
      {!!info.advanced && (
        <Text style={styles.notice}>
          From the Advanced Server, where changes are tested. They may be different or missing in the real game.
        </Text>
      )}

      {!shown && !failed && <ActivityIndicator color={C.accent} style={{ marginTop: 30 }} />}
      {!shown && failed && (
        <Text style={styles.small}>Couldn't load this patch. Check your connection and try again.</Text>
      )}

      {!!shown && (
        <>
          {(shown.newHeroes ?? []).map((h) => (
            <Fold
              key={h.name}
              title={h.name}
              left={<HeroIcon name={h.name} size={44} />}
              right={<Text style={styles.newTag}>NEW HERO</Text>}
            >
              {!!h.title && <Text style={styles.partName}>{h.title}</Text>}
              {!!h.about && <Text style={styles.body}>{h.about}</Text>}
              {(h.skills ?? []).map((s) => (
                <View key={s.name} style={styles.change}>
                  <Text style={styles.partName}>{s.name}</Text>
                  <Text style={styles.body}>{s.text}</Text>
                </View>
              ))}
            </Fold>
          ))}

          {all.length > 0 && (
            <>
              <Text style={styles.heading}>HERO CHANGES</Text>
              <Chips<"all" | ChangeType>
                options={[
                  { value: "all", label: `All ${all.length}` },
                  { value: "buff", label: `Buffs ${info.buffs}` },
                  { value: "nerf", label: `Nerfs ${info.nerfs}` },
                  { value: "adjust", label: `Adjusted ${info.adjusted}` },
                ]}
                value={type}
                onPick={setType}
              />
              {changes.map((c, i) => (
                <Fold
                  key={`${key}-${c.hero}-${c.type}-${i}`}
                  title={c.hero}
                  left={<HeroIcon name={c.hero} size={44} />}
                  right={<ChangeTag type={c.type} />}
                >
                  <ChangeDetails change={c} />
                </Fold>
              ))}
              {!changes.length && <Text style={styles.small}>None in this patch.</Text>}
            </>
          )}

          {(shown.sections ?? []).length > 0 && <Text style={styles.heading}>OTHER CHANGES</Text>}
          {(shown.sections ?? []).map((s) => (
            <Fold key={`${key}-${s.title}`} title={s.title}>
              {s.blocks.map((b, i) => (
                <Text
                  key={i}
                  style={b.kind === "heading" ? [styles.partName, i > 0 && { marginTop: 8 }] : styles.body}
                >
                  {b.kind === "bullet" ? `•  ${b.text}` : b.text}
                </Text>
              ))}
            </Fold>
          ))}

          <View style={styles.credit}>
            <Text style={styles.small}>
              Adapted from {shown.source}, shared under CC BY-SA, through MLBBDex.
            </Text>
            <Credit label="Read the full patch notes" url={shown.link} />
          </View>
        </>
      )}
    </ScrollView>
  );
}

// ---------- screen ----------
export default function Meta() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const { hero } = useLocalSearchParams<{ hero?: string }>();
  const [tab, setTab] = useState<"tiers" | "patches">("tiers");
  const [live, setLive] = useCached<LiveMeta | null>("meta.live", null);
  const [list, setList] = useCached<PatchSummary[] | null>("meta.patches", null);
  const [changes, setChanges] = useState<Map<string, HeroChange>>(new Map());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([
      loadLiveMeta().then((m) => m && setLive(m)),
      loadPatchList().then((p) => p && setList(p)),
    ])
      .catch((e) => console.log("meta: load error", e))
      .finally(() => setLoaded(true));
  }, [setLive, setList]);

  // marks the heroes the newest official patch changed
  const version = live?.patch;
  useEffect(() => {
    if (!version) return;
    loadPatch(patchKey(version))
      .then((p) => setChanges(new Map((p?.changes ?? []).map((c) => [c.hero, c]))))
      .catch((e) => console.log("meta: patch load error", e));
  }, [version]);

  const ready = tab === "tiers" ? !!live : !!list?.length;

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.top}>
        <ScreenHeader title="META" back />
        <View style={styles.tabs}>
          {(["tiers", "patches"] as const).map((t) => (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t }}
              style={[styles.tab, tab === t && { borderBottomColor: C.accent }]}
              onPress={() => setTab(t)}
            >
              <Text style={[styles.tabText, tab !== t && { color: C.dim }]}>
                {t === "tiers" ? "TIER LIST" : "PATCH NOTES"}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      {!ready ? (
        loaded ? (
          <Text style={[styles.small, { padding: 18 }]}>
            Nothing here yet. Check your connection and try again later.
          </Text>
        ) : (
          <ActivityIndicator color={C.accent} style={{ marginTop: 60 }} />
        )
      ) : tab === "tiers" ? (
        <TierList live={live!} changes={changes} wanted={typeof hero === "string" ? hero : undefined} />
      ) : (
        <PatchNotes list={list!} />
      )}
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
    top: { paddingHorizontal: 18, paddingTop: 14, gap: 8 },
    content: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 40, gap: 8 },
    tabs: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.border },
    tab: {
      flex: 1,
      minHeight: 46,
      alignItems: "center",
      justifyContent: "center",
      borderBottomWidth: 3,
      borderBottomColor: "transparent",
    },
    tabText: { fontFamily: fonts.title, fontSize: 18 },
    chip: {
      minHeight: 40,
      paddingHorizontal: 14,
      justifyContent: "center",
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    chipText: { fontFamily: fonts.semibold, fontSize: 14 },
    card: { backgroundColor: C.card },
    cardHead: { flexDirection: "row", alignItems: "center", gap: 12, padding: 8, paddingRight: 12, minHeight: 56 },
    nameRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
    heroName: { fontFamily: fonts.semibold, fontSize: 16 },
    small: { fontSize: 13, lineHeight: 18, color: C.dim },
    body: { fontSize: 14, lineHeight: 20 },
    win: { fontFamily: fonts.bold, fontSize: 16 },
    opened: { padding: 12, gap: 10, borderTopWidth: 1, borderTopColor: C.border },
    statValue: { fontFamily: fonts.bold, fontSize: 18 },
    partName: { fontFamily: fonts.semibold, fontSize: 15, color: C.accent },
    change: { paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: C.border },
    before: { fontSize: 14, lineHeight: 20, color: C.dim },
    after: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
    tag: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 2 },
    tagText: { fontFamily: fonts.bold, fontSize: 12 },
    newTag: {
      fontFamily: fonts.bold,
      fontSize: 12,
      paddingHorizontal: 7,
      paddingVertical: 2,
      backgroundColor: C.accentFill,
      color: C.onAccent,
    },
    tierHead: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 },
    tierBadge: {
      minWidth: 40,
      textAlign: "center",
      paddingHorizontal: 8,
      fontFamily: fonts.title,
      fontSize: 20,
      color: "#10140F",
    },
    line: { flex: 1, height: 1, backgroundColor: C.border },
    patchTitle: { fontFamily: fonts.titleItalic, fontSize: 30 },
    heading: { fontFamily: fonts.titleItalic, fontSize: 20, marginTop: 10 },
    notice: { fontSize: 14, lineHeight: 20, padding: 10, backgroundColor: C.warnBg },
    credit: { marginTop: 14, gap: 8 },
    link: { fontFamily: fonts.semibold, fontSize: 14, color: C.accent },
  });
