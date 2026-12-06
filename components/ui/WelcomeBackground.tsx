// components/ui/WelcomeBackground.tsx
// The moving background of the welcome page: tilted rows of hero portraits
// sliding past, two soft colour glows, and a fade into the page colour.
// Uses the built-in Animated API on the native thread; stays still when the
// phone asks for reduced motion.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Image, Animated, Easing, StyleSheet, AccessibilityInfo } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "../../theme";
import { LOCAL_HERO_ICONS } from "../../utils/heroIcons";

const TILE = 86;
const GAP = 8;
const PER_ROW = 12;
const ROWS = 5;

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

function HeroRow({ icons, reverse, duration, still }: { icons: any[]; reverse: boolean; duration: number; still: boolean }) {
  const width = icons.length * (TILE + GAP);
  const x = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (still) {
      x.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(x, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [still, duration, x]);

  // the row is drawn twice side by side, so sliding one row-width loops without a jump
  const translateX = x.interpolate({
    inputRange: [0, 1],
    outputRange: reverse ? [-width, 0] : [0, -width],
  });

  return (
    <Animated.View style={[styles.row, { transform: [{ translateX }] }]}>
      {[...icons, ...icons].map((src, i) => (
        <Image key={i} source={src} style={styles.tile} />
      ))}
    </Animated.View>
  );
}

function Glow({ color, size, from, to, duration, still }: {
  color: string;
  size: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  duration: number;
  still: boolean;
}) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [still, duration, t]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: from.x,
        top: from.y,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: 0.16,
        transform: [
          { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, to.x - from.x] }) },
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, to.y - from.y] }) },
          { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) },
        ],
      }}
    />
  );
}

export function WelcomeBackground() {
  const C = useTheme();
  const still = useReduceMotion();

  // a fixed shuffle so every row shows different heroes
  const rows = useMemo(() => {
    const all = Object.values(LOCAL_HERO_ICONS);
    const picked: any[][] = [];
    for (let r = 0; r < ROWS; r++) {
      const row: any[] = [];
      for (let i = 0; i < PER_ROW; i++) row.push(all[(r * 37 + i * 11) % all.length]);
      picked.push(row);
    }
    return picked;
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={styles.tilt}>
        {rows.map((icons, r) => (
          <HeroRow key={r} icons={icons} reverse={r % 2 === 1} duration={38000 + r * 7000} still={still} />
        ))}
      </View>

      {/* dim the portraits so the text stays readable */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, opacity: C.mode === "dark" ? 0.72 : 0.78 }]} />

      <Glow color={C.primaryGradient[0]} size={340} from={{ x: -120, y: 40 }} to={{ x: -40, y: 160 }} duration={9000} still={still} />
      <Glow color={C.primaryGradient[2]} size={300} from={{ x: 180, y: 320 }} to={{ x: 120, y: 200 }} duration={11000} still={still} />

      {/* fade into the page at the bottom */}
      <LinearGradient
        colors={["transparent", C.bg]}
        locations={[0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tilt: {
    position: "absolute",
    top: -60,
    left: -160,
    right: -160,
    gap: GAP,
    transform: [{ rotate: "-12deg" }],
  },
  row: { flexDirection: "row", gap: GAP },
  tile: { width: TILE, height: TILE, borderRadius: 6 },
});
