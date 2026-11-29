// tools/mlbb-news-sync/sync-mlbb-news.js
import admin from "firebase-admin";
import * as cheerio from "cheerio";
import puppeteer from "puppeteer";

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

// `node sync-mlbb-news.js --dry-run` prints what would be written, no Firebase needed
const DRY_RUN = process.argv.includes("--dry-run");

// The tier list always lives at this one key and is overwritten each run
const TIERLIST_KEY = "tierlist-mlbb-gg";

// ---- 1. Firebase Admin init ----
let db = null;
if (!DRY_RUN) {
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

  db = admin.database();
}

// Helper to clean text
function cleanText(str = "") {
  return str.replace(/\s+/g, " ").trim();
}

// Shared keyword filters for tournament news
const HARD_INCLUDE_TOURNAMENT =
  /\b(mpl|msc|mwi|m[1-9]|world championship|esports world cup|ewc|playoffs?|regular season|wildcard|grand final|finals?|group stage|tournament)\b/i;

const HARD_EXCLUDE_GENERIC =
  /\b(code|codes|redeem|how to|guide|build|mechanics|change your name|hide history|emotes?|tier list)\b/i;

// ---------------------------------------------------------------------
// 2. Google News RSS – MPL / tournament news
// (Dot Esports sits behind a Cloudflare bot check and returns 403 to scripts)
// ---------------------------------------------------------------------
async function fetchTournamentNews() {
  const q =
    '"Mobile Legends" (MPL OR MSC OR MWI OR M7 OR M8 OR "Esports World Cup" OR tournament)';
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
    q
  )}+when:30d&hl=en-MY&gl=MY&ceid=MY:en`;
  console.log("[sync] fetching MLBB tournament news from Google News RSS");

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to fetch Google News RSS: ${res.status} ${res.statusText}`
    );
  }

  const $ = cheerio.load(await res.text(), { xmlMode: true });
  const items = [];

  $("item").each((_, el) => {
    if (items.length >= 10) return;

    const $it = $(el);
    const source = cleanText($it.find("source").text());
    let title = cleanText($it.find("title").text());
    // Google appends " - Publisher" to titles
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(source.length + 3)).trim();
    }
    const link = cleanText($it.find("link").text());
    const published = Date.parse($it.find("pubDate").text());
    if (!title || !link) return;

    if (HARD_EXCLUDE_GENERIC.test(title)) return;
    if (!HARD_INCLUDE_TOURNAMENT.test(title)) return;
    if (items.some((it) => it.url === link || it.title === title)) return;

    items.push({
      title,
      body: `Tournament update${source ? ` from ${source}` : ""}. Open the article for full schedule, results, and standings.`,
      url: link,
      createdAt: Number.isFinite(published) ? published : Date.now(),
      source: "google-news",
      type: "tournament",
    });
  });

  console.log(`[sync] tournament items parsed: ${items.length}`);
  return items;
}

// ---------------------------------------------------------------------
// 3. MLBB.GG – Hero tier list using Puppeteer (real browser DOM)
// ---------------------------------------------------------------------
async function fetchMlbbGgTierList() {
  const url = "https://mlbb.gg/tierlist";
  console.log("[sync] fetching hero tier list from mlbb.gg with Puppeteer:", url);

  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();

    await page.goto(url, {
      waitUntil: "networkidle0",
      timeout: 60000,
    });

    // Each tier row is: <div><div><h2>Tier SS</h2></div> ...hero name cells... </div>
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("h2")].some((h) =>
          /^Tier (SS|S|A|B|C|D)$/.test((h.textContent || "").trim())
        ),
      { timeout: 15000 }
    );

    const tiers = await page.evaluate(() => {
      const tiers = {};
      const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

      for (const h2 of document.querySelectorAll("h2")) {
        const m = clean(h2.textContent).match(/^Tier (SS|S|A|B|C|D)$/);
        if (!m) continue;
        const labelBox = h2.parentElement;
        const row = labelBox?.parentElement;
        if (!row) continue;

        // hero names are the leaf text elements in the row, outside the label
        const heroSet = new Set();
        for (const el of row.querySelectorAll("*")) {
          if (labelBox.contains(el) || el.children.length) continue;
          const txt = clean(el.textContent);
          if (txt && txt.length <= 30 && /^[A-Z]/.test(txt)) heroSet.add(txt);
        }
        if (heroSet.size) tiers[m[1]] = Array.from(heroSet);
      }

      return tiers;
    });

    const tierKeys = Object.keys(tiers);
    if (!tierKeys.length) {
      console.log("[sync] mlbb.gg tier parsing produced 0 tiers");
      return [];
    }

    console.log(
      `[sync] mlbb.gg tier list parsed: ${tierKeys.length} tiers (${tierKeys.join(
        ", "
      )})`
    );

    const summaryParts = [];
    const order = ["SS", "S", "A", "B", "C", "D"];
    for (const key of tierKeys.sort((a, b) => order.indexOf(a) - order.indexOf(b))) {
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

    return [item];
  } catch (err) {
    console.error("[sync] mlbb.gg tierlist fetch error inside function:", err);
    return [];
  } finally {
    await browser.close();
  }
}

// ---------------------------------------------------------------------
// 4. Merge + dedupe + push to RTDB (news + mlbb.gg tier list)
// ---------------------------------------------------------------------
async function syncNews() {
  console.log("[sync] starting MLBB news sync (Google News + mlbb.gg)…");

  const [newsItems, tierItems] = await Promise.all([
    fetchTournamentNews().catch((err) => {
      console.error("[sync] tournament news fetch error:", err.message);
      return [];
    }),
    fetchMlbbGgTierList().catch((err) => {
      console.error("[sync] mlbb.gg tierlist fetch error:", err.message);
      return [];
    }),
  ]);

  if (DRY_RUN) {
    console.log(JSON.stringify({ newsItems, tierItems }, null, 2));
    return;
  }

  const updatesRef = db.ref("mplUpdates");
  const snap = await updatesRef.once("value");
  const existing = snap.exists() ? snap.val() : {};

  // Clean up: old "test" items, and tier lists pushed under random keys before
  // TIERLIST_KEY existed (only once a fresh tier list is ready to replace them)
  const cleanup = {};
  for (const [key, v] of Object.entries(existing || {})) {
    if (v?.type === "test" || v?.source === "debug") cleanup[key] = null;
    if (tierItems.length && v?.type === "tierlist" && key !== TIERLIST_KEY) {
      cleanup[key] = null;
    }
  }
  if (Object.keys(cleanup).length) {
    await updatesRef.update(cleanup);
    console.log(`[sync] removed ${Object.keys(cleanup).length} old test/tierlist items`);
  }

  // Tier list: overwrite in place so it actually refreshes
  for (const item of tierItems) {
    await updatesRef.child(TIERLIST_KEY).set({
      title: item.title,
      body: item.body,
      url: item.url,
      createdAt: item.createdAt,
      source: item.source,
      type: item.type,
      tiers: item.tiers || null,
      createdBy: "system-auto",
      createdByRole: "mplAdmin",
    });
    console.log("[sync] tier list updated");
  }

  // News: dedupe by URL and title
  const existingUrls = new Set(
    Object.values(existing || {})
      .map((v) => v && v.url)
      .filter((u) => typeof u === "string")
  );
  const existingTitles = new Set(
    Object.values(existing || {})
      .map((v) => v && v.title)
      .filter((t) => typeof t === "string")
  );

  let created = 0;

  for (const item of newsItems) {
    if (existingTitles.has(item.title)) {
      console.log("[sync] skip (already exists):", item.title);
      continue;
    }
    if (existingUrls.has(item.url)) {
      console.log("[sync] skip (already exists):", item.url);
      continue;
    }

    const payload = {
      title: item.title,
      body: item.body,
      url: item.url,
      createdAt: item.createdAt,
      source: item.source,     // "google-news"
      type: item.type,         // "tournament"
      createdBy: "system-auto",
      createdByRole: "mplAdmin",
    };

    await updatesRef.push(payload);
    created++;
    console.log("[sync] added:", item.title, `(${item.type})`);
  }

  console.log(`[sync] done. New items created: ${created}`);

  // Nothing parsed at all: fail the run so it shows up in GitHub Actions,
  // instead of posting a placeholder into the live feed
  if (newsItems.length === 0 && tierItems.length === 0) {
    throw new Error("no news or tier list items could be parsed");
  }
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
