// components/ui/ThemeSwitch.tsx
// Lets the user pick System, Light or Dark.
import React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Theme, ThemePreference, fonts, useStyles, useThemePreference } from "../../theme";
import { Text } from "./Text";

const OPTIONS: ThemePreference[] = ["system", "light", "dark"];

export function ThemeSwitch() {
  const styles = useStyles(makeStyles);
  const { preference, setPreference } = useThemePreference();

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>APPEARANCE</Text>
      <View style={styles.row}>
        {OPTIONS.map((o) => {
          const active = preference === o;
          return (
            <Pressable
              key={o}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.option, active && styles.active]}
              onPress={() => setPreference(o)}
            >
              <Text style={[styles.label, active && styles.activeLabel]}>{o.toUpperCase()}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
    wrap: { marginHorizontal: 18, marginTop: 20, gap: 8 },
    title: { fontFamily: fonts.titleItalic, fontSize: 18 },
    row: { flexDirection: "row", gap: 6 },
    option: {
      flex: 1,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    active: { experimental_backgroundImage: C.primaryCss, backgroundColor: C.accentFill },
    label: { fontFamily: fonts.heading, fontSize: 15 },
    activeLabel: { color: C.onAccent },
  });
