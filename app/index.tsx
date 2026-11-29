// app/index.tsx
import React from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
} from "react-native";
import { useAuth } from "../hooks/useAuth";
import { useRouter } from "expo-router";
import { Theme, useStyles } from "../theme";
import { Text } from "../components/ui/Text";

const { height } = Dimensions.get("window");

export default function IndexScreen() {
  const s = useStyles(makeS);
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
      {/* Hero area */}
      <View style={s.hero}>
        <Image
          source={require("../assets/images/mythic.png")}
          style={s.heroImg}
          resizeMode="contain"
        />

        <Text style={s.title}>
          MATCH<Text style={s.titleAccent}>//UP</Text>
        </Text>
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

const makeS = (C: Theme) =>
  StyleSheet.create({
  heroImg: { width: 170, height: 170, marginBottom: 18 },
  titleAccent: { color: C.accent },
  container: {
    flex: 1,
    backgroundColor: "transparent",
    paddingHorizontal: 22,
    justifyContent: "space-between",
  },
  hero: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: height * 0.08,
  },
  title: {
    fontSize: 34,
    fontFamily: "BarlowCondensed_800ExtraBold_Italic",
    color: C.text,
    marginTop: 8,
  },
  subtitle: {
    fontSize: 15,
    color: C.dim,
    textAlign: "center",
    marginTop: 8,
    paddingHorizontal: 30,
  },
  actions: {
    marginBottom: 40,
    gap: 16,
  },
  primaryBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    height: 56,
    borderRadius: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryTxt: {
    color: C.onAccent,
    fontSize: 19,
    fontFamily: "BarlowCondensed_700Bold",
  },
  secondaryBtn: {
    backgroundColor: "transparent",
    height: 54,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryTxt: {
    color: C.text,
    fontSize: 16,
    fontFamily: "Barlow_500Medium",
  },
  footer: {
    alignItems: "center",
    marginBottom: 14,
  },
  footerLink: {
    color: C.accent,
    fontSize: 13,
  },
  version: {
    marginTop: 8,
    fontSize: 11,
    color: C.dim,
  },
});
