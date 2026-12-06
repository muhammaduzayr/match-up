// tools/mlbb-news-sync/sync-mlbb-news.js
import admin from "firebase-admin";
import * as cheerio from "cheerio";
import puppeteer from "puppeteer";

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
const TIERLIST_KEY = "tierlist-mlbb-gg";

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

// How many news items one run adds at most, and how far back it looks
const MAX_NEWS_ITEMS = 15;
const NEWS_WINDOW = "7d";
// Auto-posted news older than this is removed, so the feed stays current
const NEWS_KEEP_DAYS = 30;

// Title must be about MLBB ("MPL" alone also matches Medibank, cricket, airports)
const MLBB_TITLE =
  /\b(mobile legends|mlbb|mpl (id|ph|my|sg|kh|mena|indonesia|philippines|malaysia|singapore|cambodia)|msc|mwi)\b/i;

const TOURNAMENT_TITLE =
  /\b(mpl|msc|mwi|m[1-9]|world championship|esports world cup|ewc|playoffs?|regular season|wildcard|grand final|finals?|group stage|tournament|season \d+)\b/i;

const HARD_EXCLUDE_GENERIC =
  /\b(code|codes|redeem|how to|guide|build|mechanics|change your name|hide history|emotes?|tier list|free accounts?|photos|wallpapers?|live score)\b/i;

// Publishers that are stat pages, video or SEO filler, not news articles
const BLOCKED_SOURCES = /^(youtube|esports charts|vcgamers|gosugamers|tradingview)$/i;

// ---------------------------------------------------------------------
// 2. Google News RSS – latest MLBB news (tournaments, events, updates)
// (ONE Esports, Dot Esports, esports.gg and Reddit all sit behind a
// Cloudflare bot check and return 403 to scripts, so Google News is the
// aggregator that still reaches them)
// ---------------------------------------------------------------------
async function fetchTournamentNews() {
  const q = '"Mobile Legends" OR MLBB OR "MPL ID" OR "MPL PH" OR "MPL MY"';
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
    q
  )}+when:${NEWS_WINDOW}&hl=en-MY&gl=MY&ceid=MY:en`;
  console.log("[sync] fetching latest MLBB news from Google News RSS");

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch Google News RSS: ${res.status} ${res.statusText}`
    );
  }

  const $ = cheerio.load(await res.text(), { xmlMode: true });
  const candidates = [];

  $("item").each((_, el) => {
    const $it = $(el);
    const source = cleanText($it.find("source").text());
    let title = cleanText($it.find("title").text());
    // Google appends " - Publisher" to titles
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(source.length + 3)).trim();
    }
    const link = cleanText($it.find("link").text());
    const published = Date.parse($it.find("pubDate").text());
    if (!title || !link || !Number.isFinite(published)) return;

    if (BLOCKED_SOURCES.test(source)) return;
    if (!MLBB_TITLE.test(title)) return;
    if (HARD_EXCLUDE_GENERIC.test(title)) return;

    candidates.push({ title, source, link, published });
  });

  // Google returns results by relevance, not date: newest first
  candidates.sort((a, b) => b.published - a.published);

  const items = [];
  for (const c of candidates) {
    if (items.length >= MAX_NEWS_ITEMS) break;
    const key = c.title.toLowerCase();
    if (items.some((it) => it.url === c.link || it.title.toLowerCase() === key)) {
      continue;
    }
    const isTournament = TOURNAMENT_TITLE.test(c.title);
    items.push({
      title: c.title,
      body: isTournament
        ? `Tournament update from ${c.source || "the web"}. Open the article for full schedule, results, and standings.`
        : `MLBB news from ${c.source || "the web"}. Open the article for the full story.`,
      url: c.link,
      createdAt: c.published,
      source: c.source || "Google News",
      type: isTournament ? "tournament" : "news",
    });
  }

  console.log(`[sync] news items parsed: ${items.length}`);
  return items;
}

// ---------------------------------------------------------------------
// 3. MLBB.GG – Hero tier list using Puppeteer (real browser DOM)
// ---------------------------------------------------------------------
async function fetchMlbbGgTierList() {
  const url = "https://mlbb.gg/tierlist";
  console.log("[sync] fetching hero tier list from mlbb.gg with Puppeteer:", url);

  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();

    await page.goto(url, {
      waitUntil: "networkidle0",
      timeout: 60000,
    });

    // Each tier row is: <div><div><h2>Tier SS</h2></div> ...hero name cells... </div>
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("h2")].some((h) =>
          /^Tier (SS|S|A|B|C|D)$/.test((h.textContent || "").trim())
        ),
      { timeout: 15000 }
    );

    const tiers = await page.evaluate(() => {
      const tiers = {};
      const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

      for (const h2 of document.querySelectorAll("h2")) {
        const m = clean(h2.textContent).match(/^Tier (SS|S|A|B|C|D)$/);
        if (!m) continue;
        const labelBox = h2.parentElement;
        const row = labelBox?.parentElement;
        if (!row) continue;

        // hero names are the leaf text elements in the row, outside the label
        const heroSet = new Set();
        for (const el of row.querySelectorAll("*")) {
          if (labelBox.contains(el) || el.children.length) continue;
          const txt = clean(el.textContent);
          if (txt && txt.length <= 30 && /^[A-Z]/.test(txt)) heroSet.add(txt);
        }
        if (heroSet.size) tiers[m[1]] = Array.from(heroSet);
      }

      return tiers;
    });

    const tierKeys = Object.keys(tiers);
    if (!tierKeys.length) {
      console.log("[sync] mlbb.gg tier parsing produced 0 tiers");
      return [];
    }

    console.log(
      `[sync] mlbb.gg tier list parsed: ${tierKeys.length} tiers (${tierKeys.join(
        ", "
      )})`
    );

    const summaryParts = [];
    const order = ["SS", "S", "A", "B", "C", "D"];
    for (const key of tierKeys.sort((a, b) => order.indexOf(a) - order.indexOf(b))) {
      const heroes = tiers[key];
      if (!heroes || !heroes.length) continue;
      summaryParts.push(
        `${key} Tier: ${heroes
          .slice(0, 8)
          .join(", ")}${heroes.length > 8 ? "…" : ""}`
      );
    }

    const body =
      summaryParts.join(" | ") ||
      "Current MLBB hero tier list from mlbb.gg. Open the link for full details.";

    const item = {
      title: "Hero Tier List (mlbb.gg latest)",
      body,
      url,
      createdAt: Date.now(),
      source: "mlbb-gg",
      type: "tierlist",
      tiers,
    };

    return [item];
  } catch (err) {
    console.error("[sync] mlbb.gg tierlist fetch error inside function:", err);
    return [];
  } finally {
    await browser.close();
  }
}

// ---------------------------------------------------------------------
// 4. Merge + dedupe + push to RTDB (news + mlbb.gg tier list)
// ---------------------------------------------------------------------
async function syncNews() {
  console.log("[sync] starting MLBB news sync (Google News + mlbb.gg)…");

  const [newsItems, tierItems] = await Promise.all([
    fetchTournamentNews().catch((err) => {
      console.error("[sync] tournament news fetch error:", err.message);
      return [];
    }),
    fetchMlbbGgTierList().catch((err) => {
      console.error("[sync] mlbb.gg tierlist fetch error:", err.message);
      return [];
    }),
  ]);

  if (DRY_RUN) {
    console.log(JSON.stringify({ newsItems, tierItems }, null, 2));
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
  const cutoff = Date.now() - NEWS_KEEP_DAYS * 24 * 60 * 60 * 1000;
  const cleanup = {};
  let stale = 0;
  for (const [key, v] of Object.entries(existing || {})) {
    if (v?.type === "test" || v?.source === "debug") cleanup[key] = null;
    if (tierItems.length && v?.type === "tierlist" && key !== TIERLIST_KEY) {
      cleanup[key] = null;
    }
    if (
      newsItems.length &&
      v?.createdBy === "system-auto" &&
      v?.type !== "tierlist" &&
      !(key in cleanup) &&
      (Number(v?.createdAt) || 0) < cutoff
    ) {
      cleanup[key] = null;
      stale++;
    }
  }
  if (Object.keys(cleanup).length) {
    await updatesRef.update(cleanup);
    console.log(
      `[sync] removed ${Object.keys(cleanup).length} old items (${stale} news older than ${NEWS_KEEP_DAYS} days)`
    );
  }

  // Tier list: overwrite in place so it actually refreshes
  for (const item of tierItems) {
    await updatesRef.child(TIERLIST_KEY).set({
      title: item.title,
      body: item.body,
      url: item.url,
      createdAt: item.createdAt,
      source: item.source,
      type: item.type,
      tiers: item.tiers || null,
      createdBy: "system-auto",
      createdByRole: "mplAdmin",
    });
    console.log("[sync] tier list updated");
  }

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
  if (newsItems.length === 0 && tierItems.length === 0) {
    throw new Error("no news or tier list items could be parsed");
  }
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
