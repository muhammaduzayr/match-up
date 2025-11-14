// app/profile-edit.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref as dbRef, get, set, update } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { useAuth } from "../hooks/useAuth";
import { Picker } from "@react-native-picker/picker";
import * as ImagePicker from "expo-image-picker";

const C = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  text: "#1E1E1E",
  textDim: "#6F7682",
  purple: "rgba(172,101,173,1)",
};

const RANK_OPTIONS = [
  "",
  "Warrior",
  "Elite",
  "Master",
  "Grandmaster",
  "Epic",
  "Legend",
  "Mythic",
  "Mythical Honor",
  "Mythical Glory",
  "Mythical Immortal",
];

const ROLE_OPTIONS = ["", "Jungler", "Midlaner", "Explaner", "Goldlaner", "Roamer"];

// your laptop/PC IP
const SERVER_BASE =
  Platform.OS === "android" || Platform.OS === "ios"
    ? "http://192.168.0.13:3000"
    : "http://localhost:3000";

export default function ProfileEdit() {
  const router = useRouter();
  const { user } = useAuth();

  const [saving, setSaving] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [mlRank, setMlRank] = useState("");
  const [highestRank, setHighestRank] = useState("");
  const [mlId, setMlId] = useState("");
  const [squad, setSquad] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [role, setRole] = useState("");
  const [mlScreenshotUri, setMlScreenshotUri] = useState("");
  const [mlVerified, setMlVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);

  // stats + fav heroes
  const [mlStatsCurrent, setMlStatsCurrent] = useState<{
    matches?: string | number | null;
    winRate?: string | null;
    mvp?: string | number | null;
  }>({});
  const [mlStatsAll, setMlStatsAll] = useState<{
    matches?: string | number | null;
    winRate?: string | null;
    mvp?: string | number | null;
  }>({});
  const [mlFavHeroes, setMlFavHeroes] = useState<
    Array<{ name: string; matches: string | number | null; winRate: string | null }>
  >([]);

  // load from RTDB
  useEffect(() => {
    const load = async () => {
      if (!user) return;
      const snap = await get(dbRef(rtdb, `profiles/${user.uid}`));
      if (snap.exists()) {
        const p = snap.val();
        setDisplayName(p.displayName || "");
        setMlRank(p.mlRank || "");
        setHighestRank(p.highestRank || "");
        setMlId(p.mlId || "");
        setSquad(p.squad || "");
        setBio(p.bio || "");
        setAvatarUrl(p.avatarUrl || "");
        setRole(p.role || "");
        setMlScreenshotUri(p.mlScreenshotUri || "");
        setMlVerified(p.mlVerified || false);

        if (p.mlStats?.current) setMlStatsCurrent(p.mlStats.current);
        if (p.mlStats?.all) setMlStatsAll(p.mlStats.all);
        if (Array.isArray(p.mlFavouriteHeroes)) setMlFavHeroes(p.mlFavouriteHeroes);
      }
    };
    load();
  }, [user]);

  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow gallery to set a photo.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (!result.canceled) {
      setAvatarUrl(result.assets[0].uri);
    }
  };

  // ✅ only changed function
  const verifyMlWithServer = async (base64: string) => {
    if (!base64) {
      Alert.alert("Verify failed", "No image data to send.");
      return;
    }
    try {
      setVerifying(true);
      const res = await fetch(`${SERVER_BASE}/verifyMlId`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, userMlId: mlId }),
      });
      const data = await res.json();
      console.log("vision server response:", data);

      if (!res.ok) {
        throw new Error(data?.error || "Server error");
      }

      // if server found an id, reflect it in UI
      if (data.detectedMlId) {
        setMlId(String(data.detectedMlId));
      }

      // update local state
      setMlVerified(!!data.verified);

      // 🔥 write to Firebase immediately so profile screen can read it
      if (user) {
        await update(dbRef(rtdb, `profiles/${user.uid}`), {
          mlVerified: !!data.verified,
          // store what we actually saw on screenshot, good for debug
          detectedMlId: data.detectedMlId ?? null,
          // keep user's mlId in sync if server successfully read it
          ...(data.detectedMlId ? { mlId: String(data.detectedMlId) } : {}),
        });
      }

      if (!data.verified && data.detectedMlId) {
        Alert.alert(
          "Not matched",
          `Screenshot shows ID: ${data.detectedMlId}, but you typed: ${mlId}`
        );
      }
    } catch (err: any) {
      console.log("verify error:", err);
      Alert.alert(
        "Verify failed",
        "Could not reach server at 192.168.0.13:3000. Make sure phone and laptop are on the same Wi-Fi and server is running."
      );
      setMlVerified(false);
    } finally {
      setVerifying(false);
    }
  };

  const pickMlScreenshot = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow gallery to upload ML profile.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      base64: true,
    });
    if (!result.canceled) {
      const asset = result.assets[0];
      setMlScreenshotUri(asset.uri);
      if (user) {
        await verifyMlWithServer(asset.base64 || "");
      }
    }
  };

  // helper to call server
  const uploadStatsToServer = async (base64: string) => {
    const res = await fetch(`${SERVER_BASE}/readStats`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: base64 }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || "server error");
    }
    return data;
  };

  // 1) CURRENT SEASON button
  const pickCurrentStatsScreenshot = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow gallery to upload ML statistics.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      base64: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];

    try {
      const data = await uploadStatsToServer(asset.base64 || "");
      console.log("current season stats ocr:", data);

      const parsed = {
        matches: data.matches ?? null,
        winRate: data.winRate ?? null,
        mvp: data.mvp ?? null,
      };

      setMlStatsCurrent(parsed);

      if (user) {
        await update(dbRef(rtdb, `profiles/${user.uid}`), {
          mlStats: {
            current: parsed,
            all: mlStatsAll,
          },
        });
      }
    } catch (err: any) {
      console.log("current stats upload err:", err);
      Alert.alert("Failed", "Could not read CURRENT season statistics from screenshot.");
    }
  };

  // 2) ALL SEASONS button
  const pickAllStatsScreenshot = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow gallery to upload ML statistics.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      base64: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];

    try {
      const data = await uploadStatsToServer(asset.base64 || "");
      console.log("all seasons stats ocr:", data);

      const parsed = {
        matches: data.matches ?? null,
        winRate: data.winRate ?? null,
        mvp: data.mvp ?? null,
      };

      setMlStatsAll(parsed);

      if (user) {
        await update(dbRef(rtdb, `profiles/${user.uid}`), {
          mlStats: {
            current: mlStatsCurrent,
            all: parsed,
          },
        });
      }
    } catch (err: any) {
      console.log("all stats upload err:", err);
      Alert.alert("Failed", "Could not read ALL SEASONS statistics from screenshot.");
    }
  };

  // favourite heroes screenshot → server /readFavoriteHeroes
  const pickFavHeroesScreenshot = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow gallery to upload favourite heroes.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      base64: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];

    try {
      const res = await fetch(`${SERVER_BASE}/readFavoriteHeroes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: asset.base64 }),
      });
      const data = await res.json();
      console.log("fav heroes ocr:", data);

      if (!res.ok) throw new Error(data?.error || "server error");

      const heroes = Array.isArray(data.heroes)
        ? data.heroes.map((h: any) => ({
            name: h.name,
            matches: h.matches ?? null,
            winRate: h.winRate ?? null,
          }))
        : [];

      setMlFavHeroes(heroes);

      if (user) {
        await update(dbRef(rtdb, `profiles/${user.uid}`), {
          mlFavouriteHeroes: heroes,
        });
      }
    } catch (err: any) {
      console.log("fav heroes upload err:", err);
      Alert.alert("Failed", "Could not read favourite heroes from screenshot.");
    }
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await set(dbRef(rtdb, `profiles/${user.uid}`), {
        displayName,
        mlRank,
        highestRank,
        mlId,
        squad,
        bio,
        avatarUrl,
        role,
        mlScreenshotUri,
        mlVerified,
        mlStats: {
          current: mlStatsCurrent,
          all: mlStatsAll,
        },
        mlFavouriteHeroes: mlFavHeroes,
        updatedAt: Date.now(),
      });
      Alert.alert("Saved", "Your profile has been updated.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={s.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.purple} />
          <Text style={s.backTxt}>Back</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleSave}
          style={[s.saveBtn, saving && { opacity: 0.6 }]}
          disabled={saving}
        >
          <Ionicons name="save-outline" size={18} color="#fff" />
          <Text style={s.saveTxt}>{saving ? "Saving…" : "Save"}</Text>
        </TouchableOpacity>
      </View>

      <View style={s.photoCard}>
        <View style={s.avatarWrap}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={s.avatarImg} />
          ) : (
            <View style={s.avatarPlaceholder}>
              <Ionicons name="person-outline" size={44} color={C.purple} />
            </View>
          )}
        </View>
        <TouchableOpacity onPress={pickAvatar} style={s.photoBtn}>
          <Ionicons name="image-outline" size={16} color="#fff" />
          <Text style={s.photoBtnTxt}>Change photo</Text>
        </TouchableOpacity>
      </View>

      <View style={s.card}>
        <Text style={s.label}>ML Profile Screenshot (for auto verify)</Text>
        <TouchableOpacity onPress={pickMlScreenshot} style={s.uploadBox}>
          {mlScreenshotUri ? (
            <Image source={{ uri: mlScreenshotUri }} style={s.uploadImg} />
          ) : (
            <View style={{ alignItems: "center" }}>
              <Ionicons name="cloud-upload-outline" size={32} color={C.textDim} />
              <Text style={{ color: C.textDim, marginTop: 4 }}>
                Tap to upload ML screenshot
              </Text>
            </View>
          )}
        </TouchableOpacity>
        {verifying ? (
          <Text style={{ color: "#f59e0b", marginTop: 6 }}>Verifying ML profile...</Text>
        ) : mlVerified ? (
          <Text style={{ color: "#22c55e", marginTop: 6 }}>Verified ✅</Text>
        ) : null}
      </View>

      <View style={s.card}>
        <Text style={s.label}>Display name</Text>
        <TextInput
          style={s.input}
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Your in-game name"
          placeholderTextColor={C.textDim}
        />

        <Text style={[s.label, { marginTop: 16 }]}>Current ML rank</Text>
        <View style={s.pickerWrap}>
          <Picker selectedValue={mlRank} onValueChange={setMlRank} enabled={!mlVerified}>
            {RANK_OPTIONS.map((r) => (
              <Picker.Item key={r} label={r || "Select rank"} value={r} />
            ))}
          </Picker>
        </View>

        <Text style={[s.label, { marginTop: 16 }]}>Highest rank</Text>
        <View style={s.pickerWrap}>
          <Picker selectedValue={highestRank} onValueChange={setHighestRank} enabled={!mlVerified}>
            {RANK_OPTIONS.map((r) => (
              <Picker.Item key={r} label={r || "Select highest rank"} value={r} />
            ))}
          </Picker>
        </View>

        <Text style={[s.label, { marginTop: 16 }]}>ML ID</Text>
        <TextInput
          style={[s.input, mlVerified && { opacity: 0.6 }]}
          value={mlId}
          onChangeText={setMlId}
          editable={!mlVerified}
          placeholder="e.g. 133786686"
          placeholderTextColor={C.textDim}
        />

        <Text style={[s.label, { marginTop: 16 }]}>Squad / team</Text>
        <TextInput
          style={s.input}
          value={squad}
          onChangeText={setSquad}
          placeholder="Your squad name"
          placeholderTextColor={C.textDim}
        />

        <Text style={[s.label, { marginTop: 16 }]}>Role</Text>
        <View style={s.pickerWrap}>
          <Picker selectedValue={role} onValueChange={setRole}>
            {ROLE_OPTIONS.map((r) => (
              <Picker.Item key={r} label={r || "Select role"} value={r} />
            ))}
          </Picker>
        </View>
      </View>

      <View style={s.card}>
        <Text style={s.label}>ML statistics screenshot</Text>

        <View style={{ gap: 10 }}>
          <TouchableOpacity onPress={pickCurrentStatsScreenshot} style={s.uploadBtn}>
            <Ionicons name="cloud-upload-outline" size={16} color="#fff" />
            <Text style={s.uploadBtnTxt}>Pick CURRENT season image</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={pickAllStatsScreenshot} style={s.uploadBtn}>
            <Ionicons name="cloud-upload-outline" size={16} color="#fff" />
            <Text style={s.uploadBtnTxt}>Pick ALL SEASONS image</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.miniText}>
          Upload the ML “Battlefield → Statistics” screen. Use the first button when the tab is
          “Current Season”, and the second button when the tab is “All Seasons”.
        </Text>

        <Text style={[s.label, { marginTop: 16 }]}>Favourite heroes screenshot</Text>
        <TouchableOpacity onPress={pickFavHeroesScreenshot} style={s.uploadBtn}>
          <Ionicons name="cloud-upload-outline" size={16} color="#fff" />
          <Text style={s.uploadBtnTxt}>Pick favourite heroes image</Text>
        </TouchableOpacity>
        <Text style={s.miniText}>
          Upload the “Battlefield → Favorite” screen (the one with top 3 heroes).
        </Text>
      </View>

      <View style={s.card}>
        <Text style={s.label}>Bio</Text>
        <TextInput
          style={[s.input, { height: 90, textAlignVertical: "top" }]}
          value={bio}
          onChangeText={setBio}
          placeholder="Tell others about you"
          placeholderTextColor={C.textDim}
          multiline
        />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 18,
    alignItems: "center",
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 3, color: C.purple, fontWeight: "500" },
  saveBtn: {
    flexDirection: "row",
    backgroundColor: C.purple,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: "center",
    gap: 5,
  },
  saveTxt: { color: "#fff", fontWeight: "500" },
  photoCard: { marginHorizontal: 18, marginTop: 14, alignItems: "center" },
  avatarWrap: {
    width: 120,
    height: 120,
    borderRadius: 999,
    backgroundColor: "rgba(172,101,173,0.12)",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  avatarImg: { width: 120, height: 120 },
  avatarPlaceholder: { width: 120, height: 120, justifyContent: "center", alignItems: "center" },
  photoBtn: {
    flexDirection: "row",
    backgroundColor: C.purple,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 5,
    marginTop: 10,
  },
  photoBtnTxt: { color: "#fff", fontWeight: "500" },
  card: {
    backgroundColor: C.card,
    marginHorizontal: 18,
    marginTop: 16,
    borderRadius: 14,
    padding: 16,
  },
  label: { color: C.text, fontWeight: "500", marginBottom: 6 },
  input: {
    backgroundColor: "#F1F1F1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: C.text,
  },
  pickerWrap: {
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#F1F1F1",
  },
  uploadBox: {
    backgroundColor: "#F1F1F1",
    borderRadius: 12,
    height: 140,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  uploadImg: { width: "100%", height: "100%" },
  uploadBtn: {
    flexDirection: "row",
    backgroundColor: C.purple,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    gap: 6,
    alignItems: "center",
    alignSelf: "flex-start",
  },
  uploadBtnTxt: { color: "#fff", fontWeight: "500" },
  miniText: { color: C.textDim, fontSize: 12, marginTop: 4 },
});
