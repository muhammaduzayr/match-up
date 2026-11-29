// utils/squads.ts
import { ref, get } from "firebase/database";
import { rtdb } from "../firebaseConfig";

export type SquadRef = { id: string; name: string };

/**
 * Finds the squad a player belongs to from /squads membership.
 * Membership is the source of truth: profiles/{uid}.squad can't be updated
 * by the leader when they accept someone, and goes stale when a player leaves.
 */
export async function findUserSquad(uid: string): Promise<SquadRef | null> {
  const snap = await get(ref(rtdb, "squads"));
  if (!snap.exists()) return null;

  const all = snap.val() as Record<
    string,
    { name?: string; leaderUid?: string; members?: Record<string, unknown> }
  >;

  // Prefer a squad the player leads, then any squad they're a member of
  const entries = Object.entries(all);
  const hit =
    entries.find(([_, s]) => s?.leaderUid === uid) ||
    entries.find(([_, s]) => !!s?.members?.[uid]);

  return hit ? { id: hit[0], name: hit[1]?.name || "Unnamed squad" } : null;
}
