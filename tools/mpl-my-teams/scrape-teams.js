// tools/mpl-my-teams/scrape-teams.js
// Reads every team page on the official MPL MY site and writes teams.json.
// Run: node scrape-teams.js
//
// Kept: team name, tag, logo, slogan, description, social links, staff,
// players (IGN, role, play style, 2nd role, previous team, season stats),
// and this season's match results.
// Left out on purpose: players' birth dates, ages, home towns and photos.
// They are personal details the app doesn't need, and the photo links expire.

import * as cheerio from "cheerio";
import { writeFileSync } from "node:fs";

const BASE = "https://my.mpl.mobilelegends.com";
const UA = "Mozilla/5.0 (compatible; match-up-team-import)";

const clean = (s = "") => s.replace(/\s+/g, " ").trim();
const num = (s) => {
  const n = Number(clean(s));
  return Number.isFinite(n) ? n : null;
};

async function getHtml(path) {
  const res = await fetch(BASE + path, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${res.statusText}`);
  return res.text();
}

// Team page links appear in the site menu on every page
async function listTeamSlugs() {
  const $ = cheerio.load(await getHtml("/teams"));
  const slugs = new Set();
  $('a[href*="/team/"]').each((_, a) => {
    const m = ($(a).attr("href") || "").match(/\/team\/([a-z0-9-]+)\/?$/i);
    if (m) slugs.add(m[1]);
  });
  return [...slugs];
}

function parseTalentCard($, card) {
  const $c = $(card);
  const role = clean($c.find(".talent-role span").last().text());
  const ign = clean($c.find(".talent-name > span").first().text());
  const playStyle = clean($c.find(".archetype-wrapper").text()) || null;

  const stats = {};
  $c.find(".tooltip-row").each((_, row) => {
    const label = clean($(row).find("span").first().text()).replace(/:$/, "");
    const value = num($(row).find(".tooltip-value").text());
    const key = {
      Kills: "kills",
      Deaths: "deaths",
      Assists: "assists",
      "Total Matches": "matches",
      Savage: "savage",
      Maniac: "maniac",
    }[label];
    if (key && value !== null) stats[key] = value;
  });

  // The overlay has "Previous team" (logo + name) and "2nd role"
  let previousTeam = null;
  let secondRole = null;
  $c.find(".easter-egg-col").each((_, col) => {
    const title = clean($(col).find(".easter-egg-title").text());
    if (/previous team/i.test(title)) {
      previousTeam = clean($(col).find(".easter-egg-logo-name").text()) || null;
    } else if (/2nd role/i.test(title)) {
      secondRole = clean($(col).text().replace(/2nd role/i, "")) || null;
    }
  });

  const tier = clean($c.find(".tier-badge img").attr("alt") || "") || null;

  return {
    ign,
    role,
    playStyle,
    secondRole,
    previousTeam,
    tier,
    stats: Object.keys(stats).length ? stats : null,
  };
}

const STAFF_ROLES = /coach|analyst|manager/i;

function parseMatches($) {
  const seasonMatch = clean($("body").text()).match(/Match Season (\d+)/i);
  if (!seasonMatch) return { season: null, matches: [] };
  const season = seasonMatch ? Number(seasonMatch[1]) : null;

  // The site's match blocks are nested inside each other (unclosed tags), so
  // read the section as text. Each match reads:
  // "Week 1 15 Aug - 20.15 SRG 2-0 iG WIN"  or  "Playoffs 1 Nov - 17.30 SRG 4-3 TR WIN"
  const body = clean($("body").text());
  const text = body.slice(Math.max(0, body.search(/Match Season \d+/i)));
  const re =
    /(Week \d+|Playoffs|Play-?ins?|Upper Bracket[^0-9]*|Lower Bracket[^0-9]*|Grand Finals?) (\d{1,2} [A-Za-z]{3}) - (\d{1,2}[.:]\d{2}) (\S+) (\d+)-(\d+) (\S+) (WIN|LOSE)/gi;
  const matches = [];
  for (const m of text.matchAll(re)) {
    matches.push({
      stage: clean(m[1]),
      date: m[2],
      time: m[3].replace(".", ":"),
      home: m[4],
      away: m[7],
      homeScore: Number(m[5]),
      awayScore: Number(m[6]),
      result: m[8].toUpperCase() === "WIN" ? "win" : "loss",
    });
  }
  return { season, matches };
}

async function scrapeTeam(slug) {
  const $ = cheerio.load(await getHtml(`/team/${slug}`));

  const name = clean($(".text-fit-parent").first().text());
  if (!name) throw new Error("team name not found (page layout changed?)");
  const logoRaw = $("img.team-logo").attr("src") || "";
  // logos are served through wsrv.nl; keep the direct image link
  const logoUrl = logoRaw.replace(/^https:\/\/wsrv\.nl\/\?url=/, "") || null;
  const description = clean($(".team-desc").text()) || null;
  // the slogan box also contains the description; keep only the slogan line
  const slogan =
    clean($(".description-slogan-wrapper").text().replace($(".team-desc").text(), "")) || null;

  const socials = {};
  $(".team-social-media a").each((_, a) => {
    const href = $(a).attr("href") || "";
    const site = (href.match(/(facebook|instagram|tiktok|youtube|twitter|x)\.com/i) || [])[1];
    if (site) socials[site.toLowerCase()] = href;
  });

  const staff = [];
  const players = [];
  $(".talent-card").each((_, card) => {
    const t = parseTalentCard($, card);
    if (!t.ign) return;
    if (STAFF_ROLES.test(t.role)) {
      staff.push({ name: t.ign, role: t.role });
    } else {
      players.push(t);
    }
  });

  const { season, matches } = parseMatches($);
  // The tag is the short name that appears in every one of the team's matches
  let tag = null;
  if (matches.length) {
    const counts = {};
    for (const m of matches) for (const t of [m.home, m.away]) counts[t] = (counts[t] || 0) + 1;
    tag = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  }
  const wins = matches.filter((m) => m.result === "win").length;

  return {
    slug,
    name,
    tag,
    logoUrl,
    slogan,
    description,
    socials,
    staff,
    players,
    season,
    record: { wins, losses: matches.length - wins },
    matches,
    sourceUrl: `${BASE}/team/${slug}`,
  };
}

const slugs = await listTeamSlugs();
console.log(`[teams] found ${slugs.length} teams: ${slugs.join(", ")}`);

const teams = [];
for (const slug of slugs) {
  try {
    const team = await scrapeTeam(slug);
    teams.push(team);
    console.log(
      `[teams] ${team.name} (${team.tag}): ${team.players.length} players, ${team.staff.length} staff, ${team.record.wins}-${team.record.losses}`
    );
  } catch (err) {
    console.error(`[teams] ${slug} failed:`, err.message);
  }
}

const out = {
  source: BASE,
  scrapedAt: new Date().toISOString(),
  teams,
};
writeFileSync(new URL("./teams.json", import.meta.url), JSON.stringify(out, null, 2));
console.log(`[teams] wrote teams.json (${teams.length} teams)`);
