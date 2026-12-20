// components/HeroIcon.tsx
// A hero's picture: the one in the app, or MLBBDex's for heroes newer than this app version.
import React, { useState } from "react";
import { Image, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../theme";
import { LOCAL_HERO_ICONS } from "../utils/heroIcons";

// file names: "Chang'e" -> change, "X.Borg" -> x-borg, "Yu Zhong" -> yu-zhong
const iconKey = (name: string) =>
  name.toLowerCase().replace(/['’]/g, "").replace(/[.\s]+/g, "-");

export function HeroIcon({ name, size }: { name: string; size: number }) {
  const C = useTheme();
  const [failed, setFailed] = useState("");
  const key = iconKey(name);
  const local = LOCAL_HERO_ICONS[key];
  const box = { width: size, height: size, backgroundColor: C.cardAlt };

  if (!local && failed === key) {
    return (
      <View style={[box, { alignItems: "center", justifyContent: "center" }]}>
        <Ionicons name="person" size={size / 3} color={C.dim} />
      </View>
    );
  }
  return (
    <Image
      source={local ?? { uri: `https://mlbbdex.com/visuels/heros/${key}/icone.webp` }}
      style={box}
      onError={() => setFailed(key)}
    />
  );
}
