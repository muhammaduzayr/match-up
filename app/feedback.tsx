// app/feedback.tsx
// Testers send bugs and ideas here; they show up on the admin website.
import React, { useState } from "react";
import { View, ScrollView, Pressable, StyleSheet, Alert, Platform, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { ref, push, set, get } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { useAuth } from "../hooks/useAuth";
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";

const TYPES = [
  ["bug", "Something broke"],
  ["confusing", "Confusing"],
  ["idea", "Idea"],
  ["other", "Other"],
] as const;
type FeedbackType = (typeof TYPES)[number][0];

export default function Feedback() {
  const router = useRouter();
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const { user } = useAuth();
  const { from } = useLocalSearchParams<{ from?: string }>();

  const [type, setType] = useState<FeedbackType>("bug");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (!user) return;
    if (text.trim().length < 3) {
      Alert.alert("Tell us a bit more", "Describe what happened or what you'd change.");
      return;
    }
    setSending(true);
    try {
      const name = (await get(ref(rtdb, `profiles/${user.uid}/displayName`))).val();
      await set(push(ref(rtdb, "feedback")), {
        uid: user.uid,
        name: typeof name === "string" && name.trim() ? name.trim() : "Unnamed",
        type,
        text: text.trim(),
        screen: typeof from === "string" ? from : "",
        // helps reproduce a bug on the same kind of phone
        device: `${Platform.OS} ${Platform.Version}`,
        appVersion: Constants.expoConfig?.version ?? "",
        createdAt: Date.now(),
        status: "new",
      });
      Alert.alert("Thank you!", "Your feedback was sent to the Match-Up team.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e: any) {
      console.log("feedback send error", e);
      Alert.alert("Not sent", e?.message ?? "Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Pressable style={styles.back} onPress={() => router.back()}>
        <Ionicons name="chevron-back" size={22} color={C.accent} />
        <Text style={styles.backText}>Back</Text>
      </Pressable>

      <Text style={styles.title}>SEND FEEDBACK</Text>
      <Text style={styles.hint}>Found a problem or have an idea? Tell us. Every message is read.</Text>

      <Text style={styles.label}>What is it about?</Text>
      <View style={styles.types}>
        {TYPES.map(([value, label]) => {
          const active = type === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.type, active && styles.typeActive]}
              onPress={() => setType(value)}
            >
              <Text style={[styles.typeText, active && { color: C.onAccent }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Details</Text>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={2000}
        placeholder={
          type === "bug"
            ? "What did you tap, what did you expect, and what happened instead?"
            : "Tell us what you think."
        }
      />
      <Text style={styles.count}>{text.length}/2000</Text>

      <Pressable
        style={[styles.send, sending && { opacity: 0.6 }]}
        disabled={sending}
        onPress={send}
      >
        {sending ? (
          <ActivityIndicator color={C.onAccent} />
        ) : (
          <>
            <Ionicons name="send" size={18} color={C.onAccent} />
            <Text style={styles.sendText}>SEND</Text>
          </>
        )}
      </Pressable>

      <Text style={styles.hint}>
        Your name and phone type are sent with it, so we can follow up. Don't include passwords.
      </Text>
    </ScrollView>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
    content: { padding: 18, paddingBottom: 40, gap: 10 },
    back: { flexDirection: "row", alignItems: "center", gap: 4, height: 42 },
    backText: { color: C.accent, fontSize: 14 },
    title: { fontFamily: fonts.titleItalic, fontSize: 32 },
    hint: { fontSize: 13, color: C.dim, lineHeight: 18 },
    label: { fontFamily: fonts.semibold, fontSize: 14, marginTop: 8 },
    types: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    type: {
      minHeight: 44,
      paddingHorizontal: 14,
      justifyContent: "center",
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    typeActive: { backgroundColor: C.accentFill, borderColor: C.accentFill, experimental_backgroundImage: C.primaryCss },
    typeText: { fontFamily: fonts.heading, fontSize: 15 },
    input: {
      minHeight: 140,
      textAlignVertical: "top",
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      padding: 12,
      fontSize: 15,
    },
    count: { alignSelf: "flex-end", fontSize: 11, color: C.dim },
    send: {
      height: 52,
      marginTop: 6,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: C.accentFill,
      experimental_backgroundImage: C.primaryCss,
    },
    sendText: { fontFamily: fonts.titleItalic, fontSize: 21, color: C.onAccent },
  });
