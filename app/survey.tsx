// app/survey.tsx
// The tester survey (user acceptance testing), opened from Send feedback.
// One section per page. Answers are kept on the phone as a draft until sent, then saved to
// surveyResponses/<uid>, one response per tester, which they can come back and change.
// The questions are in utils/uatSurvey.ts. The admin website's Survey tab shows the answers.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, ScrollView, type ScrollViewInstance, Pressable, StyleSheet, Alert, Platform, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ref, set, get } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { useAuth } from "../hooks/useAuth";
import { Theme, fonts, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";
import {
  AGREE,
  SURVEY_SECTIONS,
  SURVEY_TITLE,
  SURVEY_VERSION,
  SurveyQuestion,
} from "../utils/uatSurvey";
import {
  OTHER,
  Answer,
  Answers,
  draftKey,
  fromSaved,
  isAnswered,
  skippedSections,
  toSaved,
} from "../utils/surveyAnswers";

export default function Survey() {
  const router = useRouter();
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const { user } = useAuth();
  const scroller = useRef<ScrollViewInstance>(null);

  const [answers, setAnswers] = useState<Answers>({});
  const [other, setOther] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [history, setHistory] = useState<number[]>([]);
  const [createdAt, setCreatedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);

  // a draft on this phone wins; otherwise the answers already sent
  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const snap = await get(ref(rtdb, `surveyResponses/${user.uid}`));
        if (snap.exists()) {
          const saved = snap.val();
          setCreatedAt(typeof saved.createdAt === "number" ? saved.createdAt : null);
          const restored = fromSaved(saved.answers || {});
          setAnswers(restored.answers);
          setOther(restored.other);
        }
      } catch (e) {
        console.log("survey load error", e);
      }
      try {
        const draft = await AsyncStorage.getItem(draftKey(user.uid));
        if (draft) {
          const d = JSON.parse(draft);
          if (d && d.version === SURVEY_VERSION) {
            setAnswers(d.answers || {});
            setOther(d.other || {});
          }
        }
      } catch {}
      setLoading(false);
    })();
  }, [user]);

  // keep a draft, so closing the app doesn't lose answers
  useEffect(() => {
    if (!user || loading) return;
    AsyncStorage.setItem(
      draftKey(user.uid),
      JSON.stringify({ version: SURVEY_VERSION, answers, other })
    ).catch(() => {});
  }, [answers, other, user, loading]);

  const section = SURVEY_SECTIONS[page];
  const isLast = useMemo(() => {
    const skipped = skippedSections(answers);
    for (let i = page + 1; i < SURVEY_SECTIONS.length; i++) if (!skipped.has(i)) return false;
    return true;
  }, [answers, page]);

  const setAnswer = (id: string, value: Answer) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    setMissing((prev) => prev.filter((m) => m !== id));
  };

  const checkPage = () => {
    const notDone = section.items
      .filter((q) => q.required && !isAnswered(q, answers[q.id], other[q.id]))
      .map((q) => q.id);
    setMissing(notDone);
    if (notDone.length) {
      Alert.alert("A few answers are missing", "Answer the questions marked in red to go on.");
      return false;
    }
    return true;
  };

  const goNext = () => {
    if (!checkPage()) return;
    const skipped = skippedSections(answers);
    let next = page + 1;
    while (skipped.has(next)) next++;
    setHistory((h) => [...h, page]);
    setPage(next);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };

  const goBack = () => {
    if (!history.length) {
      router.back();
      return;
    }
    setPage(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
    setMissing([]);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };

  const send = async () => {
    if (!user || !checkPage()) return;
    setSending(true);
    try {
      const name = (await get(ref(rtdb, `profiles/${user.uid}/displayName`))).val();
      const now = Date.now();
      await set(ref(rtdb, `surveyResponses/${user.uid}`), {
        uid: user.uid,
        name: typeof name === "string" && name.trim() ? name.trim() : "Unnamed",
        surveyVersion: SURVEY_VERSION,
        answers: toSaved(answers, other),
        device: `${Platform.OS} ${Platform.Version}`,
        appVersion: Constants.expoConfig?.version ?? "",
        // "storeClient" means Expo Go; anything else is an installed build
        runtime: String(Constants.executionEnvironment ?? ""),
        createdAt: createdAt ?? now,
        updatedAt: now,
      });
      await AsyncStorage.removeItem(draftKey(user.uid)).catch(() => {});
      Alert.alert("Thank you!", "Your survey answers were sent to the Match-Up team.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e: any) {
      console.log("survey send error", e);
      Alert.alert("Not sent", e?.message ?? "Please try again.");
    } finally {
      setSending(false);
    }
  };

  const chip = (label: string, active: boolean, onPress: () => void, key?: string) => (
    <Pressable
      key={key ?? label}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
    >
      <Text style={[styles.chipText, active && { color: C.onAccent }]}>{label}</Text>
    </Pressable>
  );

  const otherBox = (q: SurveyQuestion) => (
    <TextInput
      style={styles.inputSmall}
      value={other[q.id] || ""}
      onChangeText={(t) => {
        setOther((prev) => ({ ...prev, [q.id]: t }));
        setMissing((prev) => prev.filter((m) => m !== q.id));
      }}
      maxLength={200}
      placeholder="Type your answer"
    />
  );

  const renderQuestion = (q: SurveyQuestion) => {
    const a = answers[q.id];
    let body: React.ReactNode = null;

    if (q.type === "text" || q.type === "paragraph") {
      body = (
        <TextInput
          style={q.type === "paragraph" ? styles.input : styles.inputSmall}
          value={typeof a === "string" ? a : ""}
          onChangeText={(t) => setAnswer(q.id, t)}
          multiline={q.type === "paragraph"}
          maxLength={q.type === "paragraph" ? 2000 : 200}
          placeholder="Your answer"
        />
      );
    } else if (q.type === "single") {
      const choices = [...(q.choices || []), ...(q.other ? [OTHER] : [])];
      body = (
        <>
          <View style={styles.chips}>
            {choices.map((c) => chip(c === OTHER ? "Other" : c, a === c, () => setAnswer(q.id, c), c))}
          </View>
          {a === OTHER && otherBox(q)}
        </>
      );
    } else if (q.type === "multi") {
      const list = Array.isArray(a) ? a : [];
      const choices = [...(q.choices || []), ...(q.other ? [OTHER] : [])];
      const toggle = (c: string) =>
        setAnswer(q.id, list.includes(c) ? list.filter((x) => x !== c) : [...list, c]);
      body = (
        <>
          <Text style={styles.hint}>Pick all that apply.</Text>
          <View style={styles.chips}>
            {choices.map((c) => chip(c === OTHER ? "Other" : c, list.includes(c), () => toggle(c), c))}
          </View>
          {list.includes(OTHER) && otherBox(q)}
        </>
      );
    } else if (q.type === "grid") {
      const grid = (a && typeof a === "object" && !Array.isArray(a) ? a : {}) as Record<string, string>;
      body = (q.rows || []).map((rowText, i) => (
        <View key={rowText} style={styles.gridRow}>
          <Text style={styles.gridText}>{rowText}</Text>
          <View style={styles.chips}>
            {AGREE.map((col) =>
              chip(col, grid[`r${i}`] === col, () => setAnswer(q.id, { ...grid, [`r${i}`]: col }), col)
            )}
          </View>
        </View>
      ));
    } else if (q.type === "scale") {
      const nums: number[] = [];
      for (let n = q.min ?? 1; n <= (q.max ?? 5); n++) nums.push(n);
      body = (
        <>
          <View style={styles.chips}>
            {nums.map((n) => chip(String(n), a === n, () => setAnswer(q.id, n)))}
          </View>
          <View style={styles.scaleLabels}>
            <Text style={styles.hint}>{q.min ?? 1}: {q.low}</Text>
            <Text style={styles.hint}>{q.max ?? 5}: {q.high}</Text>
          </View>
        </>
      );
    }

    const isMissing = missing.includes(q.id);
    return (
      <View key={q.id} style={[styles.question, isMissing && { borderColor: C.danger }]}>
        <Text style={styles.qTitle}>
          {q.title}
          {q.required ? <Text style={{ color: C.danger }}> *</Text> : null}
        </Text>
        {!!q.help && <Text style={styles.hint}>{q.help}</Text>}
        {body}
        {isMissing && <Text style={[styles.hint, { color: C.danger }]}>This one needs an answer.</Text>}
      </View>
    );
  };

  if (!user) {
    return (
      <View style={styles.content}>
        <Text style={styles.hint}>Log in to take the tester survey.</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[styles.content, { alignItems: "center", paddingTop: 80 }]}>
        <ActivityIndicator color={C.accent} />
      </View>
    );
  }

  return (
    <ScrollView ref={scroller} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Pressable style={styles.back} onPress={goBack}>
        <Ionicons name="chevron-back" size={22} color={C.accent} />
        <Text style={styles.backText}>{history.length ? "Previous section" : "Back"}</Text>
      </Pressable>

      <Text style={styles.title}>{SURVEY_TITLE.toUpperCase()}</Text>
      {page === 0 && (
        <Text style={styles.hint}>
          About 10 minutes. If you didn't try a feature, pick "Didn't try". What confused or annoyed
          you is the most useful part. Your answers are saved on this phone until you send them.
        </Text>
      )}

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${((page + 1) / SURVEY_SECTIONS.length) * 100}%` as `${number}%` }]} />
      </View>
      <Text style={styles.kicker}>
        SECTION {page + 1} OF {SURVEY_SECTIONS.length}
      </Text>
      <Text style={styles.sectionTitle}>{section.title}</Text>
      {!!section.help && <Text style={styles.hint}>{section.help}</Text>}

      {section.items.map(renderQuestion)}

      <Pressable
        style={[styles.send, sending && { opacity: 0.6 }]}
        disabled={sending}
        onPress={isLast ? send : goNext}
      >
        {sending ? (
          <ActivityIndicator color={C.onAccent} />
        ) : (
          <>
            <Text style={styles.sendText}>{isLast ? "SEND ANSWERS" : "NEXT"}</Text>
            <Ionicons name={isLast ? "send" : "chevron-forward"} size={18} color={C.onAccent} />
          </>
        )}
      </Pressable>

      {isLast && (
        <Text style={styles.hint}>
          Your name, phone type and app version are sent with your answers. You can come back and
          change them later.
        </Text>
      )}
    </ScrollView>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
    content: { padding: 18, paddingBottom: 40, gap: 10 },
    back: { flexDirection: "row", alignItems: "center", gap: 4, height: 42 },
    backText: { color: C.accent, fontSize: 14 },
    title: { fontFamily: fonts.titleItalic, fontSize: 32 },
    kicker: { fontFamily: fonts.heading, fontSize: 13, color: C.dim, letterSpacing: 1 },
    sectionTitle: { fontFamily: fonts.title, fontSize: 24 },
    hint: { fontSize: 13, color: C.dim, lineHeight: 18 },
    progressTrack: { height: 6, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, marginTop: 4 },
    progressFill: { height: "100%", backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss },
    question: {
      gap: 8,
      padding: 14,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    qTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    chip: {
      minHeight: 38,
      paddingHorizontal: 12,
      justifyContent: "center",
      backgroundColor: C.bg,
      borderWidth: 1,
      borderColor: C.border,
    },
    chipActive: { backgroundColor: C.accentFill, borderColor: C.accentFill, experimental_backgroundImage: C.primaryCss },
    chipText: { fontFamily: fonts.medium, fontSize: 14 },
    gridRow: { gap: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: C.border },
    gridText: { fontSize: 14, lineHeight: 19 },
    scaleLabels: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
    input: {
      minHeight: 110,
      textAlignVertical: "top",
      backgroundColor: C.bg,
      borderWidth: 1,
      borderColor: C.border,
      padding: 12,
      fontSize: 15,
    },
    inputSmall: {
      minHeight: 44,
      backgroundColor: C.bg,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: 12,
      fontSize: 15,
    },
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
