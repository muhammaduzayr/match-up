// components/OrgApprovals.tsx
// New organisations wait here until the creator approves them.
import React, { useEffect, useState } from "react";
import { View, Pressable, StyleSheet, Alert } from "react-native";
import { ref, onValue, update, remove } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { Theme, fonts, useStyles } from "../theme";
import { Text } from "./ui/Text";
import { createNotificationForUser } from "../utils/notifications";

type Org = { name?: string; tag?: string; tier?: string; ownerUid?: string; approved?: boolean };

export function OrgApprovals() {
  const styles = useStyles(makeStyles);
  const [pending, setPending] = useState<[string, Org][]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(
    () =>
      onValue(
        ref(rtdb, "orgDirectory"),
        (snap) => {
          const all = (snap.val() || {}) as Record<string, Org>;
          setPending(Object.entries(all).filter(([, o]) => o.approved !== true));
        },
        (e) => console.log("org approvals read error", e)
      ),
    []
  );

  const notify = (uid: string | undefined, title: string, body: string) =>
    uid
      ? createNotificationForUser(uid, { type: "system", title, body }).catch((e) =>
          console.log("org approval notify error", e)
        )
      : Promise.resolve();

  const approve = async (key: string, org: Org) => {
    setBusy(true);
    try {
      await update(ref(rtdb, `orgDirectory/${key}`), { approved: true });
      await notify(org.ownerUid, "Organisation approved", `${org.name} is now approved.`);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not approve.");
    } finally {
      setBusy(false);
    }
  };

  const reject = (key: string, org: Org) => {
    Alert.alert("Remove organisation?", `${org.name || key} will be deleted.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            await remove(ref(rtdb, `orgDirectory/${key}`));
            await notify(org.ownerUid, "Organisation not approved", `${org.name} was removed.`);
          } catch (e: any) {
            Alert.alert("Error", e?.message ?? "Could not remove.");
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>ORGANISATIONS TO APPROVE</Text>
      <Text style={styles.hint}>Approve only if this person really represents the team.</Text>

      {pending.length === 0 && <Text style={styles.hint}>None waiting.</Text>}
      {pending.map(([key, org]) => (
        <View key={key} style={styles.row}>
          <Text style={styles.name}>{org.name || key}</Text>
          <Text style={styles.hint}>
            {org.tag || "no tag"} · {org.tier || "no tier"}
          </Text>
          <View style={styles.actions}>
            <Pressable style={styles.button} disabled={busy} onPress={() => approve(key, org)}>
              <Text style={styles.buttonText}>APPROVE</Text>
            </Pressable>
            <Pressable style={styles.button} disabled={busy} onPress={() => reject(key, org)}>
              <Text style={styles.buttonText}>REMOVE</Text>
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
