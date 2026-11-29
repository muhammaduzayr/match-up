// hooks/useUnreadNotifications.ts
import { useEffect, useState } from "react";
import { ref, onValue, off } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { useAuth } from "../hooks/useAuth";

export function useUnreadNotifications() {
  const { user } = useAuth();
  const uid = user?.uid;
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!uid) {
      setUnreadCount(0);
      return;
    }

    const notifRef = ref(rtdb, `notifications/${uid}`);

    const handle = (snap: any) => {
      if (!snap.exists()) {
        setUnreadCount(0);
        return;
      }
      const raw = snap.val() as Record<string, any>;
      let count = 0;
      Object.values(raw).forEach((v: any) => {
        if (!v.isRead) count += 1;
      });
      setUnreadCount(count);
    };

    onValue(notifRef, handle);

    return () => {
      off(notifRef, "value", handle);
    };
  }, [uid]);

  return unreadCount;
}
