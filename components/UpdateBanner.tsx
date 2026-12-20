// components/UpdateBanner.tsx
// "Update ready, tap to restart", shown once a new version has finished downloading.
// The phone looks for updates when the app starts; this also looks when someone comes back to the
// app, because it can stay open in the background for days.
// Only installed apps get updates this way, so Expo Go never loads the updates package.
import React, { useEffect, useRef, useState } from "react";
import { Alert, AppState, Pressable, StyleSheet, View } from "react-native";
import { isRunningInExpoGo } from "expo";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text } from "./ui/Text";

const Updates: typeof import("expo-updates") | null = isRunningInExpoGo() ? null : require("expo-updates");

const CHECK_EVERY_MS = 10 * 60 * 1000;

export function UpdateBanner() {
  return Updates?.isEnabled ? <Banner updates={Updates} /> : null;
}

function Banner({ updates }: { updates: typeof import("expo-updates") }) {
  const C = useTheme();
  const s = useStyles(makeS);
  const insets = useSafeAreaInsets();
  const { isUpdatePending, downloadedUpdate } = updates.useUpdates();
  const [hidden, setHidden] = useState<string | null>(null);
  const [restarting, setRestarting] = useState(false);
  // the app has just looked for one by itself
  const lastCheck = useRef(Date.now());

  useEffect(() => {
    const sub = AppState.addEventListener("change", async (state) => {
      if (state !== "active" || Date.now() - lastCheck.current < CHECK_EVERY_MS) return;
      lastCheck.current = Date.now();
      try {
        const found = await updates.checkForUpdateAsync();
        if (found.isAvailable) await updates.fetchUpdateAsync();
      } catch {
        // no internet: it looks again next time
      }
    });
    return () => sub.remove();
  }, [updates]);

  const id = downloadedUpdate?.updateId ?? "update";
  if (!isUpdatePending || hidden === id) return null;

  const restart = async () => {
    setRestarting(true);
    try {
      await updates.reloadAsync();
    } catch {
      setRestarting(false);
      Alert.alert("Couldn't restart", "Close Match-Up fully and open it again to get the update.");
    }
  };

  return (
    // above the bottom navigation, and left of Home's + button
    <View style={[s.box, { bottom: insets.bottom + 68 + 14 }]} accessibilityLiveRegion="polite">
      <Pressable
        style={({ pressed }) => [s.main, pressed && { opacity: 0.75 }]}
        onPress={restart}
        disabled={restarting}
        accessibilityRole="button"
        accessibilityLabel="Update ready. Tap to restart the app"
      >
        <Ionicons name="refresh" size={22} color={C.onAccent} />
        <View style={{ flexShrink: 1 }}>
          <Text style={s.title}>UPDATE READY</Text>
          <Text style={s.sub}>{restarting ? "Restarting..." : "Tap to restart"}</Text>
        </View>
      </Pressable>
      <Pressable
        style={({ pressed }) => [s.close, pressed && { opacity: 0.6 }]}
        onPress={() => setHidden(id)}
        disabled={restarting}
        accessibilityRole="button"
        accessibilityLabel="Later"
      >
        <Ionicons name="close" size={20} color={C.onAccent} />
      </Pressable>
    </View>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    box: {
      position: "absolute",
      left: 14,
      right: 92,
      minHeight: 58,
      flexDirection: "row",
      backgroundColor: C.accentFill,
      boxShadow: "0 4px 14px rgba(0,0,0,0.35)",
    },
    main: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 14, paddingVertical: 8 },
    title: { fontFamily: fonts.title, fontSize: 18, color: C.onAccent },
    sub: { fontFamily: fonts.medium, fontSize: 14, color: C.onAccent },
    close: { width: 48, alignItems: "center", justifyContent: "center" },
  });
