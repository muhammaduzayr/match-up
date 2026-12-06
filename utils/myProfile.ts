// utils/myProfile.ts
// Finds the organization a user owns, and opens the right profile screen for them.
// (Moved out of app/home.tsx unchanged so the bottom bar can use it too.)
import { ref, get } from "firebase/database";
import type { useRouter } from "expo-router";

type Router = ReturnType<typeof useRouter>;
import { rtdb, auth } from "../firebaseConfig";

export type OrgSummary = {
  key: string;
  name: string;
  logoUrl: string;
  tag: string;
  tier: string;
  approved: boolean;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export async function findMyOrg(uid: string): Promise<OrgSummary | null> {
  const snap = await get(ref(rtdb, "orgDirectory"));
  if (!snap.exists()) return null;
  const all = snap.val() as Record<string, any>;
  for (const k of Object.keys(all)) {
    if (all[k]?.ownerUid === uid) {
      const org = all[k] || {};
      return {
        key: k,
        name: org.name ?? "",
        logoUrl:
          str(org.logoUrl) ||
          (str(org.logoBase64) ? `data:image/jpeg;base64,${str(org.logoBase64)}` : ""),
        tag: str(org.tag),
        tier: str(org.tier),
        approved: org.approved === true,
      };
    }
  }
  return null;
}

type Go = (href: any) => void;

/** Organization owners go to their org profile, players to /profile. */
export async function openMyProfile(
  router: Router,
  go: Go = (href) => router.push(href),
  known?: OrgSummary | null
) {
  const me = auth.currentUser?.uid;
  if (!me) {
    router.push("/loginpage");
    return;
  }

  try {
    const mine = known ?? (await findMyOrg(me));
    if (mine) {
      go({ pathname: "/org-profile", params: { orgKey: mine.key } });
      return;
    }
  } catch (e) {
    console.log("home: routeToProfile error", e);
  }
  go("/profile");
}
