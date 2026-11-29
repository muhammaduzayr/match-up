// components/OwnerRequests.tsx
// Admin side of "Owner verified" (creator only).
import React, { useEffect, useState } from "react";
import { View, Pressable, StyleSheet, Alert } from "react-native";
import { ref, get, onValue, set, update } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { Theme, fonts, useStyles } from "../theme";
import { Text, TextInput } from "./ui/Text";
import { mlKey } from "../utils/mlVerification";
import { createNotificationForUser } from "../utils/notifications";

type Request = { mlId: string; serverId: string; code: string; name?: string; createdAt?: number };

export function OwnerRequests() {
  const styles = useStyles(makeStyles);
  const [requests, setRequests] = useState<[string, Request][]>([]);
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    get(ref(rtdb, "appConfig/ownerContact"))
      .then((s) => setContact(s.val() || ""))
      .catch(() => {});
    return onValue(
      ref(rtdb, "ownerRequests"),
      (snap) => setRequests(Object.entries((snap.val() || {}) as Record<string, Request>)),
      (e) => console.log("owner requests read error", e)
    );
  }, []);

  const saveContact = async () => {
    try {
      await set(ref(rtdb, "appConfig/ownerContact"), contact.trim());
      Alert.alert("Saved", "Players will see this contact.");
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not save.");
    }
  };

  const notify = (uid: string, title: string, body: string) =>
    createNotificationForUser(uid, { type: "system", title, body }).catch((e) =>
      console.log("owner notify error", e)
    );

  const approve = async (uid: string, r: Request) => {
    const key = mlKey(r.mlId, r.serverId);
    setBusy(true);
    try {
      const holder = (await get(ref(rtdb, `mlClaims/${key}`))).val() as { uid?: string } | null;
      const changes: Record<string, unknown> = {
        [`mlClaims/${key}`]: { uid, level: "owner", at: Date.now() },
        [`profiles/${uid}/ownerVerified`]: key,
        [`ownerRequests/${uid}`]: null,
      };
      // proof of ownership beats an earlier claim on the same ID
      const loser = holder?.uid && holder.uid !== uid ? holder.uid : null;
      if (loser) {
        for (const field of ["mlVerified", "verifiedMlId", "verifiedServerId", "ownerVerified"]) {
          changes[`profiles/${loser}/${field}`] = null;
        }
      }
      await update(ref(rtdb), changes);
      await notify(uid, "Owner verified", `ML ID ${r.mlId} is now confirmed as yours.`);
      if (loser) {
        await notify(loser, "ML ID badge removed", `Another player proved they own ML ID ${r.mlId}.`);
      }
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not approve.");
    } finally {
      setBusy(false);
    }
  };

  const reject = async (uid: string, r: Request) => {
    setBusy(true);
    try {
      await set(ref(rtdb, `ownerRequests/${uid}`), null);
      await notify(uid, "Owner check not passed", `The code for ML ID ${r.mlId} was not confirmed.`);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not reject.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>OWNER CHECKS</Text>
      <Text style={styles.hint}>
        Approve only if the message really came from the ML ID shown, with the same code.
      </Text>

      <TextInput
        style={styles.input}
        value={contact}
        onChangeText={setContact}
        placeholder="Your in-game name and ID, shown to players"
      />
      <Pressable style={styles.button} onPress={saveContact}>
        <Text style={styles.buttonText}>SAVE CONTACT</Text>
      </Pressable>

      {requests.length === 0 && <Text style={styles.hint}>No requests waiting.</Text>}
      {requests.map(([uid, r]) => (
        <View key={uid} style={styles.row}>
          <Text style={styles.name}>{r.name || uid}</Text>
          <Text style={styles.hint}>
            ID {r.mlId} ({r.serverId}) · code {r.code}
          </Text>
          <View style={styles.actions}>
            <Pressable style={styles.button} disabled={busy} onPress={() => approve(uid, r)}>
              <Text style={styles.buttonText}>APPROVE</Text>
            </Pressable>
            <Pressable style={styles.button} disabled={busy} onPress={() => reject(uid, r)}>
              <Text style={styles.buttonText}>REJECT</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
    card: { backgroundColor: C.card, padding: 14, marginTop: 14, gap: 8 },
    title: { fontFamily: fonts.titleItalic, fontSize: 18 },
    hint: { fontSize: 12, color: C.dim },
    input: { borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, paddingVertical: 9 },
    row: { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 10, gap: 6 },
    name: { fontFamily: fonts.semibold, fontSize: 14 },
    actions: { flexDirection: "row", gap: 8 },
    button: {
      flex: 1,
      minHeight: 40,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: C.accent,
    },
    buttonText: { fontFamily: fonts.heading, fontSize: 14, color: C.accent },
  });
