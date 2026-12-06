// components/ui/ScreenHeader.tsx
// The same header on every screen: an optional back arrow, the TITLE//, then
// whatever buttons the screen adds and the alerts bell.
import React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Theme, fonts, useStyles, useTheme } from "../../theme";
import { useUnreadNotifications } from "../../hooks/useUnreadNotifications";
import { Text } from "./Text";
import { CutBox } from "./CutBox";

type Props = {
  title: string;
  /** text after the // (Home shows MATCH//UP) */
  suffix?: string;
  /** true shows a back arrow that goes back; a function runs instead. */
  back?: boolean | (() => void);
  /** buttons shown before the bell */
  right?: React.ReactNode;
  /** hide the alerts bell */
  noAlerts?: boolean;
};

export function IconButton({
  icon,
  label,
  onPress,
  badge,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  badge?: number;
}) {
  const C = useTheme();
  const s = useStyles(makeS);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} unread` : label}
      onPress={onPress}
      style={({ pressed }) => pressed && { opacity: 0.7 }}
      hitSlop={4}
    >
      <CutBox style={s.iconBtn} cut={10} corners={["tl", "br"]} fill={C.card} edge={C.border} edgeWidth={1}>
        <Ionicons name={icon} size={20} color={C.accent} />
      </CutBox>
      {!!badge && (
        <View style={s.badge}>
          <Text style={s.badgeText}>{badge > 9 ? "9+" : badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function ScreenHeader({ title, suffix = "", back, right, noAlerts }: Props) {
  const router = useRouter();
  const C = useTheme();
  const s = useStyles(makeS);
  const unread = useUnreadNotifications();

  return (
    <View style={s.row}>
      {!!back && (
        <IconButton
          icon="chevron-back"
          label="Back"
          onPress={typeof back === "function" ? back : () => router.back()}
        />
      )}
      <Text style={[s.title, !!back && s.titleSmall]} numberOfLines={1}>
        {title}
        <Text style={{ color: C.accent }}>//{suffix}</Text>
      </Text>
      {right}
      {!noAlerts && (
        <IconButton
          icon="notifications-outline"
          label="Alerts"
          badge={unread}
          onPress={() => router.push("/alerts")}
        />
      )}
    </View>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
    title: { flex: 1, fontFamily: fonts.titleItalic, fontSize: 30, color: C.text },
    titleSmall: { fontSize: 26, marginLeft: 2 },
    iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    badge: {
      position: "absolute",
      top: 4,
      right: 4,
      minWidth: 16,
      height: 16,
      borderRadius: 8,
      paddingHorizontal: 3,
      backgroundColor: C.danger,
      alignItems: "center",
      justifyContent: "center",
    },
    badgeText: { fontFamily: fonts.bold, fontSize: 10, color: C.onDanger },
  });
