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
// 3. MLBB.GG – Hero tier list from /tierlist (using <img alt>)
// ---------------------------------------------------------------------
//
// We load https://mlbb.gg/tierlist and:
//
//  - Find elements whose text is exactly "SS", "S", "A", "B", "C", "D"
//  - For each label, walk up the DOM a few levels to find a container
//    that has several hero images.
//  - Inside that container we read img[alt] and treat alt as hero name.
//
async function fetchMlbbGgTierList() {
  const url = "https://mlbb.gg/tierlist";
  console.log("[sync] fetching hero tier list from mlbb.gg:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch mlbb.gg tier list: ${res.status} ${res.statusText}`
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const tierLabels = ["SS", "S", "A", "B", "C", "D"];
  const tiers = {};

  // helper: given a node that contains the tier label text, walk up to
  // find a parent containing multiple hero images
  function findTierContainer($labelEl) {
    let $node = $labelEl;
    for (let depth = 0; depth < 5; depth++) {
      const $parent = $node.parent();
      if (!$parent.length) break;

      const imgCount = $parent.find("img[alt]").length;
      if (imgCount >= 3) {
        return $parent;
      }
      $node = $parent;
    }
    return null;
  }

  for (const label of tierLabels) {
    // Find elements whose text is exactly the label ("SS", "S", ...)
    const $candidates = $("*").filter((_, el) => {
      const txt = cleanText($(el).text());
      return txt === label;
    });

    if (!$candidates.length) {
      console.log(`[sync] mlbb.gg: no explicit header found for tier ${label}`);
      continue;
    }

    let heroes = new Set();

    $candidates.each((_, el) => {
      const $el = $(el);
      const $container = findTierContainer($el);
      if (!$container) return;

      $container.find("img[alt]").each((__, img) => {
        const altRaw = $(img).attr("alt") || "";
        const alt = cleanText(altRaw);
        if (!alt) return;

        // alt might be "Aamon", or "Aamon Icon" etc.
        // take first word that looks like a hero name
        const parts = alt.split(/\s+/);
        const maybeName = parts[0];
        if (/^[A-Z][a-zA-Z'.-]*$/.test(maybeName)) {
          heroes.add(maybeName);
        }
      });
    });

    if (heroes.size > 0) {
      tiers[label] = Array.from(heroes);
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
    url,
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
