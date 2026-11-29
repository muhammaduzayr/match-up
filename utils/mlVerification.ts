// utils/mlVerification.ts
// What a profile's ML ID badge is allowed to say.

export type MlBadgeLevel = "owner" | "screenshot" | null;

type MlFields = {
  mlId?: string;
  mlServerId?: string;
  mlVerified?: boolean;
  verifiedMlId?: string;
  verifiedServerId?: string;
  ownerVerified?: string;
};

/**
 * Keeps only digits. Also splits "133786686 (2680)" if both were typed in one box.
 */
export function cleanMlInput(mlId: string, serverId: string) {
  const both = mlId.match(/(\d{6,12})\s*\(\s*(\d{3,6})\s*\)?/);
  return {
    mlId: both ? both[1] : mlId.replace(/\D/g, ""),
    serverId: serverId.replace(/\D/g, "") || (both ? both[2] : ""),
  };
}

export const isValidMlId = (id: string) => /^\d{6,12}$/.test(id);
export const isValidServerId = (id: string) => /^\d{3,6}$/.test(id);

export const mlKey = (mlId: string, serverId: string) => `${mlId}_${serverId}`;

/** The check only counts for the ID and server currently on the profile. */
export function getMlBadge(p?: MlFields | null): MlBadgeLevel {
  if (!p?.mlId || !p.mlServerId) return null;
  if (p.ownerVerified === mlKey(p.mlId, p.mlServerId)) return "owner";
  if (p.mlVerified && p.verifiedMlId === p.mlId && p.verifiedServerId === p.mlServerId) {
    return "screenshot";
  }
  return null;
}
