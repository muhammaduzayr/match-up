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

// ---- 2. Fetch patch notes from Fandom (Patch Notes page) ----
async function fetchFandomPatchNotes() {
  const url = "https://mobile-legends.fandom.com/wiki/Patch_notes";
  console.log("[sync] fetching patch notes from:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch Fandom patch notes: ${res.status} ${res.statusText}`
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const results = [];

  // Main article content
  const $content = $("#mw-content-text");
  if (!$content.length) {
    console.log("[sync] Fandom: #mw-content-text not found");
    return results;
  }

  const blocks = $content.children().toArray();
  let current = null;

  for (const el of blocks) {
    const tag = el.tagName?.toLowerCase?.() || "";
    const text = cleanText($(el).text());

    if (!text) continue;

    // New patch header: "Patch Notes 1.9.68 (2025-04-22)"
    if (/^patch notes/i.test(text)) {
      // Push previous patch first
      if (current) {
        results.push(current);
      }

      const m = text.match(/^Patch Notes\s+([^\(]+)\s*\(([^)]+)\)/i);

      current = {
        title: text,
        patchVersion: m ? cleanText(m[1]) : "",
        patchDate: m ? cleanText(m[2]) : "",
        summary: "",
      };
      continue;
    }

    // Horizontal rule / separator means patch section is done
    if (current && (tag === "hr" || text === "* * *")) {
      continue;
    }

    // First non-empty paragraph / bullet after header becomes summary
    if (current && !current.summary) {
      current.summary = text;
    }
  }

  if (current) {
    results.push(current);
  }

  // Convert to mplUpdates items (take newest 5)
  const now = Date.now();
  const items = results.slice(0, 5).map((p, idx) => ({
    title: p.title || `Patch Notes (Fandom) #${idx + 1}`,
    body: p.summary || "Patch notes update.",
    url, // single page, we link to the main patch notes page
    createdAt: now - idx * 1000, // slightly offset so order is stable
    source: "mlbb-wiki",
    type: "patch",
    patchVersion: p.patchVersion,
    patchDate: p.patchDate,
  }));

  console.log(`[sync] Fandom patch notes parsed: ${items.length}`);
  return items;
}

// ---- 3. Fetch MLBB news from ONE Esports (all categories) ----
async function fetchOneEsportsNews() {
  const url = "https://www.oneesports.gg/mobile-legends/";
  console.log("[sync] fetching news from:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch ONE Esports news: ${res.status} ${res.statusText}`
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];

  // Generic selectors so we survive layout changes a bit better
  $("article, .card-article, .post-card").each((i, el) => {
    if (items.length >= 8) return; // grab latest 8 articles max

    const $el = $(el);

    const title = cleanText(
      $el.find("h2, h3, .card-title, .post-title").first().text()
    );

    const body = cleanText(
      $el.find("p, .card-excerpt, .post-excerpt").first().text()
    );

    let href = $el.find("a").first().attr("href") || "";
    if (href && !href.startsWith("http")) {
      href = "https://www.oneesports.gg" + href;
    }

    if (!title || !href) return;

    items.push({
      title,
      body,
      url: href,
      createdAt: Date.now() - i * 1000,
      source: "one-esports",
      type: "news", // hero guides / patch analysis / etc – all under "news"
    });
  });

  console.log(`[sync] ONE Esports news parsed: ${items.length}`);
  return items;
}

// ---- 4. Merge + dedupe + push to RTDB ----
async function syncNews() {
  console.log("[sync] starting MLBB news sync (wiki + oneesports)…");

  const [wikiItems, esportsItems] = await Promise.all([
    fetchFandomPatchNotes().catch((err) => {
      console.error("[sync] Fandom fetch error:", err.message);
      return [];
    }),
    fetchOneEsportsNews().catch((err) => {
      console.error("[sync] ONE Esports fetch error:", err.message);
      return [];
    }),
  ]);

  const allItems = [...wikiItems, ...esportsItems];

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
      type: item.type,
      patchVersion: item.patchVersion || null,
      patchDate: item.patchDate || null,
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
