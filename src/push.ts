// Lock-screen alerts: this phone's "push subscription" is the address a server can send a notification to.
export interface PushSub {
  endpoint: string;
  p256dh: string;
  auth: string;
}

// The public half of the push key pair. It is safe to be public. The private half never goes in the app.
export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? "";

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function plain(s: PushSubscription): PushSub {
  const j = s.toJSON();
  if (!j.endpoint || !j.keys?.p256dh || !j.keys.auth) throw new Error("incomplete subscription");
  return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth };
}

/** The subscription this phone already has, if the person has allowed notifications. Never prompts. */
export async function currentPush(): Promise<PushSub | null> {
  if (!pushSupported() || Notification.permission !== "granted") return null;
  const reg = await navigator.serviceWorker.ready;
  const s = await reg.pushManager.getSubscription();
  return s ? plain(s) : null;
}

/** Asks for permission (must be called straight from a tap, iPhone requires it) and subscribes. */
export async function enablePush(): Promise<PushSub | "denied"> {
  if ((await Notification.requestPermission()) !== "granted") return "denied";
  const reg = await navigator.serviceWorker.ready;
  const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) });
  return plain(s);
}
