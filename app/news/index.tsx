// app/news/index.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref, get, push, remove } from "firebase/database";
import { rtdb } from "../../firebaseConfig";
import { useAuth } from "../../hooks/useAuth";
import TierListCard from "../../components/TierListCard";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text, TextInput } from "../../components/ui/Text";

type NewsItem = {
  id: string;
  title: string;
  body?: string;
  url?: string | null;
  createdAt?: number;
  source?: string;
  createdBy?: string;
  createdByRole?: string;
  type?: string; // "tournament" | "news" | "tierlist" | "test"
  tiers?: { [tier: string]: string[] } | null;
};

export default function MlbbNewsScreen() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminRole, setAdminRole] = useState<string | null>(null);

  // form state for creating news (only for admin)
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      try {
        const uid = user?.uid;
        if (!uid) {
          // still allow read of public news
          setIsAdmin(false);
        } else {
          // check adminRoles/{uid}
          try {
            const roleSnap = await get(ref(rtdb, `adminRoles/${uid}`));
            if (roleSnap.exists()) {
              const roleVal = (roleSnap.val() as any)?.role;
              const admin =
                roleVal === "creator" || roleVal === "mplAdmin";
              if (isMounted) {
                setIsAdmin(admin);
                setAdminRole(roleVal ?? null);
              }
            } else {
              if (isMounted) {
                setIsAdmin(false);
                setAdminRole(null);
              }
            }
          } catch (e) {
            console.log("news: adminRoles read error", e);
            if (isMounted) {
              setIsAdmin(false);
              setAdminRole(null);
            }
          }
        }

        // load MPL news from mplUpdates
        const snap = await get(ref(rtdb, "mplUpdates"));
        if (!snap.exists()) {
          if (isMounted) {
            setNews([]);
          }
        } else {
          const raw = snap.val() as Record<string, any>;
          const items: NewsItem[] = Object.entries(raw)
            // old sync runs posted placeholder "test" items; never show them
            .filter(([, value]) => (value as any)?.type !== "test")
            .map(([id, value]) => ({
              id,
              title: (value as any).title ?? "Untitled",
              body: (value as any).body ?? "",
              url: (value as any).url ?? null,
              createdAt: (value as any).createdAt ?? 0,
              source: (value as any).source ?? "mobilelegends.com",
              createdBy: (value as any).createdBy ?? null,
              createdByRole: (value as any).createdByRole ?? null,
              type: (value as any).type ?? undefined,
              tiers: (value as any).tiers ?? null,
            }));

          items.sort(
            (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
          );

          if (isMounted) setNews(items);
        }
      } catch (e) {
        console.log("news: load error", e);
        if (isMounted) setNews([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    load();

    return () => {
      isMounted = false;
    };
  }, [user]);

  const formattedDate = (ts?: number) => {
    if (!ts) return "";
    try {
      const d = new Date(ts);
      return d.toLocaleDateString();
    } catch {
      return "";
    }
  };

  const handleOpenUrl = (u?: string | null) => {
    if (!u) return;
    Linking.openURL(u).catch(() => {
      Alert.alert("Could not open link");
    });
  };

  const handleDelete = (id: string) => {
    if (!isAdmin) return;

    Alert.alert(
      "Delete news",
      "Are you sure you want to delete this news item?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await remove(ref(rtdb, `mplUpdates/${id}`));
              setNews((prev) => prev.filter((n) => n.id !== id));
            } catch (e) {
              console.log("news: delete error", e);
              Alert.alert("Error", "Failed to delete news.");
            }
          },
        },
      ]
    );
  };

  const handleCreate = async () => {
    if (!isAdmin) return;

    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    const trimmedUrl = url.trim();

    if (!trimmedTitle) {
      Alert.alert("Title is required");
      return;
    }

    try {
      const payload = {
        title: trimmedTitle,
        body: trimmedBody,
        url: trimmedUrl || null,
        createdAt: Date.now(),
        source: "mobilelegends.com",
        createdBy: user?.uid ?? null,
        createdByRole: adminRole ?? "mplAdmin",
      };

      const newRef = await push(ref(rtdb, "mplUpdates"), payload);
      const newItem: NewsItem = { id: newRef.key!, ...payload };

      setNews((prev) =>
        [newItem, ...prev].sort(
          (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
        )
      );

      // reset form
      setTitle("");
      setBody("");
      setUrl("");
      setShowForm(false);
    } catch (e) {
      console.log("news: create error", e);
      Alert.alert("Error", "Failed to publish news.");
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
        >
          <Ionicons
            name="chevron-back"
            size={22}
            color={C.accent}
          />
          <Text style={styles.backTxt}>Back</Text>
        </TouchableOpacity>

        <Text style={styles.topTitle}>MLBB News</Text>

        {isAdmin ? (
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => setShowForm((prev) => !prev)}
          >
            <Ionicons
              name={showForm ? "close" : "add"}
              size={18}
              color={C.onAccent}
            />
            <Text style={styles.addTxt}>
              {showForm ? "Cancel" : "Add"}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 72 }} />
        )}
      </View>

      {isAdmin && (
        <View style={styles.rolePill}>
          <Ionicons
            name="shield-checkmark"
            size={14}
            color={C.accent}
          />
          <Text style={styles.rolePillTxt}>
            Admin: {adminRole ?? "unknown"}
          </Text>
        </View>
      )}

      {showForm && isAdmin && (
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>Post new update</Text>
          <TextInput
            style={styles.input}
            placeholder="Title (e.g. Patch 1.8.88 Update)"
            placeholderTextColor={C.dim}
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            style={[styles.input, { height: 80 }]}
            placeholder="Summary / key changes"
            placeholderTextColor={C.dim}
            value={body}
            onChangeText={setBody}
            multiline
          />
          <TextInput
            style={styles.input}
            placeholder="Official link (optional)"
            placeholderTextColor={C.dim}
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
          />

          <TouchableOpacity
            style={styles.publishBtn}
            onPress={handleCreate}
          >
            <Text style={styles.publishTxt}>Publish</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator color={C.accent} />
          <Text style={styles.loaderTxt}>Loading news…</Text>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: 24,
          }}
        >
          {news.length === 0 ? (
            <Text style={styles.emptyTxt}>
              No MLBB updates yet. Check back later.
            </Text>
          ) : (
            news.map((item) => {
              const isTierList =
                item.type === "tierlist" && item.tiers;

              return (
                <View style={styles.newsCard} key={item.id}>
                  <View style={styles.newsHeaderRow}>
                    <Text style={styles.newsTitle}>
                      {item.title}
                    </Text>
                    {item.createdAt ? (
                      <Text style={styles.newsDate}>
                        {formattedDate(item.createdAt)}
                      </Text>
                    ) : null}
                  </View>

                  {isTierList ? (
  <TierListCard tiers={item.tiers!} />
) : item.body ? (
  <Text style={styles.newsBody}>
    {item.body}
  </Text>
) : null}

                  <View style={styles.newsFooterRow}>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      <Ionicons
                        name="globe-outline"
                        size={14}
                        color={C.dim}
                      />
                      <Text style={styles.newsSource}>
                        {item.source || "mobilelegends.com"}
                      </Text>
                    </View>

                    <View
                      style={{ flexDirection: "row", gap: 8 }}
                    >
                      {item.url ? (
                        <TouchableOpacity
                          style={styles.linkBtn}
                          onPress={() => handleOpenUrl(item.url)}
                        >
                          <Text style={styles.linkTxt}>
                            Open link
                          </Text>
                        </TouchableOpacity>
                      ) : null}

                      {isAdmin && (
                        <TouchableOpacity
                          style={styles.deleteBtn}
                          onPress={() => handleDelete(item.id)}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={14}
                            color={C.danger}
                          />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 4, color: C.accent, fontFamily: "Barlow_500Medium" },
  topTitle: {
    fontSize: 20,
    fontFamily: "BarlowCondensed_700Bold",
    color: C.text,
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 3,
    gap: 4,
  },
  addTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold", fontSize: 12 },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginHorizontal: 16,
    marginBottom: 8,
    alignSelf: "flex-start",
    backgroundColor: C.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 3,
  },
  rolePillTxt: {
    fontSize: 11,
    color: C.accent,
    fontFamily: "Barlow_500Medium",
  },
  formCard: {
    backgroundColor: C.card,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 3,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
  },
  formTitle: {
    fontFamily: "Barlow_600SemiBold",
    color: C.text,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: C.text,
    marginBottom: 8,
    backgroundColor: C.card,
  },
  publishBtn: {
    backgroundColor: C.accentFill, experimental_backgroundImage: C.primaryCss,
    borderRadius: 3,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 4,
  },
  publishTxt: { color: C.onAccent, fontFamily: "Barlow_600SemiBold" },
  loaderBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loaderTxt: {
    marginTop: 8,
    color: C.dim,
    fontSize: 13,
  },
  emptyTxt: {
    color: C.dim,
    fontSize: 14,
    marginTop: 20,
    textAlign: "center",
  },
  newsCard: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 14,
    marginTop: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  newsHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 4,
    gap: 8,
  },
  newsTitle: {
    flex: 1,
    fontFamily: "Barlow_600SemiBold",
    fontSize: 14,
    color: C.text,
  },
  newsDate: {
    fontSize: 11,
    color: C.dim,
  },
  newsBody: {
    fontSize: 13,
    color: C.text,
    marginTop: 4,
    marginBottom: 10,
  },
  newsFooterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  newsSource: {
    fontSize: 11,
    color: C.dim,
  },
  linkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 3,
    backgroundColor: C.accentSoft,
  },
  linkTxt: {
    fontSize: 11,
    color: C.accent,
    fontFamily: "Barlow_500Medium",
  },
  deleteBtn: {
    width: 28,
    height: 28,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.danger,
    alignItems: "center",
    justifyContent: "center",
  },
});
