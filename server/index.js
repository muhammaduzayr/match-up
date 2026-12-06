// server/index.js
import express from "express";
import bodyParser from "body-parser";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import Tesseract from "tesseract.js";
import sharp from "sharp";
import fs from "fs";
import admin from "firebase-admin";
import { findMlId } from "./mlid.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Firebase Admin: lets the server (not the app) set profiles/{uid}/mlVerified.
// Key path comes from GOOGLE_APPLICATION_CREDENTIALS or server/serviceAccountKey.json.
const DATABASE_URL =
  process.env.FIREBASE_DATABASE_URL ||
  "https://match-up-467bd-default-rtdb.asia-southeast1.firebasedatabase.app";
const keyPath =
  process.env.GOOGLE_APPLICATION_CREDENTIALS ||
  path.join(__dirname, "serviceAccountKey.json");
let adminReady = false;
// On a host, put the whole key JSON in the FIREBASE_SERVICE_ACCOUNT secret instead of a file
const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT
  ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
  : fs.existsSync(keyPath)
  ? JSON.parse(fs.readFileSync(keyPath, "utf8"))
  : null;
if (serviceAccount) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: DATABASE_URL,
  });
  adminReady = true;
} else {
  console.warn(
    `⚠️  No Firebase service account (FIREBASE_SERVICE_ACCOUNT or ${keyPath}). Screenshot endpoints are disabled.`
  );
}

// behind a host's proxy, so req.protocol is https when the app used https
app.set("trust proxy", true);
app.use(cors());
app.use(bodyParser.json({ limit: "20mb" }));
app.use(bodyParser.urlencoded({ extended: true, limit: "20mb" }));

app.use("/hero-icons", express.static(path.join(__dirname, "hero-icons")));

app.get("/", (req, res) => {
  res.json({ ok: true, ready: adminReady });
});

// One line per request (no images or tokens), in the terminal and server/requests.log
const LOG_FILE = path.join(__dirname, "requests.log");
function log(line) {
  const entry = `${new Date().toISOString()} ${line}`;
  console.log(entry);
  fs.appendFile(LOG_FILE, entry + "\n", () => {});
}
log("server started");

app.use((req, res, next) => {
  if (req.method !== "POST") return next();
  const started = Date.now();
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    res.locals.body = body;
    return sendJson(body);
  };
  res.on("close", () => {
    const b = req.body || {};
    const ids =
      req.path === "/verifyMlId"
        ? ` sent id=${JSON.stringify(b.userMlId)} server=${JSON.stringify(b.userServerId)}`
        : "";
    const image = b.imageBase64 ? ` image=${Math.round(b.imageBase64.length / 1024)}KB` : "";
    log(
      `${req.path} -> ${res.writableFinished ? res.statusCode : "app gave up"}` +
        `${ids}${image} ${((Date.now() - started) / 1000).toFixed(1)}s ${JSON.stringify(res.locals.body ?? null)}`
    );
  });
  next();
});

// Each request does heavy OCR, so limit how often one user can call
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 30;
const recentCalls = new Map(); // uid -> timestamps

// Only signed-in app users may use the screenshot endpoints
async function requireUser(req, res, next) {
  if (!adminReady) {
    return res.status(503).json({ error: "verification is not set up on the server" });
  }
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  try {
    req.uid = (await admin.auth().verifyIdToken(idToken)).uid;
  } catch {
    return res.status(401).json({ error: "not signed in" });
  }

  const now = Date.now();
  const calls = (recentCalls.get(req.uid) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (calls.length >= RATE_MAX) {
    return res.status(429).json({ error: "too many requests, try again in a few minutes" });
  }
  calls.push(now);
  recentCalls.set(req.uid, calls);
  next();
}

/* =========================================================
   shared helpers
   ========================================================= */

function stripBase64Prefix(str = "") {
  if (!str) return "";
  const i = str.indexOf("base64,");
  return i !== -1 ? str.slice(i + "base64,".length) : str;
}

function detectSeasonFromText(text = "") {
  const lower = text.toLowerCase();
  if (lower.includes("all seasons") || lower.includes("allseason") || lower.includes("all season")) {
    return "all";
  }
  if (lower.includes("current season")) {
    return "current";
  }
  return "current";
}

// smart line scoring for stats
function scoreLine(line = "") {
  if (!line.includes("%")) return -1;
  const digitCount = (line.match(/\d/g) || []).length;
  let score = 10 + digitCount * 2;

  if (/(Collection|colecion|Matches Win Rate|Matches Win)/i.test(line)) {
    score += 12;
  }

  if (/(Kill|Damage|MVP-Loss|MVP Loss|Replays|Highest|Triple|Double)/i.test(line)) {
    score -= 10;
  }

  return score;
}

// parse 3 circles line
function parseCirclesFromLine(line = "") {
  const trimmed = line.trim();

  const onlyPercent = /^\d{1,2}(?:\.\d{1,2})?%$/.test(trimmed);
  const winRateMatch = trimmed.match(/(\d{1,2}(?:\.\d{1,2})?)\s*%/);

  if (onlyPercent) {
    return {
      matches: null,
      winRate: winRateMatch ? winRateMatch[1] + "%" : null,
      mvp: null,
    };
  }

  const rawNums = trimmed.match(/\d{1,5}/g) || [];
  let nums = [...rawNums];

  // handle split winrate 55 and 28 (from 55.28%)
  if (winRateMatch && winRateMatch[1].includes(".")) {
    const [intPart, decPart] = winRateMatch[1].split(".");
    const intIdx = nums.findIndex((n) => n === intPart);
    if (intIdx !== -1 && nums[intIdx + 1] === decPart) {
      nums.splice(intIdx + 1, 1);
    }
  }

  const winRate = winRateMatch ? winRateMatch[1] + "%" : null;
  const matches = nums.length > 0 ? Number(nums[0]) : null;

  if (nums.length < 3) {
    return {
      matches,
      winRate,
      mvp: null,
    };
  }

  const intPart = winRateMatch ? winRateMatch[1].split(".")[0] : null;
  let mvp = null;
  for (let i = nums.length - 1; i >= 0; i--) {
    const cand = nums[i];
    if (i === 0) break;
    if (intPart && cand === intPart) continue;
    mvp = Number(cand);
    break;
  }

  return {
    matches,
    winRate,
    mvp: mvp ?? 0,
  };
}

function fillMissing(primary, fallback) {
  return {
    matches: primary.matches ?? fallback.matches ?? null,
    winRate: primary.winRate ?? fallback.winRate ?? null,
    mvp: primary.mvp ?? fallback.mvp ?? 0,
  };
}

function buildCropsFor(meta) {
  const w = meta.width || 0;
  const h = meta.height || 0;
  const aspect = w / h;

  const crops = [];

  if (aspect < 0.7) {
    // phone-ish
    crops.push(
      {
        left: Math.floor(w * 0.2),
        top: Math.floor(h * 0.08),
        width: Math.floor(w * 0.6),
        height: Math.floor(h * 0.25),
      },
      {
        left: Math.floor(w * 0.1),
        top: Math.floor(h * 0.08),
        width: Math.floor(w * 0.8),
        height: Math.floor(h * 0.25),
      },
      {
        left: Math.floor(w * 0.15),
        top: Math.floor(h * 0.12),
        width: Math.floor(w * 0.7),
        height: Math.floor(h * 0.28),
      }
    );
  } else {
    // tablet / wide
    crops.push(
      {
        left: Math.floor(w * 0.0),
        top: Math.floor(h * 0.06),
        width: Math.floor(w * 1.0),
        height: Math.floor(h * 0.3),
      },
      {
        left: Math.floor(w * 0.05),
        top: Math.floor(h * 0.1),
        width: Math.floor(w * 0.9),
        height: Math.floor(h * 0.3),
      },
      {
        left: Math.floor(w * 0.1),
        top: Math.floor(h * 0.12),
        width: Math.floor(w * 0.8),
        height: Math.floor(h * 0.3),
      }
    );
  }

  return crops;
}

/* =========================================================
   /readStats  (unchanged)
   ========================================================= */
app.post("/readStats", requireUser, async (req, res) => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: "imageBase64 is required" });
    }

    const originalBuf = Buffer.from(stripBase64Prefix(imageBase64), "base64");
    const meta = await sharp(originalBuf).metadata();
    const crops = buildCropsFor(meta);

    const ocrTexts = [];

    for (const c of crops) {
      try {
        const cropped = await sharp(originalBuf)
          .extract(c)
          .resize({ width: 1200, withoutEnlargement: false })
          .grayscale()
          .normalise()
          .toBuffer();

        const {
          data: { text },
        } = await Tesseract.recognize(cropped, "eng", { logger: () => {} });

        ocrTexts.push(text);
      } catch (e) {
        // skip
      }
    }

    // full image backup
    try {
      const full = await sharp(originalBuf)
        .resize({ width: 1400, withoutEnlargement: false })
        .grayscale()
        .normalise()
        .toBuffer();
      const {
        data: { text },
      } = await Tesseract.recognize(full, "eng", { logger: () => {} });
      ocrTexts.push(text);
    } catch (e) {}

    console.log("🟣 OCR /readStats texts (multi):");
    ocrTexts.forEach((t, i) => {
      console.log(`--- BLOCK ${i + 1} ---\n${t}`);
    });

    let bestLine = "";
    let bestScore = -1;
    for (const t of ocrTexts) {
      const lines = t
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const line of lines) {
        const s = scoreLine(line);
        if (s > bestScore) {
          bestScore = s;
          bestLine = line;
        }
      }
    }

    if (!bestLine) {
      return res.json({
        success: true,
        season: "current",
        matches: 0,
        winRate: null,
        mvp: 0,
        rawLine: "",
      });
    }

    let parsed1 = parseCirclesFromLine(bestLine);
    const season = detectSeasonFromText(ocrTexts.join("\n"));

    // MVP override from real "23 MVP"
    let mvpOverride = null;
    for (const t of ocrTexts) {
      const m = t.match(/(\d{1,4})\s*MVP(?!-)/i);
      if (m) {
        mvpOverride = Number(m[1]);
        break;
      }
    }
    if (mvpOverride !== null) {
      parsed1.mvp = mvpOverride;
    }

    // second pass digits if missing
    let parsed2 = {};
    if (parsed1.matches == null || parsed1.mvp == null) {
      try {
        const widest = crops[crops.length - 1];
        const croppedWide = await sharp(originalBuf)
          .extract(widest)
          .resize({ width: 1200, withoutEnlargement: false })
          .grayscale()
          .normalise()
          .toBuffer();
        const {
          data: { text: text2 },
        } = await Tesseract.recognize(croppedWide, "eng", {
          tessedit_char_whitelist: "0123456789.%()| ",
          logger: () => {},
        });
        console.log("🟣 OCR /readStats second-pass text:\n", text2);
        const lines2 = text2
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        let bestLine2 = "";
        let bestScore2 = -1;
        for (const line of lines2) {
          const s = scoreLine(line);
          if (s > bestScore2) {
            bestScore2 = s;
            bestLine2 = line;
          }
        }
        if (bestLine2) {
          parsed2 = parseCirclesFromLine(bestLine2);
        }
      } catch (e) {
        parsed2 = {};
      }
    }

    const finalParsed = fillMissing(parsed1, parsed2);

    const payload = {
      success: true,
      season,
      matches: finalParsed.matches ?? 0,
      winRate: finalParsed.winRate,
      mvp: finalParsed.mvp ?? 0,
      rawLine: bestLine,
    };

    return res.json(payload);
  } catch (err) {
    console.error("❌ /readStats error:", err);
    return res.status(500).json({ error: "stats ocr failed" });
  }
});

// ----------------------------------------------------
//  /verifyMlId  (screenshot check; reading logic is in mlid.js)
// ----------------------------------------------------
app.post("/verifyMlId", requireUser, async (req, res) => {
  try {
    const uid = req.uid;
    const { imageBase64 } = req.body;
    // ignore spaces, brackets and other stray characters
    const mlId = String(req.body.userMlId || "").replace(/\D/g, "");
    const serverId = String(req.body.userServerId || "").replace(/\D/g, "");
    if (!imageBase64) {
      return res.status(400).json({ error: "imageBase64 is required" });
    }
    if (!/^\d{6,12}$/.test(mlId) || !/^\d{3,6}$/.test(serverId)) {
      return res.status(400).json({ error: "enter your ML ID and Server ID as numbers" });
    }

    const image = Buffer.from(stripBase64Prefix(imageBase64), "base64");
    const { matched, detectedId, detectedServer, idCrop } = await findMlId(image, mlId, serverId);
    const reply = { success: true, detectedMlId: detectedId, detectedServerId: detectedServer };

    const db = admin.database();

    // Keep the latest screenshot per player so the admin can review the check.
    // Shrunk to keep the free database small; failures here never block the check.
    const saveForAdmin = async (result) => {
      try {
        const preview = await sharp(image)
          .rotate()
          .flatten({ background: "#000000" })
          .resize({ width: 1280, withoutEnlargement: true })
          .jpeg({ quality: 60 })
          .toBuffer();
        await db.ref(`mlScreenshots/${uid}`).set({
          image: `data:image/jpeg;base64,${preview.toString("base64")}`,
          idCrop: idCrop ? `data:image/jpeg;base64,${idCrop.toString("base64")}` : null,
          mlId,
          serverId,
          detectedId: detectedId ?? null,
          detectedServer: detectedServer ?? null,
          result,
          at: Date.now(),
        });
      } catch (e) {
        log(`could not save screenshot for review: ${e.message}`);
      }
    };
    const profile = db.ref(`profiles/${uid}`);
    if (!matched) {
      await profile.update({ mlVerified: false, verifiedMlId: null, verifiedServerId: null });
      await saveForAdmin("no-match");
      return res.json({ ...reply, verified: false, reason: "no-match" });
    }

    // One ML account per app account. Only the server and the admin write mlClaims.
    const key = `${mlId}_${serverId}`;

    // Accounts verified before mlClaims existed have no claim yet. If another
    // account already verified this ID, record the claim for them first, so a
    // newer account can't take it over.
    if (!(await db.ref(`mlClaims/${key}`).get()).exists()) {
      const sameId = (await db.ref("profiles").orderByChild("verifiedMlId").equalTo(mlId).get()).val() || {};
      const earlier = Object.entries(sameId).find(
        ([otherUid, p]) => otherUid !== uid && p.mlVerified === true && p.verifiedServerId === serverId
      );
      if (earlier) {
        await db.ref(`mlClaims/${key}`).transaction((cur) => cur || { uid: earlier[0], level: "screenshot", at: Date.now() });
      }
    }

    const claim = await db.ref(`mlClaims/${key}`).transaction((cur) => {
      if (cur && cur.uid !== uid) return; // someone else holds it: leave as is
      return cur || { uid, level: "screenshot", at: Date.now() };
    });
    if (!claim.committed || claim.snapshot.val()?.uid !== uid) {
      await saveForAdmin("claimed");
      return res.json({ ...reply, verified: false, reason: "claimed" });
    }

    // release a claim this user held on a different ID
    const before = (await profile.get()).val() || {};
    const oldKey = `${before.verifiedMlId}_${before.verifiedServerId}`;
    if (before.verifiedMlId && oldKey !== key) {
      await db.ref(`mlClaims/${oldKey}`).transaction((cur) => (cur?.uid === uid ? null : cur));
    }

    await profile.update({
      mlId,
      mlServerId: serverId,
      mlVerified: true,
      verifiedMlId: mlId,
      verifiedServerId: serverId,
    });

    await saveForAdmin("checked");
    return res.json({ ...reply, verified: true });
  } catch (err) {
    console.error("verifyMlId error:", err);
    return res.status(500).json({ error: "verify failed" });
  }
});


/* =========================================================
   HERO LIB (from your /hero-icons)
   ========================================================= */
const HERO_NAMES = [
  "aamon","akai","aldous","alice","alpha","alucard","angela","argus","arlott","atlas",
  "aulus","aurora","badang","balmond","bane","barats","baxia","beatrix","belerick",
  "benedetta","brody","bruno",
  "cecilion","chang'e","chip","chou","cici","claude","clint","cyclops",
  "diggie","dyrroth","edith","esmeralda","estes","eudora",
  "fanny","faramis","floryn","franco","fredrinn","freya",
  "gatotkaca","gloo","gord","granger","grock","guinevere","gusion",
  "hanabi","hanzo","harith","harley","hayabusa","helcurt","hilda","hylos",
  "irithel","ixia","jawhead","johnson","joy","julian",
  "kadita","kagura","kaja","kalea","karina","karrie","khaleed","khufra","kimmy",
  "lancelot","lapu-lapu","layla","leomord","lesley","ling","lolita","lukas","lunox","luo-yi","lylia",
  "martis","masha","mathilda","melissa","minotaur","minsitthar","miya","moskov",
  "nana","natalia","natan","nolan","novaria","odette","paquito",
  "pharsa","popol-and-kupa","rafaela","roger","ruby",
  "saber","selena","silvanna","sun","suyou","terizla","thamuz","tigreal","uranus",
  "valentina","valir","vexana","wanwan","x-borg","xavier",
  "yi-sun-shin","yin","yu-zhong","yve","zetian","zhask","zhuxin","zilong"
];

function makeHeroLibrary() {
  const lib = [];
  for (const name of HERO_NAMES) {
    const lower = name.toLowerCase();
    const noDash = lower.replace(/-/g, " ");
    const noApost = lower.replace(/'/g, "");
    lib.push({
      name,
      variants: [lower, noDash, noApost],
    });
  }
  return lib;
}
const HERO_LIBRARY = makeHeroLibrary();

/* =========================================================
   /readFavoriteHeroes  (phone vs tablet, tweaked)
   ========================================================= */
app.post("/readFavoriteHeroes", requireUser, async (req, res) => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: "imageBase64 is required" });
    }

    const originalBuf = Buffer.from(stripBase64Prefix(imageBase64), "base64");
    const meta = await sharp(originalBuf).metadata();
    const w = meta.width || 0;
    const h = meta.height || 0;
    const isPhone = w && h && w < 900 && h > w;

    let joined = "";

    if (isPhone) {
      // PHONE branch (wider + taller crop) + BACKUP full OCR
      const crop = {
        left: Math.floor(w * 0.20),   // slightly more left
        top: Math.floor(h * 0.10),    // a bit higher
        width: Math.floor(w * 0.76),  // a bit wider
        height: Math.floor(h * 0.55), // a bit taller
      };

      const phoneBuf = await sharp(originalBuf)
        .extract(crop)
        .resize({ width: 1400, withoutEnlargement: false })
        .grayscale()
        .normalise()
        .toBuffer();

      const {
        data: { text: phoneText },
      } = await Tesseract.recognize(phoneBuf, "eng", { logger: () => {} });

      // backup: whole image (smaller) to pick up numbers if crop missed them
      const fullBufPhone = await sharp(originalBuf)
        .resize({ width: 1200, withoutEnlargement: false })
        .grayscale()
        .normalise()
        .toBuffer();
      const {
        data: { text: phoneFullText },
      } = await Tesseract.recognize(fullBufPhone, "eng", { logger: () => {} });

      joined = [phoneText || "", phoneFullText || ""].join("\n");
      console.log("🟣 (PHONE) OCR /readFavoriteHeroes (crop + full):\n", joined);
    } else {
      // TABLET / WIDE branch: keep your working logic
      const fullBuf = await sharp(originalBuf)
        .resize({ width: 1500, withoutEnlargement: false })
        .grayscale()
        .normalise()
        .toBuffer();
      const {
        data: { text: fullText },
      } = await Tesseract.recognize(fullBuf, "eng", { logger: () => {} });

      let extraText = "";
      try {
        const crop = {
          left: Math.floor(w * 0.23),
          top: Math.floor(h * 0.14),
          width: Math.floor(w * 0.60),
          height: Math.floor(h * 0.42),
        };
        const cropBuf = await sharp(originalBuf)
          .extract(crop)
          .resize({ width: 1400, withoutEnlargement: false })
          .grayscale()
          .normalise()
          .toBuffer();
        const {
          data: { text: cropText },
        } = await Tesseract.recognize(cropBuf, "eng", { logger: () => {} });
        extraText = cropText || "";
      } catch (e) {
        extraText = "";
      }

      joined = [fullText || "", extraText || ""].join("\n");
      console.log("🟣 (TABLET) OCR /readFavoriteHeroes (joined):\n", joined);
    }

    const lower = joined.toLowerCase();

    // detect hero names in order
    const detectedHeroes = [];
    for (const hero of HERO_LIBRARY) {
      for (const variant of hero.variants) {
        const idx = lower.indexOf(variant);
        if (idx !== -1) {
          detectedHeroes.push({ name: hero.name, index: idx });
          break;
        }
      }
    }
    detectedHeroes.sort((a, b) => a.index - b.index);

    if (detectedHeroes.length === 0) {
      return res.json({ success: true, heroes: [] });
    }

    // collect numbers from THIS text
    const heroPowers = [];
    const matchesArr = [];
    const winRates = [];

    const rePower = /hero\s*power\s*(\d{1,5})/gi;
    let mPower;
    while ((mPower = rePower.exec(joined)) !== null) {
      heroPowers.push(Number(mPower[1]));
    }

    const reMatches = /(matches|matchas|matrhaco|matrhoeo|matrhoco)\s*(\d{1,5})/gi;
    let mMatch;
    while ((mMatch = reMatches.exec(joined)) !== null) {
      matchesArr.push(Number(mMatch[2]));
    }

    const reWR = /win\s*rate\s*(\d{1,3}(?:\.\d+)?)%?/gi;
    let mWR;
    while ((mWR = reWR.exec(joined)) !== null) {
      winRates.push(mWR[1] + "%");
    }

    // zip by index
    const heroesOut = [];
    for (let i = 0; i < detectedHeroes.length; i++) {
      const hHit = detectedHeroes[i];
      const heroPower = heroPowers[i] ?? null;
      const matches = matchesArr[i] ?? null;
      const winRate = winRates[i] ?? null;

      const complete =
        heroPower !== null &&
        matches !== null &&
        matches !== 0 &&
        winRate !== null &&
        winRate !== "0%";

      if (complete) {
        heroesOut.push({
          name: hHit.name,
          iconUrl: `${req.protocol}://${req.get("host")}/hero-icons/${hHit.name.toLowerCase()}.png`,
          heroPower,
          matches,
          winRate,
        });
      }
    }

    return res.json({
      success: true,
      heroes: heroesOut,
    });
  } catch (err) {
    console.error("❌ /readFavoriteHeroes error:", err);
    return res.status(500).json({ error: "heroes ocr failed" });
  }
});

app.listen(PORT, () => {
  console.log(`ML OCR server running on http://localhost:${PORT}`);
});
