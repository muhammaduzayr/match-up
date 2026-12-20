// utils/screenshotServer.ts
// Talking to the screenshot server, with time limits and errors people can act on.
import Constants from "expo-constants";
import type { User } from "firebase/auth";

// EXPO_PUBLIC_SERVER_URL (in .env) picks the server. Without it, an installed app uses the
// hosted server (`eas update` doesn't read .env), and development uses the computer running
// Expo: its address is known, even after the Wi-Fi changes it.
const HOSTED_SERVER = "https://matchup-server.onrender.com";
const devHost = Constants.expoConfig?.hostUri?.split(":")[0];
export const SERVER_BASE =
  process.env.EXPO_PUBLIC_SERVER_URL?.replace(/\/+$/, "") ||
  (__DEV__ ? `http://${devHost || "localhost"}:3000` : HOSTED_SERVER);

const hosted = SERVER_BASE.startsWith("https://");

async function fetchWithTimeout(url: string, ms: number, options?: RequestInit) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Fails fast when the server is off, instead of waiting on the upload
async function checkServer() {
  let status: { ready?: boolean };
  try {
    // a free hosted server sleeps when unused and can take ~2 minutes to wake
    const res = await fetchWithTimeout(`${SERVER_BASE}/`, hosted ? 150_000 : 6_000);
    status = await res.json();
  } catch {
    throw new Error(
      `Can't reach the screenshot server at ${SERVER_BASE}. Check it is running` +
        (hosted ? "." : ", and that the phone and computer are on the same Wi-Fi.")
    );
  }
  if (!status.ready) {
    throw new Error("The screenshot server is running but has no Firebase key yet.");
  }
}

export async function postScreenshot(
  path: string,
  user: User | null | undefined,
  body: Record<string, unknown>
): Promise<any> {
  if (!user) throw new Error("Please log in first.");
  await checkServer();

  const token = await user.getIdToken();
  let res: Response;
  try {
    res = await fetchWithTimeout(`${SERVER_BASE}${path}`, 90_000, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("The server took too long to answer. Please try again.");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error || `Server error (${res.status})`);
  }
  return data;
}
