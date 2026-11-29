// app/post-detail.tsx
import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ref as dbRef, get, push, set } from "firebase/database";
import { rtdb, auth } from "../firebaseConfig";
import { Theme, useStyles, useTheme } from "../theme";
import { Text, TextInput } from "../components/ui/Text";

type ActivityPost = {
  id: string;
  authorUid?: string;
  authorName?: string;
  authorType?: string;
  authorAvatarUrl?: string;
  text?: string;
  imageUrl?: string;
  createdAt?: number;
};

type Comment = {
  id: string;
  authorUid?: string;
  authorName?: string;
  authorType?: string;
  authorAvatarUrl?: string;
  text: string;
  createdAt?: number;
};

export default function PostDetail() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { postId } = useLocalSearchParams<{ postId?: string }>();

  const [post, setPost] = useState<ActivityPost | null>(null);
  const [loadingPost, setLoadingPost] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [captionEdit, setCaptionEdit] = useState("");
  const [isEditing, setIsEditing] = useState(false);

  const [comments, setComments] = useState<Comment[]>([]);
  const [loadingComments, setLoadingComments] = useState(true);
  const [newComment, setNewComment] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  const currentUid = auth.currentUser?.uid || null;

  const isOwner = useMemo(
    () => !!post?.authorUid && currentUid === post.authorUid,
    [post, currentUid]
  );

  const authorTag = useMemo(() => {
    const t = (post?.authorType || "").toLowerCase();
    if (t === "org") return "Organization";
    if (t === "mpladmin") return "MPL admin";
    if (t === "creator") return "Creator";
    return "Player";
  }, [post?.authorType]);

  const getTypeBadgeLabel = (t?: string) => {
    const lower = (t || "").toLowerCase();
    if (lower === "org") return "Organization";
    if (lower === "mpladmin") return "MPL admin";
    if (lower === "creator") return "Creator";
    return "Player";
  };

  useEffect(() => {
    const loadPost = async () => {
      if (!postId) {
        setLoadingPost(false);
        return;
      }

      try {
        setLoadingPost(true);
        const snap = await get(dbRef(rtdb, `activityPosts/${postId}`));
        if (!snap.exists()) {
          setPost(null);
          return;
        }
        const v = snap.val();
        const loaded: ActivityPost = {
          id: postId,
          authorUid: typeof v.authorUid === "string" ? v.authorUid : undefined,
          authorName: typeof v.authorName === "string" ? v.authorName : undefined,
          authorType: typeof v.authorType === "string" ? v.authorType : undefined,
          authorAvatarUrl:
            typeof v.authorAvatarUrl === "string" && v.authorAvatarUrl.trim().length > 0
              ? v.authorAvatarUrl.trim()
              : undefined,
          text: typeof v.text === "string" ? v.text : undefined,
          imageUrl:
            typeof v.imageUrl === "string" && v.imageUrl.trim().length > 0
              ? v.imageUrl.trim()
              : undefined,
          createdAt: typeof v.createdAt === "number" ? v.createdAt : 0,
        };
        setPost(loaded);
        setCaptionEdit(loaded.text || "");
      } catch (err) {
        console.log("post-detail: load post error", err);
      } finally {
        setLoadingPost(false);
      }
    };

    loadPost();
  }, [postId]);

  useEffect(() => {
    const loadComments = async () => {
      if (!postId) {
        setLoadingComments(false);
        return;
      }

      try {
        setLoadingComments(true);
        const snap = await get(dbRef(rtdb, `activityComments/${postId}`));
        if (!snap.exists()) {
          setComments([]);
          return;
        }
        const val = snap.val() as Record<string, any>;
        const list: Comment[] = Object.entries(val).map(([id, c]) => ({
          id,
          authorUid: typeof c.authorUid === "string" ? c.authorUid : undefined,
          authorName: typeof c.authorName === "string" ? c.authorName : undefined,
          authorType: typeof c.authorType === "string" ? c.authorType : undefined,
          authorAvatarUrl:
            typeof c.authorAvatarUrl === "string" && c.authorAvatarUrl.trim().length > 0
              ? c.authorAvatarUrl.trim()
              : undefined,
          text: typeof c.text === "string" ? c.text : "",
          createdAt: typeof c.createdAt === "number" ? c.createdAt : 0,
        }));

        list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setComments(list);
      } catch (err) {
        console.log("post-detail: load comments error", err);
      } finally {
        setLoadingComments(false);
      }
    };

    loadComments();
  }, [postId]);

  const handleSaveEdit = async () => {
    if (!postId || !post) return;
    const trimmed = captionEdit.trim();

    if (!trimmed && !post.imageUrl) {
      Alert.alert("Invalid", "A post needs a caption or an image.");
      return;
    }

    try {
      setSavingEdit(true);
      await set(dbRef(rtdb, `activityPosts/${postId}/text`), trimmed || null);
      setPost({ ...post, text: trimmed || undefined });
      setIsEditing(false);
    } catch (err: any) {
      console.log("post-detail: save edit error", err);
      Alert.alert("Error", err?.message || "Failed to update post.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!postId) return;

    Alert.alert("Delete post", "Are you sure you want to delete this post?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setDeleting(true);
            // comments first: the rules check the post's author, which is
            // gone once the post itself is deleted
            await set(dbRef(rtdb, `activityComments/${postId}`), null);
            await set(dbRef(rtdb, `activityPosts/${postId}`), null);
            router.back();
          } catch (err: any) {
            console.log("post-detail: delete error", err);
            Alert.alert("Error", err?.message || "Failed to delete post.");
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  };

  const reloadComments = async () => {
    if (!postId) return;
    try {
      const snap = await get(dbRef(rtdb, `activityComments/${postId}`));
      if (!snap.exists()) {
        setComments([]);
        return;
      }
      const val = snap.val() as Record<string, any>;
      const list: Comment[] = Object.entries(val).map(([id, c]) => ({
        id,
        authorUid: typeof c.authorUid === "string" ? c.authorUid : undefined,
        authorName: typeof c.authorName === "string" ? c.authorName : undefined,
        authorType: typeof c.authorType === "string" ? c.authorType : undefined,
        authorAvatarUrl:
          typeof c.authorAvatarUrl === "string" && c.authorAvatarUrl.trim().length > 0
            ? c.authorAvatarUrl.trim()
            : undefined,
        text: typeof c.text === "string" ? c.text : "",
        createdAt: typeof c.createdAt === "number" ? c.createdAt : 0,
      }));
      list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      setComments(list);
    } catch (err) {
      console.log("post-detail: reload comments error", err);
    }
  };

  const handleSendComment = async () => {
    const trimmed = newComment.trim();
    if (!trimmed) return;

    const user = auth.currentUser;
    if (!user) {
      Alert.alert("Login required", "Please login to comment.");
      return;
    }

    if (!postId) return;

    try {
      setPostingComment(true);

      const uid = user.uid;
      let name = "Player";
      let avatarUrl: string | undefined;
      let authorType: string = "user";
      let authorOrgKey: string | null = null;

      try {
        // 1) Check if commenter owns an org
        const orgSnap = await get(dbRef(rtdb, "orgDirectory"));
        if (orgSnap.exists()) {
          const all = orgSnap.val() as Record<string, any>;
          for (const k of Object.keys(all)) {
            const org = all[k];
            if (org?.ownerUid === uid && org.approved === true) {
              authorOrgKey = k;
              name = org.name || "Organization";
              authorType = "org";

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

        // 2) If still user, check profile/users for display name + avatar
        if (authorType === "user") {
          let data: any | null = null;
          const profileSnap = await get(dbRef(rtdb, `profiles/${uid}`));
          if (profileSnap.exists()) data = profileSnap.val();
          else {
            const userSnap = await get(dbRef(rtdb, `users/${uid}`));
            if (userSnap.exists()) data = userSnap.val();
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

        // 3) Check adminRoles for creator / mplAdmin tag
        const adminSnap = await get(dbRef(rtdb, `adminRoles/${uid}`));
        if (adminSnap.exists()) {
          const role = adminSnap.val()?.role;
          if (role === "creator" || role === "mplAdmin") {
            authorType = role;
          }
        }
      } catch (infoErr) {
        console.log("post-detail: load commenter info error", infoErr);
      }

      const commentRef = push(dbRef(rtdb, `activityComments/${postId}`));
      await set(commentRef, {
        authorUid: uid,
        authorName: name,
        authorType,
        authorOrgKey: authorType === "org" ? authorOrgKey : null,
        authorAvatarUrl: avatarUrl || null,
        text: trimmed,
        createdAt: Date.now(),
      });

      setNewComment("");
      await reloadComments();
    } catch (err: any) {
      console.log("post-detail: send comment error", err);
      Alert.alert("Error", err?.message || "Failed to send comment.");
    } finally {
      setPostingComment(false);
    }
  };

  if (loadingPost) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator size="large" color={C.accent} />
      </View>
    );
  }

  if (!post) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <Text style={{ color: C.dim }}>Post not found.</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 10 }}>
          <Text style={{ color: C.accent }}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 80 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Post</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Post card */}
        <View style={styles.postCard}>
          <View style={styles.postHeader}>
            <View style={styles.postAvatarHolder}>
              {post.authorAvatarUrl ? (
                <Image
                  source={{ uri: post.authorAvatarUrl }}
                  style={styles.postAvatar}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.postAvatarPlaceholder}>
                  <Ionicons name="person-outline" size={20} color={C.accent} />
                </View>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.postAuthor}>
                {post.authorName || "Unknown player"}
              </Text>
              <Text style={styles.postTag}>{authorTag}</Text>
            </View>

            {isOwner && (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => setIsEditing((prev) => !prev)}
                  disabled={deleting}
                >
                  <Ionicons
                    name={isEditing ? "close-outline" : "create-outline"}
                    size={18}
                    color={C.accent}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={handleDelete}
                  disabled={deleting}
                >
                  {deleting ? (
                    <ActivityIndicator size={14} color={C.accent} />
                  ) : (
                    <Ionicons name="trash-outline" size={18} color={C.accent} />
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Caption */}
          {isEditing ? (
            <View style={{ marginTop: 10 }}>
              <TextInput
                style={styles.editInput}
                multiline
                value={captionEdit}
                onChangeText={setCaptionEdit}
                placeholder="Edit caption"
                placeholderTextColor={C.dim}
              />
              <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: 8 }}>
                <TouchableOpacity
                  style={[styles.saveBtn, { opacity: savingEdit ? 0.7 : 1 }]}
                  onPress={handleSaveEdit}
                  disabled={savingEdit}
                >
                  {savingEdit ? (
                    <ActivityIndicator size={14} color={C.onAccent} />
                  ) : (
                    <Text style={styles.saveBtnTxt}>Save</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : post.text ? (
            <Text style={styles.postText}>{post.text}</Text>
          ) : null}

          {/* Image */}
          {post.imageUrl && (
            <Image
              source={{ uri: post.imageUrl }}
              style={styles.postImage}
              resizeMode="cover"
            />
          )}
        </View>

        {/* Comments */}
        <View style={styles.commentsCard}>
          <Text style={styles.commentsTitle}>Comments</Text>

          {loadingComments ? (
            <ActivityIndicator style={{ marginTop: 10 }} color={C.accent} />
          ) : comments.length === 0 ? (
            <Text style={styles.noCommentsTxt}>No comments yet. Start the discussion.</Text>
          ) : (
            comments.map((c) => {
              const isOwnerComment = !!post.authorUid && c.authorUid === post.authorUid;
              return (
                <View key={c.id} style={styles.commentRow}>
                  <View style={styles.commentAvatarHolder}>
                    {c.authorAvatarUrl ? (
                      <Image
                        source={{ uri: c.authorAvatarUrl }}
                        style={styles.commentAvatar}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.commentAvatarPlaceholder}>
                        <Ionicons name="person-outline" size={16} color={C.accent} />
                      </View>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={styles.commentAuthor}>
                        {c.authorName || "Player"}
                      </Text>
                      {isOwnerComment && (
                        <View style={styles.ownerBadge}>
                          <Text style={styles.ownerBadgeTxt}>Owner</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.commentTag}>
                      {getTypeBadgeLabel(c.authorType)}
                    </Text>
                    <Text style={styles.commentText}>{c.text}</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Comment input */}
      <View style={styles.commentInputBar}>
        <TextInput
          style={styles.commentInput}
          placeholder="Add a comment…"
          placeholderTextColor={C.dim}
          value={newComment}
          onChangeText={setNewComment}
          multiline
        />
        <TouchableOpacity
          style={styles.commentSendBtn}
          onPress={handleSendComment}
          disabled={postingComment || !newComment.trim()}
        >
          {postingComment ? (
            <ActivityIndicator size={16} color={C.onAccent} />
          ) : (
            <Ionicons name="send-outline" size={18} color={C.onAccent} />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    justifyContent: "space-between",
  },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backTxt: { color: C.accent, fontSize: 14, fontFamily: "Barlow_500Medium" },
  title: { fontSize: 18, fontFamily: "BarlowCondensed_700Bold", color: C.text },

  postCard: {
    backgroundColor: C.card,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 3,
    padding: 16,
  },
  postHeader: { flexDirection: "row", alignItems: "center" },
  postAvatarHolder: {
    width: 42,
    height: 42,
    borderRadius: 999,
    marginRight: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  postAvatar: { width: 42, height: 42, borderRadius: 999 },
  postAvatarPlaceholder: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: C.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  postAuthor: { fontSize: 14, fontFamily: "Barlow_600SemiBold", color: C.text },
  postTag: { fontSize: 11, color: C.dim, marginTop: 2 },
  postText: { marginTop: 10, fontSize: 13, color: C.text },
  postImage: {
    width: "100%",
    borderRadius: 3,
    marginTop: 10,
    minHeight: 180,
    backgroundColor: C.accentSoft,
  },

  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.accentSoft,
  },

  editInput: {
    minHeight: 80,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: C.text,
    marginTop: 10,
    textAlignVertical: "top",
  },
  saveBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    borderRadius: 3,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  saveBtnTxt: { color: C.onAccent, fontSize: 12, fontFamily: "Barlow_600SemiBold" },

  commentsCard: {
    backgroundColor: C.card,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 3,
    padding: 16,
  },
  commentsTitle: {
    fontSize: 14,
    fontFamily: "Barlow_600SemiBold",
    color: C.text,
  },
  noCommentsTxt: {
    marginTop: 8,
    fontSize: 12,
    color: C.dim,
  },
  commentRow: {
    flexDirection: "row",
    marginTop: 10,
    gap: 8,
  },
  commentAvatarHolder: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  commentAvatar: {
    width: 30,
    height: 30,
    borderRadius: 999,
  },
  commentAvatarPlaceholder: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: C.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  commentAuthor: {
    fontSize: 12,
    fontFamily: "Barlow_600SemiBold",
    color: C.text,
  },
  commentTag: {
    fontSize: 11,
    color: C.dim,
    marginTop: 2,
  },
  commentText: {
    fontSize: 12,
    color: C.text,
    marginTop: 2,
  },
  ownerBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 3,
    backgroundColor: C.accentSoft,
  },
  ownerBadgeTxt: {
    fontSize: 10,
    color: C.accent,
    fontFamily: "Barlow_600SemiBold",
  },

  commentInputBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: C.accentSoft,
    gap: 8,
  },
  commentInput: {
    flex: 1,
    maxHeight: 80,
    borderRadius: 3,
    backgroundColor: C.card,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: C.text,
  },
  commentSendBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    alignItems: "center",
    justifyContent: "center",
  },
});
