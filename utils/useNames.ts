// utils/useNames.ts
// Looks up player names for a list of user IDs, so screens don't show the IDs.
import { useEffect, useState } from "react";
import { ref, get } from "firebase/database";
import { rtdb } from "../firebaseConfig";

const known = new Map<string, string>();

export function useNames(uids: string[]) {
  const [, setLoaded] = useState(0);
  const wanted = uids.join(",");

  useEffect(() => {
    const missing = uids.filter((uid) => !known.has(uid));
    if (!missing.length) return;
    Promise.all(
      missing.map(async (uid) => {
        try {
          const snap = await get(ref(rtdb, `profiles/${uid}/displayName`));
          known.set(uid, String(snap.val() || "").trim() || "Unnamed player");
        } catch (e) {
          console.log("name lookup error", e);
        }
      })
    ).then(() => setLoaded((n) => n + 1));
  }, [wanted]);

  return (uid: string) => known.get(uid) ?? "…";
}
