// components/FeedbackLink.tsx
import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text } from "./ui/Text";

/** Opens the feedback screen; `from` records which screen the tester was on. */
export function FeedbackLink({ from }: { from: string }) {
  const router = useRouter();
  const C = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      style={styles.button}
      onPress={() => router.push({ pathname: "/feedback", params: { from } })}
    >
      <Ionicons name="chatbubble-ellipses-outline" size={18} color={C.accent} />
      <Text style={styles.text}>SEND FEEDBACK</Text>
    </Pressable>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
    button: {
      marginHorizontal: 18,
      marginTop: 20,
      height: 48,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      borderWidth: 1,
      borderColor: C.accent,
    },
    text: { fontFamily: fonts.heading, fontSize: 16, color: C.accent },
  });
