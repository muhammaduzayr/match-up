// tools/mlbb-news-sync/sync-mlbb-news.js
import admin from "firebase-admin";
import * as cheerio from "cheerio";

// ---- Polyfill File (for extra safety in Node / undici) ----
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

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: process.env.FIREBASE_DB_URL,
  });
}

const db = admin.database();

// Small helper: trim + collapse whitespace
function cleanText(text) {
  return text.replace(/\s+/g, " ").trim();
}

// ---- 2. Fetch & parse patch notes from Liquipedia (Format B) ----
async function fetchWikiPatchNotes() {
  // Liquipedia main patch notes index
  const url = "https://mobile-legends.fandom.com/wiki/Patch_Notes";
  console.log("[sync] fetching patch notes from:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch wiki patch notes: ${res.status} ${res.statusText}`
    );
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const items = [];
  const $content = $(".mw-parser-output");

  // Each h2 .mw-headline is typically a patch (1.8.xx, 1.9.xx, etc)
  $content.find("h2 .mw-headline").each((i, el) => {
    if (items.length >= 5) return; // only take latest few

    const $headline = $(el);
    const rawTitle = cleanText($headline.text());
    if (!rawTitle) return;

    const sectionId = $headline.attr("id");
    let href = url;
    if (sectionId) {
      href = `${url}#${sectionId}`;
    }

    // Try to extract a patch id like 1.8.66 from the title
    const idMatch = rawTitle.match(/(\d+\.\d+\.\d+)/);
    const patchId = idMatch ? idMatch[1] : rawTitle;

    const $h2 = $headline.parent(); // the actual <h2>
    const categories = {
      heroes: "",
      equipment: "",
      battlefield: "",
      emblems: "",
      adjustments: "",
      other: "",
    };

    // Walk nodes until the next h2 (next patch)
    let $node = $h2.next();
    while ($node.length && !$node.is("h2")) {
      if ($node.is("h3")) {
        const headingText = cleanText($node.text()).toLowerCase();
        let key = "other";

        if (headingText.includes("hero")) key = "heroes";
        else if (
          headingText.includes("equipment") ||
          headingText.includes("item")
        )
          key = "equipment";
        else if (headingText.includes("battlefield")) key = "battlefield";
        else if (headingText.includes("emblem")) key = "emblems";
        else if (headingText.includes("adjust")) key = "adjustments";

        // Collect all paragraphs / lists until next h3 or h2
        let buf = [];
        let $p = $node.next();
        while ($p.length && !$p.is("h3") && !$p.is("h2")) {
          const text = cleanText($p.text());
          if (text) buf.push(text);
          $p = $p.next();
        }

        const block = buf.join("\n");
        if (block) {
          categories[key] = categories[key]
            ? categories[key] + "\n\n" + block
            : block;
        }

        $node = $p;
        continue;
      }

      $node = $node.next();
    }

    // Build a short one-line summary for the card body
    const summarySource =
      categories.heroes ||
      categories.equipment ||
      categories.battlefield ||
      categories.emblems ||
      categories.adjustments ||
      categories.other ||
      "";

    const summary = summarySource
      ? cleanText(summarySource).slice(0, 260) + "…"
      : "Balance changes and adjustments for this patch.";

    items.push({
      title: rawTitle,
      body: summary,
      url: href,
      createdAt: Date.now(),
      source: "mlbb-wiki",
      type: "patch",
      patch: {
        patchId,
        title: rawTitle,
        categories,
      },
    });
  });

  console.log(`[sync] wiki patch notes parsed: ${items.length}`);
  return items;
}

// ---- 3. Fetch MLBB news from ONE Esports (hero/meta / general news) ----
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
      cleanText(
        $el.find("h2, h3, .card-title, .post-title").first().text() || ""
      ) || "";

    let body =
      cleanText(
        $el.find("p, .card-excerpt, .post-excerpt").first().text() || ""
      ) || "";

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
      type: "news", // could later refine to hero-meta / tournament etc
    });
  });

  console.log(`[sync] ONE Esports news parsed: ${items.length}`);
  return items;
}

// ---- 4. Merge + dedupe + push to RTDB (mplUpdates) ----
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

  // If nothing parsed at all, keep the old test item behaviour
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

  // Existing items -> build a set of URLs so we don't duplicate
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
      type: item.type, // "patch" | "news" | "test"
      // extra structured data for Format B:
      patch: item.patch || null,
      createdBy: "system-auto",
      createdByRole: "mplAdmin",
    };

    await updatesRef.push(payload);
    created++;
    console.log("[sync] added:", item.title, `(${item.type})`);
  }

  console.log(`[sync] done. New items created: ${created}`);
}

// ---- 5. Run ----
syncNews()
  .then(() => {
    console.log("[sync] finished successfully");
    process.exit(0);
  })
  .catch((err) => {
    console.error("[sync] fatal error:", err);
    process.exit(1);
  });
