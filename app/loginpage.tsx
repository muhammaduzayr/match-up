// app/loginpage.tsx
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ScrollView,
} from "react-native";
import { useRouter, useSegments } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebaseConfig"; // ✅ correct path

const COLORS = {
  bg: "#F4F5F9",
  text: "#161721",
  textDim: "#757B86",
  card: "#FFFFFF",
  purple: "#AC65AD",
  border: "rgba(0,0,0,0.04)",
  warn: "#E37B6A",
};

export default function LoginPage() {
  const router = useRouter();
  const segments = useSegments();

  const [activeTab, setActiveTab] = useState<"email" | "phone">("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const handleBack = () => {
    if (segments.length <= 1) {
      router.replace("/");
    } else {
      router.back();
    }
  };

  const handleLogin = async () => {
    if (activeTab !== "email") return;
    setErr("");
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
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      behavior={Platform.select({ ios: "padding", android: undefined })}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={s.container}>
          {/* top bar */}
          <View style={s.topBar}>
            <TouchableOpacity onPress={handleBack} style={s.backBtn}>
              <Ionicons name="chevron-back" size={22} color={COLORS.text} />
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
                    color={COLORS.textDim}
                    style={{ marginRight: 6 }}
                  />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={COLORS.textDim}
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
                    color={COLORS.textDim}
                    style={{ marginRight: 6 }}
                  />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor={COLORS.textDim}
                    secureTextEntry={!showPwd}
                    style={s.input}
                  />
                  <TouchableOpacity onPress={() => setShowPwd((x) => !x)}>
                    <Ionicons
                      name={showPwd ? "eye-off-outline" : "eye-outline"}
                      size={18}
                      color={COLORS.textDim}
                    />
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <>
                <Text style={s.label}>Phone number</Text>
                <View style={s.inputRow}>
                  <Ionicons
                    name="call-outline"
                    size={18}
                    color={COLORS.textDim}
                    style={{ marginRight: 6 }}
                  />
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="+60 12 345 6789"
                    placeholderTextColor={COLORS.textDim}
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

            <TouchableOpacity
              style={[
                s.button,
                (loading || activeTab !== "email") && { opacity: 0.5 },
              ]}
              disabled={loading || activeTab !== "email"}
              onPress={handleLogin}
            >
              <Ionicons name="log-in-outline" size={18} color="#fff" />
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
              <Ionicons name="logo-google" size={18} color="#DB4437" />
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

const s = StyleSheet.create({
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
    color: COLORS.text,
    fontSize: 14,
  },
  header: {
    marginTop: 6,
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: COLORS.text,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    color: COLORS.textDim,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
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
    backgroundColor: "#F0E9F3",
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  tabBtnActive: {
    backgroundColor: COLORS.purple,
  },
  tabBtnDisabled: {
    backgroundColor: "#E4DFE8",
  },
  tabTxt: {
    fontSize: 13,
    color: COLORS.textDim,
    fontWeight: "500",
  },
  tabTxtActive: {
    color: "#fff",
  },
  tabTxtDisabledTxt: {
    color: "#8A8290",
  },
  label: {
    fontSize: 12,
    color: COLORS.textDim,
    marginBottom: 6,
  },
  inputRow: {
    backgroundColor: "#F8F8FA",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.text,
  },
  helper: {
    fontSize: 11,
    color: COLORS.textDim,
    marginTop: 4,
  },
  errorTxt: {
    marginTop: 12,
    color: COLORS.warn,
    fontSize: 12,
    textAlign: "center",
  },
  button: {
    backgroundColor: COLORS.purple,
    borderRadius: 14,
    height: 50,
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonTxt: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 16,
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
    backgroundColor: "#E4E1E7",
  },
  orTxt: {
    fontSize: 10,
    color: COLORS.textDim,
    fontWeight: "600",
  },
  googleBtn: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#E4E1E7",
    borderRadius: 14,
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#fff",
  },
  googleTxt: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: "500",
  },
  secondaryBtn: {
    backgroundColor: "#F3E8FF",
    borderRadius: 14,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryTxt: {
    color: COLORS.purple,
    fontWeight: "600",
    fontSize: 13,
  },
  footer: {
    textAlign: "center",
    marginTop: 18,
    color: COLORS.textDim,
    fontSize: 12.5,
  },
  footerLink: {
    color: COLORS.purple,
    fontWeight: "600",
  },
});
