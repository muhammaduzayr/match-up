// server/mlid.js
// Finds "ID: 123456789 (1234)" anywhere in an MLBB profile screenshot,
// whatever the phone or tablet's screen size and shape.
import Tesseract from "tesseract.js";
import sharp from "sharp";

const TIME_LIMIT_MS = 45_000;
const WORK_WIDTH = 2000; // every screenshot is scaled to this width first

let workerPromise = null;
function getWorker() {
  if (!workerPromise) {
    workerPromise = Tesseract.createWorker("eng").then(async (w) => {
      await w.setParameters({
        tessedit_pageseg_mode: "11", // sparse text: find words anywhere
        tessedit_char_whitelist: "0123456789()ID: ",
      });
      return w;
    });
    workerPromise.catch(() => (workerPromise = null));
  }
  return workerPromise;
}

/** Pulls ID + server pairs, and lone long numbers, out of OCR text. */
export function parseMlIds(text = "") {
  const pairs = [];
  const loose = [];
  for (const line of text.split("\n")) {
    const pair = /(\d{6,12})\s*\(\s*(\d{3,6})\s*\)?/g;
    let m;
    while ((m = pair.exec(line))) pairs.push({ id: m[1], server: m[2] });
    for (const n of line.match(/\d{6,12}/g) || []) loose.push(n);
  }
  return { pairs, loose };
}

// Areas to read, most likely first. The ID sits near the top left on the profile
// page, but where exactly depends on the screen shape, so the whole image follows.
function regions(w, h) {
  const box = (x, y, bw, bh) => ({
    left: Math.round(x * w),
    top: Math.round(y * h),
    width: Math.min(Math.round(bw * w), w - Math.round(x * w)),
    height: Math.min(Math.round(bh * h), h - Math.round(y * h)),
  });
  const list = [box(0.05, 0.05, 0.55, 0.32), box(0, 0, 1, 1)];
  for (const y of [0, 0.2, 0.4, 0.6, 0.75]) {
    for (const x of [0, 0.25, 0.5]) list.push(box(x, y, 0.5, 0.25));
  }
  return list;
}

// Finds the box of the OCR line that contains the ID
function findLine(data, id) {
  for (const block of data.blocks || []) {
    for (const par of block.paragraphs) {
      for (const line of par.lines) {
        if (line.text.replace(/\s/g, "").includes(id)) return line.bbox;
      }
    }
  }
  return null;
}

// The ID is big enough to spot but the shorter server number often isn't, so
// cut out just that line, enlarge it, and read it again.
async function zoomOnLine(worker, regionPng, box) {
  const meta = await sharp(regionPng).metadata();
  const lineH = box.y1 - box.y0;
  const left = Math.max(0, box.x0 - lineH);
  const top = Math.max(0, Math.round(box.y0 - lineH * 0.6));
  const area = {
    left,
    top,
    // extra room to the right, where "(1234)" sits
    width: Math.min(meta.width - left, box.x1 - box.x0 + lineH * 9),
    height: Math.min(meta.height - top, Math.round(lineH * 2.2)),
  };

  const found = [];
  for (const letterHeight of [48, 70, 34, 96]) {
    const scale = letterHeight / Math.max(lineH, 1);
    const zoomed = await sharp(regionPng)
      .extract(area)
      .resize({ width: Math.min(3000, Math.round(area.width * scale)), kernel: "lanczos3" })
      .sharpen()
      .png()
      .toBuffer();
    const { data } = await worker.recognize(zoomed);
    found.push(...parseMlIds(data.text).pairs);
  }
  return found;
}

// Ways to clean up a region. The game's ID text is light on busy artwork, so
// the threshold versions turn it into black text on white for the OCR engine.
const FILTERS = [
  (img) => img.grayscale().normalize(),
  (img) => img.grayscale().threshold(165).negate({ alpha: false }),
  (img) => img.grayscale().normalize().negate({ alpha: false }),
  (img) => img.grayscale().threshold(200).negate({ alpha: false }),
];

// A close-up of the ID line, so the admin can check what was read
async function closeUp(base, spot) {
  if (!spot) return null;
  const meta = await sharp(base).metadata();
  const h = Math.max(spot.y1 - spot.y0, 8);
  const left = Math.max(0, Math.round(spot.x0 - h * 3));
  const top = Math.max(0, Math.round(spot.y0 - h * 2));
  const width = Math.min(meta.width - left, Math.round(spot.x1 - spot.x0 + h * 12));
  const height = Math.min(meta.height - top, Math.round(h * 5));
  if (width < 10 || height < 10) return null;
  return sharp(base).extract({ left, top, width, height }).resize({ height: 140 }).jpeg({ quality: 80 }).toBuffer();
}

/**
 * @returns {Promise<{matched: boolean, detectedId: string|null, detectedServer: string|null, idCrop: Buffer|null}>}
 * matched is true only when both the ID and the server are read exactly.
 */
export async function findMlId(imageBuffer, typedId, typedServer) {
  const started = Date.now();
  const worker = await getWorker();

  const base = await sharp(imageBuffer)
    .rotate() // respect the photo's orientation tag
    .flatten({ background: "#000000" })
    .resize({ width: WORK_WIDTH })
    .toBuffer();
  const { width, height } = await sharp(base).metadata();

  const seen = new Map(); // "id_server" -> times read
  let looseHit = null;
  let zoomsLeft = 4; // zooming costs a few extra reads
  let spot = null; // where an ID line was seen, in base-image pixels
  const remember = (data, id, region, scale) => {
    const box = findLine(data, id);
    if (!box) return false;
    spot = {
      x0: box.x0 / scale + region.left,
      x1: box.x1 / scale + region.left,
      y0: box.y0 / scale + region.top,
      y1: box.y1 / scale + region.top,
    };
    return true;
  };

  for (const filter of FILTERS) {
    for (const region of regions(width, height)) {
      if (Date.now() - started > TIME_LIMIT_MS) break;

      // enlarge small regions: OCR needs letters about 30px tall
      const scale = region.width < WORK_WIDTH ? 1.8 : 1;
      const crop = await filter(
        sharp(base).extract(region).resize({ width: Math.round(region.width * scale) })
      )
        .png()
        .toBuffer();

      const { data } = await worker.recognize(crop, {}, { text: true, blocks: true });
      const { pairs, loose } = parseMlIds(data.text);
      // prefer the line with the typed ID; otherwise any ID-looking number
      const seenId = loose.includes(typedId) ? typedId : loose.find((n) => n.length >= 8 && n.length <= 10);
      if (seenId && (!spot || seenId === typedId)) remember(data, seenId, region, scale);

      if (zoomsLeft > 0 && loose.includes(typedId) && !pairs.some((p) => p.id === typedId)) {
        const box = findLine(data, typedId);
        if (box) {
          zoomsLeft--;
          pairs.push(...(await zoomOnLine(worker, crop, box)));
        }
      }

      for (const p of pairs) {
        if (p.id === typedId && p.server === typedServer) {
          return { matched: true, detectedId: p.id, detectedServer: p.server, idCrop: await closeUp(base, spot) };
        }
        const key = `${p.id}_${p.server}`;
        seen.set(key, (seen.get(key) || 0) + 1);
      }
      if (!looseHit) looseHit = loose.find((n) => n.length >= 8 && n.length <= 10) || null;
    }
  }

  // no exact match: report what was read most often, to show the player
  const best = [...seen.entries()].sort((a, b) => b[1] - a[1])[0];
  const [detectedId, detectedServer] = best ? best[0].split("_") : [looseHit, null];
  return { matched: false, detectedId, detectedServer, idCrop: await closeUp(base, spot) };
}
