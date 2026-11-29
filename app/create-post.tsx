// app/create-post.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { ref as dbRef, get, push, set } from "firebase/database";
import { rtdb, auth } from "../firebaseConfig";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";

type AuthorInfo = {
  authorUid: string;
  name: string;
  type: "user" | "org" | "creator" | "mplAdmin" | string;
  orgKey?: string;
  avatarUrl?: string;
};

export default function CreatePost() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();

  const [author, setAuthor] = useState<AuthorInfo | null>(null);
  const [caption, setCaption] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [loadingAuthor, setLoadingAuthor] = useState(true);
  const [posting, setPosting] = useState(false);
  const [pickingImage, setPickingImage] = useState(false);

  // Load info about who is posting (user vs org vs admin)
  useEffect(() => {
    const loadAuthor = async () => {
      const user = auth.currentUser;
      if (!user) {
        setLoadingAuthor(false);
        return;
      }

      const uid = user.uid;
      let name = "Player";
      let type: AuthorInfo["type"] = "user";
      let avatarUrl: string | undefined;
      let orgKey: string | undefined;

      try {
        // 1) Check if this uid owns an org
        const orgSnap = await get(dbRef(rtdb, "orgDirectory"));
        if (orgSnap.exists()) {
          const all = orgSnap.val() as Record<string, any>;
          for (const k of Object.keys(all)) {
            const org = all[k];
            if (org?.ownerUid === uid && org.approved === true) {
              orgKey = k;
              name = org.name || "Organization";
              type = "org";

              if (typeof org.logoUrl === "string" && org.logoUrl.trim().length > 0) {
                avatarUrl = org.logoUrl.trim();
              } else if (
                typeof org.logoBase64 === "string" &&
                org.logoBase64.trim().length > 0
              ) {
                avatarUrl = `data:image/jpeg;base64,${org.logoBase64.trim()}`;
              }
              break;
            }
          }
        }

        // 2) If still "user", check profile for display name + avatar
        if (type === "user") {
          let data: any | null = null;
          const profileSnap = await get(dbRef(rtdb, `profiles/${uid}`));
          if (profileSnap.exists()) {
            data = profileSnap.val();
          } else {
            const userSnap = await get(dbRef(rtdb, `users/${uid}`));
            if (userSnap.exists()) {
              data = userSnap.val();
            }
          }

          if (data) {
            if (typeof data.displayName === "string" && data.displayName.trim().length > 0) {
              name = data.displayName.trim();
            }
            if (
              typeof data.avatarUrl === "string" &&
              data.avatarUrl.trim().length > 0
            ) {
              avatarUrl = data.avatarUrl.trim();
            }
          }
        }

        // 3) Check adminRoles to see if this user is creator / mplAdmin
        const adminSnap = await get(dbRef(rtdb, `adminRoles/${uid}`));
        if (adminSnap.exists()) {
          const role = adminSnap.val()?.role;
          if (role === "creator" || role === "mplAdmin") {
            type = role;
          }
        }

        setAuthor({
          authorUid: uid,
          name,
          type,
          orgKey: type === "org" ? orgKey : undefined,
          avatarUrl,
        });
      } catch (err) {
        console.log("create-post: load author error", err);
      } finally {
        setLoadingAuthor(false);
      }
    };

    loadAuthor();
  }, []);

  const pickImage = async () => {
    try {
      setPickingImage(true);
      const res = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: true,
        quality: 0.85,
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        base64: true,
      });

      if (res.canceled) return;
      const asset = res.assets?.[0];
      if (!asset?.base64) {
        Alert.alert("Upload error", "Could not read image data.");
        return;
      }

      const dataUrl = `data:image/jpeg;base64,${asset.base64}`;
      setImageDataUrl(dataUrl);
    } catch (err: any) {
      console.log("create-post: pick image error", err);
      Alert.alert("Upload error", err?.message || "Failed to pick image.");
    } finally {
      setPickingImage(false);
    }
  };

  const getTypeBadgeLabel = (t: AuthorInfo["type"]) => {
    const lower = String(t).toLowerCase();
    if (lower === "org") return "Organization";
    if (lower === "mpladmin") return "MPL admin";
    if (lower === "creator") return "Creator";
    return "Player";
  };

  const handlePost = async () => {
    const user = auth.currentUser;
    if (!user) {
      Alert.alert("Login required", "Please login to post.");
      return;
    }
    if (!author) {
      Alert.alert("Please wait", "Still loading your profile, try again.");
      return;
    }

    const trimmed = caption.trim();

    if (!trimmed && !imageDataUrl) {
      Alert.alert("Empty post", "Add a caption or an image before posting.");
      return;
    }

    try {
      setPosting(true);
      const newRef = push(dbRef(rtdb, "activityPosts"));
      const now = Date.now();

      await set(newRef, {
        authorUid: author.authorUid,
        authorName: author.name,
        authorType: author.type,
        authorOrgKey: author.orgKey ?? null,
        authorAvatarUrl: author.avatarUrl || null,
        text: trimmed || null,
        imageUrl: imageDataUrl || null,
        createdAt: now,
      });

      Alert.alert("Posted", "Your activity has been shared.");
      router.back();
    } catch (err: any) {
      console.log("create-post: submit error", err);
      Alert.alert("Error", err?.message || "Failed to post activity.");
    } finally {
      setPosting(false);
    }
  };

  if (loadingAuthor) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator size="large" color={C.accent} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>
          <Text style={styles.title}>New post</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Posting as */}
        <View style={styles.card}>
          <View style={styles.authorRow}>
            <View style={styles.authorAvatarHolder}>
              {author?.avatarUrl ? (
                <Image
                  source={{ uri: author.avatarUrl }}
                  style={styles.authorAvatar}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.authorAvatarPlaceholder}>
                  <Ionicons name="person-outline" size={20} color={C.accent} />
                </View>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.authorName}>{author?.name || "Player"}</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeTxt}>
                  {author ? getTypeBadgeLabel(author.type) : "Player"}
                </Text>
              </View>
            </View>
          </View>

          {/* Caption */}
          <Text style={styles.label}>Caption</Text>
          <TextInput
            style={styles.captionInput}
            placeholder="Share your win, update, or announcement…"
            placeholderTextColor={C.dim}
            multiline
            value={caption}
            onChangeText={setCaption}
          />

          {/* Image preview */}
          <Text style={[styles.label, { marginTop: 14 }]}>Image (optional)</Text>
          <TouchableOpacity style={styles.imageBox} onPress={pickImage} activeOpacity={0.8}>
            {imageDataUrl ? (
              <Image
                source={{ uri: imageDataUrl }}
                style={styles.previewImage}
                resizeMode="cover"
              />
            ) : pickingImage ? (
              <ActivityIndicator color={C.accent} />
            ) : (
              <View style={styles.imagePlaceholderInner}>
                <Ionicons name="image-outline" size={24} color={C.dim} />
                <Text style={styles.imagePlaceholderText}>Tap to add image</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Post button */}
      <TouchableOpacity
        style={[styles.postBtn, posting && { opacity: 0.7 }]}
        onPress={handlePost}
        disabled={posting}
      >
        {posting ? (
          <ActivityIndicator color={C.onAccent} />
        ) : (
          <>
            <Ionicons name="send-outline" size={18} color={C.onAccent} />
            <Text style={styles.postTxt}>Post</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    justifyContent: "space-between",
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  backTxt: {
    color: C.accent,
    fontSize: 14,
    fontFamily: "Barlow_500Medium",
  },
  title: {
    fontSize: 18,
    fontFamily: "BarlowCondensed_700Bold",
    color: C.text,
  },
  card: {
    backgroundColor: C.card,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 3,
    padding: 16,
  },
  authorRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  authorAvatarHolder: {
    width: 42,
    height: 42,
    borderRadius: 999,
    marginRight: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  authorAvatar: {
    width: 42,
    height: 42,
    borderRadius: 999,
  },
  authorAvatarPlaceholder: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: C.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  authorName: {
    fontSize: 14,
    fontFamily: "Barlow_600SemiBold",
    color: C.text,
  },
  badge: {
    alignSelf: "flex-start",
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 3,
    backgroundColor: C.accentSoft,
  },
  badgeTxt: {
    fontSize: 11,
    color: C.accent,
    fontFamily: "Barlow_500Medium",
  },
  label: {
    fontSize: 13,
    fontFamily: "Barlow_500Medium",
    color: C.text,
    marginBottom: 6,
  },
  captionInput: {
    minHeight: 80,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: C.text,
    textAlignVertical: "top",
  },
  imageBox: {
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    overflow: "hidden",
    height: 200,
    backgroundColor: C.accentSoft,
    justifyContent: "center",
    alignItems: "center",
  },
  previewImage: {
    width: "100%",
    height: "100%",
  },
  imagePlaceholderInner: {
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  imagePlaceholderText: {
    fontSize: 12,
    color: C.dim,
  },
  postBtn: {
    position: "absolute",
    bottom: 18,
    left: 16,
    right: 16,
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    borderRadius: 3,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  postTxt: {
    color: C.onAccent,
    fontSize: 17,
    fontFamily: "BarlowCondensed_700Bold",
  },
});
