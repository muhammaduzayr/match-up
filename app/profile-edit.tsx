// app/profile-edit.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref as dbRef, get, update } from "firebase/database";
import { rtdb } from "../firebaseConfig";
import { useAuth } from "../hooks/useAuth";
import { postScreenshot } from "../utils/screenshotServer";
import { OwnerCheck } from "../components/OwnerCheck";
import {
  getMlBadge,
  MlBadgeLevel,
  cleanMlInput,
  isValidMlId,
  isValidServerId,
  mlKey,
} from "../utils/mlVerification";
import { Picker } from "@react-native-picker/picker";
import * as ImagePicker from "expo-image-picker";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";
import { RankLogo } from "../components/ui/RankLogo";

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

// Profile photos are stored in the database as data URLs, so keep them small
const AVATAR_QUALITY = 0.3;

export default function ProfileEdit() {
  const C = useTheme();
  const s = useStyles(makeS);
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
  const [mlServerId, setMlServerId] = useState("");
  const [badge, setBadge] = useState<MlBadgeLevel>(null);
  const mlVerified = badge !== null;
  const [verifying, setVerifying] = useState(false);
  const [loaded, setLoaded] = useState(false);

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
      try {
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
          setMlServerId(p.mlServerId || "");
          setBadge(getMlBadge(p));

          if (p.mlStats?.current) setMlStatsCurrent(p.mlStats.current);
          if (p.mlStats?.all) setMlStatsAll(p.mlStats.all);
          if (Array.isArray(p.mlFavouriteHeroes)) setMlFavHeroes(p.mlFavouriteHeroes);
        }
        setLoaded(true);
      } catch (e) {
        console.log("profile-edit load error", e);
        Alert.alert("Error", "Could not load your profile. Go back and try again.");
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
      allowsEditing: true,
      aspect: [1, 1],
      quality: AVATAR_QUALITY,
      base64: true,
    });
    if (!result.canceled) {
      // A phone file path only works on this phone; save the image data instead
      const b64 = result.assets[0].base64;
      if (!b64) {
        Alert.alert("Error", "Could not read the image.");
        return;
      }
      setAvatarUrl(`data:image/jpeg;base64,${b64}`);
    }
  };

  // ✅ only changed function
  const verifyMlWithServer = async (base64: string) => {
    if (!base64) {
      Alert.alert("Verify failed", "No image data to send.");
      return;
    }
    if (!user) return;
    const { mlId: typedId, serverId: typedServer } = cleanMlInput(mlId, mlServerId);
    if (!isValidMlId(typedId) || !isValidServerId(typedServer)) {
      Alert.alert(
        "Check your IDs",
        "On your MLBB profile it reads like ID: 123456789 (1234).\n\n" +
          "ML ID is the long number. Server ID is the short number in brackets.\n\n" +
          `You have: ML ID "${mlId}", Server ID "${mlServerId}".`
      );
      return;
    }
    setMlId(typedId);
    setMlServerId(typedServer);
    try {
      setVerifying(true);
      const data = await postScreenshot("/verifyMlId", user, {
        imageBase64: base64,
        userMlId: typedId,
        userServerId: typedServer,
      });
      console.log("vision server response:", data);

      // The server saves the result itself; save the ID and server it checked
      // so the profile matches what was verified. An ID another account has
      // verified can't be saved (database rules), so skip it then.
      if (data.reason !== "claimed") {
        await update(dbRef(rtdb, `profiles/${user.uid}`), {
          mlId: typedId,
          mlServerId: typedServer,
        });
      }
      const fresh = await get(dbRef(rtdb, `profiles/${user.uid}`));
      setBadge(getMlBadge(fresh.val()));

      if (data.reason === "claimed") {
        Alert.alert(
          "ID already in use",
          "Another account has verified this ML ID. If it's yours, use Owner verified below."
        );
      } else if (!data.verified) {
        Alert.alert(
          "Not matched",
          data.detectedMlId
            ? `Screenshot shows ID ${data.detectedMlId}${
                data.detectedServerId ? ` (${data.detectedServerId})` : ""
              }, but you typed ${typedId} (${typedServer}).`
            : "Could not read an ML ID. Upload a full, unedited screenshot of your profile page."
        );
      }
    } catch (err: any) {
      console.log("verify error:", err);
      Alert.alert("Verify failed", err?.message || "Server error.");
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
      quality: 1,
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
  const uploadStatsToServer = (base64: string) =>
    postScreenshot("/readStats", user, { imageBase64: base64 });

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
      Alert.alert("Failed", err?.message || "Could not read CURRENT season statistics from screenshot.");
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
      Alert.alert("Failed", err?.message || "Could not read ALL SEASONS statistics from screenshot.");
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
      const data = await postScreenshot("/readFavoriteHeroes", user, {
        imageBase64: asset.base64,
      });
      console.log("fav heroes ocr:", data);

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
      Alert.alert("Failed", err?.message || "Could not read favourite heroes from screenshot.");
    }
  };

  const handleSave = async () => {
    if (!user) return;
    if (!loaded) {
      Alert.alert("Please wait", "Your profile is still loading.");
      return;
    }
    // One ML account per app account: an ID another account has verified
    // can't be used here (the database rules refuse it too).
    const { mlId: cleanId, serverId: cleanServer } = cleanMlInput(mlId, mlServerId);
    if (cleanId && cleanServer) {
      try {
        const holder = (await get(dbRef(rtdb, `mlClaims/${mlKey(cleanId, cleanServer)}`))).val() as { uid?: string } | null;
        if (holder?.uid && holder.uid !== user.uid) {
          Alert.alert(
            "ML ID already in use",
            `ML ID ${cleanId} (${cleanServer}) is already verified by another account. ` +
              "Each ML account can only be linked to one Match-Up account. If it's yours, use Owner verified below."
          );
          return;
        }
      } catch (e) {
        console.log("mlClaims check error:", e);
      }
    }
    setSaving(true);
    try {
      // update (not set) so server-owned fields like mlVerified are kept
      await update(dbRef(rtdb, `profiles/${user.uid}`), {
        displayName,
        mlRank,
        highestRank,
        mlId: cleanId,
        mlServerId: cleanServer,
        squad,
        bio,
        avatarUrl,
        role,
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
          <Ionicons name="chevron-back" size={22} color={C.accent} />
          <Text style={s.backTxt}>Back</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleSave}
          style={[s.saveBtn, (saving || !loaded) && { opacity: 0.6 }]}
          disabled={saving || !loaded}
        >
          <Ionicons name="save-outline" size={18} color={C.onAccent} />
          <Text style={s.saveTxt}>{saving ? "Saving…" : "Save"}</Text>
        </TouchableOpacity>
      </View>

      <View style={s.photoCard}>
        <View style={s.avatarWrap}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={s.avatarImg} />
          ) : (
            <View style={s.avatarPlaceholder}>
              <Ionicons name="person-outline" size={44} color={C.accent} />
            </View>
          )}
        </View>
        <TouchableOpacity onPress={pickAvatar} style={s.photoBtn}>
          <Ionicons name="image-outline" size={16} color={C.onAccent} />
          <Text style={s.photoBtnTxt}>Change photo</Text>
        </TouchableOpacity>
      </View>

      <View style={s.card}>
        <Text style={s.label}>ML profile screenshot (full screen, unedited)</Text>
        <Text style={{ color: C.dim, fontSize: 12, marginBottom: 6 }}>
          The admin can see your latest screenshot to confirm the check.
        </Text>
        <TouchableOpacity onPress={pickMlScreenshot} style={s.uploadBox}>
          {mlScreenshotUri ? (
            <Image source={{ uri: mlScreenshotUri }} style={s.uploadImg} />
          ) : (
            <View style={{ alignItems: "center" }}>
              <Ionicons name="cloud-upload-outline" size={32} color={C.dim} />
              <Text style={{ color: C.dim, marginTop: 4 }}>
                Tap to upload ML screenshot
              </Text>
            </View>
          )}
        </TouchableOpacity>
        {verifying ? (
          <Text style={{ color: C.warn, marginTop: 6 }}>
            Verifying ML profile… The first check can take up to 2 minutes.
          </Text>
        ) : badge ? (
          <Text style={{ color: C.success, marginTop: 6 }}>
            {badge === "owner" ? "Owner verified" : "Screenshot checked"}
          </Text>
        ) : null}
        {!!user && badge !== "owner" && (
          <OwnerCheck uid={user.uid} name={displayName} mlId={mlId} serverId={mlServerId} />
        )}
      </View>

      <View style={s.card}>
        <Text style={s.label}>Display name</Text>
        <TextInput
          style={s.input}
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Your in-game name"
          placeholderTextColor={C.dim}
        />

        <Text style={[s.label, { marginTop: 16 }]}>Current ML rank</Text>
        <View style={[s.pickerWrap, { flexDirection: "row", alignItems: "center", paddingLeft: mlRank ? 8 : 0 }]}>
          <RankLogo rank={mlRank} size={30} />
          <View style={{ flex: 1 }}>
            <Picker style={{ color: C.text }} dropdownIconColor={C.accent} selectedValue={mlRank} onValueChange={setMlRank} enabled={!mlVerified}>
              {RANK_OPTIONS.map((r) => (
                <Picker.Item key={r} label={r || "Select rank"} value={r} />
              ))}
            </Picker>
          </View>
        </View>

        <Text style={[s.label, { marginTop: 16 }]}>Highest rank</Text>
        <View style={[s.pickerWrap, { flexDirection: "row", alignItems: "center", paddingLeft: highestRank ? 8 : 0 }]}>
          <RankLogo rank={highestRank} size={30} />
          <View style={{ flex: 1 }}>
            <Picker style={{ color: C.text }} dropdownIconColor={C.accent} selectedValue={highestRank} onValueChange={setHighestRank} enabled={!mlVerified}>
              {RANK_OPTIONS.map((r) => (
                <Picker.Item key={r} label={r || "Select highest rank"} value={r} />
              ))}
            </Picker>
          </View>
        </View>

        <Text style={[s.label, { marginTop: 16 }]}>ML ID</Text>
        <TextInput
          style={[s.input, mlVerified && { opacity: 0.6 }]}
          value={mlId}
          onChangeText={setMlId}
          editable={!mlVerified}
          keyboardType="number-pad"
          placeholder="e.g. 133786686"
          placeholderTextColor={C.dim}
        />

        <Text style={[s.label, { marginTop: 16 }]}>Server ID</Text>
        <TextInput
          style={[s.input, mlVerified && { opacity: 0.6 }]}
          value={mlServerId}
          onChangeText={setMlServerId}
          editable={!mlVerified}
          keyboardType="number-pad"
          placeholder="The number in brackets, e.g. 2680"
        />

        <Text style={[s.label, { marginTop: 16 }]}>Squad / team</Text>
        <TextInput
          style={s.input}
          value={squad}
          onChangeText={setSquad}
          placeholder="Your squad name"
          placeholderTextColor={C.dim}
        />

        <Text style={[s.label, { marginTop: 16 }]}>Role</Text>
        <View style={s.pickerWrap}>
          <Picker style={{ color: C.text }} dropdownIconColor={C.accent} selectedValue={role} onValueChange={setRole}>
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
            <Ionicons name="cloud-upload-outline" size={16} color={C.onAccent} />
            <Text style={s.uploadBtnTxt}>Pick CURRENT season image</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={pickAllStatsScreenshot} style={s.uploadBtn}>
            <Ionicons name="cloud-upload-outline" size={16} color={C.onAccent} />
            <Text style={s.uploadBtnTxt}>Pick ALL SEASONS image</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.miniText}>
          Upload the ML “Battlefield → Statistics” screen. Use the first button when the tab is
          “Current Season”, and the second button when the tab is “All Seasons”.
        </Text>

        <Text style={[s.label, { marginTop: 16 }]}>Favourite heroes screenshot</Text>
        <TouchableOpacity onPress={pickFavHeroesScreenshot} style={s.uploadBtn}>
          <Ionicons name="cloud-upload-outline" size={16} color={C.onAccent} />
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
          placeholderTextColor={C.dim}
          multiline
        />
      </View>
    </ScrollView>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 18,
    alignItems: "center",
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 3, color: C.accent, fontFamily: "Barlow_500Medium" },
  saveBtn: {
    flexDirection: "row",
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 3,
    alignItems: "center",
    gap: 5,
  },
  saveTxt: { color: C.onAccent, fontFamily: "Barlow_500Medium" },
  photoCard: { marginHorizontal: 18, marginTop: 14, alignItems: "center" },
  avatarWrap: {
    width: 120,
    height: 120,
    borderRadius: 999,
    backgroundColor: C.accentSoft,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  avatarImg: { width: 120, height: 120 },
  avatarPlaceholder: { width: 120, height: 120, justifyContent: "center", alignItems: "center" },
  photoBtn: {
    flexDirection: "row",
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 3,
    gap: 5,
    marginTop: 10,
  },
  photoBtnTxt: { color: C.onAccent, fontFamily: "Barlow_500Medium" },
  card: {
    backgroundColor: C.card,
    marginHorizontal: 18,
    marginTop: 16,
    borderRadius: 3,
    padding: 16,
  },
  label: { color: C.text, fontFamily: "Barlow_500Medium", marginBottom: 6 },
  input: {
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: C.text,
  },
  pickerWrap: {
    borderRadius: 3,
    overflow: "hidden",
    backgroundColor: C.cardAlt,
  },
  uploadBox: {
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    height: 140,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  uploadImg: { width: "100%", height: "100%" },
  uploadBtn: {
    flexDirection: "row",
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 3,
    gap: 6,
    alignItems: "center",
    alignSelf: "flex-start",
  },
  uploadBtnTxt: { color: C.onAccent, fontFamily: "Barlow_500Medium" },
  miniText: { color: C.dim, fontSize: 12, marginTop: 4 },
});
