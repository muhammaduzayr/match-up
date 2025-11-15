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
const HARD_INCLUDE_TOURNAMENT =
  /\b(mpl|msc|m[1-9]\b|world championship|esports world cup|ewc|playoffs?|regular season|wildcard|grand final|finals?|group stage)\b/i;

const HARD_EXCLUDE_GENERIC =
  /\b(code|codes|redeem|how to|guide|build|mechanics|change your name|hide history|emotes?|tier list)\b/i;

// ---------------------------------------------------------------------
// 2. Dot Esports – MPL / tournament news
// ---------------------------------------------------------------------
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

  // DotEsports doesn't always wrap posts in <article>, so we scan all <a>
  $("a[href*='/mobile-legends/']").each((i, el) => {
    if (items.length >= 10) return;

    const $a = $(el);
    let href = $a.attr("href") || "";
    if (!href) return;

    if (!href.startsWith("http")) {
      href = new URL(href, url).toString();
    }

    const title = cleanText($a.text());
    if (!title) return;

    const lowerTitle = title.toLowerCase();

    // Throw away obvious “guide / redeem code / how to” stuff
    if (HARD_EXCLUDE_GENERIC.test(lowerTitle)) return;

    // Only keep MPL / MSC / EWC / Worlds / playoffs style news
    if (!HARD_INCLUDE_TOURNAMENT.test(title)) return;

    // De-dupe on this page itself
    if (items.some((it) => it.url === href)) return;

    items.push({
      title,
      body:
        "Tournament update from Dot Esports. Open the article for full schedule, results, and standings.",
      url: href,
      createdAt: Date.now() - i * 1000,
      source: "dot-esports",
      type: "tournament",
    });
  });

  console.log(`[sync] Dot Esports tournament items parsed: ${items.length}`);
  return items;
}

// ---------------------------------------------------------------------
// 3. MLBB.GG – Hero tier list (homepage “Latest Tier List” preview)
// ---------------------------------------------------------------------
async function fetchMlbbGgTierList() {
  const url = "https://mlbb.gg/";
  console.log("[sync] fetching hero tier list from mlbb.gg homepage:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch mlbb.gg homepage: ${res.status} ${res.statusText}`
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  // 1) Find the element that contains the text "Latest Tier List"
  const $base = $("body")
    .find("*")
    .filter((_, el) => cleanText($(el).text()).includes("Latest Tier List"))
    .first();

  if (!$base.length) {
    console.log("[sync] mlbb.gg: could not locate 'Latest Tier List' element");
    return [];
  }

  // 2) Walk up the DOM to get a larger container that also includes the hero names
  let $section = $base;
  for (let i = 0; i < 3; i++) {
    const $parent = $section.parent();
    if (!$parent.length) break;

    const sectionTextLen = cleanText($section.text()).length;
    const parentTextLen = cleanText($parent.text()).length;

    // If parent has significantly more text, it's probably the whole block we want
    if (parentTextLen > sectionTextLen + 50) {
      $section = $parent;
    } else {
      break;
    }
  }

  let text = cleanText($section.text());

  // Remove some known junk around the tier list
  const stopMarkers = ["Hero Statistics", "Latest News"];
  for (const marker of stopMarkers) {
    const idx = text.indexOf(marker);
    if (idx !== -1) {
      text = text.slice(0, idx);
      break;
    }
  }

  text = text
    .replace(/View Full Tier List/gi, "")
    .replace(/Next update in:/gi, "")
    .replace(/\?/g, " ");

  const tokens = text.split(/\s+/).filter(Boolean);

  const tierLabels = new Set(["SS", "S", "A", "B", "C", "D"]);
  const tiers = {};
  let currentTier = null;

  for (const token of tokens) {
    if (tierLabels.has(token)) {
      currentTier = token;
      if (!tiers[currentTier]) tiers[currentTier] = [];
      continue;
    }

    if (!currentTier) continue;

    // Skip obvious non-hero words
    if (
      ["Latest", "Tier", "List", "Next", "update", "in", "View", "Full"].includes(
        token
      )
    ) {
      continue;
    }

    // Hero-like tokens: start with capital, letters / ' / -
    if (!/^[A-Z][a-zA-Z'.-]*$/.test(token)) continue;

    if (!tiers[currentTier].includes(token)) {
      tiers[currentTier].push(token);
    }
  }

  const tierKeys = Object.keys(tiers);
  if (tierKeys.length === 0) {
    console.log("[sync] mlbb.gg tier parsing produced 0 tiers");
    return [];
  }

  // Build short body text
  const summaryParts = [];
  for (const key of tierKeys.sort()) {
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
    url: "https://mlbb.gg/tierlist",
    createdAt: Date.now(),
    source: "mlbb-gg",
    type: "tierlist",
    tiers,
  };

  console.log(
    `[sync] mlbb.gg tier list parsed: ${tierKeys.length} tiers (${tierKeys.join(
      ", "
    )})`
  );

  return [item];
}

// ---------------------------------------------------------------------
// 4. Merge + dedupe + push to RTDB (Dot Esports + mlbb.gg)
// ---------------------------------------------------------------------
async function syncNews() {
  console.log("[sync] starting MLBB news sync (Dot Esports + mlbb.gg)…");

  const [dotItems, tierItems] = await Promise.all([
    fetchDotEsportsNews().catch((err) => {
      console.error("[sync] Dot Esports fetch error:", err.message);
      return [];
    }),
    fetchMlbbGgTierList().catch((err) => {
      console.error("[sync] mlbb.gg tierlist fetch error:", err.message);
      return [];
    }),
  ]);

  const allItems = [...dotItems, ...tierItems];

  if (allItems.length === 0) {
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
      type: item.type, // "tournament" | "tierlist" | "test"
      tiers: item.tiers || null, // only present for mlbb.gg tierlist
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
