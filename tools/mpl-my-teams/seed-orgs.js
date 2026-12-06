// tools/mpl-my-teams/seed-orgs.js
// Creates one organisation account per MPL MY team from teams.json
// (made by scrape-teams.js).
//
//   node seed-orgs.js                 dry run: prints what it would create
//   node seed-orgs.js --write         creates the logins and org records
//   node seed-orgs.js --write --approve   ...and marks them approved
//
// Needs FIREBASE_SERVICE_ACCOUNT (the key JSON) or FIREBASE_KEY_FILE (a path
// to it), plus FIREBASE_DB_URL, for --write.
//
// Each team gets its own Firebase Auth login, because the app finds an
// organisation by its owner's uid (one org per login). The emails go nowhere
// (EMAIL_DOMAIN below); the passwords are written to org-logins.local.json,
// which git ignores. An org that already exists is never overwritten.

import admin from "firebase-admin";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";

const WRITE = process.argv.includes("--write");
const APPROVE = process.argv.includes("--approve");
const EMAIL_DOMAIN = process.env.ORG_EMAIL_DOMAIN || "mplmy.matchup.invalid";
const LOGINS_FILE = new URL("./org-logins.local.json", import.meta.url);

const { teams, source, scrapedAt } = JSON.parse(
  readFileSync(new URL("./teams.json", import.meta.url), "utf8")
);

// Some team names are all caps on the site
const DISPLAY_NAMES = {
  "INVICTUS GAMING": "Invictus Gaming",
  "RRQ TORA": "RRQ Tora",
  "TEAM REY": "Team Rey",
  "TEAM VAMOS": "Team Vamos",
};

// Same key rule as app/org-register.tsx
const orgKey = (name) =>
  name.trim().toLowerCase().replace(/[.#$\[\]\/]/g, "").replace(/\s+/g, "-");

// ---- Season placement from the playoff results ----
// Champion = winner of the last playoff match. Everyone else is placed by
// when they lost their last playoff match: later means higher.
function placements(allTeams) {
  const year = new Date(scrapedAt).getFullYear();
  const when = (m) => Date.parse(`${m.date} ${year}`);
  const elim = {};
  let final = null;
  for (const t of allTeams) {
    for (const m of t.matches) {
      if (/^Week/i.test(m.stage)) continue;
      if (!final || when(m) > when(final)) final = m;
      if (m.result === "loss") elim[t.tag] = Math.max(elim[t.tag] || 0, when(m));
    }
  }
  if (!final) return {};
  const champ = final.homeScore > final.awayScore ? final.home : final.away;

  const places = { [champ]: 1 };
  const byDate = Object.entries(elim)
    .filter(([tag]) => tag !== champ)
    .sort((a, b) => b[1] - a[1]);
  let place = 2;
  for (let i = 0; i < byDate.length; ) {
    const same = byDate.filter(([, d]) => d === byDate[i][1]);
    for (const [tag] of same) places[tag] = same.length > 1 ? [place, place + same.length - 1] : place;
    place += same.length;
    i += same.length;
  }
  // teams with no playoff matches share the last places
  const rest = allTeams.filter((t) => !(t.tag in places)).map((t) => t.tag);
  for (const tag of rest) places[tag] = rest.length > 1 ? [place, place + rest.length - 1] : place;
  return places;
}

const ordinal = (n) => {
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  return n + ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
};
const placeText = (p) =>
  Array.isArray(p) ? `${ordinal(p[0])}–${ordinal(p[1])}` : p === 1 ? "Champion" : ordinal(p);

function buildOrg(team, place, ownerUid) {
  const name = DISPLAY_NAMES[team.name] || team.name;
  const regular = team.matches.filter((m) => /^Week/i.test(m.stage));
  const playoffs = team.matches.filter((m) => !/^Week/i.test(m.stage));
  const wins = (ms) => ms.filter((m) => m.result === "win").length;
  const season = team.season || 18;

  const roster = {};
  team.players.forEach((p, i) => {
    roster[`player${i + 1}`] = {
      ign: p.ign,
      role: p.role,
      ...(p.playStyle && { playStyle: p.playStyle }),
      ...(p.secondRole && { secondRole: p.secondRole }),
      ...(p.previousTeam && { previousTeam: p.previousTeam }),
      ...(p.stats && { seasonStats: p.stats }),
    };
  });

  const now = Date.now();
  return {
    ownerUid,
    name,
    tag: "MPL MY",
    tier: "pro",
    shortName: team.tag,
    logoUrl: team.logoUrl || "",
    slogan: team.slogan || "",
    description: team.description || "",
    socials: team.socials,
    staff: Object.fromEntries(team.staff.map((s, i) => [`staff${i + 1}`, s])),
    roster,
    achievements: {
      [`mplmy-s${season}`]: `MPL MY Season ${season}: ${placeText(place)}`,
    },
    seasons: {
      [`s${season}`]: {
        regularSeason: { wins: wins(regular), losses: regular.length - wins(regular) },
        playoffs: playoffs.length
          ? { wins: wins(playoffs), losses: playoffs.length - wins(playoffs) }
          : null,
        placement: placeText(place),
        matches: team.matches,
      },
    },
    importedFrom: team.sourceUrl,
    importedAt: now,
    approved: APPROVE,
    createdAt: now,
    updatedAt: now,
  };
}

// ---- main ----
const places = placements(teams);
const logins = existsSync(LOGINS_FILE) ? JSON.parse(readFileSync(LOGINS_FILE, "utf8")) : {};

let db = null;
if (WRITE) {
  const keyJson =
    process.env.FIREBASE_SERVICE_ACCOUNT ||
    (process.env.FIREBASE_KEY_FILE && readFileSync(process.env.FIREBASE_KEY_FILE, "utf8"));
  if (!keyJson || !process.env.FIREBASE_DB_URL) {
    console.error("Need FIREBASE_SERVICE_ACCOUNT or FIREBASE_KEY_FILE, and FIREBASE_DB_URL");
    process.exit(1);
  }
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(keyJson)),
    databaseURL: process.env.FIREBASE_DB_URL,
  });
  db = admin.database();
}

console.log(`[orgs] ${teams.length} teams from ${source} (scraped ${scrapedAt})`);
console.log(WRITE ? `[orgs] WRITING, approved=${APPROVE}` : "[orgs] dry run, nothing is written");

for (const team of teams) {
  const name = DISPLAY_NAMES[team.name] || team.name;
  const key = orgKey(name);
  const email = `${key}@${EMAIL_DOMAIN}`;
  const line = `${name.padEnd(20)} orgDirectory/${key.padEnd(20)} ${email}`;

  if (!WRITE) {
    const org = buildOrg(team, places[team.tag], "<new uid>");
    console.log(
      `[orgs] would create ${line}\n        ${Object.keys(org.roster).length} players, ` +
        `${Object.keys(org.staff).length} staff, ${org.achievements[`mplmy-s${team.season || 18}`]}`
    );
    continue;
  }

  const existing = await db.ref(`orgDirectory/${key}`).once("value");
  if (existing.exists()) {
    console.log(`[orgs] skip, already exists: ${line}`);
    continue;
  }

  let user;
  try {
    user = await admin.auth().getUserByEmail(email);
    console.log(`[orgs] login already exists, reusing: ${email}`);
  } catch {
    const password = randomBytes(9).toString("base64url");
    user = await admin.auth().createUser({ email, password, displayName: name });
    logins[key] = { name, email, password, uid: user.uid };
    writeFileSync(LOGINS_FILE, JSON.stringify(logins, null, 2));
  }

  await db.ref(`orgDirectory/${key}`).set(buildOrg(team, places[team.tag], user.uid));
  console.log(`[orgs] created ${line}`);
}

if (WRITE) console.log(`[orgs] logins saved to ${LOGINS_FILE.pathname}`);
// the database connection keeps Node running otherwise
process.exit(0);
