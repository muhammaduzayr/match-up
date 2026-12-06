// utils/ranks.ts
// The ML ranks in order, and the logo for each one.
// Master has no logo file yet, so it returns undefined and screens show a placeholder.

export const RANK_ORDER = [
  "Warrior",
  "Elite",
  "Master",
  "Grandmaster",
  "Epic",
  "Legend",
  "Mythic",
  "Mythical Honor",
  "Mythical Glory",
  "Mythical Immortal",
] as const;

export const RANK_LOGOS: Record<string, any> = {
  Warrior: require("../assets/images/warrior.png"),
  Elite: require("../assets/images/elite.png"),
  Grandmaster: require("../assets/images/grandmaster.png"),
  Epic: require("../assets/images/epic.png"),
  Legend: require("../assets/images/legend.png"),
  Mythic: require("../assets/images/mythic.png"),
  "Mythical Honor": require("../assets/images/mythical-honor.png"),
  "Mythical Glory": require("../assets/images/mythical-glory.png"),
  "Mythical Immortal": require("../assets/images/mythical-immortal.png"),
};

export const isKnownRank = (rank?: string | null) =>
  !!rank && (RANK_ORDER as readonly string[]).includes(rank);

/** The rank a free-text requirement names ("Mythic+", "legend and up"), longest match first. */
export function rankIn(text?: string | null): string | undefined {
  const t = (text || "").toLowerCase();
  if (!t) return undefined;
  return [...RANK_ORDER]
    .sort((a, b) => b.length - a.length)
    .find((r) => t.includes(r.toLowerCase()));
}
