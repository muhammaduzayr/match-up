// components/OwnerCheck.tsx
// Player side of "Owner verified": get a code, send it to the admin from inside MLBB.
import React, { useEffect, useState } from "react";
import { View, Pressable, StyleSheet, Alert } from "react-native";
import { ref, onValue, set, update } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { Theme, fonts, useStyles } from "../theme";
import { Text } from "./ui/Text";

type Request = { mlId: string; serverId: string; code: string };

const newCode = () => {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no look-alikes like O/0 or I/1
  let code = "MU-";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
};

export function OwnerCheck({
  uid,
  name,
  mlId,
  serverId,
}: {
  uid: string;
  name: string;
  mlId: string;
  serverId: string;
}) {
  const styles = useStyles(makeStyles);
  const [request, setRequest] = useState<Request | null>(null);
  const [contact, setContact] = useState("");

  useEffect(() => {
    const offRequest = onValue(
      ref(rtdb, `ownerRequests/${uid}`),
      (snap) => setRequest(snap.val()),
      (e) => console.log("owner request read error", e)
    );
    const offContact = onValue(
      ref(rtdb, "appConfig/ownerContact"),
      (snap) => setContact(snap.val() || ""),
      (e) => console.log("owner contact read error", e)
    );
    return () => {
      offRequest();
      offContact();
    };
  }, [uid]);

  const start = async () => {
    const id = mlId.trim();
    const server = serverId.trim();
    if (!/^\d{6,12}$/.test(id) || !/^\d{3,6}$/.test(server)) {
      Alert.alert("ML ID needed", "Type your ML ID and Server ID first.");
      return;
    }
    try {
      await update(ref(rtdb, `profiles/${uid}`), { mlId: id, mlServerId: server });
      await set(ref(rtdb, `ownerRequests/${uid}`), {
        mlId: id,
        serverId: server,
        code: newCode(),
        name,
        createdAt: Date.now(),
      });
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not create a code.");
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>OWNER VERIFIED</Text>
      <Text style={styles.hint}>
        Proves the account is really yours. An admin checks it by hand.
      </Text>

      {request ? (
        <>
          <Text style={styles.code} selectable>
            {request.code}
          </Text>
          <Text style={styles.hint}>
            From your account {request.mlId} ({request.serverId}) in MLBB, send this code to{" "}
            {contact || "the Match-Up admin (contact not set yet)"}. You'll get an alert once it's
            checked.
          </Text>
        </>
      ) : null}

      <Pressable style={styles.button} onPress={start}>
        <Text style={styles.buttonText}>{request ? "GET A NEW CODE" : "GET MY CODE"}</Text>
      </Pressable>

      <Text style={styles.hint}>
        Only send your own code. Never send a code someone else gives you, and never share your
        Moonton password or verification codes.
      </Text>
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
    wrap: { marginTop: 14, gap: 8, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 },
    title: { fontFamily: fonts.titleItalic, fontSize: 18 },
    hint: { fontSize: 12, color: C.dim, lineHeight: 17 },
    code: { fontFamily: fonts.title, fontSize: 30, color: C.accent, letterSpacing: 2 },
    button: {
      height: 44,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: C.accent,
    },
    buttonText: { fontFamily: fonts.heading, fontSize: 15, color: C.accent },
  });
