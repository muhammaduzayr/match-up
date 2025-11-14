import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref, set, remove, push, get } from "firebase/database";
import { rtdb } from "../../firebaseConfig";
import { useAuth } from "../../hooks/useAuth";

const C = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  text: "#1E1E1E",
  dim: "#6F7682",
  purple: "rgba(172,101,173,1)",
  purpleSoft: "rgba(172,101,173,0.12)",
  dangerBg: "#FBE9E9",
  dangerTxt: "#B91C1C",
};

type AdminRole = "creator" | "mplAdmin" | null;

export default function AdminScreen() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const uid = user?.uid ?? null;

  // what we read from RTDB
  const [roleLoading, setRoleLoading] = useState(true);
  const [adminRole, setAdminRole] = useState<AdminRole>(null);
  const [debugText, setDebugText] = useState<string>("");

  // creator-only fields
  const [banUserId, setBanUserId] = useState("");
  const [banReason, setBanReason] = useState("");
  const [banSquadId, setBanSquadId] = useState("");
  const [savingBan, setSavingBan] = useState(false);

  // mpl admin + creator
  const [metaHeroesText, setMetaHeroesText] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);

  const [mplTitle, setMplTitle] = useState("");
  const [mplBody, setMplBody] = useState("");
  const [savingMpl, setSavingMpl] = useState(false);

  const canBan = adminRole === "creator";
  const canManageMpl = adminRole === "creator" || adminRole === "mplAdmin";

  useEffect(() => {
    const load = async () => {
      if (!uid) {
        setAdminRole(null);
        setDebugText("No uid (user not logged in)");
        setRoleLoading(false);
        return;
      }

      try {
        const path = `adminRoles/${uid}`;
        const roleSnap = await get(ref(rtdb, path));

        if (roleSnap.exists()) {
          const val = roleSnap.val() as any;
          const role = val?.role;
          setDebugText(
            `UID: ${uid}\nPath: ${path}\nSnapshot exists: true\nValue: ${JSON.stringify(
              val
            )}`
          );
          if (role === "creator" || role === "mplAdmin") {
            setAdminRole(role);
          } else {
            setAdminRole(null);
          }
        } else {
          setDebugText(
            `UID: ${uid}\nPath: ${path}\nSnapshot exists: false\nValue: null`
          );
          setAdminRole(null);
        }

        // load current meta heroes (optional)
        const metaSnap = await get(ref(rtdb, "metaHeroes/current"));
        if (metaSnap.exists()) {
          const val = metaSnap.val() as { heroes?: string[] };
          if (val.heroes && Array.isArray(val.heroes)) {
            setMetaHeroesText(val.heroes.join(", "));
          }
        }
      } catch (e: any) {
        console.log("admin: load role/meta error", e);
        setDebugText(
          `UID: ${uid}\nError while reading adminRoles:\n${String(e?.message || e)}`
        );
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
      await set(ref(rtdb, `bannedUsers/${target}`), {
        bannedAt: Date.now(),
        reason: banReason.trim() || "No reason specified",
        bannedBy: uid,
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
      Alert.alert("Done", `User ${target} is now unbanned.`);
    } catch (e: any) {
      console.log("admin: unban user error", e);
      Alert.alert("Error", `Could not unban user.\n${String(e?.message || e)}`);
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
      Alert.alert("Error", `Could not ban squad.\n${String(e?.message || e)}`);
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
      Alert.alert("Error", `Could not unban squad.\n${String(e?.message || e)}`);
    } finally {
      setSavingBan(false);
    }
  };

  const handleSaveMetaHeroes = async () => {
    if (!canManageMpl) return;
    const heroes = metaHeroesText
      .split(",")
      .map((h) => h.trim())
      .filter((h) => h.length > 0);

    if (heroes.length === 0) {
      Alert.alert("Missing", "Enter at least one hero.");
      return;
    }

    try {
      setSavingMeta(true);
      await set(ref(rtdb, "metaHeroes/current"), {
        heroes,
        updatedAt: Date.now(),
        updatedBy: uid,
      });
      Alert.alert("Saved", "Meta heroes updated.");
    } catch (e: any) {
      console.log("admin: save meta heroes error", e);
      Alert.alert("Error", `Could not save meta heroes.\n${String(e?.message || e)}`);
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
      Alert.alert("Error", `Could not post MPL update.\n${String(e?.message || e)}`);
    } finally {
      setSavingMpl(false);
    }
  };

  // loading / not logged in / not admin states

  if (loading || roleLoading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={C.purple} />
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
            <Ionicons name="chevron-back" size={22} color={C.purple} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.title}>Admin</Text>
        <Text style={styles.dimText}>This account is not an admin.</Text>

        <View style={styles.debugBox}>
          <Text style={styles.debugTitle}>Debug info</Text>
          <Text style={styles.debugText}>{debugText}</Text>
        </View>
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
            <Ionicons name="chevron-back" size={22} color={C.purple} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.title}>Admin dashboard</Text>
        <View style={styles.roleChip}>
          <Text style={styles.roleText}>
            Role: {adminRole === "creator" ? "Creator (full access)" : "MPL admin"}
          </Text>
        </View>

        <View style={styles.debugBox}>
          <Text style={styles.debugTitle}>Debug info</Text>
          <Text style={styles.debugText}>{debugText}</Text>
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
              <Text style={styles.label}>Heroes (comma separated)</Text>
              <TextInput
                style={[styles.input, { height: 70, textAlignVertical: "top" }]}
                placeholder="Example: Chou, Valentina, Fredrinn"
                placeholderTextColor={C.dim}
                value={metaHeroesText}
                onChangeText={setMetaHeroesText}
                multiline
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
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  center: { justifyContent: "center", alignItems: "center" },
  topBar: { height: 42, justifyContent: "center" },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 3, color: C.purple, fontWeight: "500" },
  title: { fontSize: 20, fontWeight: "700", color: C.text, marginBottom: 8 },
  dimText: { color: C.dim, marginTop: 6, textAlign: "center" },
  roleChip: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: C.purpleSoft,
    marginBottom: 10,
  },
  roleText: { color: C.purple, fontSize: 12, fontWeight: "600" },
  card: {
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
  },
  cardTitle: { fontWeight: "700", color: C.text, marginBottom: 10 },
  label: { fontSize: 13, color: C.dim, marginTop: 4 },
  input: {
    marginTop: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E1D9F0",
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: C.text,
    backgroundColor: "#fff",
  },
  row: { flexDirection: "row", gap: 8, marginTop: 12 },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: C.purple,
  },
  primaryBtnText: { color: "#fff", fontWeight: "600", fontSize: 13 },
  outlineBtn: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.dim,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  outlineBtnText: { color: C.dim, fontWeight: "500", fontSize: 13 },
  dangerBtn: {
    flex: 1,
    borderRadius: 999,
    backgroundColor: C.dangerBg,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  dangerBtnText: { color: C.dangerTxt, fontWeight: "600", fontSize: 13 },
  debugBox: {
    marginTop: 16,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#EEEAF8",
    alignSelf: "stretch",
  },
  debugTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: C.dim,
    marginBottom: 4,
  },
  debugText: {
    fontSize: 11,
    color: C.dim,
  },
});
