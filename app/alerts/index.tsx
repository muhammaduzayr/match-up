// app/alerts/index.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ref, onValue, off, update } from "firebase/database";
import { rtdb } from "../../firebaseConfig";
import { useAuth } from "../../hooks/useAuth";
import { markNotificationRead } from "../../utils/notifications";
import { Theme, useStyles, useTheme } from "../../theme";
import { Text } from "../../components/ui/Text";

type AlertItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  createdAt?: number;
  isRead?: boolean;
  payload?: any;
};

export default function AlertsScreen() {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;

  const [loading, setLoading] = useState(true);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);

  // subscribe to notifications/{uid}
  useEffect(() => {
    // if auth still loading, just wait
    if (authLoading) return;

    // no user -> no alerts, stop loading
    if (!uid) {
      setAlerts([]);
      setLoading(false);
      return;
    }

    const notifRef = ref(rtdb, `notifications/${uid}`);

    const handle = (snap: any) => {
      if (!snap.exists()) {
        setAlerts([]);
        setLoading(false);
        return;
      }

      const raw = snap.val() as Record<string, any>;
      const list: AlertItem[] = Object.entries(raw).map(([id, value]) => ({
        id,
        type: value.type ?? "system",
        title: value.title ?? "Notification",
        body: value.body ?? "",
        createdAt: value.createdAt ?? 0,
        isRead: !!value.isRead,
        payload: value.payload ?? null,
      }));

      // newest first
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setAlerts(list);
      setLoading(false);
    };

    const unsub = onValue(notifRef, handle, (error) => {
      console.log("alerts: notifications read error", error);
      setAlerts([]);
      setLoading(false);
    });

    // cleanup
    return () => {
      off(notifRef, "value", handle);
      unsub();
    };
  }, [uid, authLoading]);

  const formatDate = (ts?: number) => {
    if (!ts) return "";
    try {
      return new Date(ts).toLocaleDateString();
    } catch {
      return "";
    }
  };

  const handleMarkRead = async (item: AlertItem) => {
    if (!uid || item.isRead) return;
    try {
      await markNotificationRead(uid, item.id);
    } catch (e) {
      console.log("alerts: mark read error", e);
    }
  };

  const handleOpenAlert = (item: AlertItem) => {
    handleMarkRead(item);
    const p = item.payload;

    if ((item.type === "scrim_request" || item.type === "scrim_accept") && p?.scrimId) {
      router.push({ pathname: "/scrim/[scrimId]", params: { scrimId: p.scrimId } });
    } else if (item.type === "squad_accept" && p?.squadId) {
      router.push({ pathname: "/group/[squadId]", params: { squadId: p.squadId } });
    } else if (item.type === "squad_request") {
      router.push("/group");
    } else if (item.type === "match_post_join") {
      router.push("/matchmaking");
    }
  };

  const handleMarkAllRead = async () => {
    if (!uid || alerts.length === 0) return;
    try {
      const updates: Record<string, any> = {};
      alerts.forEach((a) => {
        if (!a.isRead) {
          updates[`notifications/${uid}/${a.id}/isRead`] = true;
        }
      });
      if (Object.keys(updates).length > 0) {
        await update(ref(rtdb), updates);
      }
    } catch (e) {
      console.log("alerts: mark all read error", e);
    }
  };

  const unreadCount = alerts.filter((a) => !a.isRead).length;

  const renderTypePill = (type: string) => {
    const normalized = type || "system";
    let bg = C.danger;
    let label = "System";

    if (normalized === "squad_request" || normalized === "squad_accept") {
      bg = C.accent;
      label = "Squad";
    } else if (normalized === "scrim_request" || normalized === "scrim_accept") {
      bg = C.accent;
      label = "Scrim";
    } else if (normalized === "match_post_join") {
      bg = C.accent;
      label = "Match";
    } else if (normalized === "news") {
      bg = C.onAccent;
      label = "News";
    }

    return (
      <View style={[styles.typePill, { backgroundColor: bg }]}>
        <Text style={styles.typePillText}>{label}</Text>
      </View>
    );
  };

  // auth not ready yet
  if (authLoading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={C.accent} />
        <Text style={styles.dimText}>Loading alerts…</Text>
      </View>
    );
  }

  // user not logged in
  if (!uid) {
    return (
      <View style={[styles.container, styles.center]}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="chevron-back" size={22} color={C.accent} />
            <Text style={styles.backTxt}>Back</Text>
          </TouchableOpacity>
          <Text style={styles.topTitle}>Alerts</Text>
          <View style={{ width: 48 }} />
        </View>
        <Text style={styles.dimText}>Log in to see your alerts.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* top bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={22} color={C.accent} />
          <Text style={styles.backTxt}>Back</Text>
        </TouchableOpacity>

        <Text style={styles.topTitle}>Alerts</Text>

        {alerts.length > 0 ? (
          <TouchableOpacity style={styles.markAllBtn} onPress={handleMarkAllRead}>
            <Text style={styles.markAllTxt}>
              {unreadCount > 0 ? "Mark all read" : "Read"}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 80 }} />
        )}
      </View>

      {loading ? (
        <View style={[styles.center, { flex: 1 }]}>
          <ActivityIndicator color={C.accent} />
          <Text style={styles.dimText}>Loading alerts…</Text>
        </View>
      ) : alerts.length === 0 ? (
        <View style={[styles.center, { flex: 1 }]}>
          <Text style={styles.emptyText}>No alerts yet. You’re all caught up.</Text>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        >
          {alerts.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.card,
                !item.isRead && { borderColor: C.accent, borderWidth: 1 },
              ]}
              activeOpacity={0.9}
              onPress={() => handleOpenAlert(item)}
            >
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  {item.createdAt ? (
                    <Text style={styles.cardDate}>{formatDate(item.createdAt)}</Text>
                  ) : null}
                </View>
                {renderTypePill(item.type)}
              </View>

              <Text style={styles.cardBody}>{item.body}</Text>

              {!item.isRead && (
                <View style={styles.unreadDotContainer}>
                  <View style={styles.unreadDot} />
                  <Text style={styles.unreadTxt}>New</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  center: { justifyContent: "center", alignItems: "center" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  backBtn: { flexDirection: "row", alignItems: "center" },
  backTxt: { marginLeft: 4, color: C.accent, fontFamily: "Barlow_500Medium" },
  topTitle: { fontSize: 20, fontFamily: "BarlowCondensed_700Bold", color: C.text },
  dimText: { color: C.dim, marginTop: 8, fontSize: 13 },
  emptyText: { color: C.dim, fontSize: 14 },
  markAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 3,
    backgroundColor: C.accentSoft,
  },
  markAllTxt: { fontSize: 12, color: C.accent, fontFamily: "Barlow_500Medium" },
  card: {
    backgroundColor: C.card,
    borderRadius: 3,
    padding: 14,
    marginTop: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 6,
    gap: 8,
  },
  cardTitle: { fontFamily: "Barlow_600SemiBold", fontSize: 14, color: C.text },
  cardDate: { fontSize: 11, color: C.dim, marginTop: 2 },
  cardBody: { fontSize: 13, color: C.text, marginTop: 4 },
  typePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 3,
  },
  typePillText: { fontSize: 11, fontFamily: "Barlow_500Medium", color: C.text },
  unreadDotContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
    gap: 4,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.accentFill,
  },
  unreadTxt: { fontSize: 11, color: C.accent, fontFamily: "Barlow_500Medium" },
});
