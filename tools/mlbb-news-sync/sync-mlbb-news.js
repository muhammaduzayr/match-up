// tools/mlbb-news-sync/sync-mlbb-news.js
import admin from "firebase-admin";
import * as cheerio from "cheerio";

// ---- Polyfill File (for extra safety on Node) ----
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

// ---------------------------------------------------------------------
// 2. Fetch patch notes from Liquipedia (Mode 2, type = "patch")
// ---------------------------------------------------------------------
//
// NOTE: Liquipedia’s HTML can change. This code aims to:
//  - Hit a “patch notes” index page
//  - Grab the first few links that look like patch notes
//  - Store them in mplUpdates with type: "patch"
//
// If you find a better / more specific Liquipedia URL for MLBB patches,
// just update LIQUIPEDIA_PATCH_URL accordingly and tweak selectors.
//
const LIQUIPEDIA_PATCH_URL =
  "https://liquipedia.net/mobilelegends/Patch_notes";

async function fetchLiquipediaPatchNotes() {
  const url = LIQUIPEDIA_PATCH_URL;
  console.log("[sync] fetching patch notes from Liquipedia:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch Liquipedia patch notes: ${res.status} ${res.statusText}`
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];

  // We look inside the main content and collect links that *look* like patch pages.
  // This is intentionally broad so it survives layout changes.
  const $content = $("#mw-content-text, #bodyContent, .mw-body");

  const seen = new Set();

  $content
    .find('a[href*="Patch"], a[href*="patch"], a[href*="Update"], a[href*="update"]')
    .each((i, el) => {
      if (items.length >= 5) return; // only grab a handful

      const $a = $(el);
      let title = $a.text().trim();
      if (!title) return;

      let href = $a.attr("href") || "";
      if (!href) return;

      // Skip duplicate links
      const key = title + "|" + href;
      if (seen.has(key)) return;
      seen.add(key);

      // Make href absolute
      if (!href.startsWith("http")) {
        href = new URL(href, url).toString();
      }

      // Short generic body – we’re not going deep into each patch page here
      const body = `Patch notes: ${title}. Open the link for full details.`;

      items.push({
        title,
        body,
        url: href,
        createdAt: Date.now(),
        source: "liquipedia",
        type: "patch",
      });
    });

  console.log(`[sync] Liquipedia patch items parsed: ${items.length}`);
  return items;
}

// ---------------------------------------------------------------------
// 3. Fetch MLBB hero/meta news from ONE Esports via RSS (Strategy A)
// ---------------------------------------------------------------------
//
// We treat these as meta/hero-related updates. Everything still lands in
// `mplUpdates`, but we label them as type: "hero-meta" so the app can
// filter or style them differently later.
//
const ONE_ESPORTS_RSS_URL =
  "https://www.oneesports.gg/mobile-legends/feed/";

async function fetchOneEsportsHeroNews() {
  const url = ONE_ESPORTS_RSS_URL;
  console.log("[sync] fetching ONE Esports RSS from:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch ONE Esports RSS: ${res.status} ${res.statusText}`
    );
  }

  const xml = await res.text();
  const $ = cheerio.load(xml, { xmlMode: true });

  const items = [];

  $("channel > item").each((i, el) => {
    if (items.length >= 8) return; // grab a handful of latest posts

    const $el = $(el);

    const title =
      $el.find("title").first().text().trim().replace(/\s+/g, " ") || "";
    let body =
      $el.find("description").first().text().trim().replace(/\s+/g, " ") || "";
    const link = $el.find("link").first().text().trim();

    if (!title || !link) return;

    // Shorten the body a bit
    if (body.length > 260) {
      body = body.slice(0, 257) + "...";
    }

    const pubDate = $el.find("pubDate").first().text().trim();
    const createdAt = pubDate ? Date.parse(pubDate) || Date.now() : Date.now();

    items.push({
      title,
      body: body || "Hero/meta update from ONE Esports.",
      url: link,
      createdAt,
      source: "one-esports",
      // IMPORTANT: we mark these as hero/meta so you can
      // show them in the “hero meta” section in-app later.
      type: "hero-meta",
    });
  });

  console.log(`[sync] ONE Esports RSS items parsed: ${items.length}`);
  return items;
}

// ---------------------------------------------------------------------
// 4. Merge + dedupe + push to RTDB (Mode 2 aggregator)
// ---------------------------------------------------------------------
async function syncNews() {
  console.log(
    "[sync] starting MLBB news sync (Liquipedia patch notes + ONE Esports RSS)…"
  );

  const [patchItems, heroNewsItems] = await Promise.all([
    fetchLiquipediaPatchNotes().catch((err) => {
      console.error("[sync] Liquipedia fetch error:", err.message);
      return [];
    }),
    fetchOneEsportsHeroNews().catch((err) => {
      console.error("[sync] ONE Esports fetch error:", err.message);
      return [];
    }),
  ]);

  const allItems = [...patchItems, ...heroNewsItems];

  if (allItems.length === 0) {
    // Nothing parsed – keep the old safety behaviour: write a single test item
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

  // Deduplicate by URL so we don’t spam MPL updates with the same link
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
      source: item.source,
      type: item.type, // "patch" or "hero-meta"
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
