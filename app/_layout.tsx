// app/_layout.tsx
import React, { useEffect } from "react";
import { Stack, useSegments, useRouter } from "expo-router";
import { AuthProvider, useAuth } from "../hooks/useAuth";

function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const first = (segments[0] as string) || "";
    const publicRoutes = ["", "index", "loginpage", "signuppage", "org-login"];
    const isPublic = publicRoutes.includes(first);

    if (!user && !isPublic) {
      router.replace("/loginpage");
      return;
    }

    if (
      user &&
      (first === "" ||
        first === "index" ||
        first === "loginpage" ||
        first === "signuppage")
    ) {
      router.replace("/home");
    }
  }, [loading, user, segments]);

  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <AuthGate>
        <Stack screenOptions={{ headerShown: false }}>
          {/* public */}
          <Stack.Screen name="index" />
          <Stack.Screen name="loginpage" />
          <Stack.Screen name="signuppage" />
          <Stack.Screen name="org-login" />

          {/* org */}
          <Stack.Screen name="org-profile" />
          <Stack.Screen name="org-profile-edit" />
          <Stack.Screen name="org-register" />

          {/* tournaments */}
          <Stack.Screen name="tournaments/index" />
          <Stack.Screen name="tournaments/new" />
          <Stack.Screen name="tournaments/[tid]" />

          {/* user */}
          <Stack.Screen name="home" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="profile-edit" />
          <Stack.Screen name="matchmaking" />
          <Stack.Screen name="statistics" />

          {/* squads (adjust to group/groups based on your folder) */}
          <Stack.Screen name="group/index" />
          <Stack.Screen name="group/new" />
          <Stack.Screen name="group/[squadId]" />

          {/* profile view from roster */}
          <Stack.Screen name="profile-view/[uid]" />

          {/* scrims */}
          <Stack.Screen name="scrim/index" />
          <Stack.Screen name="scrim/new" />
          <Stack.Screen name="scrim/[scrimId]" />

          {/* admin dashboard */}
          <Stack.Screen name="admin/index" />
        </Stack>
      </AuthGate>
    </AuthProvider>
  );
}
