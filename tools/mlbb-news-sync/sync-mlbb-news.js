// tools/mlbb-news-sync/sync-mlbb-news.js
import admin from "firebase-admin";
import * as cheerio from "cheerio";

// ---- Polyfill File (for extra safety) ----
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

// ---- 2. Fetch patch notes from MLBB Wiki ----
async function fetchWikiPatchNotes() {
  const url = "https://mobile-legends.fandom.com/wiki/Patch_Notes";
  console.log("[sync] fetching patch notes from:", url);

  const res = await fetch(url); // Node 20 built-in fetch
  if (!res.ok) {
    throw new Error(
      `Failed to fetch wiki patch notes: ${res.status} ${res.statusText}`
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];
  const $content = $(".mw-parser-output");

  $content.find("h2 .mw-headline").each((i, el) => {
    if (items.length >= 5) return;

    const $headline = $(el);
    const title = $headline.text().trim();
    if (!title) return;

    const sectionId = $headline.attr("id");
    let href = url;
    if (sectionId) {
      href = `${url}#${sectionId}`;
    }

    let body = "";
    let $p = $headline.parent().next();
    while ($p.length && !$p.is("p")) {
      $p = $p.next();
    }
    if ($p.length) {
      body = $p.text().trim();
    }

    // ⬇️ B-format extras added: category + tags
    items.push({
      title,
      body,
      url: href,
      createdAt: Date.now(),
      source: "mlbb-wiki",
      type: "patch",
      category: "patch-notes",
      tags: ["patch", "patch-notes", "update"],
    });
  });

  console.log(`[sync] wiki patch notes parsed: ${items.length}`);
  return items;
}

// ---- 3. Fetch MLBB news from ONE Esports ----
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

  $("article, .card-article, .post-card").each((i, el) => {
    if (items.length >= 5) return;

    const $el = $(el);

    const title =
      $el.find("h2, h3, .card-title, .post-title").first().text().trim() || "";

    let body =
      $el.find("p, .card-excerpt, .post-excerpt").first().text().trim() || "";

    let href = $el.find("a").first().attr("href") || "";
    if (href && !href.startsWith("http")) {
      href = "https://www.oneesports.gg" + href;
    }

    if (!title || !href) return;

    // ⬇️ B-format extras added: category + tags
    items.push({
      title,
      body,
      url: href,
      createdAt: Date.now(),
      source: "one-esports",
      type: "news", // keep existing logic
      category: "hero-meta",
      tags: ["hero", "meta", "analysis"],
    });
  });

  console.log(`[sync] ONE Esports news parsed: ${items.length}`);
  return items;
}

// ---- 4. Merge + dedupe + push to RTDB ----
async function syncNews() {
  console.log("[sync] starting MLBB news sync (wiki + oneesports)…");

  const [wikiItems, esportsItems] = await Promise.all([
    fetchWikiPatchNotes().catch((err) => {
      console.error("[sync] wiki fetch error:", err.message);
      return [];
    }),
    fetchOneEsportsNews().catch((err) => {
      console.error("[sync] oneesports fetch error:", err.message);
      return [];
    }),
  ]);

  const allItems = [...wikiItems, ...esportsItems];

  // If nothing parsed, still write a simple test item
  if (allItems.length === 0) {
    const testRef = db.ref("mplUpdates").push();
    await testRef.set({
      title: "Test sync from GitHub Actions",
      body: "If you see this, the backend pipeline and DB path are working.",
      url: "https://example.com/test-sync",
      createdAt: Date.now(),
      source: "debug",
      type: "test",
      category: "debug",
      tags: ["debug"],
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
      // ⬇️ new B-format fields copied through
      category: item.category || null,
      tags: item.tags || [],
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
