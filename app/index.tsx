// app/index.tsx
import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  StatusBar,
  Dimensions,
} from "react-native";
import { useAuth } from "../hooks/useAuth";
import { useRouter } from "expo-router";

const { height } = Dimensions.get("window");

export default function IndexScreen() {
  const { user, loading } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    if (loading) return;
    if (user) {
      router.replace("/home");
    }
  }, [loading, user, router]);

  return (
    <View style={s.container}>
      <StatusBar barStyle="dark-content" />

      {/* Hero area */}
      <View style={s.hero}>
        <View style={s.heroCircle}>
          {/* <Image source={require("../assets/logo.png")} style={s.heroImg} resizeMode="contain" /> */}
        </View>

        <Text style={s.title}>Match-Up</Text>
        <Text style={s.subtitle}>
          Compete, connect, and climb to the top of the leaderboard.
        </Text>
      </View>

      {/* Actions */}
      <View style={s.actions}>
        <TouchableOpacity
          style={s.primaryBtn}
          onPress={() => router.push("/signuppage")}
        >
          <Text style={s.primaryTxt}>Get started</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={s.secondaryBtn}
          onPress={() => router.push("/loginpage")}
        >
          <Text style={s.secondaryTxt}>Login</Text>
        </TouchableOpacity>
      </View>

      {/* Footer */}
      <View style={s.footer}>
        <TouchableOpacity>
          <Text style={s.footerLink}>FAQs</Text>
        </TouchableOpacity>
        <TouchableOpacity style={{ marginTop: 6 }}>
          <Text style={s.footerLink}>Support & Help</Text>
        </TouchableOpacity>
        <Text style={s.version}>Version 1.1.1</Text>
      </View>
    </View>
  );
}

const COLORS = {
  bg: "#F4F5F9",
  text: "#161721",
  textDim: "#757B86",
  card: "#FFFFFF",
  purple: "#AC65AD",
};

const s = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 22,
    justifyContent: "space-between",
  },
  hero: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: height * 0.08,
  },
  heroCircle: {
    width: 240,
    height: 240,
    borderRadius: 999,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
    marginBottom: 24,
  },
  heroImg: {
    width: 180,
    height: 180,
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    color: COLORS.text,
    marginTop: 8,
  },
  subtitle: {
    fontSize: 15,
    color: COLORS.textDim,
    textAlign: "center",
    marginTop: 8,
    paddingHorizontal: 30,
  },
  actions: {
    marginBottom: 40,
    gap: 16,
  },
  primaryBtn: {
    backgroundColor: COLORS.purple,
    height: 56,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryTxt: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "600",
  },
  secondaryBtn: {
    backgroundColor: "transparent",
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryTxt: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "500",
  },
  footer: {
    alignItems: "center",
    marginBottom: 14,
  },
  footerLink: {
    color: COLORS.purple,
    fontSize: 13,
  },
  version: {
    marginTop: 8,
    fontSize: 11,
    color: COLORS.textDim,
  },
});
