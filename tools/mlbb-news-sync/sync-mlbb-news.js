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

// ---------------------------------------------------------------------
// 2. Dot Esports – MPL / tournament news
// ---------------------------------------------------------------------
//
// We only keep articles that look related to MPL / tournaments:
//   - title or body contains MPL / M-Series / MSC / Championship / tournament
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

  $("article").each((i, el) => {
    // don’t spam, just take recent 8 max
    if (items.length >= 8) return;

    const $el = $(el);

    const title = cleanText(
      $el.find("h2, h3, .card__title, .c-card__title").first().text()
    );
    const body = cleanText(
      $el.find("p, .card__excerpt, .c-card__excerpt").first().text()
    );

    let href = $el.find("a").first().attr("href") || "";
    if (href && !href.startsWith("http")) {
      href = new URL(href, url).toString();
    }

    if (!title || !href) return;

    // Filter for MPL / tournament related content
    const tournamentRegex =
      /mpl|tournament|championship|worlds|m-series|msc|playoffs/i;

    if (!tournamentRegex.test(title) && !tournamentRegex.test(body)) {
      // not MPL / tournament related; skip
      return;
    }

    items.push({
      title,
      body: body || "Tournament update from Dot Esports.",
      url: href,
      createdAt: Date.now() - i * 1000,
      source: "dot-esports",
      type: "tournament", // mark clearly so app can filter later
    });
  });

  console.log(`[sync] Dot Esports tournament items parsed: ${items.length}`);
  return items;
}

// ---------------------------------------------------------------------
// 3. MLBB.GG – Hero tier list (homepage “Latest Tier List” preview)
// ---------------------------------------------------------------------
//
// NOTE: The /tierlist page itself is rendered client-side (HTML is just
// “Loading tier list…”), so we can’t see the full grid with fetch+cheerio.
// Instead we read the “Latest Tier List” block on the homepage, which
// contains something like:
//
//   SS Aamon Angela Cici Gloo ...
//   S  Estes Saber Obsidia Grock ...
//
// We parse that into tiers = { SS: [...], S: [...] } and save as one
// aggregated “tierlist” item in mplUpdates.
//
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

  // Find the section that contains "Latest Tier List"
  let $section = $("body")
    .find("*")
    .filter((_, el) => {
      const txt = cleanText($(el).text());
      return txt.includes("Latest Tier List");
    })
    .first();

  if (!$section.length) {
    console.log("[sync] mlbb.gg: could not locate 'Latest Tier List' section");
    return [];
  }

  // Get the full text of that section and slice down to just the tier text.
  let text = cleanText($section.text());

  // Start at the first "SS" or "S" occurrence (tier headers)
  let startIdx = text.indexOf("SS ");
  if (startIdx === -1) {
    startIdx = text.indexOf("S ");
  }
  if (startIdx === -1) {
    console.log("[sync] mlbb.gg tier parsing: no SS/S header found in section");
    return [];
  }

  text = text.slice(startIdx);

  // Stop before the next major block if present
  const stopMarkers = ["Hero Statistics", "Latest News"];
  for (const marker of stopMarkers) {
    const idx = text.indexOf(marker);
    if (idx !== -1) {
      text = text.slice(0, idx);
      break;
    }
  }

  // Clean extra words that aren't hero names or tier labels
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

    // Skip obvious non-hero junk just in case
    if (
      ["Next", "update", "in", "Latest", "Tier", "List", "View", "Full"].includes(
        token
      )
    ) {
      continue;
    }

    // Rough filter: hero-looking tokens (start with capital letter)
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

  // Build a compact body text for the card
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
    url: "https://mlbb.gg/tierlist", // send user to the full interactive list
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

  // we return as an array to match other fetchers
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
