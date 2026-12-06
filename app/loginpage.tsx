// app/loginpage.tsx
import React, { useState } from "react";
import { useRouter, useSegments } from "expo-router";
import { signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../firebaseConfig";
import { useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { AuthLayout, AuthField, ShowPassword, PrimaryButton, SecondaryButton, OrDivider, AuthMessage, TextLink } from "../components/ui/Auth";

export default function LoginPage() {
  const C = useTheme();
  const router = useRouter();
  const segments = useSegments();

  const [email, setEmail] = useState("");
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
    <AuthLayout
      title="WELCOME BACK"
      subtitle="Log in to your Match-Up account."
      onBack={handleBack}
      footer={
        <Text style={{ color: C.dim, fontSize: 14 }}>
          New to Match-Up?{" "}
          <Text
            onPress={() => router.push("/signuppage")}
            style={{ color: C.accent, fontFamily: "Barlow_700Bold" }}
          >
            Sign up
          </Text>
        </Text>
      }
    >
      <AuthField
        label="EMAIL"
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoCapitalize="none"
        keyboardType="email-address"
        autoCorrect={false}
      />
      <AuthField
        label="PASSWORD"
        icon="lock-closed-outline"
        value={password}
        onChangeText={setPassword}
        placeholder="Your password"
        secureTextEntry={!showPwd}
        autoCapitalize="none"
        autoCorrect={false}
        right={<ShowPassword shown={showPwd} onToggle={() => setShowPwd((x) => !x)} />}
      />
      <TextLink label="Forgot password?" onPress={handleForgotPassword} align="end" />

      <AuthMessage text={err} />
      <AuthMessage text={info} kind="info" />

      <PrimaryButton
        label={loading ? "LOGGING IN..." : "LOG IN"}
        onPress={handleLogin}
        loading={loading}
      />
      <OrDivider />
      <SecondaryButton
        icon="business-outline"
        label="LOG IN AS ORGANIZATION"
        onPress={() => router.push("/org-login")}
      />
    </AuthLayout>
  );
}
