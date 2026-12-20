// tools/mlbb-news-sync/hero-meta.js
// Hero tier list and patch notes from MLBBDex's public API (https://mlbbdex.com/en/api-doc:
// no key needed, credit the source). Returns what the sync saves under metaHeroes/.
import * as cheerio from "cheerio";

const API = "https://mlbbdex.com/api/v1";
const PATCHES_KEPT = 8;
export const TIERS = ["S+", "S", "A", "B", "C"];

// MLBBDex lane -> the role keys the app's Home screen already uses
const ROLE_KEYS = { Jungle: "jungler", Roam: "roamer", Mid: "midlaner", Exp: "explaner", Gold: "goldlaner" };

async function getData(path) {
  const res = await fetch(`${API}/${path}`, {
    headers: { "User-Agent": "match-up-sync" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`MLBBDex ${path}: HTTP ${res.status}`);
  return (await res.json()).data;
}

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
// database keys can't contain dots
export const patchKey = (version) => version.replace(/[.#$/[\]]/g, "-");

// ---------- tier list ----------
export function buildLive(rankings, heroes, patch) {
  const lanes = new Map(heroes.map((h) => [h.slug, h.lanes || []]));
  const list = rankings.heroes
    .filter((h) => TIERS.includes(h.tier))
    .map((h) => ({
      name: h.name,
      slug: h.slug,
      tier: h.tier,
      lanes: lanes.get(h.slug) || [],
      win: h.winRate,
      ban: h.banRate,
      pick: h.pickRate,
      fewGames: !!h.lowSample,
    }));
  // a half-empty answer must never replace a good list
  if (list.length < 100 || !list.some((h) => h.tier === "S+") || !list.some((h) => h.lanes.length)) {
    throw new Error(`MLBBDex ranking looks incomplete (${list.length} heroes)`);
  }
  return { measuredAt: Date.parse(rankings.measuredAt), updatedAt: Date.now(), patch, heroes: list };
}

// the S+ and S heroes of each lane, for the Home screen, and their ranking
export function topByRole(live) {
  const top = live.heroes.filter((h) => h.tier === "S+" || h.tier === "S");
  const roles = {};
  for (const [lane, key] of Object.entries(ROLE_KEYS)) {
    const names = top.filter((h) => h.lanes.includes(lane)).map((h) => h.name);
    if (names.length) roles[key] = names;
  }
  return { roles, order: top.map((h) => h.name) };
}

// ---------- patch notes ----------
// "[Retribution] ADJUST ~", "[Mythic Rank Skin]" or "Sun NERF ↓" on a line of its own
const isHeading = (text) => /^\[[^\]]+\]( (BUFF|NERF|ADJUST)\W*)?$|^.{1,60} (BUFF|NERF|ADJUST) [↑↓~]$/.test(clean(text));

// the notes arrive as HTML; the app draws plain headings, paragraphs and bullets
export function htmlToBlocks(html) {
  const $ = cheerio.load(html || "", null, false);
  $("sup, script, style").remove();
  $("br").replaceWith(" ");
  const blocks = [];
  const add = (kind, text) => {
    const t = clean(text);
    if (t && t !== "-") blocks.push({ kind, text: t });
  };
  const walk = (node) => {
    for (const child of $(node).contents().toArray()) {
      if (child.type === "text") add("text", child.data);
      if (child.type !== "tag") continue;
      const name = child.name;
      if (/^h[1-6]$/.test(name)) add("heading", $(child).text());
      else if (name === "p") add(isHeading($(child).text()) ? "heading" : "text", $(child).text());
      else if (name === "li" || name === "dd" || name === "dt") {
        const nested = $(child).children("ul, ol, dl").remove();
        add(name === "li" ? "bullet" : "text", $(child).text());
        nested.each((_, n) => walk(n));
      } else if (name === "tr") {
        add("bullet", $(child).children().toArray().map((c) => clean($(c).text())).filter(Boolean).join(" · "));
      } else if ($(child).find("p, li, dd, tr, h2, h3, h4").length) walk(child);
      else add("text", $(child).text());
    }
  };
  walk($.root());
  return blocks;
}

// the notes end with which skill changed, e.g. "... adjustments. Skill 1 buff:"
const SKILL_TAG = /(?:^|\s)((?:Passive|Ultimate|Skills? [\d][\w ]*?)) (?:buff|nerf|adjust\w*):?$/i;

export function buildPatch(info, p) {
  const advanced = /advanced server/i.test(p.title);
  const filled = (a) => a.intro || a.sections?.length;
  const changes = (p.adjustments || [])
    // some heroes are listed twice, once empty
    .filter((a, i, all) => filled(a) || !all.some((b, j) => j !== i && b.name === a.name))
    .map((a) => {
      const intro = clean(a.intro);
      const skill = intro.match(SKILL_TAG)?.[1];
      return {
        hero: a.name,
        type: ["buff", "nerf"].includes(a.type) ? a.type : "adjust",
        note: skill ? clean(intro.replace(SKILL_TAG, "")) : intro,
        parts: (a.sections || []).map((s, i) => ({
          name: s.name === "Attributes" ? (i === 0 && skill) || "" : clean(s.name),
          changes: (s.changes || []).map((c) =>
            c.label ? { label: clean(c.label), before: clean(c.before), after: clean(c.after) } : { text: clean(c.text) }),
        })),
      };
    });
  return {
    version: p.version,
    date: info.date || p.date || "",
    advanced,
    link: p.link,
    source: p.source === "liquipedia" ? "Liquipedia" : "Mobile Legends Wiki",
    newHeroes: (p.newHeroes || []).map((h) => ({
      name: clean(h.epithet || h.name),
      title: clean(h.epithet ? h.name : ""),
      about: clean(h.feature),
      skills: (h.skills || []).map((s) => ({ name: clean(`${s.role}: ${s.name}`), text: clean([].concat(s.description || []).join(" ")) })),
    })),
    changes,
    sections: (p.sections || [])
      .filter((s) => s.title && !s.role && !/^references$/i.test(s.title))
      // "III. Battlefield Adjustments" -> "Battlefield Adjustments"
      .map((s) => ({ title: clean(s.title.replace(/^[IVX]+\.\s*/, "")), blocks: htmlToBlocks(s.html) }))
      .filter((s) => s.blocks.length),
  };
}

export async function fetchHeroMeta() {
  const [heroes, rankings, list] = await Promise.all([getData("heroes"), getData("rankings"), getData("patches")]);
  const newest = [...list]
    .filter((p) => p.date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, PATCHES_KEPT);
  const patches = await Promise.all(newest.map(async (p) => buildPatch(p, await getData(`patches/${p.version}`))));
  const official = patches.find((p) => !p.advanced);
  if (!official) throw new Error("MLBBDex returned no official patch");
  const count = (p, type) => p.changes.filter((c) => c.type === type).length;

  // JSON round trip: the database refuses undefined values
  return JSON.parse(JSON.stringify({
    live: buildLive(rankings, heroes, official.version),
    patchList: patches.map((p) => ({
      key: patchKey(p.version), version: p.version, date: p.date, advanced: p.advanced,
      buffs: count(p, "buff"), nerfs: count(p, "nerf"), adjusted: count(p, "adjust"),
    })),
    patches: Object.fromEntries(patches.map((p) => [patchKey(p.version), p])),
  }));
}

// the tier list card in the News feed
export function tierListNews(live) {
  const tiers = {};
  for (const t of TIERS) {
    const names = live.heroes.filter((h) => h.tier === t).map((h) => h.name);
    if (names.length) tiers[t] = names;
  }
  return {
    title: `Hero tier list (patch ${live.patch})`,
    body: Object.entries(tiers).map(([t, n]) => `${t}: ${n.slice(0, 8).join(", ")}${n.length > 8 ? "…" : ""}`).join(" | "),
    url: "https://mlbbdex.com/en/tier-list",
    createdAt: live.measuredAt,
    source: "MLBBDex",
    type: "tierlist",
    tiers,
    createdBy: "system-auto",
    createdByRole: "mplAdmin",
  };
}
