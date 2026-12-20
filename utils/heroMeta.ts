// utils/heroMeta.ts
// The hero tier list and patch notes the sync saves under metaHeroes/ every few hours
// (tools/mlbb-news-sync/hero-meta.js, from MLBBDex).
import { get, ref } from "firebase/database";
import { rtdb } from "../firebaseConfig";

export const TIERS = ["S+", "S", "A", "B", "C"] as const;
export const LANES = ["Exp", "Jungle", "Mid", "Gold", "Roam"] as const;

export const TIER_COLORS: Record<string, string> = {
  "S+": "#FFB400", // gold
  SS: "#FFB400",
  S: "#FF6B6B", // red
  A: "#AE63FF", // purple
  B: "#4EA8DE", // blue
  C: "#8E979E", // grey
  D: "#ADB5BD", // light grey
};

export type ChangeType = "buff" | "nerf" | "adjust";

export type RankedHero = {
  name: string;
  slug: string;
  tier: string;
  lanes?: string[];
  win: number;
  ban: number;
  pick: number;
  /** measured on few games, so its tier is less certain */
  fewGames?: boolean;
};

export type LiveMeta = { measuredAt: number; updatedAt: number; patch: string; heroes: RankedHero[] };

export type PatchSummary = {
  key: string;
  version: string;
  date: string;
  /** test server: these changes may never reach the real game */
  advanced?: boolean;
  buffs: number;
  nerfs: number;
  adjusted: number;
};

export type HeroChange = {
  hero: string;
  type: ChangeType;
  note?: string;
  parts?: {
    name?: string;
    changes?: { label?: string; before?: string; after?: string; text?: string }[];
  }[];
};

export type Patch = {
  version: string;
  date: string;
  advanced?: boolean;
  link?: string;
  source?: string;
  newHeroes?: { name: string; title?: string; about?: string; skills?: { name: string; text: string }[] }[];
  changes?: HeroChange[];
  sections?: { title: string; blocks: { kind: "heading" | "text" | "bullet"; text: string }[] }[];
};

const read = async <T,>(path: string): Promise<T | null> =>
  (await get(ref(rtdb, `metaHeroes/${path}`))).val() as T | null;

export const loadLiveMeta = () => read<LiveMeta>("live");
export const loadPatchList = () => read<PatchSummary[]>("patchList");
export const loadPatch = (key: string) => read<Patch>(`patches/${key}`);
export const patchKey = (version: string) => version.replace(/[.#$/[\]]/g, "-");

export const formatDay = (value: string | number) => {
  const d = new Date(value);
  return isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
