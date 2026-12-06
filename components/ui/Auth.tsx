// components/ui/Auth.tsx
// The pieces the signed-out screens share: welcome, log in, sign up and the
// organization versions. Layout only; each screen keeps its own logic.
import React from "react";
import {
  View,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  TextInputProps,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Theme, fonts, useStyles, useTheme } from "../../theme";
import { Text, TextInput } from "./Text";
import { CutBox } from "./CutBox";
import { IconButton } from "./ScreenHeader";
import { Logo } from "./Logo";

export function AuthLayout({
  title,
  subtitle,
  onBack,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const s = useStyles(makeS);
  const C = useTheme();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.select({ ios: "padding", android: undefined })}
    >
      <ScrollView
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!!onBack && (
          <View style={{ alignSelf: "flex-start" }}>
            <IconButton icon="chevron-back" label="Back" onPress={onBack} />
          </View>
        )}
        <View style={s.head}>
          <Logo size={56} />
          <Text style={s.title}>
            {title}
            <Text style={{ color: C.accent }}>//</Text>
          </Text>
          {!!subtitle && <Text style={s.subtitle}>{subtitle}</Text>}
        </View>
        <View style={s.body}>{children}</View>
        {!!footer && <View style={s.footer}>{footer}</View>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** A labelled input with an icon, and an optional button or mark on the right. */
export function AuthField({
  label,
  icon,
  right,
  error,
  ...input
}: TextInputProps & {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  right?: React.ReactNode;
  error?: string;
}) {
  const s = useStyles(makeS);
  const C = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.field, !!error && { borderColor: C.danger }, input.editable === false && { opacity: 0.6 }]}>
        <Ionicons name={icon} size={18} color={C.dim} />
        <TextInput placeholderTextColor={C.dim} {...input} style={s.input} accessibilityLabel={label} />
        {right}
      </View>
      {!!error && <Text style={s.fieldError}>{error}</Text>}
    </View>
  );
}

/** The eye button that shows or hides a password. */
export function ShowPassword({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  const C = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shown ? "Hide password" : "Show password"}
      onPress={onToggle}
      hitSlop={12}
      style={{ width: 32, height: 44, alignItems: "center", justifyContent: "center" }}
    >
      <Ionicons name={shown ? "eye-off-outline" : "eye-outline"} size={20} color={C.dim} />
    </Pressable>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading,
  disabled,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  const s = useStyles(makeS);
  const C = useTheme();
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [off && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
    >
      <CutBox style={s.primary} cut={14} corners={["tl", "br"]} fill={C.primaryGradient}>
        {loading ? <ActivityIndicator color={C.onAccent} /> : <Text style={s.primaryTxt}>{label}</Text>}
      </CutBox>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  const s = useStyles(makeS);
  const C = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.secondary, pressed && { opacity: 0.7 }]}
    >
      {!!icon && <Ionicons name={icon} size={18} color={C.accent} />}
      <Text style={s.secondaryTxt}>{label}</Text>
    </Pressable>
  );
}

export function OrDivider() {
  const s = useStyles(makeS);
  return (
    <View style={s.or}>
      <View style={s.orLine} />
      <Text style={s.orTxt}>OR</Text>
      <View style={s.orLine} />
    </View>
  );
}

/** Red error or neutral info message under a form. */
export function AuthMessage({ text, kind = "error" }: { text?: string; kind?: "error" | "info" }) {
  const s = useStyles(makeS);
  if (!text) return null;
  return (
    <Text
      accessibilityRole={kind === "error" ? "alert" : undefined}
      style={kind === "error" ? s.error : s.info}
    >
      {text}
    </Text>
  );
}

export function TextLink({ label, onPress, align }: { label: string; onPress: () => void; align?: "end" | "center" }) {
  const s = useStyles(makeS);
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      hitSlop={8}
      style={{ alignSelf: align === "end" ? "flex-end" : "center", paddingVertical: 4 }}
    >
      <Text style={s.link}>{label}</Text>
    </Pressable>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
    scroll: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 14, paddingBottom: 26, gap: 22 },
    head: { gap: 10 },
    title: { fontFamily: fonts.titleItalic, fontSize: 38, lineHeight: 40, color: C.text, marginTop: 6 },
    subtitle: { fontSize: 15, color: C.dim },
    body: { gap: 14 },
    footer: { marginTop: "auto", alignItems: "center", gap: 10 },

    label: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: C.dim },
    field: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      minHeight: 52,
      paddingHorizontal: 14,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    input: { flex: 1, fontSize: 15, paddingVertical: 12, color: C.text },
    fieldError: { fontSize: 12, color: C.danger },

    primary: { height: 56, alignItems: "center", justifyContent: "center" },
    primaryTxt: { fontFamily: fonts.heading, fontSize: 20, letterSpacing: 0.5, color: C.onAccent },
    secondary: {
      height: 52,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
    },
    secondaryTxt: { fontFamily: fonts.bold, fontSize: 14, letterSpacing: 0.5, color: C.text },

    or: { flexDirection: "row", alignItems: "center", gap: 12 },
    orLine: { flex: 1, height: 1, backgroundColor: C.border },
    orTxt: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: C.dim },

    error: { padding: 12, backgroundColor: C.dangerBg, color: C.danger, fontFamily: fonts.semibold, fontSize: 13 },
    info: {
      padding: 12,
      backgroundColor: C.card,
      borderLeftWidth: 3,
      borderLeftColor: C.accent,
      color: C.text,
      fontSize: 13,
    },
    link: { fontFamily: fonts.semibold, fontSize: 13, color: C.accent },
  });
