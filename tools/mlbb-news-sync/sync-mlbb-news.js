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
// 3. mlbb.io – Hero tier list
// ---------------------------------------------------------------------
//
// We hit https://mlbb.io/hero-tier and try to extract tier groups.
// Result is stored as a single aggregated “tierlist” item in mplUpdates.
//
async function fetchMlbbIoTierList() {
  const url = "https://mlbb.io/hero-tier";
  console.log("[sync] fetching hero tier list from mlbb.io:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch mlbb.io tier list: ${res.status} ${res.statusText}`
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const tiers = {}; // { S: [...heroes], A: [...], ... }

  // Strategy:
  //  - look for headings containing "Tier" (e.g. "S Tier", "A Tier")
  //  - from that heading, read until next heading
  //  - collect hero names from links / spans / list items
  $("h1, h2, h3, h4, h5").each((_, el) => {
    const title = cleanText($(el).text());
    const tierMatch = title.match(/^([SABCDE])\s*[- ]?\s*Tier/i);
    if (!tierMatch) return;

    const tierKey = tierMatch[1].toUpperCase(); // "S", "A", ...

    const heroes = new Set();

    let $node = $(el).next();
    while (
      $node.length &&
      !$node.is("h1, h2, h3, h4, h5") // stop when next heading
    ) {
      // gather any hero-like text from links, spans, list items
      $node.find("a, span, li").each((__, sub) => {
        const txt = cleanText($(sub).text());
        if (!txt) return;

        // basic filter to avoid words like "Tier", "Heroes", etc.
        if (/tier|hero|list|role|laner|support|tank/i.test(txt)) return;

        // keep words that look like hero names (start with capital)
        const parts = txt.split(/[,&/]/);
        for (const part of parts) {
          const name = part.trim();
          if (!name) continue;
          if (!/^[A-Z][a-zA-Z'.\- ]+$/.test(name)) continue;
          heroes.add(name);
        }
      });

      $node = $node.next();
    }

    if (heroes.size > 0) {
      tiers[tierKey] = Array.from(heroes);
    }
  });

  const tierKeys = Object.keys(tiers);
  if (tierKeys.length === 0) {
    console.log("[sync] mlbb.io tier parsing produced 0 tiers");
    return [];
  }

  // Build a compact body text for the card
  const summaryParts = [];
  for (const key of tierKeys.sort()) {
    const heroes = tiers[key];
    if (!heroes || !heroes.length) continue;
    summaryParts.push(`${key} Tier: ${heroes.slice(0, 8).join(", ")}${heroes.length > 8 ? "…" : ""}`);
  }
  const body =
    summaryParts.join(" | ") ||
    "Current MLBB hero tier list from mlbb.io. Open the link for full details.";

  const item = {
    title: "Hero Tier List (mlbb.io)",
    body,
    url,
    createdAt: Date.now(),
    source: "mlbb-io",
    type: "tierlist",
    tiers,
  };

  console.log(
    `[sync] mlbb.io tier list parsed: ${tierKeys.length} tiers (${tierKeys.join(
      ", "
    )})`
  );

  // we return as an array to match other fetchers
  return [item];
}

// ---------------------------------------------------------------------
// 4. Merge + dedupe + push to RTDB (only Dot Esports + mlbb.io)
// ---------------------------------------------------------------------
async function syncNews() {
  console.log("[sync] starting MLBB news sync (Dot Esports + mlbb.io)…");

  const [dotItems, tierItems] = await Promise.all([
    fetchDotEsportsNews().catch((err) => {
      console.error("[sync] Dot Esports fetch error:", err.message);
      return [];
    }),
    fetchMlbbIoTierList().catch((err) => {
      console.error("[sync] mlbb.io fetch error:", err.message);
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
      source: item.source,   // "dot-esports" | "mlbb-io"
      type: item.type,       // "tournament" | "tierlist"
      tiers: item.tiers || null, // only present for mlbb.io tierlist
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
