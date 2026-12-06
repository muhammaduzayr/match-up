// app/org-login.tsx
import React, { useState } from "react";
import { Alert } from "react-native";
import { useRouter } from "expo-router";
import { signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "firebase/auth";
import { auth, rtdb } from "../firebaseConfig";
import { ref, get } from "firebase/database";
import { useTheme } from "../theme";
import { Text } from "../components/ui/Text";
import { AuthLayout, AuthField, ShowPassword, PrimaryButton, SecondaryButton, OrDivider, AuthMessage, TextLink } from "../components/ui/Auth";

export default function OrgLogin() {
  const C = useTheme();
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
    <AuthLayout
      title="ORGANIZATION"
      subtitle="Log in with your team's registered email."
      onBack={() => router.back()}
      footer={
        <Text style={{ color: C.dim, fontSize: 14 }}>
          New team?{" "}
          <Text
            onPress={() => router.push("/org-register")}
            style={{ color: C.accent, fontFamily: "Barlow_700Bold" }}
          >
            Register your organization
          </Text>
        </Text>
      }
    >
      <AuthField
        label="EMAIL"
        icon="mail-outline"
        placeholder="org@example.com"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoCorrect={false}
      />
      <AuthField
        label="PASSWORD"
        icon="lock-closed-outline"
        placeholder="Your password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!showPwd}
        autoCapitalize="none"
        autoCorrect={false}
        right={<ShowPassword shown={showPwd} onToggle={() => setShowPwd((x) => !x)} />}
      />
      <TextLink label="Forgot password?" onPress={handleForgotPassword} align="end" />
      <PrimaryButton
        label={loading ? "LOGGING IN..." : "LOG IN"}
        onPress={handleLogin}
        loading={loading}
      />
    </AuthLayout>
  );
}
