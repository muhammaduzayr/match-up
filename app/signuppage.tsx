// app/signuppage.tsx
import React, { useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { auth, rtdb } from "../firebaseConfig";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
} from "firebase/auth";
import { ref, set } from "firebase/database";
import { useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { AuthLayout, AuthField, ShowPassword, PrimaryButton, SecondaryButton, OrDivider, AuthMessage, TextLink } from "../components/ui/Auth";

export default function SignUpPage() {
  const C = useTheme();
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
    <AuthLayout
      title="CREATE ACCOUNT"
      subtitle="Let's get you into Match-Up."
      onBack={() => router.back()}
      footer={
        <>
          <Text style={{ color: C.dim, fontSize: 14 }}>
            Already have an account?{" "}
            <Text
              onPress={() => router.push("/loginpage")}
              style={{ color: C.accent, fontFamily: "Barlow_700Bold" }}
            >
              Log in
            </Text>
          </Text>
          <TextLink label="Register as Organization" onPress={() => router.push("/org-register")} />
        </>
      }
    >
      <AuthField
        label="USERNAME"
        icon="person-outline"
        value={username}
        onChangeText={setUsername}
        placeholder="e.g. matchplayer_01"
      />
      <AuthField
        label="EMAIL"
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoCapitalize="none"
        keyboardType="email-address"
        autoCorrect={false}
        right={
          email.length > 0 ? (
            <Ionicons
              name={isEmailValid ? "checkmark-circle" : "alert-circle"}
              size={18}
              color={isEmailValid ? C.success : C.danger}
            />
          ) : undefined
        }
      />
      <AuthField
        label="PASSWORD"
        icon="lock-closed-outline"
        value={password}
        onChangeText={setPassword}
        placeholder="At least 6 characters"
        secureTextEntry={!showPwd}
        autoCapitalize="none"
        autoCorrect={false}
        right={<ShowPassword shown={showPwd} onToggle={() => setShowPwd((b) => !b)} />}
      />
      <AuthField
        label="CONFIRM PASSWORD"
        icon="lock-closed-outline"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="Repeat password"
        secureTextEntry={!showConfirm}
        autoCapitalize="none"
        autoCorrect={false}
        right={<ShowPassword shown={showConfirm} onToggle={() => setShowConfirm((b) => !b)} />}
        error={confirm.length > 0 && !passwordsMatch ? "Passwords don’t match" : undefined}
      />

      <AuthMessage text={errorMsg} />

      <PrimaryButton
        label={loading ? "CREATING..." : "CREATE ACCOUNT"}
        onPress={handleCreateAccount}
        loading={loading}
        disabled={!canSubmit}
      />
    </AuthLayout>
  );
}
