// utils/notifications.ts
import { ref, push, set, update } from "firebase/database";
import { rtdb } from "../firebaseConfig";

export type NotificationPayload = {
  type: string;        // "squad_request", "squad_accept", "scrim_request", "match_post_join", "system", ...
  title: string;
  body: string;
  payload?: any;       // e.g. { squadId, scrimId, postId, requesterUid, ... }
};

export type StoredNotification = NotificationPayload & {
  createdAt: number;
  isRead: boolean;
};

/**
 * Low-level helper: create a notification for a single user.
 * Returns the new notification id (or undefined on error).
 */
export async function createNotificationForUser(
  uid: string,
  data: NotificationPayload
): Promise<string | undefined> {
  if (!uid) return;

  const notifRef = push(ref(rtdb, `notifications/${uid}`));
  const toStore: StoredNotification = {
    ...data,
    createdAt: Date.now(),
    isRead: false,
  };

  await set(notifRef, toStore);
  return notifRef.key ?? undefined;
}

/**
 * Mark a single notification as read.
 */
export async function markNotificationRead(
  uid: string,
  notificationId: string
) {
  if (!uid || !notificationId) return;
  await update(ref(rtdb, `notifications/${uid}/${notificationId}`), {
    isRead: true,
  });
}

/**
 * Mark a list of notifications as read.
 * (Your Alerts screen may call this in a loop – this helper is here
 * mostly for future optimisation if you want to batch things.)
 */
export async function markAllNotificationsRead(
  uid: string,
  notificationIds: string[]
) {
  if (!uid || !notificationIds?.length) return;

  const updates: Record<string, any> = {};
  for (const nid of notificationIds) {
    updates[`notifications/${uid}/${nid}/isRead`] = true;
  }
  await update(ref(rtdb), updates);
}

/* ------------------------------------------------------------------
 * Convenience helpers for common events in the app
 * ------------------------------------------------------------------ */

/**
 * When a player sends a squad join request, notify the squad leader.
 */
export async function notifySquadJoinRequest(opts: {
  leaderUid: string;
  squadId: string;
  squadName?: string;
  requesterUid: string;
  requesterName?: string;
}) {
  const { leaderUid, squadId, squadName, requesterUid, requesterName } = opts;
  if (!leaderUid || !squadId) return;

  const displayName = requesterName || "A player";
  const title = "New squad join request";
  const body = `${displayName} wants to join${
    squadName ? ` ${squadName}` : " your squad"
  }.`;

  return createNotificationForUser(leaderUid, {
    type: "squad_request",
    title,
    body,
    payload: {
      squadId,
      squadName: squadName ?? null,
      requesterUid,
      requesterName: requesterName ?? null,
    },
  });
}

/**
 * When a squad leader accepts a join request, notify that player.
 */
export async function notifySquadJoinAccepted(opts: {
  playerUid: string;
  squadId: string;
  squadName?: string;
}) {
  const { playerUid, squadId, squadName } = opts;
  if (!playerUid || !squadId) return;

  return createNotificationForUser(playerUid, {
    type: "squad_accept",
    title: "Squad request accepted",
    body: `You have been accepted into ${squadName || "a squad"}.`,
    payload: {
      squadId,
      squadName: squadName ?? null,
    },
  });
}

/**
 * When a squad sends a scrim request to another squad/scrim owner.
 */
export async function notifyScrimRequest(opts: {
  targetLeaderUid: string;
  scrimId: string;
  fromSquadId: string;
  fromSquadName?: string;
}) {
  const { targetLeaderUid, scrimId, fromSquadId, fromSquadName } = opts;
  if (!targetLeaderUid || !scrimId) return;

  return createNotificationForUser(targetLeaderUid, {
    type: "scrim_request",
    title: "New scrim request",
    body: `${fromSquadName || "A squad"} sent you a scrim request.`,
    payload: {
      scrimId,
      fromSquadId,
      fromSquadName: fromSquadName ?? null,
    },
  });
}

/**
 * When a scrim request is accepted, notify the challenger leader.
 */
export async function notifyScrimAccepted(opts: {
  challengerLeaderUid: string;
  scrimId: string;
  vsSquadName?: string;
}) {
  const { challengerLeaderUid, scrimId, vsSquadName } = opts;
  if (!challengerLeaderUid || !scrimId) return;

  return createNotificationForUser(challengerLeaderUid, {
    type: "scrim_accept",
    title: "Scrim request accepted",
    body: `${vsSquadName || "Opponent squad"} accepted your scrim request.`,
    payload: { scrimId, vsSquadName: vsSquadName ?? null },
  });
}

/**
 * When someone applies / joins a matchmaking post, notify the post owner.
 */
export async function notifyMatchmakingJoin(opts: {
  ownerUid: string;
  postId: string;
  requesterUid: string;
  requesterName?: string;
}) {
  const { ownerUid, postId, requesterUid, requesterName } = opts;
  if (!ownerUid || !postId) return;

  return createNotificationForUser(ownerUid, {
    type: "match_post_join",
    title: "New matchmaking applicant",
    body: `${requesterName || "A player"} responded to your matchmaking post.`,
    payload: {
      postId,
      requesterUid,
      requesterName: requesterName ?? null,
    },
  });
}
