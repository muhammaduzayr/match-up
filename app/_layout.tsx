// app/_layout.tsx
import React, { useEffect } from "react";
import { Stack, useSegments, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../hooks/useAuth";
import { useFonts } from "expo-font";
import {
  Barlow_400Regular,
  Barlow_500Medium,
  Barlow_600SemiBold,
  Barlow_700Bold,
} from "@expo-google-fonts/barlow";
import {
  BarlowCondensed_700Bold,
  BarlowCondensed_800ExtraBold,
  BarlowCondensed_800ExtraBold_Italic,
} from "@expo-google-fonts/barlow-condensed";
import { ThemeProvider, useTheme } from "../theme";
import { ScreenBackground } from "../components/ui/ScreenBackground";
import { UpdateBanner } from "../components/UpdateBanner";

function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const first = (segments[0] as string) || "";
    const publicRoutes = [
      "",
      "index",
      "loginpage",
      "signuppage",
      "org-login",
      "org-register",
      "help",
    ];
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

// Every screen gets the gradient, and keeps clear of notches and the navigation bar
function screenLayout({ children }: { children: React.ReactNode }) {
  return (
    <ScreenBackground>
      <SafeAreaView style={{ flex: 1 }}>{children}</SafeAreaView>
    </ScreenBackground>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    Barlow_700Bold,
    BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold,
    BarlowCondensed_800ExtraBold_Italic,
  });

  // the splash screen stays up meanwhile
  if (!fontsLoaded && !fontError) return null;

  return (
    <ThemeProvider>
      <SafeAreaProvider>
        <AppStack />
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

function AppStack() {
  const C = useTheme();
  return (
    <AuthProvider>
      <StatusBar style={C.mode === "dark" ? "light" : "dark"} />
      <AuthGate>
        <Stack
          id={undefined}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: C.bg },
          }}
          screenLayout={screenLayout}
        >
          {/* public */}
          <Stack.Screen name="index" />
          <Stack.Screen name="loginpage" />
          <Stack.Screen name="signuppage" />
          <Stack.Screen name="org-login" />
          <Stack.Screen name="alerts/index" />
          <Stack.Screen name="help" />
          <Stack.Screen name="feedback" />
          <Stack.Screen name="survey" />
          <Stack.Screen name="meta" />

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
          <Stack.Screen name="play" />
          <Stack.Screen name="settings" />

          {/* squads (adjust to group/groups based on your folder) */}
          <Stack.Screen name="group/index" />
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
      <UpdateBanner />
    </AuthProvider>
  );
}
