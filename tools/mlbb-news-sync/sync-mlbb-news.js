// tools/mlbb-news-sync/sync-mlbb-news.js
import admin from "firebase-admin";
import fetch from "node-fetch";
import * as cheerio from "cheerio";

// ---- 1. Init Firebase Admin ----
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

// ---- 2. Helper: fetch latest news from MLBB site ----

async function fetchMlbbNews() {
  const url = "https://www.mobilelegends.com/news";
  console.log("[sync] fetching:", url);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch news: ${res.status} ${res.statusText}`);
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const results = [];

  // IMPORTANT:
  // You should inspect the actual HTML structure of https://www.mobilelegends.com/news
  // in your browser dev tools and adjust these selectors to match.
  //
  // These are example selectors that might work if the site uses
  // something like .news-item / .news-card for each article.
  $(".news-list-item, .news-item, .news-card").each((i, el) => {
    if (results.length >= 5) return; // only keep first 5 items

    const title =
      $(el).find("h3, h2, .title").first().text().trim() || "";

    const body =
      $(el).find("p, .summary, .desc").first().text().trim() || "";

    let href = $(el).find("a").first().attr("href") || "";
    if (href && !href.startsWith("http")) {
      href = "https://www.mobilelegends.com" + href;
    }

    if (!title || !href) return;

    results.push({
      title,
      body,
      url: href,
      createdAt: Date.now(),
      source: "mobilelegends.com",
    });
  });

  console.log(`[sync] parsed ${results.length} news items`);
  return results;
}

// ---- 3. Sync into RTDB (mplUpdates) ----

async function syncNews() {
  console.log("[sync] starting MLBB news sync…");

  const items = await fetchMlbbNews();
  if (items.length === 0) {
    console.log("[sync] no items parsed, aborting");
    return;
  }

  // Load existing mplUpdates once and build a set of URLs
  const snap = await db.ref("mplUpdates").once("value");
  const existing = snap.exists() ? snap.val() : {};
  const existingUrls = new Set(
    Object.values(existing || {})
      .map((v) => v && v.url)
      .filter((u) => typeof u === "string")
  );

  const updatesRef = db.ref("mplUpdates");

  let created = 0;

  for (const item of items) {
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
      createdBy: "system-auto",
      createdByRole: "mplAdmin", // so the app can show it as MPL/admin system
    };

    await updatesRef.push(payload);
    created++;
    console.log("[sync] added:", item.title);
  }

  console.log(`[sync] done. New items created: ${created}`);
}

// ---- 4. Run main ----

syncNews()
  .then(() => {
    console.log("[sync] finished successfully");
    process.exit(0);
  })
  .catch((err) => {
    console.error("[sync] error:", err);
    process.exit(1);
  });
