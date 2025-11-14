// app/org-profile-edit.tsx
import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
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

const C = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  text: "#1E1E1E",
  dim: "#6F7682",
  purple: "rgba(172,101,173,1)",
  border: "rgba(0,0,0,0.06)",
};

export default function OrgProfileEdit() {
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

      await update(dbRef(rtdb, `orgDirectory/${orgKey}`), {
        name: name.trim(),
        tag: tag.trim(),
        tier: tier.trim(),
        // ✅ Save logo where it belongs:
        logoUrl: logoUrl || "", // data URL string
        updatedAt: Date.now(),
      });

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
          <Ionicons name="chevron-back" size={22} color={C.purple} />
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
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="image-outline" size={16} color="#fff" />
              <Text style={s.btnTxt}>Choose image</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={s.saveBtn} onPress={handleSave} disabled={saving}>
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Ionicons name="save-outline" size={18} color="#fff" />
            <Text style={s.saveTxt}>Save</Text>
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    justifyContent: "space-between",
  },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.purple, fontWeight: "600" },
  title: { fontSize: 20, fontWeight: "700", color: C.text },
  card: {
    backgroundColor: C.card,
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 18,
    padding: 16,
  },
  label: { fontWeight: "600", color: C.text, marginBottom: 6, marginTop: 8 },
  input: {
    backgroundColor: "#F8F8FA",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: C.text,
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 16,
    backgroundColor: "#EEE",
    marginBottom: 10,
  },
  logoPlaceholder: { alignItems: "center", justifyContent: "center" },
  btn: {
    backgroundColor: C.purple,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  btnTxt: { color: "#fff", fontWeight: "600" },
  saveBtn: {
    backgroundColor: C.purple,
    marginHorizontal: 16,
    marginTop: 20,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
  },
  saveTxt: { color: "#fff", fontWeight: "600", fontSize: 15 },
});
