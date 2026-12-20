// tools/mlbb-news-sync/sync-mlbb-news.js
import admin from "firebase-admin";
import * as cheerio from "cheerio";
import { fetchHeroMeta, tierListNews, topByRole } from "./hero-meta.js";

// ---- Polyfill File (for extra safety on Node 20) ----
if (typeof globalThis.File === "undefined") {
  globalThis.File = class File extends Blob {
    constructor(parts, name, options = {}) {
      super(parts, options);
      this.name = name;
      this.lastModified = options.lastModified || Date.now();
    }
  };
}

// `node sync-mlbb-news.js --dry-run` prints what would be written, no Firebase needed
const DRY_RUN = process.argv.includes("--dry-run");

// The tier list always lives at this one key and is overwritten each run
const TIERLIST_KEY = "tierlist-mlbbdex";

// ---- 1. Firebase Admin init ----
let db = null;
if (!DRY_RUN) {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    console.error("Missing FIREBASE_SERVICE_ACCOUNT env");
    process.exit(1);
  }
  if (!process.env.FIREBASE_DB_URL) {
    console.error("Missing FIREBASE_DB_URL env");
    process.exit(1);
  }

  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: process.env.FIREBASE_DB_URL,
  });

  db = admin.database();
}

// Helper to clean text
function cleanText(str = "") {
  return str.replace(/\s+/g, " ").trim();
}

// How many news items one run adds at most
const MAX_NEWS_ITEMS = 15;
// Only articles published in the last NEWS_MAX_AGE_DAYS are added, and
// auto-posted news older than that is removed, so the feed is always recent
const NEWS_MAX_AGE_DAYS = 7;
const NEWS_KEEP_DAYS = NEWS_MAX_AGE_DAYS;

// ---- Sources ----
// Only gaming / esports sites that cover MLBB regularly (checked 2026-12-06
// by counting their MLBB articles over 30 days). General news sites, stats
// pages, video and SEO filler sites are left out.
//
// 1) Sites whose own RSS search feed works: exact dates and direct links
const DIRECT_FEEDS = [
  { name: "GamingonPhone", url: "https://gamingonphone.com/?s=mobile+legends&feed=rss2" },
  { name: "Hotspawn", url: "https://www.hotspawn.com/?s=mlbb&feed=rss2" },
];
// 2) Sites that block scripts (Cloudflare) but appear in Google News: only
//    Google News results whose publisher is on this list are kept
const TRUSTED_PUBLISHERS = [
  "Esports.gg",
  "ONE Esports",
  "TalkEsport",
  "Dexerto",
  "Dot Esports",
  "Moonton",
  "GamingonPhone",
  "Hotspawn",
  "Pocket Gamer",
  "The Loadout",
  "EGamersWorld",
  "Sportskeeda",
];
const GOOGLE_NEWS_EDITIONS = [
  "hl=en-MY&gl=MY&ceid=MY:en",
  "hl=en-PH&gl=PH&ceid=PH:en",
  "hl=en-US&gl=US&ceid=US:en",
];

// Title must be about MLBB ("MPL" alone also matches Medibank, cricket, airports)
const MLBB_TITLE =
  /\b(mobile legends|mlbb|mpl (id|ph|my|sg|kh|mena|indonesia|philippines|malaysia|singapore|cambodia)|msc|mwi|mct|moonton)\b/i;

const TOURNAMENT_TITLE =
  /\b(mpl|msc|mwi|mct|m[1-9]|world championship|championship tour|esports world cup|ewc|playoffs?|regular season|wildcard|grand final|finals?|group stage|tournament|season \d+)\b/i;

const HARD_EXCLUDE_GENERIC =
  /\b(code|codes|redeem|how to|guide|build|mechanics|change your name|hide history|emotes?|tier list|free accounts?|photos|wallpapers?|live score)\b/i;

const normTitle = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

async function readRss(url, fixedSource) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; match-up-news-sync)" },
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  const $ = cheerio.load(await res.text(), { xmlMode: true });
  const out = [];
  $("item").each((_, el) => {
    const $it = $(el);
    const source = fixedSource || cleanText($it.find("source").text());
    let title = cleanText($it.find("title").text());
    // Google appends " - Publisher" to titles
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(source.length + 3)).trim();
    }
    const link = cleanText($it.find("link").text());
    const published = Date.parse($it.find("pubDate").text());
    if (title && link && Number.isFinite(published)) {
      out.push({ title, source, link, published });
    }
  });
  return out;
}

// ---------------------------------------------------------------------
// 2. Latest MLBB news from the trusted sources above
// ---------------------------------------------------------------------
async function fetchTournamentNews() {
  console.log("[sync] fetching latest MLBB news from trusted sources");
  const cutoff = Date.now() - NEWS_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
  const trusted = new Set(TRUSTED_PUBLISHERS.map((p) => p.toLowerCase()));

  // direct feeds first, so their direct links win over Google's redirect links
  const fetches = [
    ...DIRECT_FEEDS.map((f) => ({ label: f.name, run: () => readRss(f.url, f.name) })),
    ...GOOGLE_NEWS_EDITIONS.map((ed) => ({
      label: `Google News (${ed.match(/gl=(\w+)/)[1]})`,
      run: async () =>
        (
          await readRss(
            `https://news.google.com/rss/search?q=${encodeURIComponent(
              '"Mobile Legends" OR MLBB'
            )}+when:${NEWS_MAX_AGE_DAYS}d&${ed}`
          )
        ).filter((i) => trusted.has(i.source.toLowerCase())),
    })),
  ];

  const results = await Promise.all(
    fetches.map((f) =>
      f.run().then(
        (items) => {
          console.log(`[sync]   ${f.label}: ${items.length} items`);
          return items;
        },
        (err) => {
          // one source failing must not stop the others
          console.error(`[sync]   ${f.label} failed: ${err.message}`);
          return [];
        }
      )
    )
  );
  if (results.every((r) => r.length === 0)) {
    throw new Error("no news source returned anything");
  }

  const seen = new Set();
  const candidates = [];
  for (const c of results.flat()) {
    if (c.published < cutoff) continue;
    if (!MLBB_TITLE.test(c.title) || HARD_EXCLUDE_GENERIC.test(c.title)) continue;
    const key = normTitle(c.title);
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(c);
  }
  candidates.sort((a, b) => b.published - a.published);

  const items = [];
  for (const c of candidates.slice(0, MAX_NEWS_ITEMS)) {
    const isTournament = TOURNAMENT_TITLE.test(c.title);
    items.push({
      title: c.title,
      body: isTournament
        ? `Tournament update from ${c.source || "the web"}. Open the article for full schedule, results, and standings.`
        : `MLBB news from ${c.source || "the web"}. Open the article for the full story.`,
      url: c.link,
      createdAt: c.published,
      source: c.source,
      type: isTournament ? "tournament" : "news",
    });
  }

  console.log(`[sync] news items parsed: ${items.length}`);
  return items;
}

// ---------------------------------------------------------------------
// 3. Merge + dedupe + push to RTDB (news, and hero tiers + patch notes from hero-meta.js)
// ---------------------------------------------------------------------
async function saveHeroMeta(meta) {
  await db.ref("metaHeroes").update(meta);
  await db.ref(`mplUpdates/${TIERLIST_KEY}`).set(tierListNews(meta.live));
  // Home shows the S+ and S heroes, unless an admin chose their own list
  const current = db.ref("metaHeroes/current");
  if ((await current.child("mode").once("value")).val() === "manual") {
    console.log("[sync] Home keeps the admin's own meta heroes");
  } else {
    await current.set({ ...topByRole(meta.live), mode: "auto", updatedAt: Date.now(), updatedBy: "system-auto" });
  }
  console.log(`[sync] saved ${meta.live.heroes.length} heroes and ${meta.patchList.length} patches (newest official ${meta.live.patch})`);
}

async function syncNews() {
  console.log("[sync] starting MLBB news sync (trusted news sites + MLBBDex heroes and patches)…");

  let metaError = null;
  const [newsItems, meta] = await Promise.all([
    fetchTournamentNews().catch((err) => {
      console.error("[sync] tournament news fetch error:", err.message);
      return [];
    }),
    fetchHeroMeta().catch((err) => {
      console.error("[sync] hero tiers and patch notes error:", err.message);
      metaError = err;
      return null;
    }),
  ]);

  if (DRY_RUN) {
    console.log(JSON.stringify({ newsItems, meta }, null, 2));
    if (metaError) throw metaError;
    return;
  }

  const updatesRef = db.ref("mplUpdates");
  const snap = await updatesRef.once("value");
  const existing = snap.exists() ? snap.val() : {};

  // Clean up:
  // - old "test" items
  // - tier lists pushed under random keys before TIERLIST_KEY existed
  //   (only once a fresh tier list is ready to replace them)
  // - news this sync posted that is older than NEWS_KEEP_DAYS (only when this
  //   run found fresh news, so a failed fetch never empties the feed).
  //   News an admin posted by hand is never touched.
  //   Auto-posted news from a publisher no longer on the trusted list goes too.
  const cutoff = Date.now() - NEWS_KEEP_DAYS * 24 * 60 * 60 * 1000;
  const trusted = new Set(TRUSTED_PUBLISHERS.map((p) => p.toLowerCase()));
  const cleanup = {};
  let stale = 0;
  let untrusted = 0;
  for (const [key, v] of Object.entries(existing || {})) {
    if (v?.type === "test" || v?.source === "debug") cleanup[key] = null;
    if (meta && v?.type === "tierlist" && key !== TIERLIST_KEY) {
      cleanup[key] = null;
    }
    const autoNews =
      newsItems.length &&
      v?.createdBy === "system-auto" &&
      v?.type !== "tierlist" &&
      !(key in cleanup);
    if (autoNews && (Number(v?.createdAt) || 0) < cutoff) {
      cleanup[key] = null;
      stale++;
    } else if (autoNews && !trusted.has(String(v?.source || "").toLowerCase())) {
      cleanup[key] = null;
      untrusted++;
    }
  }
  if (Object.keys(cleanup).length) {
    await updatesRef.update(cleanup);
    console.log(
      `[sync] removed ${Object.keys(cleanup).length} old items (${stale} news older than ${NEWS_KEEP_DAYS} days, ${untrusted} from publishers not on the list)`
    );
  }

  if (meta) await saveHeroMeta(meta);

  // News: dedupe by URL and title
  const existingUrls = new Set(
    Object.values(existing || {})
      .map((v) => v && v.url)
      .filter((u) => typeof u === "string")
  );
  const existingTitles = new Set(
    Object.values(existing || {})
      .map((v) => v && v.title)
      .filter((t) => typeof t === "string")
  );

  let created = 0;

  for (const item of newsItems) {
    if (existingTitles.has(item.title)) {
      console.log("[sync] skip (already exists):", item.title);
      continue;
    }
    if (existingUrls.has(item.url)) {
      console.log("[sync] skip (already exists):", item.url);
      continue;
    }

    const payload = {
      title: item.title,
      body: item.body,
      url: item.url,
      createdAt: item.createdAt,
      source: item.source,     // publisher name, e.g. "Hotspawn"
      type: item.type,         // "tournament" | "news"
      createdBy: "system-auto",
      createdByRole: "mplAdmin",
    };

    await updatesRef.push(payload);
    created++;
    console.log("[sync] added:", item.title, `(${item.type})`);
  }

  console.log(`[sync] done. New items created: ${created}`);

  // Nothing parsed at all: fail the run so it shows up in GitHub Actions,
  // instead of posting a placeholder into the live feed
  if (newsItems.length === 0 && !meta) {
    throw new Error("no news, hero tiers or patch notes could be read");
  }
  // The app keeps showing the last good tier list, but the run is marked as failed
  if (metaError) throw metaError;
}

syncNews()
  .then(() => {
    console.log("[sync] finished successfully");
    process.exit(0);
  })
  .catch((err) => {
    console.error("[sync] fatal error:", err);
    process.exit(1);
  });
