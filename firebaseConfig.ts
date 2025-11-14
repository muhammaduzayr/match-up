// firebaseConfig.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { initializeAuth } from "firebase/auth";
// 👇 TS doesn't see this export in your setup, but Firebase 12.5.0 has it at runtime
// so we tell TS to ignore it.
 // @ts-ignore
import { getReactNativePersistence } from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getDatabase } from "firebase/database";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyBmIZptXLBnV9Bz0yqinvbFJNvbOppkCHI",
  authDomain: "match-up-467bd.firebaseapp.com",
  databaseURL:
    "https://match-up-467bd-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "match-up-467bd",
  storageBucket: "match-up-467bd.appspot.com",
  messagingSenderId: "402460308211",
  appId: "1:402460308211:web:adc5772d37b7a48f8d7d86",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// ✅ React Native auth with persistence
const auth = initializeAuth(app, {
  // @ts-ignore – we know this exists at runtime
  persistence: getReactNativePersistence(AsyncStorage),
});

// RTDB (you’re using it for profiles)
const rtdb = getDatabase(app);

// Firestore (optional)
const db = getFirestore(app);

// Storage (for ML screenshot if you upload)
const storage = getStorage(app);

export { app, auth, rtdb, db, storage };
