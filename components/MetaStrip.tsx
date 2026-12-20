// components/MetaStrip.tsx
// Home's row of meta heroes. It moves by itself, one hero at a time, and starts again at the end.
// It waits while someone is touching it, while Home is not showing, and when the phone has
// Reduce Motion on. Tapping a hero opens the Meta screen.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, FlatList, Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Theme, fonts, useStyles } from "../theme";
import { Text } from "./ui/Text";
import { HeroIcon } from "./HeroIcon";

export type MetaHero = { name: string; role: string };

const CARD = 84;
const GAP = 8;
const STEP = CARD + GAP;
const EVERY_MS = 2200;
const WAIT_AFTER_TOUCH_MS = 4000;

export function MetaStrip({ heroes, onOpen }: { heroes: MetaHero[]; onOpen: (name: string) => void }) {
  const styles = useStyles(makeStyles);
  const list = useRef<FlatList<MetaHero>>(null);
  const offset = useRef(0);
  const pausedUntil = useRef(0);
  const [width, setWidth] = useState(0);
  const [still, setStill] = useState(false);

  const moves = !still && width > 0 && heroes.length * STEP > width;
  // a second copy follows the first, so the jump back to the start can't be seen
  const data = useMemo(() => (moves ? [...heroes, ...heroes] : heroes), [heroes, moves]);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setStill);
    return () => sub.remove();
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!moves) return;
      const loop = heroes.length * STEP;
      const timer = setInterval(() => {
        if (Date.now() < pausedUntil.current) return;
        if (offset.current >= loop - 1) {
          offset.current -= loop;
          list.current?.scrollToOffset({ offset: offset.current, animated: false });
        }
        const next = (Math.round(offset.current / STEP) + 1) * STEP;
        // let the jump above be drawn before the next move starts
        requestAnimationFrame(() => list.current?.scrollToOffset({ offset: next, animated: true }));
      }, EVERY_MS);
      return () => clearInterval(timer);
    }, [moves, heroes.length])
  );

  const hold = () => {
    pausedUntil.current = Infinity;
  };
  const release = () => {
    pausedUntil.current = Date.now() + WAIT_AFTER_TOUCH_MS;
  };

  return (
    <FlatList
      ref={list}
      horizontal
      data={data}
      keyExtractor={(h, i) => `${h.name}-${i}`}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: GAP }}
      getItemLayout={(_, index) => ({ length: CARD, offset: STEP * index, index })}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onScroll={(e) => {
        offset.current = e.nativeEvent.contentOffset.x;
      }}
      scrollEventThrottle={32}
      onTouchStart={hold}
      onTouchEnd={release}
      onTouchCancel={release}
      onScrollEndDrag={release}
      renderItem={({ item, index }) => {
        const copy = index >= heroes.length;
        return (
          <Pressable
            style={({ pressed }) => [styles.hero, pressed && { opacity: 0.75 }]}
            onPress={() => onOpen(item.name)}
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, ${item.role}`}
            // screen readers only need the first copy
            accessibilityElementsHidden={copy}
            importantForAccessibility={copy ? "no-hide-descendants" : "auto"}
          >
            <HeroIcon name={item.name} size={CARD} />
            <View style={styles.text}>
              <Text style={styles.name} numberOfLines={1}>
                {item.name.toUpperCase()}
              </Text>
              <Text style={styles.role} numberOfLines={1}>
                {item.role}
              </Text>
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
    hero: { width: CARD, backgroundColor: C.card, borderBottomWidth: 3, borderBottomColor: C.accent },
    text: { paddingHorizontal: 6, paddingVertical: 4 },
    name: { fontFamily: fonts.heading, fontSize: 14 },
    role: { fontSize: 11, color: C.dim },
  });
