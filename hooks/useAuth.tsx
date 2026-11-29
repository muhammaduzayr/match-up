// hooks/useAuth.tsx
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { Alert } from "react-native";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { ref, get } from "firebase/database";
import { auth, rtdb } from "../firebaseConfig";

type AdminRole = "creator" | "mplAdmin" | null;

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  adminRole: AdminRole;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  adminRole: null,
  logout: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [adminRole, setAdminRole] = useState<AdminRole>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      console.log("Auth changed. uid:", firebaseUser?.uid);
      setUser(firebaseUser);
      setLoading(false);
      setAdminRole(null);

      if (firebaseUser) {
        // Banned users are blocked by the rules; tell them why and sign them out
        try {
          const banSnap = await get(ref(rtdb, `bannedUsers/${firebaseUser.uid}`));
          if (banSnap.exists()) {
            const reason = (banSnap.val() as { reason?: string })?.reason;
            Alert.alert(
              "Account banned",
              reason
                ? `Your account has been banned: ${reason}`
                : "Your account has been banned from Match-Up."
            );
            await signOut(auth);
            return;
          }
        } catch (err) {
          console.log("useAuth: failed to check ban", err);
        }

        try {
          const uid = firebaseUser.uid;
          const snap = await get(ref(rtdb, `adminRoles/${uid}`));
          console.log(
            "adminRoles snapshot for",
            uid,
            "exists:",
            snap.exists(),
            "value:",
            snap.val()
          );
          if (snap.exists()) {
            const val = snap.val() as { role?: string };
            if (val.role === "creator" || val.role === "mplAdmin") {
              setAdminRole(val.role as AdminRole);
            }
          }
        } catch (err) {
          console.log("useAuth: failed to load admin role", err);
        }
      }
    });

    return () => unsub();
  }, []);

  const logout = async () => {
    await signOut(auth);
    setAdminRole(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, adminRole, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
