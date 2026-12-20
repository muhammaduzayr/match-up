// app/admin/index.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref, set, remove, push, get } from "firebase/database";
import { rtdb } from "../../firebaseConfig";
import { useAuth } from "../../hooks/useAuth";
import { createNotificationForUser } from "../../utils/notifications";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text, TextInput } from "../../components/ui/Text";
import { OwnerRequests } from "../../components/OwnerRequests";
import { OrgApprovals } from "../../components/OrgApprovals";

type AdminRole = "creator" | "mplAdmin" | null;

export default function AdminScreen() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { user, loading } = useAuth();
  const uid = user?.uid ?? null;

  // what we read from RTDB
  const [roleLoading, setRoleLoading] = useState(true);
  const [adminRole, setAdminRole] = useState<AdminRole>(null);

  // creator-only fields
  const [banUserId, setBanUserId] = useState("");
  const [banReason, setBanReason] = useState("");
  const [banSquadId, setBanSquadId] = useState("");
  const [savingBan, setSavingBan] = useState(false);

  // mpl admin + creator: meta heroes (per role)
  const [junglerText, setJunglerText] = useState("");
  const [roamerText, setRoamerText] = useState("");
  const [midText, setMidText] = useState("");
  const [expText, setExpText] = useState("");
  const [goldText, setGoldText] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);

  // mpl admin + creator: MPL updates
  const [mplTitle, setMplTitle] = useState("");
  const [mplBody, setMplBody] = useState("");
  const [savingMpl, setSavingMpl] = useState(false);

  const canBan = adminRole === "creator";
  const canManageMpl = adminRole === "creator" || adminRole === "mplAdmin";

  useEffect(() => {
    const load = async () => {
      if (!uid) {
        setAdminRole(null);
        setRoleLoading(false);
        return;
      }

      try {
        const roleSnap = await get(ref(rtdb, `adminRoles/${uid}`));

        if (roleSnap.exists()) {
          const val = roleSnap.val() as any;
          const role = val?.role;
          if (role === "creator" || role === "mplAdmin") {
            setAdminRole(role);
          } else {
            setAdminRole(null);
          }
        } else {
          setAdminRole(null);
        }

        // load current meta heroes (per role)
        const metaSnap = await get(ref(rtdb, "metaHeroes/current"));
        if (metaSnap.exists()) {
          const val = metaSnap.val() as {
            roles?: Record<string, string[]>;
          };
          const roles = val.roles || {};
          const toLine = (arr?: string[]) =>
            Array.isArray(arr) ? arr.join(", ") : "";

          setJunglerText(toLine(roles.jungler));
          setRoamerText(toLine(roles.roamer));
          setMidText(toLine(roles.midlaner));
          setExpText(toLine(roles.explaner));
          setGoldText(toLine(roles.goldlaner));
        } else {
          setJunglerText("");
          setRoamerText("");
          setMidText("");
          setExpText("");
          setGoldText("");
        }
      } catch (e: any) {
        console.log("admin: load role/meta error", e);
        setAdminRole(null);
      } finally {
        setRoleLoading(false);
      }
    };

    load();
  }, [uid]);

  const handleBanUser = async () => {
    if (!canBan) return;
    const target = banUserId.trim();
    if (!target) {
      Alert.alert("Missing", "Enter a user UID to ban.");
      return;
    }
    try {
      setSavingBan(true);
      const reason = banReason.trim() || "No reason specified";

      await set(ref(rtdb, `bannedUsers/${target}`), {
        bannedAt: Date.now(),
        reason,
        bannedBy: uid,
      });

      // create notification for that user
      await createNotificationForUser(target, {
        type: "system",
        title: "Account banned",
        body: reason,
        payload: { reason },
      });

      Alert.alert("Done", `User ${target} is now banned.`);
    } catch (e: any) {
      console.log("admin: ban user error", e);
      Alert.alert("Error", `Could not ban user.\n${String(e?.message || e)}`);
    } finally {
      setSavingBan(false);
    }
  };

  const handleUnbanUser = async () => {
    if (!canBan) return;
    const target = banUserId.trim();
    if (!target) {
      Alert.alert("Missing", "Enter a user UID to unban.");
      return;
    }
    try {
      setSavingBan(true);
      await remove(ref(rtdb, `bannedUsers/${target}`));

      // notify user about unban
      await createNotificationForUser(target, {
        type: "system",
        title: "Account unbanned",
        body: "Your account ban has been removed.",
      });

      Alert.alert("Done", `User ${target} is now unbanned.`);
    } catch (e: any) {
      console.log("admin: unban user error", e);
      Alert.alert(
        "Error",
        `Could not unban user.\n${String(e?.message || e)}`
      );
    } finally {
      setSavingBan(false);
    }
  };

  const handleBanSquad = async () => {
    if (!canBan) return;
    const target = banSquadId.trim();
    if (!target) {
      Alert.alert("Missing", "Enter a squad ID to ban.");
      return;
    }
    try {
      setSavingBan(true);
      await set(ref(rtdb, `bannedSquads/${target}`), {
        bannedAt: Date.now(),
        reason: banReason.trim() || "No reason specified",
        bannedBy: uid,
      });
      Alert.alert("Done", `Squad ${target} is now banned.`);
    } catch (e: any) {
      console.log("admin: ban squad error", e);
      Alert.alert(
        "Error",
        `Could not ban squad.\n${String(e?.message || e)}`
      );
    } finally {
      setSavingBan(false);
    }
  };

  const handleUnbanSquad = async () => {
    if (!canBan) return;
    const target = banSquadId.trim();
    if (!target) {
      Alert.alert("Missing", "Enter a squad ID to unban.");
      return;
    }
    try {
      setSavingBan(true);
      await remove(ref(rtdb, `bannedSquads/${target}`));
      Alert.alert("Done", `Squad ${target} is now unbanned.`);
    } catch (e: any) {
      console.log("admin: unban squad error", e);
      Alert.alert(
        "Error",
        `Could not unban squad.\n${String(e?.message || e)}`
      );
    } finally {
      setSavingBan(false);
    }
  };

  const handleSaveMetaHeroes = async () => {
    if (!canManageMpl) return;

    const toArray = (text: string) =>
      text
        .split(",")
        .map((h) => h.trim())
        .filter((h) => h.length > 0);

    const roles = {
      jungler: toArray(junglerText),
      roamer: toArray(roamerText),
      midlaner: toArray(midText),
      explaner: toArray(expText),
      goldlaner: toArray(goldText),
    };

    const totalCount = Object.values(roles).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
    if (totalCount === 0) {
      Alert.alert("Missing", "Enter at least one hero for any role.");
      return;
    }

    try {
      setSavingMeta(true);
      await set(ref(rtdb, "metaHeroes/current"), {
        roles,
        mode: "manual", // the sync leaves an admin's own list alone
        updatedAt: Date.now(),
        updatedBy: uid,
      });
      Alert.alert("Saved", "Meta heroes updated.");
    } catch (e: any) {
      console.log("admin: save meta heroes error", e);
      Alert.alert(
        "Error",
        `Could not save meta heroes.\n${String(e?.message || e)}`
      );
    } finally {
      setSavingMeta(false);
    }
  };

  const handlePostMplUpdate = async () => {
    if (!canManageMpl) return;
    const title = mplTitle.trim();
    const body = mplBody.trim();
    if (!title || !body) {
      Alert.alert("Missing", "Fill in title and content.");
      return;
    }

    try {
      setSavingMpl(true);
      const newRef = push(ref(rtdb, "mplUpdates"));
      await set(newRef, {
        title,
        body,
        createdAt: Date.now(),
        authorUid: uid,
      });
      setMplTitle("");
      setMplBody("");
      Alert.alert("Posted", "MPL update posted.");
    } catch (e: any) {
      console.log("admin: post mpl update error", e);
      Alert.alert(
        "Error",
        `Could not post MPL update.\n${String(e?.message || e)}`
      );
    } finally {
      setSavingMpl(false);
    }
  };

  // loading / not logged in / not admin states

  if (loading || roleLoading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={C.accent} />
        <Text style={styles.dimText}>Checking admin access…</Text>
      </View>
    );
  }

  if (!user || !uid) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>Admin</Text>
        <Text style={styles.dimText}>You must log in to access admin tools.</Text>
      </View>
    );
  }

  if (!adminRole) {
    return (
      <View style={[styles.container, styles.center]}>
        <View style={{ position: "absolute", top: 18, left: 18 }}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.title}>Admin</Text>
        <Text style={styles.dimText}>This account is not an admin.</Text>
      </View>
    );
  }

  // admin view
  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 18,
          paddingTop: 18,
          paddingBottom: 32,
        }}
      >
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.title}>Admin dashboard</Text>
        <View style={styles.roleChip}>
          <Text style={styles.roleText}>
            Role: {adminRole === "creator" ? "Creator (full access)" : "MPL admin"}
          </Text>
        </View>

        {/* Creator-only tools */}
        {canBan && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Ban tools (creator only)</Text>

            <Text style={styles.label}>User UID</Text>
            <TextInput
              style={styles.input}
              placeholder="User UID"
              placeholderTextColor={C.dim}
              value={banUserId}
              onChangeText={setBanUserId}
              autoCapitalize="none"
            />

            <Text style={styles.label}>Squad ID</Text>
            <TextInput
              style={styles.input}
              placeholder="Squad ID"
              placeholderTextColor={C.dim}
              value={banSquadId}
              onChangeText={setBanSquadId}
              autoCapitalize="none"
            />

            <Text style={styles.label}>Reason (optional)</Text>
            <TextInput
              style={[styles.input, { height: 70, textAlignVertical: "top" }]}
              placeholder="Reason for ban"
              placeholderTextColor={C.dim}
              value={banReason}
              onChangeText={setBanReason}
              multiline
            />

            <View style={styles.row}>
              <TouchableOpacity
                style={[styles.primaryBtn, savingBan && { opacity: 0.7 }]}
                onPress={handleBanUser}
                disabled={savingBan}
              >
                <Text style={styles.primaryBtnText}>Ban user</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.outlineBtn, savingBan && { opacity: 0.7 }]}
                onPress={handleUnbanUser}
                disabled={savingBan}
              >
                <Text style={styles.outlineBtnText}>Unban user</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.row, { marginTop: 8 }]}>
              <TouchableOpacity
                style={[styles.dangerBtn, savingBan && { opacity: 0.7 }]}
                onPress={handleBanSquad}
                disabled={savingBan}
              >
                <Text style={styles.dangerBtnText}>Ban squad</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.outlineBtn, savingBan && { opacity: 0.7 }]}
                onPress={handleUnbanSquad}
                disabled={savingBan}
              >
                <Text style={styles.outlineBtnText}>Unban squad</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* MPL tools (creator + mplAdmin) */}
        {canManageMpl && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Meta heroes</Text>

              <Text style={styles.label}>Jungler (comma separated)</Text>
              <TextInput
                style={styles.input}
                placeholder="Example: Nolan, Ling"
                placeholderTextColor={C.dim}
                value={junglerText}
                onChangeText={setJunglerText}
              />

              <Text style={styles.label}>Roamer (comma separated)</Text>
              <TextInput
                style={styles.input}
                placeholder="Example: Chou, Tigreal"
                placeholderTextColor={C.dim}
                value={roamerText}
                onChangeText={setRoamerText}
              />

              <Text style={styles.label}>Midlaner (comma separated)</Text>
              <TextInput
                style={styles.input}
                placeholder="Example: Valentina, Xavier"
                placeholderTextColor={C.dim}
                value={midText}
                onChangeText={setMidText}
              />

              <Text style={styles.label}>Explaner (comma separated)</Text>
              <TextInput
                style={styles.input}
                placeholder="Example: Yu Zhong, Esmeralda"
                placeholderTextColor={C.dim}
                value={expText}
                onChangeText={setExpText}
              />

              <Text style={styles.label}>Goldlaner (comma separated)</Text>
              <TextInput
                style={styles.input}
                placeholder="Example: Beatrix, Brody"
                placeholderTextColor={C.dim}
                value={goldText}
                onChangeText={setGoldText}
              />

              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 10 }, savingMeta && { opacity: 0.7 }]}
                onPress={handleSaveMetaHeroes}
                disabled={savingMeta}
              >
                <Text style={styles.primaryBtnText}>
                  {savingMeta ? "Saving…" : "Save meta heroes"}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Post MPL MY / MAL update</Text>
              <Text style={styles.label}>Title</Text>
              <TextInput
                style={styles.input}
                placeholder="Example: MPL MY Week 3 results"
                placeholderTextColor={C.dim}
                value={mplTitle}
                onChangeText={setMplTitle}
              />

              <Text style={styles.label}>Content</Text>
              <TextInput
                style={[styles.input, { height: 100, textAlignVertical: "top" }]}
                placeholder="Write short update about MPL MY/MAL…"
                placeholderTextColor={C.dim}
                value={mplBody}
                onChangeText={setMplBody}
                multiline
              />

              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 10 }, savingMpl && { opacity: 0.7 }]}
                onPress={handlePostMplUpdate}
                disabled={savingMpl}
              >
                <Text style={styles.primaryBtnText}>
                  {savingMpl ? "Posting…" : "Post MPL update"}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
        {canBan && <OrgApprovals />}
        {canBan && <OwnerRequests />}
      </ScrollView>
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  center: { justifyContent: "center", alignItems: "center" },
  topBar: { height: 42, justifyContent: "center" },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 3, color: C.accent, fontFamily: "Barlow_500Medium" },
  title: { fontSize: 22, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text, marginBottom: 8 },
  dimText: { color: C.dim, marginTop: 6, textAlign: "center" },
  roleChip: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 3,
    backgroundColor: C.accentSoft,
    marginBottom: 10,
  },
  roleText: { color: C.accent, fontSize: 12, fontFamily: "Barlow_600SemiBold" },
  card: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 16,
    marginTop: 12,
  },
  cardTitle: { fontFamily: "Barlow_700Bold", color: C.text, marginBottom: 10 },
  label: { fontSize: 13, color: C.dim, marginTop: 4 },
  input: {
    marginTop: 4,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: C.text,
    backgroundColor: C.card,
  },
  row: { flexDirection: "row", gap: 8, marginTop: 12 },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 3,
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
  },
  primaryBtnText: { color: C.onAccent, fontFamily: "Barlow_600SemiBold", fontSize: 13 },
  outlineBtn: {
    flex: 1,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  outlineBtnText: { color: C.dim, fontFamily: "Barlow_500Medium", fontSize: 13 },
  dangerBtn: {
    flex: 1,
    borderRadius: 3,
    backgroundColor: C.dangerBg, experimental_backgroundImage: undefined,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  dangerBtnText: { color: C.danger, fontFamily: "Barlow_600SemiBold", fontSize: 13 },
});
