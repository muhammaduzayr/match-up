// tools/mlbb-news-sync/sync-mlbb-news.js
import admin from "firebase-admin";
import fetch from "node-fetch";
import * as cheerio from "cheerio";

/**
 * 1. Firebase Admin init
 */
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

/**
 * 2. Fetch patch notes from MLBB Wiki (Fandom)
 *    Source: https://mobile-legends.fandom.com/wiki/Patch_Notes
 *
 * NOTE: HTML structure can change. If parsing returns 0 items,
 *       open the page in a browser, inspect the DOM and tweak selectors.
 */
async function fetchWikiPatchNotes() {
  const url = "https://mobile-legends.fandom.com/wiki/Patch_Notes";
  console.log("[sync] fetching patch notes from:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch wiki patch notes: ${res.status} ${res.statusText}`);
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];

  // Grab the main content container
  const $content = $(".mw-parser-output");

  // Simple strategy:
  // - find the first few <h2> headings for patches
  // - use heading text as title
  // - grab the first paragraph after each heading as body
  $content.find("h2 .mw-headline").each((i, el) => {
    if (items.length >= 5) return; // limit to 5 latest patch notes

    const $headline = $(el);
    const title = $headline.text().trim();
    if (!title) return;

    const sectionId = $headline.attr("id");
    let href = url;
    if (sectionId) {
      href = `${url}#${sectionId}`;
    }

    // Find first paragraph after the heading
    let body = "";
    let $p = $headline.parent().next();
    while ($p.length && !$p.is("p")) {
      $p = $p.next();
    }
    if ($p.length) {
      body = $p.text().trim();
    }

    items.push({
      title,
      body,
      url: href,
      createdAt: Date.now(),
      source: "mlbb-wiki",
      type: "patch", // 👈 mark as patch notes
    });
  });

  console.log(`[sync] wiki patch notes parsed: ${items.length}`);
  return items;
}

/**
 * 3. Fetch MLBB news from ONE Esports
 *    Source: https://www.oneesports.gg/mobile-legends/
 */
async function fetchOneEsportsNews() {
  const url = "https://www.oneesports.gg/mobile-legends/";
  console.log("[sync] fetching news from:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ONE Esports news: ${res.status} ${res.statusText}`);
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];

  // ONE Esports HTML can change. These selectors are a starting point.
  // Inspect the site if parsing returns 0 items and adjust.
  $("article, .card-article, .post-card").each((i, el) => {
    if (items.length >= 5) return; // limit to 5 latest news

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

    items.push({
      title,
      body,
      url: href,
      createdAt: Date.now(),
      source: "one-esports",
      type: "news", // 👈 mark as general news
    });
  });

  console.log(`[sync] ONE Esports news parsed: ${items.length}`);
  return items;
}

/**
 * 4. Merge + dedupe + store in RTDB (mplUpdates)
 */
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
  if (allItems.length === 0) {
    console.log("[sync] no items parsed from any source, aborting");
    return;
  }

  // Load existing updates to avoid duplicates (by URL)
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
      type: item.type, // "patch" or "news"
      createdBy: "system-auto",
      createdByRole: "mplAdmin",
    };

    await updatesRef.push(payload);
    created++;
    console.log("[sync] added:", item.title, `(${item.type})`);
  }

  console.log(`[sync] done. New items created: ${created}`);
}

/**
 * 5. Run
 */
syncNews()
  .then(() => {
    console.log("[sync] finished successfully");
    process.exit(0);
  })
  .catch((err) => {
    console.error("[sync] fatal error:", err);
    process.exit(1);
  });
