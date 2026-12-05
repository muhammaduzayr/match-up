// app/help.tsx
import React, { useState } from "react";
import { View, ScrollView, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { FeedbackLink } from "../components/FeedbackLink";
import { useAuth } from "../hooks/useAuth";

const FAQS: [string, string][] = [
  [
    "How do I verify my ML ID?",
    "Open your profile, tap Edit, type your ML ID and Server ID, then upload a full, unedited screenshot of your in-game profile page.",
  ],
  [
    "What do the badges mean?",
    "Screenshot checked: your screenshot matched your ID. Owner verified: an admin confirmed the account is really yours.",
  ],
  [
    "How do I join a squad?",
    "Open Squads, choose a squad and tap Request to join. The leader gets an alert and can accept you.",
  ],
  [
    "Who can create a scrim?",
    "Only a squad leader. Create your own squad first, or ask your leader.",
  ],
  [
    "How do I register an organisation?",
    "Choose Register as Organization when signing up. It shows as pending until an admin approves it.",
  ],
  [
    "I forgot my password.",
    "On the Login screen, type your email and tap Forgot password. Check your spam folder for the link.",
  ],
  [
    "Why can't I post or change anything?",
    "Your account may have been banned. You'll see a message with the reason when you log in.",
  ],
];

export default function Help() {
  const router = useRouter();
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState<number | null>(0);
  const { user } = useAuth();

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable style={styles.back} onPress={() => router.back()}>
        <Ionicons name="chevron-back" size={22} color={C.accent} />
        <Text style={styles.backText}>Back</Text>
      </Pressable>

      <Text style={styles.title}>HELP & FAQS</Text>

      {FAQS.map(([question, answer], i) => (
        <Pressable
          key={question}
          style={styles.card}
          accessibilityRole="button"
          accessibilityState={{ expanded: open === i }}
          onPress={() => setOpen(open === i ? null : i)}
        >
          <View style={styles.row}>
            <Text style={styles.question}>{question}</Text>
            <Ionicons name={open === i ? "remove" : "add"} size={20} color={C.accent} />
          </View>
          {open === i && <Text style={styles.answer}>{answer}</Text>}
        </Pressable>
      ))}

      {/* sending feedback needs an account */}
      {!!user && <FeedbackLink from="help" />}

      <Text style={styles.footnote}>
        Still stuck? Contact the Match-Up admin. Never share your password or Moonton verification
        codes with anyone.
      </Text>
    </ScrollView>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
    content: { padding: 18, paddingBottom: 40, gap: 10 },
    back: { flexDirection: "row", alignItems: "center", gap: 4, height: 42 },
    backText: { color: C.accent, fontSize: 14 },
    title: { fontFamily: fonts.titleItalic, fontSize: 32, marginBottom: 6 },
    card: { backgroundColor: C.card, padding: 14, gap: 8, borderLeftWidth: 4, borderColor: C.accent },
    row: { flexDirection: "row", alignItems: "center", gap: 10 },
    question: { flex: 1, fontFamily: fonts.semibold, fontSize: 15 },
    answer: { fontSize: 14, color: C.dim, lineHeight: 20 },
    footnote: { fontSize: 12, color: C.dim, marginTop: 8 },
  });
