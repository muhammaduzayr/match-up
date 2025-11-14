// server/index.js
import express from "express";
import bodyParser from "body-parser";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import Tesseract from "tesseract.js";
import sharp from "sharp";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const upload = multer({ storage: multer.memoryStorage() });
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json({ limit: "20mb" }));
app.use(bodyParser.urlencoded({ extended: true, limit: "20mb" }));

// static for debugging + hero icons
app.use("/debug", express.static(path.join(__dirname, "debug")));
app.use("/hero-icons", express.static(path.join(__dirname, "hero-icons")));

let lastStats = { current: null, all: null };
let lastHeroes = [];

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
app.post("/readStats", async (req, res) => {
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

    if (season === "current") {
      lastStats.current = payload;
    } else {
      lastStats.all = payload;
    }

    return res.json(payload);
  } catch (err) {
    console.error("❌ /readStats error:", err);
    return res.status(500).json({ error: "stats ocr failed" });
  }
});

// ----------------------------------------------------
//  /verifyMlId  (multi-crop, digit-only, tolerant)
// ----------------------------------------------------
app.post("/verifyMlId", async (req, res) => {
  try {
    const { imageBase64, userMlId } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: "imageBase64 is required" });
    }
    if (!userMlId) {
      return res.status(400).json({ error: "userMlId is required" });
    }

    // helper: same style as your earlier code
    const cleanAscii = (str = "") => str.replace(/[^\x20-\x7E]/g, " ");

    const extractMlId = (rawText = "") => {
      const text = cleanAscii(rawText)
        .replace(/O/g, "0")
        .replace(/[|]/g, "1")
        .toUpperCase();

      const candidates = text.match(/\d{6,12}/g) || [];
      if (candidates.length === 0) return null;
      // prefer 8–10 digits
      for (const c of candidates) {
        if (c.length >= 8 && c.length <= 10) return c;
      }
      return candidates[0];
    };

    // base64 -> buffer
    const originalBuf = Buffer.from(stripBase64Prefix(imageBase64), "base64");

    // normalize to a fixed width so our crop percentages work
    const normalized = await sharp(originalBuf).resize({ width: 1280 }).toBuffer();
    const meta = await sharp(normalized).metadata();
    const w = meta.width || 1280;
    const h = meta.height || 720;

    // try several crops to cover phone/tablet placements
    const crops = [
      // tablet-ish (higher)
      {
        left: Math.round(0.13 * w),
        top: Math.round(0.08 * h),
        width: Math.round(0.38 * w),
        height: Math.round(0.22 * h),
      },
      // phone-ish (a bit lower, a bit wider)
      {
        left: Math.round(0.13 * w),
        top: Math.round(0.12 * h),
        width: Math.round(0.45 * w),
        height: Math.round(0.26 * h),
      },
      // safety (even lower & wider)
      {
        left: Math.round(0.10 * w),
        top: Math.round(0.16 * h),
        width: Math.round(0.55 * w),
        height: Math.round(0.30 * h),
      },
    ];

    const ocrTexts = [];

    for (const c of crops) {
      try {
        const cropBuf = await sharp(normalized)
          .extract(c)
          .resize(c.width * 2)
          .grayscale()
          .toBuffer();

        const {
          data: { text },
        } = await Tesseract.recognize(cropBuf, "eng", {
          tessedit_char_whitelist: "0123456789",
        });

        if (text && text.trim()) {
          ocrTexts.push(text);
        }
      } catch (e) {
        // ignore bad crop
      }
    }

    // full-image fallback (important!)
    try {
      const {
        data: { text },
      } = await Tesseract.recognize(normalized, "eng", {
        tessedit_char_whitelist: "0123456789",
      });
      if (text && text.trim()) {
        ocrTexts.push(text);
      }
    } catch (e) {
      // ignore
    }

    console.log("🟣 verifyMlId OCR chunks:\n" + ocrTexts.join("\n---\n"));

    // try to extract from any chunk
    let detected = null;
    for (const t of ocrTexts) {
      const maybe = extractMlId(t);
      if (maybe) {
        detected = maybe;
        break;
      }
    }

    // last chance: joined
    if (!detected) {
      detected = extractMlId(ocrTexts.join(" "));
    }

    const userStr = String(userMlId).trim();
    let verified = false;

    if (detected) {
      if (detected === userStr) {
        verified = true;
      } else if (userStr.includes(detected) || detected.includes(userStr)) {
        // handle 1 digit missing / extra
        verified = true;
      }
    }

    return res.json({
      success: true,
      detectedMlId: detected,
      verified,
    });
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
app.post("/readFavoriteHeroes", async (req, res) => {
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
          iconUrl: `http://localhost:${PORT}/hero-icons/${hHit.name.toLowerCase()}.png`,
          heroPower,
          matches,
          winRate,
        });
      }
    }

    lastHeroes = heroesOut;

    return res.json({
      success: true,
      heroes: heroesOut,
    });
  } catch (err) {
    console.error("❌ /readFavoriteHeroes error:", err);
    return res.status(500).json({ error: "heroes ocr failed" });
  }
});

/* =========================================================
   debug endpoints
   ========================================================= */
app.get("/stats", (req, res) => {
  res.json(lastStats);
});
app.get("/heroes", (req, res) => {
  res.json(lastHeroes);
});

app.listen(PORT, () => {
  console.log(`ML OCR server running on http://localhost:${PORT}`);
});
