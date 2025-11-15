// tools/mlbb-news-sync/sync-mlbb-news.js
import admin from "firebase-admin";
import * as cheerio from "cheerio";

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

// ---- 1. Firebase Admin init ----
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

const db = admin.database();

// Small helper to clean text snippets
function cleanText(str = "") {
  return str.replace(/\s+/g, " ").trim();
}

// Shared keyword filters so both sources behave consistently
const HARD_INCLUDE_TOURNAMENT = /\b(mpl|msc|m[1-9]\b|world championship|esports world cup|ewc|playoffs?|regular season|wildcard|grand final|finals?|group stage)\b/i;

// Things we *don’t* want showing up in your news feed
const HARD_EXCLUDE_GENERIC = /\b(code|codes|redeem|how to|guide|build|mechanics|change your name|hide history|emotes?|tier list)\b/i;

// ---------------------------------------------------------------------
// 2. Dot Esports – MPL / tournament news
// ---------------------------------------------------------------------
//
// We hit the MLBB category page and only keep clearly MPL / tournament
// articles (MPL, MSC, World Championship, EWC, etc.)
//
async function fetchDotEsportsNews() {
  const url = "https://dotesports.com/mobile-legends";
  console.log("[sync] fetching Dot Esports MLBB news from:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch Dot Esports MLBB news: ${res.status} ${res.statusText}`
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];

  // Strategy:
  //  - Scan all <a> tags that look like MLBB article links
  //  - Use text filters to keep only MPL / MSC / WC tournament stuff
  $("a[href*='/mobile-legends/']").each((i, el) => {
    if (items.length >= 8) return; // don’t spam, keep it tight

    const $a = $(el);
    let href = $a.attr("href") || "";
    if (!href) return;

    // Fully qualify URL if relative
    if (!href.startsWith("http")) {
      href = new URL(href, url).toString();
    }

    const title = cleanText($a.text());
    if (!title) return;

    const lowerTitle = title.toLowerCase();

    // Hard exclude obvious non-news / guide / codes articles
    if (HARD_EXCLUDE_GENERIC.test(lowerTitle)) return;

    // Require strong tournament keywords
    if (!HARD_INCLUDE_TOURNAMENT.test(title)) return;

    // Very small chance of duplicates on the same page, so dedupe by URL
    if (items.some((it) => it.url === href)) return;

    items.push({
      title,
      body: "Tournament update from Dot Esports. Open the article for full schedule, results, and standings.",
      url: href,
      createdAt: Date.now() - i * 1000, // just for ordering
      source: "dot-esports",
      type: "tournament",
    });
  });

  console.log(`[sync] Dot Esports tournament items parsed: ${items.length}`);
  return items;
}

// ---------------------------------------------------------------------
// 3. MLBB.gg – MPL / tournament news
// ---------------------------------------------------------------------
//
// We use the MLBB.gg homepage “Latest News” section, then follow each
// /news/{id} link and grab a short summary from the article body.
// Again, we only keep MPL / tournament-style posts.
// 
async function fetchMlbbGgNews() {
  const url = "https://mlbb.gg/";
  console.log("[sync] fetching MLBB.gg news from:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch MLBB.gg homepage: ${res.status} ${res.statusText}`
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];

  // Look for links like /news/173 in the Latest News section
  $("a[href^='/news/']").each((i, el) => {
    if (items.length >= 6) return;

    const $a = $(el);
    let href = $a.attr("href") || "";
    if (!href) return;

    if (!href.startsWith("http")) {
      href = new URL(href, url).toString();
    }

    const fullText = cleanText($a.text());
    if (!fullText) return;

    // "Esports News Insight: MPL ID S16 Update ... Added 3 weeks ago Read"
    // -> strip "Added X ago Read"
    let title = fullText.split(/Added/i)[0].trim();
    if (!title) {
      title = fullText.replace(/Read$/i, "").trim();
    }
    if (!title) return;

    const lowerTitle = title.toLowerCase();

    // Same hard exclude as Dot Esports
    if (HARD_EXCLUDE_GENERIC.test(lowerTitle)) return;

    // Only accept clearly tournament-related pieces (MPL / MSC etc.)
    if (!HARD_INCLUDE_TOURNAMENT.test(title)) return;

    items.push({ href, title });
  });

  // For each candidate news link, open the article and take first 2–3 paragraphs
  const detailedItems = [];
  for (let i = 0; i < items.length; i++) {
    const { href, title } = items[i];
    let body = "";

    try {
      const articleRes = await fetch(href);
      if (!articleRes.ok) {
        console.warn(
          "[sync] MLBB.gg article fetch failed:",
          href,
          articleRes.status,
          articleRes.statusText
        );
      } else {
        const articleHtml = await articleRes.text();
        const $$ = cheerio.load(articleHtml);

        const paragraphs = [];
        $$("p").each((_, p) => {
          const txt = cleanText($$(p).text());
          if (txt) paragraphs.push(txt);
        });

        body =
          paragraphs.slice(0, 3).join(" ") ||
          "Tournament update from MLBB.gg. Open the article for full details.";
      }
    } catch (err) {
      console.warn("[sync] MLBB.gg article fetch error:", err.message);
      body =
        "Tournament update from MLBB.gg. Open the article for full details.";
    }

    detailedItems.push({
      title,
      body,
      url: href,
      createdAt: Date.now() - i * 1000,
      source: "mlbb-gg",
      type: "tournament",
    });
  }

  console.log(
    `[sync] MLBB.gg tournament items parsed: ${detailedItems.length}`
  );
  return detailedItems;
}

// ---------------------------------------------------------------------
// 4. Merge + dedupe + push to RTDB (Dot Esports + MLBB.gg only)
// ---------------------------------------------------------------------
async function syncNews() {
  console.log("[sync] starting MLBB news sync (Dot Esports + MLBB.gg)…");

  const [dotItems, mlbbGgItems] = await Promise.all([
    fetchDotEsportsNews().catch((err) => {
      console.error("[sync] Dot Esports fetch error:", err.message);
      return [];
    }),
    fetchMlbbGgNews().catch((err) => {
      console.error("[sync] MLBB.gg fetch error:", err.message);
      return [];
    }),
  ]);

  const allItems = [...dotItems, ...mlbbGgItems];

  if (allItems.length === 0) {
    // still keep the safety test item
    const testRef = db.ref("mplUpdates").push();
    await testRef.set({
      title: "Test sync from GitHub Actions",
      body: "If you see this, the backend pipeline and DB path are working.",
      url: "https://example.com/test-sync",
      createdAt: Date.now(),
      source: "debug",
      type: "test",
      createdBy: "system-auto",
      createdByRole: "mplAdmin",
    });
    console.log("[sync] wrote test item because no real items were parsed");
    return;
  }

  // dedupe by URL
  const snap = await db.ref("mplUpdates").once("value");
  const existing = snap.exists() ? snap.val() : {};
  const existingUrls = new Set(
    Object.values(existing || {})
      .map((v) => v && v.url)
      .filter((u) => typeof u === "string")
  );

  const updatesRef = db.ref("mplUpdates");
  let created = 0;

  for (const item of allItems) {
    if (existingUrls.has(item.url)) {
      console.log("[sync] skip (already exists):", item.url);
      continue;
    }

    const payload = {
      title: item.title,
      body: item.body,
      url: item.url,
      createdAt: item.createdAt,
      source: item.source, // "dot-esports" | "mlbb-gg"
      type: item.type, // currently always "tournament" (plus legacy "test")
      tiers: item.tiers || null, // kept for backward-compat, but will be null
      createdBy: "system-auto",
      createdByRole: "mplAdmin",
    };

    await updatesRef.push(payload);
    created++;
    console.log("[sync] added:", item.title, `(${item.type})`);
  }

  console.log(`[sync] done. New items created: ${created}`);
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
