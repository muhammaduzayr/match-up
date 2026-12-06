// components/ui/WelcomeBackground.tsx
// The welcome page background: a short, muted trailer montage that loops
// behind the hero, dimmed so the text stays readable and faded into the page
// at the bottom. Plays only while the welcome screen is in view, and stays on
// its first frame when the phone asks for reduced motion.
// Footage: Mixkit stock clips (Mixkit Free License), cut and graded for the app.
import React, { useCallback, useEffect, useState } from "react";
import { View, StyleSheet, AccessibilityInfo } from "react-native";
import { useFocusEffect } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "../../theme";

const TRAILER = require("../../assets/videos/welcome.mp4");

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

export function WelcomeBackground() {
  const C = useTheme();
  const still = useReduceMotion();

  const player = useVideoPlayer(TRAILER, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = "mixWithOthers";
  });

  // play while this screen is showing; pause when another screen covers it
  useFocusEffect(
    useCallback(() => {
      if (still) player.pause();
      else player.play();
      return () => player.pause();
    }, [player, still])
  );

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: "#000" }]} pointerEvents="none">
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        allowsPictureInPicture={false}
        accessible={false}
      />

      {/* dim the footage so the logo and text stay readable */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, opacity: C.mode === "dark" ? 0.5 : 0.7 }]} />

      {/* a touch of the brand colours at the top, then fade into the page */}
      <LinearGradient
        colors={[C.primaryGradient[0] + "33", "transparent"]}
        locations={[0, 0.4]}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient colors={["transparent", C.bg]} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}
