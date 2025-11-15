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

// Helper to clean text
function cleanText(str = "") {
  return str.replace(/\s+/g, " ").trim();
}

// Shared keyword filters for Dot Esports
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

    // filter out guides / codes / random stuff
    if (HARD_EXCLUDE_GENERIC.test(lowerTitle)) return;
    if (!HARD_INCLUDE_TOURNAMENT.test(title)) return;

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

    // Wait for hero images to appear in the DOM
    await page.waitForSelector("img[alt]", { timeout: 15000 });

    const tiers = await page.evaluate(() => {
      const tierLabels = ["SS", "S", "A", "B", "C", "D"];
      const tiers = {};
      const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
      const looksLikeHeroName = (name) =>
        /^[A-Z][a-zA-Z'.-]*$/.test(name || "");

      function collectHeroesFromContainer(container, heroSet) {
        // from img alt
        const imgs = container.querySelectorAll("img[alt]");
        imgs.forEach((img) => {
          const alt = clean(img.getAttribute("alt") || "");
          if (!alt) return;
          const first = alt.split(/\s+/)[0]; // "Aamon Icon" -> "Aamon"
          if (looksLikeHeroName(first)) {
            heroSet.add(first);
          }
        });

        // text labels (under portraits)
        const nameNodes = container.querySelectorAll("span, div, p");
        nameNodes.forEach((node) => {
          const txt = clean(node.textContent || "");
          if (!txt) return;
          if (looksLikeHeroName(txt)) {
            heroSet.add(txt);
          }
        });
      }

      const allEls = Array.from(document.querySelectorAll("*"));

      for (const label of tierLabels) {
        const matches = allEls.filter(
          (el) => clean(el.textContent) === label
        );
        if (!matches.length) continue;

        const heroSet = new Set();

        for (const el of matches) {
          let node = el;
          for (let depth = 0; depth < 6 && node; depth++) {
            const imgCount = node.querySelectorAll("img[alt]").length;
            const textLen = clean(node.textContent || "").length;

            // heuristic: this parent looks like the whole tier block
            if (imgCount >= 4 && textLen > label.length + 20) {
              collectHeroesFromContainer(node, heroSet);
              break;
            }
            node = node.parentElement;
          }
        }

        if (heroSet.size) {
          tiers[label] = Array.from(heroSet);
        }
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

    return [item];
  } catch (err) {
    console.error("[sync] mlbb.gg tierlist fetch error inside function:", err);
    return [];
  } finally {
    await browser.close();
  }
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
      source: item.source,     // "dot-esports" | "mlbb-gg"
      type: item.type,         // "tournament" | "tierlist" | "test"
      tiers: item.tiers || null,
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
