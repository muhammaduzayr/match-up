// app/loginpage.tsx
import React, { useState } from "react";
import {
  View,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ScrollView,
} from "react-native";
import { useRouter, useSegments } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../firebaseConfig";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text"; // ✅ correct path

export default function LoginPage() {
  const C = useTheme();
  const s = useStyles(makeS);
  const router = useRouter();
  const segments = useSegments();

  const [activeTab, setActiveTab] = useState<"email" | "phone">("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");

  const handleBack = () => {
    if (segments.length <= 1) {
      router.replace("/");
    } else {
      router.back();
    }
  };

  const handleForgotPassword = async () => {
    setErr("");
    setInfo("");
    if (!email.trim()) {
      setErr("Enter your email first, then tap Forgot password.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo("If that email has an account, a reset link is on its way.");
    } catch (e: any) {
      console.log("password reset error", e);
      setErr(
        e?.code === "auth/invalid-email"
          ? "Please enter a valid email."
          : "Could not send the reset email. Try again."
      );
    }
  };

  const handleLogin = async () => {
    if (activeTab !== "email") return;
    setErr("");
    setInfo("");
    if (!email.trim() || !password.trim()) {
      setErr("Please fill in both email and password.");
      return;
    }
    try {
      setLoading(true);
      await signInWithEmailAndPassword(auth, email.trim(), password);
      router.replace("/home");
    } catch (e: any) {
      console.log("login error", e);
      let msg = e?.message ?? "Login failed";
      if (e?.code === "auth/invalid-credential") {
        msg = "Email or password is incorrect.";
      }
      setErr(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "transparent", experimental_backgroundImage: undefined }}
      behavior={Platform.select({ ios: "padding", android: undefined })}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={s.container}>
          {/* top bar */}
          <View style={s.topBar}>
            <TouchableOpacity onPress={handleBack} style={s.backBtn}>
              <Ionicons name="chevron-back" size={22} color={C.text} />
              <Text style={s.backTxt}>Back</Text>
            </TouchableOpacity>
          </View>

          {/* header */}
          <View style={s.header}>
            <Text style={s.title}>Login</Text>
            <Text style={s.subtitle}>Use your Match-Up account</Text>
          </View>

          {/* card */}
          <View style={s.card}>
            {/* tabs */}
            <View style={s.tabRow}>
              <TouchableOpacity
                style={[s.tabBtn, activeTab === "email" && s.tabBtnActive]}
                onPress={() => setActiveTab("email")}
              >
                <Text
                  style={[s.tabTxt, activeTab === "email" && s.tabTxtActive]}
                >
                  Email
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.tabBtn, activeTab === "phone" && s.tabBtnDisabled]}
                onPress={() => setActiveTab("phone")}
              >
                <Text
                  style={[
                    s.tabTxt,
                    activeTab === "phone" && s.tabTxtDisabledTxt,
                  ]}
                >
                  Phone (soon)
                </Text>
              </TouchableOpacity>
            </View>

            {activeTab === "email" ? (
              <>
                {/* email */}
                <Text style={s.label}>Email</Text>
                <View style={s.inputRow}>
                  <Ionicons
                    name="mail-outline"
                    size={18}
                    color={C.dim}
                    style={{ marginRight: 6 }}
                  />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={C.dim}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    style={s.input}
                  />
                </View>

                {/* password */}
                <Text style={[s.label, { marginTop: 14 }]}>Password</Text>
                <View style={s.inputRow}>
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={C.dim}
                    style={{ marginRight: 6 }}
                  />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor={C.dim}
                    secureTextEntry={!showPwd}
                    style={s.input}
                  />
                  <TouchableOpacity onPress={() => setShowPwd((x) => !x)}>
                    <Ionicons
                      name={showPwd ? "eye-off-outline" : "eye-outline"}
                      size={18}
                      color={C.dim}
                    />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  onPress={handleForgotPassword}
                  style={{ alignSelf: "flex-end", marginTop: 8 }}
                >
                  <Text style={{ color: C.accent, fontSize: 12 }}>
                    Forgot password?
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={s.label}>Phone number</Text>
                <View style={s.inputRow}>
                  <Ionicons
                    name="call-outline"
                    size={18}
                    color={C.dim}
                    style={{ marginRight: 6 }}
                  />
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="+60 12 345 6789"
                    placeholderTextColor={C.dim}
                    keyboardType="phone-pad"
                    style={s.input}
                  />
                </View>
                <Text style={s.helper}>
                  Phone login will be available soon.
                </Text>
              </>
            )}

            {!!err && <Text style={s.errorTxt}>{err}</Text>}
            {!!info && <Text style={s.infoTxt}>{info}</Text>}

            <TouchableOpacity
              style={[
                s.button,
                (loading || activeTab !== "email") && { opacity: 0.5 },
              ]}
              disabled={loading || activeTab !== "email"}
              onPress={handleLogin}
            >
              <Ionicons name="log-in-outline" size={18} color={C.onAccent} />
              <Text style={s.buttonTxt}>
                {loading ? "Logging in..." : "Login"}
              </Text>
            </TouchableOpacity>

            {/* divider */}
            <View style={s.orRow}>
              <View style={s.line} />
              <Text style={s.orTxt}>OR LOGIN WITH</Text>
              <View style={s.line} />
            </View>

            <TouchableOpacity style={s.googleBtn}>
              <Ionicons name="logo-google" size={18} color={C.danger} />
              <Text style={s.googleTxt}>Google</Text>
            </TouchableOpacity>

            {/* new: login as organization */}
            <TouchableOpacity
              style={[s.secondaryBtn, { marginTop: 10 }]}
              onPress={() => router.push("/org-login")}
            >
              <Text style={s.secondaryTxt}>Login as Organization</Text>
            </TouchableOpacity>
          </View>

          {/* footer */}
          <Text style={s.footer}>
            Don’t have an account?{" "}
            <Text
              onPress={() => router.push("/signuppage")}
              style={s.footerLink}
            >
              Sign Up
            </Text>
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 32,
  },
  topBar: {
    height: 42,
    justifyContent: "center",
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  backTxt: {
    color: C.text,
    fontSize: 14,
  },
  header: {
    marginTop: 6,
    marginBottom: 16,
  },
  title: {
    fontSize: 30,
    fontFamily: "BarlowCondensed_800ExtraBold_Italic",
    color: C.text,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    color: C.dim,
  },
  card: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 16,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 1,
  },
  tabRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  tabBtn: {
    flex: 1,
    backgroundColor: C.accentSoft,
    height: 38,
    borderRadius: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  tabBtnActive: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
  },
  tabBtnDisabled: {
    backgroundColor: C.accentSoft, experimental_backgroundImage: undefined,
  },
  tabTxt: {
    fontSize: 13,
    color: C.dim,
    fontFamily: "Barlow_500Medium",
  },
  tabTxtActive: {
    color: C.onAccent,
  },
  tabTxtDisabledTxt: {
    color: C.dim,
  },
  label: {
    fontSize: 12,
    color: C.dim,
    marginBottom: 6,
  },
  inputRow: {
    backgroundColor: C.cardAlt,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 3,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: C.text,
  },
  helper: {
    fontSize: 11,
    color: C.dim,
    marginTop: 4,
  },
  errorTxt: {
    marginTop: 12,
    color: C.danger,
    fontSize: 12,
    textAlign: "center",
  },
  infoTxt: {
    marginTop: 12,
    color: C.dim,
    fontSize: 12,
    textAlign: "center",
  },
  button: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    borderRadius: 3,
    height: 50,
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonTxt: {
    color: C.onAccent,
    fontFamily: "BarlowCondensed_700Bold",
    fontSize: 18,
  },
  orRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 18,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: C.cardAlt,
  },
  orTxt: {
    fontSize: 10,
    color: C.dim,
    fontFamily: "Barlow_600SemiBold",
  },
  googleBtn: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 3,
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: C.card,
  },
  googleTxt: {
    fontSize: 14,
    color: C.text,
    fontFamily: "Barlow_500Medium",
  },
  secondaryBtn: {
    backgroundColor: C.accentSoft, experimental_backgroundImage: undefined,
    borderRadius: 3,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryTxt: {
    color: C.accent,
    fontFamily: "Barlow_600SemiBold",
    fontSize: 13,
  },
  footer: {
    textAlign: "center",
    marginTop: 18,
    color: C.dim,
    fontSize: 12.5,
  },
  footerLink: {
    color: C.accent,
    fontFamily: "Barlow_600SemiBold",
  },
});
