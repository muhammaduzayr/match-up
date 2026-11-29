// app/org-profile-edit.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  Image,
  ActivityIndicator,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { ref as dbRef, update, get } from "firebase/database";
import { rtdb, auth } from "../firebaseConfig";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";

export default function OrgProfileEdit() {
  const C = useTheme();
  const s = useStyles(makeS);
  const router = useRouter();
  const params = useLocalSearchParams();
  const orgKey = typeof params.orgKey === "string" ? params.orgKey : "";

  const [name, setName] = useState<string>(
    typeof params.orgName === "string" ? params.orgName : ""
  );
  const [tag, setTag] = useState<string>(
    typeof params.orgTag === "string" ? params.orgTag : ""
  );
  const [tier, setTier] = useState<string>(
    typeof params.orgTier === "string" ? params.orgTier : ""
  );
  const [logoUrl, setLogoUrl] = useState<string>(
    typeof params.orgLogoUrl === "string" ? params.orgLogoUrl : ""
  );

  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Load the stored record so fields not passed in params (e.g. the logo) aren't lost
  useEffect(() => {
    if (!orgKey) {
      setLoaded(true);
      return;
    }
    get(dbRef(rtdb, `orgDirectory/${orgKey}`))
      .then((snap) => {
        const v = snap.val() || {};
        if (v.name) setName((cur) => cur || v.name);
        if (v.tag) setTag((cur) => cur || v.tag);
        if (v.tier) setTier((cur) => cur || v.tier);
        if (v.logoUrl) setLogoUrl((cur) => cur || v.logoUrl);
      })
      .catch((err) => console.log("org load error:", err))
      .finally(() => setLoaded(true));
  }, [orgKey]);

  const pickLogo = async () => {
    if (!auth.currentUser) {
      Alert.alert("Login required", "Please login first.");
      return;
    }
    if (!orgKey) {
      Alert.alert("Missing key", "No organization key found.");
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      quality: 0.85,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      base64: true, // store as data URL in RTDB (Spark plan friendly)
    });
    if (res.canceled) return;

    try {
      setPicking(true);
      const asset = res.assets?.[0];
      if (!asset?.base64) {
        Alert.alert("Upload error", "Could not read image data.");
        return;
      }
      const dataUrl = `data:image/jpeg;base64,${asset.base64}`;
      setLogoUrl(dataUrl); // preview now
      Alert.alert("Ready", "Image selected. Tap Save to apply.");
    } catch (err: any) {
      console.log("org logo pick error:", err);
      Alert.alert("Upload error", err?.message || "Failed to pick logo.");
    } finally {
      setPicking(false);
    }
  };

  const handleSave = async () => {
    if (!orgKey) {
      Alert.alert("Error", "Missing organization key.");
      return;
    }

    try {
      setSaving(true);
      // Make sure the org exists before updating
      const exists = await get(dbRef(rtdb, `orgDirectory/${orgKey}`));
      if (!exists.exists()) {
        Alert.alert("Not found", "Organization record does not exist.");
        return;
      }

      if (!name.trim()) {
        Alert.alert("Missing", "Team name can't be empty.");
        return;
      }

      // the rules lock these once approved, so say why instead of failing
      const current = exists.val();
      if (
        current.approved === true &&
        (name.trim() !== current.name || (tag.trim() && tag.trim() !== current.tag))
      ) {
        Alert.alert(
          "Locked after approval",
          "The team name and tag of an approved organisation can only be changed by the admin."
        );
        return;
      }

      // Only write fields that have a value so nothing is blanked by accident
      const patch: Record<string, any> = { name: name.trim(), updatedAt: Date.now() };
      if (tag.trim()) patch.tag = tag.trim();
      if (tier.trim()) patch.tier = tier.trim();
      if (logoUrl) patch.logoUrl = logoUrl; // data URL string

      await update(dbRef(rtdb, `orgDirectory/${orgKey}`), patch);

      Alert.alert("Saved", "Organization updated.");
      router.back();
    } catch (err: any) {
      console.log("org update error:", err);
      Alert.alert("Error", err?.message || "Failed to update organization.");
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
        <Text style={s.title}>Edit organization</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={s.card}>
        <Text style={s.label}>Team name</Text>
        <TextInput
          style={s.input}
          value={name}
          onChangeText={setName}
          placeholder="SRG OG"
          placeholderTextColor={C.dim}
        />

        <Text style={s.label}>Tag</Text>
        <TextInput
          style={s.input}
          value={tag}
          onChangeText={setTag}
          placeholder="MPL MY / MAL"
          placeholderTextColor={C.dim}
          autoCapitalize="characters"
        />

        <Text style={s.label}>Tier</Text>
        <TextInput
          style={s.input}
          value={tier}
          onChangeText={setTier}
          placeholder="pro / semi-pro / amateur"
          placeholderTextColor={C.dim}
        />

        <Text style={s.label}>Logo</Text>
        <View style={{ alignItems: "flex-start" }}>
          {logoUrl ? (
            <Image source={{ uri: logoUrl }} style={s.logo} />
          ) : (
            <View style={[s.logo, s.logoPlaceholder]}>
              <Text style={{ color: C.dim, fontSize: 12 }}>No logo</Text>
            </View>
          )}
        </View>

        <TouchableOpacity style={s.btn} onPress={pickLogo} disabled={picking}>
          {picking ? (
            <ActivityIndicator color={C.onAccent} />
          ) : (
            <>
              <Ionicons name="image-outline" size={16} color={C.onAccent} />
              <Text style={s.btnTxt}>Choose image</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[s.saveBtn, !loaded && { opacity: 0.6 }]}
        onPress={handleSave}
        disabled={saving || !loaded}
      >
        {saving ? (
          <ActivityIndicator color={C.onAccent} />
        ) : (
          <>
            <Ionicons name="save-outline" size={18} color={C.onAccent} />
            <Text style={s.saveTxt}>Save</Text>
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const makeS = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    justifyContent: "space-between",
  },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.accent, fontFamily: "Barlow_600SemiBold" },
  title: { fontSize: 22, fontFamily: "BarlowCondensed_800ExtraBold_Italic", color: C.text },
  card: {
    backgroundColor: C.card,
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 3,
    padding: 16,
  },
  label: { fontFamily: "Barlow_600SemiBold", color: C.text, marginBottom: 6, marginTop: 8 },
  input: {
    backgroundColor: C.cardAlt,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: C.text,
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 3,
    backgroundColor: C.cardAlt,
    marginBottom: 10,
  },
  logoPlaceholder: { alignItems: "center", justifyContent: "center" },
  btn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 3,
    alignSelf: "flex-start",
  },
  btnTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },
  saveBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    marginHorizontal: 16,
    marginTop: 20,
    borderRadius: 3,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
  },
  saveTxt: { color: C.onAccent, fontFamily: "BarlowCondensed_700Bold", fontSize: 17 },
});
