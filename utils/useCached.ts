// utils/useCached.ts
// Shows the last saved data straight away, then refreshes it in the background.
import { useCallback, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const PREFIX = "matchup.cache.";
const memory = new Map<string, unknown>();

// Images are stored inside posts, so skip saving very large values to the phone
const MAX_STORED = 1_500_000;

export function readCache<T>(key: string): T | undefined {
  return memory.get(key) as T | undefined;
}

export function writeCache<T>(key: string, value: T) {
  memory.set(key, value);
  try {
    const json = JSON.stringify(value);
    if (json.length <= MAX_STORED) {
      AsyncStorage.setItem(PREFIX + key, json).catch(() => {});
    }
  } catch {}
}

export function useCached<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => readCache<T>(key) ?? initial);
  const fresh = useRef(false);

  useEffect(() => {
    fresh.current = false;
    const inMemory = readCache<T>(key);
    if (inMemory !== undefined) {
      setValue(inMemory);
      return;
    }
    setValue(initial);
    AsyncStorage.getItem(PREFIX + key)
      .then((json) => {
        // don't overwrite newer data that arrived while reading from the phone
        if (json && !fresh.current) {
          const saved = JSON.parse(json) as T;
          memory.set(key, saved);
          setValue(saved);
        }
      })
      .catch(() => {});
  }, [key]);

  const update = useCallback(
    (next: T) => {
      fresh.current = true;
      setValue(next);
      writeCache(key, next);
    },
    [key]
  );

  return [value, update] as const;
}
