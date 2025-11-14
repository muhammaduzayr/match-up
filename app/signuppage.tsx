// app/signuppage.tsx
import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { auth, db } from "../firebaseConfig";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";

const C = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  text: "#1E1E1E",
  textDim: "#6F7682",
  placeholder: "#A1A7B1",
  purple: "rgba(172,101,173,1)",
  teal: "rgba(92,154,179,1)",
  warn: "#E37B6A",
  border: "rgba(0,0,0,0.05)",
};

export default function SignUpPage() {
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [birthdate, setBirthdate] = useState("");
  const [phone, setPhone] = useState("");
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
  const isPhoneValid = useMemo(
    () => /^\+?\d{7,15}$/.test(phone.trim()),
    [phone]
  );
  const passwordsMatch =
    password.trim().length >= 6 && password.trim() === confirm.trim();

  const canSubmit =
    username.trim().length > 0 &&
    birthdate.trim().length > 0 &&
    isPhoneValid &&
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
      const uid = cred.user.uid;

      // Firestore write
      await setDoc(doc(db, "users", uid), {
        username: username.trim(),
        displayName: username.trim(),
        birthdate: birthdate.trim(),
        phone: phone.trim(),
        email: email.trim(),
        createdAt: serverTimestamp(),
        mlRank: "",
        mlId: "",
        bio: "",
      });

      router.push("/loginpage");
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
              <Ionicons name="chevron-back" size={22} color={C.teal} />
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
                  color={C.textDim}
                  style={s.inputIcon}
                />
                <TextInput
                  value={username}
                  onChangeText={setUsername}
                  placeholder="e.g. matchplayer_01"
                  placeholderTextColor={C.placeholder}
                  style={s.input}
                />
              </View>
            </View>

            {/* birthdate */}
            <View style={s.field}>
              <Text style={s.label}>Birthdate</Text>
              <View style={s.inputRow}>
                <Ionicons
                  name="calendar-outline"
                  size={18}
                  color={C.textDim}
                  style={s.inputIcon}
                />
                <TextInput
                  value={birthdate}
                  onChangeText={setBirthdate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={C.placeholder}
                  style={s.input}
                />
              </View>
            </View>

            {/* phone */}
            <View style={s.field}>
              <Text style={s.label}>Phone number</Text>
              <View style={s.inputRow}>
                <Ionicons
                  name="call-outline"
                  size={18}
                  color={C.textDim}
                  style={s.inputIcon}
                />
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+60 12 345 6789"
                  placeholderTextColor={C.placeholder}
                  keyboardType="phone-pad"
                  style={s.input}
                />
                {!!phone && (
                  <Ionicons
                    name={isPhoneValid ? "checkmark-circle" : "alert-circle"}
                    size={18}
                    color={isPhoneValid ? C.teal : C.warn}
                  />
                )}
              </View>
            </View>

            {/* email */}
            <View style={s.field}>
              <Text style={s.label}>Email</Text>
              <View style={s.inputRow}>
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={C.textDim}
                  style={s.inputIcon}
                />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={C.placeholder}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={s.input}
                />
                {email.length > 0 && (
                  <Ionicons
                    name={isEmailValid ? "checkmark-circle" : "alert-circle"}
                    size={18}
                    color={isEmailValid ? C.teal : C.warn}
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
                  color={C.textDim}
                  style={s.inputIcon}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={C.placeholder}
                  secureTextEntry={!showPwd}
                  style={s.input}
                />
                <TouchableOpacity onPress={() => setShowPwd((b) => !b)}>
                  <Ionicons
                    name={showPwd ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={C.textDim}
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
                  color={C.textDim}
                  style={s.inputIcon}
                />
                <TextInput
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder="Repeat password"
                  placeholderTextColor={C.placeholder}
                  secureTextEntry={!showConfirm}
                  style={s.input}
                />
                <TouchableOpacity onPress={() => setShowConfirm((b) => !b)}>
                  <Ionicons
                    name={showConfirm ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={C.textDim}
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
  <Text style={{ color: C.purple, fontWeight: "600", fontSize: 13 }}>
    Register as Organization
  </Text>
</TouchableOpacity>

          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 24,
  },
  topBar: { height: 44, justifyContent: "center" },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 6 },
  backTxt: { color: C.teal, fontSize: 14 },
  header: { alignItems: "center", marginTop: 10, marginBottom: 4 },
  title: { fontSize: 24, fontWeight: "600", color: C.text },
  subtitle: { fontSize: 12, color: C.textDim, marginTop: 3 },
  card: {
    marginTop: 16,
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 2,
  },
  field: { marginBottom: 10 },
  label: { fontSize: 12, color: C.textDim, marginBottom: 5 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F7F8FA",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  inputIcon: { marginRight: 2 },
  input: { flex: 1, fontSize: 15, color: C.text },
  cta: {
    backgroundColor: C.purple,
    borderRadius: 14,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  ctaDisabled: { opacity: 0.5 },
  ctaTxt: { color: "#fff", fontSize: 16, fontWeight: "600" },
  errorTxt: { color: C.warn, fontSize: 11, marginTop: 4 },
});
