// app/org-login.tsx
import React, { useState } from "react";
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "firebase/auth";
import { auth, rtdb } from "../firebaseConfig";
import { ref, get } from "firebase/database";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";

export default function OrgLogin() {
  const C = useTheme();
  const s = useStyles(makeS);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      Alert.alert("Email needed", "Enter your email first, then tap Forgot password.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      Alert.alert("Check your email", "If that email has an account, a reset link is on its way.");
    } catch (e: any) {
      console.log("org password reset error", e);
      Alert.alert(
        "Error",
        e?.code === "auth/invalid-email"
          ? "Please enter a valid email."
          : "Could not send the reset email. Try again."
      );
    }
  };

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert("Missing", "Please fill in both email and password.");
      return;
    }

    try {
      setLoading(true);
      // 1) Sign in
      await signInWithEmailAndPassword(auth, email.trim(), password);

      // 2) Find the org whose ownerUid == current user
      const uid = auth.currentUser?.uid;
      const snap = await get(ref(rtdb, "orgDirectory"));

      let myKey: string | null = null;
      if (snap.exists()) {
        const all = snap.val() as Record<string, any>;
        for (const k of Object.keys(all)) {
          if (all[k]?.ownerUid === uid) {
            myKey = k;
            break;
          }
        }
      }

      if (!myKey) {
        // don't leave a player signed in from the organisation screen
        await signOut(auth);
        Alert.alert(
          "No organization found",
          "This account doesn’t own an organization. Players use the normal Login screen."
        );
        // Optional: route to org-register
        // router.replace("/org-register");
        return;
      }

      // 3) Go straight to your org profile
      router.replace({ pathname: "/org-profile", params: { orgKey: myKey } });
    } catch (err: any) {
      console.log("org login error:", err);
      let msg = err?.message || "Failed to log in.";
      if (err.code === "auth/invalid-credential") msg = "Invalid email or password.";
      else if (err.code === "auth/user-not-found") msg = "No account found for this email.";
      else if (err.code === "auth/wrong-password") msg = "Incorrect password.";
      Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "transparent", experimental_backgroundImage: undefined }}
      behavior={Platform.select({ ios: "padding", android: undefined })}
    >
      <View style={s.container}>
        <View style={s.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={s.backTxt}>Back</Text>
          </TouchableOpacity>
        </View>

        <View style={s.card}>
          <Text style={s.title}>Organization Login</Text>
          <Text style={s.subtitle}>Enter your registered email and password.</Text>

          <Text style={s.label}>Email</Text>
          <View style={s.inputRow}>
            <Ionicons name="mail-outline" size={18} color={C.dim} style={{ marginRight: 6 }} />
            <TextInput
              style={s.input}
              placeholder="org@example.com"
              placeholderTextColor={C.dim}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoCorrect={false}
            />
          </View>

          <Text style={[s.label, { marginTop: 14 }]}>Password</Text>
          <View style={s.inputRow}>
            <Ionicons name="lock-closed-outline" size={18} color={C.dim} style={{ marginRight: 6 }} />
            <TextInput
              style={s.input}
              placeholder="••••••••"
              placeholderTextColor={C.dim}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPwd}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity onPress={() => setShowPwd((x) => !x)}>
              <Ionicons name={showPwd ? "eye-off-outline" : "eye-outline"} size={18} color={C.dim} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={handleForgotPassword}
            style={{ alignSelf: "flex-end", marginTop: 8 }}
          >
            <Text style={{ color: C.accent, fontSize: 12 }}>Forgot password?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[s.btn, loading && { opacity: 0.6 }]}
            onPress={handleLogin}
            disabled={loading}
          >
            <Ionicons name="log-in-outline" size={18} color={C.onAccent} />
            <Text style={s.btnTxt}>{loading ? "Logging in..." : "Login"}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, padding: 18 },
  topBar: { height: 42, justifyContent: "center" },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.accent, fontSize: 14 },
  card: { backgroundColor: C.card, borderRadius: 3, padding: 16, marginTop: 10 },
  title: { fontSize: 22, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text },
  subtitle: { color: C.dim, fontSize: 13, marginTop: 4, marginBottom: 20 },
  label: { fontSize: 12, color: C.dim, marginBottom: 4 },
  inputRow: {
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: C.border,
  },
  input: { flex: 1, fontSize: 15, color: C.text },
  btn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    height: 46,
    borderRadius: 3,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 22,
  },
  btnTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },
});
