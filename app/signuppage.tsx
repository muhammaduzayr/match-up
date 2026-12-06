// app/signuppage.tsx
import React, { useMemo, useState } from "react";
import {
  View,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { auth, rtdb } from "../firebaseConfig";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
} from "firebase/auth";
import { ref, set } from "firebase/database";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";

export default function SignUpPage() {
  const C = useTheme();
  const s = useStyles(makeS);
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const isEmailValid = useMemo(
    () => /\S+@\S+\.\S+/.test(email.trim()),
    [email]
  );
  const passwordsMatch =
    password.trim().length >= 6 && password.trim() === confirm.trim();

  const canSubmit =
    username.trim().length > 0 &&
    isEmailValid &&
    passwordsMatch &&
    !loading;

  const handleCreateAccount = async () => {
    setErrorMsg("");
    if (!canSubmit) return;

    try {
      setLoading(true);
      const cred = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      // Same path the rest of the app reads profiles from
      await set(ref(rtdb, `profiles/${cred.user.uid}`), {
        displayName: username.trim(),
        updatedAt: Date.now(),
      });

      // Don't block signup if the verification email fails to send
      sendEmailVerification(cred.user).catch((e) =>
        console.log("verification email error:", e)
      );

      // AuthGate moves the new user to /home once they're signed in
    } catch (err: any) {
      console.log("signup error:", err);
      let msg = err?.message ?? "Something went wrong";
      if (err?.code === "auth/email-already-in-use") {
        msg = "That email is already in use.";
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.select({ ios: "padding", android: undefined })}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={s.container}>
          <View style={s.topBar}>
            <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
              <Ionicons name="chevron-back" size={22} color={C.dim} />
              <Text style={s.backTxt}>Back</Text>
            </TouchableOpacity>
          </View>

          <View style={s.header}>
            <Text style={s.title}>Create account</Text>
            <Text style={s.subtitle}>Let’s get you into Match-Up</Text>
          </View>

          <View style={s.card}>
            {/* username */}
            <View style={s.field}>
              <Text style={s.label}>Username</Text>
              <View style={s.inputRow}>
                <Ionicons
                  name="person-outline"
                  size={18}
                  color={C.dim}
                  style={s.inputIcon}
                />
                <TextInput
                  value={username}
                  onChangeText={setUsername}
                  placeholder="e.g. matchplayer_01"
                  placeholderTextColor={C.dim}
                  style={s.input}
                />
              </View>
            </View>

            {/* email */}
            <View style={s.field}>
              <Text style={s.label}>Email</Text>
              <View style={s.inputRow}>
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={C.dim}
                  style={s.inputIcon}
                />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={C.dim}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoCorrect={false}
                  style={s.input}
                />
                {email.length > 0 && (
                  <Ionicons
                    name={isEmailValid ? "checkmark-circle" : "alert-circle"}
                    size={18}
                    color={isEmailValid ? C.dim : C.danger}
                  />
                )}
              </View>
            </View>

            {/* password */}
            <View style={s.field}>
              <Text style={s.label}>Password</Text>
              <View style={s.inputRow}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={C.dim}
                  style={s.inputIcon}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={C.dim}
                  secureTextEntry={!showPwd}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={s.input}
                />
                <TouchableOpacity onPress={() => setShowPwd((b) => !b)}>
                  <Ionicons
                    name={showPwd ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={C.dim}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* confirm */}
            <View style={s.field}>
              <Text style={s.label}>Confirm password</Text>
              <View style={s.inputRow}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={C.dim}
                  style={s.inputIcon}
                />
                <TextInput
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder="Repeat password"
                  placeholderTextColor={C.dim}
                  secureTextEntry={!showConfirm}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={s.input}
                />
                <TouchableOpacity onPress={() => setShowConfirm((b) => !b)}>
                  <Ionicons
                    name={showConfirm ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={C.dim}
                  />
                </TouchableOpacity>
              </View>
              {confirm.length > 0 && !passwordsMatch && (
                <Text style={s.errorTxt}>Passwords don’t match</Text>
              )}
            </View>

            {!!errorMsg && <Text style={s.errorTxt}>{errorMsg}</Text>}

            <TouchableOpacity
              disabled={!canSubmit}
              style={[s.cta, !canSubmit && s.ctaDisabled]}
              onPress={handleCreateAccount}
            >
              <Text style={s.ctaTxt}>
                {loading ? "Creating..." : "Create account"}
              </Text>
            </TouchableOpacity>
            {/* Register as Organization */}
<TouchableOpacity
  onPress={() => router.push("/org-register")}
  style={{ marginTop: 14, alignSelf: "center" }}
>
  <Text style={{ color: C.accent, fontFamily: "Barlow_600SemiBold", fontSize: 13 }}>
    Register as Organization
  </Text>
</TouchableOpacity>

          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 24,
  },
  topBar: { height: 44, justifyContent: "center" },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 6 },
  backTxt: { color: C.dim, fontSize: 14 },
  header: { alignItems: "center", marginTop: 10, marginBottom: 4 },
  title: { fontSize: 26, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text },
  subtitle: { fontSize: 12, color: C.dim, marginTop: 3 },
  card: {
    marginTop: 16,
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 16,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 2,
  },
  field: { marginBottom: 10 },
  label: { fontSize: 12, color: C.dim, marginBottom: 5 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.cardAlt,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 3,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  inputIcon: { marginRight: 2 },
  input: { flex: 1, fontSize: 15, color: C.text },
  cta: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    borderRadius: 3,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  ctaDisabled: { opacity: 0.5 },
  ctaTxt: { color: C.onAccent, fontSize: 18, fontFamily: "BarlowCondensed_700Bold" },
  errorTxt: { color: C.danger, fontSize: 11, marginTop: 4 },
});
