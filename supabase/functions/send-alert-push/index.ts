// Sends the lock-screen alert to every adult phone in a room. Runs as a Supabase Edge Function.
// Paste this whole file into the Supabase function editor. It needs no libraries.
// Secrets it reads: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (Supabase provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).
// The lock screen shows only the child's alias and "needs help". No alert kind is ever sent.

const CONTACT = "https://silent-help-jade.vercel.app";
const enc = new TextEncoder();

const fromB64 = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
};
const jwk = (pub: Uint8Array, d?: string): JsonWebKey =>
  ({ kty: "EC", crv: "P-256", x: toB64(pub.slice(1, 33)), y: toB64(pub.slice(33, 65)), ...(d ? { d } : {}) });

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

/** Encrypts a message so only the receiving phone can read it (RFC 8291). salt and server are fixed only in tests. */
export async function encrypt(
  text: string, p256dh: string, auth: string,
  fixed?: { salt: string; publicKey: string; privateKey: string },
) {
  const phonePub = fromB64(p256dh);
  const ecdh = { name: "ECDH", namedCurve: "P-256" };
  let serverPub: Uint8Array, serverPriv: CryptoKey, salt: Uint8Array;
  if (fixed) {
    serverPub = fromB64(fixed.publicKey);
    serverPriv = await crypto.subtle.importKey("jwk", jwk(serverPub, fixed.privateKey), ecdh, false, ["deriveBits"]);
    salt = fromB64(fixed.salt);
  } else {
    const pair = await crypto.subtle.generateKey(ecdh, false, ["deriveBits"]) as CryptoKeyPair;
    serverPub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    serverPriv = pair.privateKey;
    salt = crypto.getRandomValues(new Uint8Array(16));
  }
  const phoneKey = await crypto.subtle.importKey("raw", phonePub, ecdh, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: phoneKey }, serverPriv, 256));
  const ikm = await hkdf(fromB64(auth), shared, join(enc.encode("WebPush: info\0"), phonePub, serverPub), 32);
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, serverPub.length]), serverPub, sealed);
}

/** The signed note that proves to Apple or Google that the push comes from this app (RFC 8292). */
export async function vapidHeader(endpoint: string, publicKey: string, privateKey: string) {
  const part = (o: object) => toB64(enc.encode(JSON.stringify(o)));
  const body = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: CONTACT })}`;
  const key = await crypto.subtle.importKey("jwk", jwk(fromB64(publicKey), privateKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(body)));
  return `vapid t=${body}.${toB64(sig)}, k=${publicKey}`;
}

// Anyone can save an address, so only send to the real push services.
export function knownPushService(endpoint: string) {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && u.port === "" &&
      (u.hostname === "fcm.googleapis.com" || [".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"].some((s) => u.hostname.endsWith(s)));
  } catch { return false; }
}

export interface Target { alias: string; endpoint: string; p256dh: string; auth: string }
export interface Deps {
  /** Marks the alert as sent and returns who to tell. Empty if already sent, claimed, old or unknown. */
  take(alertId: string): Promise<Target[]>;
  forget(endpoint: string): Promise<unknown>;
  post(url: string, init: RequestInit): Promise<{ status: number }>;
  publicKey: string;
  privateKey: string;
}

export async function handle(alertId: unknown, deps: Deps) {
  if (typeof alertId !== "string" || !/^[0-9a-f-]{36}$/i.test(alertId)) return { sent: 0, failed: 0 };
  const targets = await deps.take(alertId);
  let sent = 0, failed = 0;
  await Promise.all(targets.map(async (t) => {
    if (!knownPushService(t.endpoint)) { failed++; return; }
    try {
      const res = await deps.post(t.endpoint, {
        method: "POST",
        redirect: "manual",
        headers: {
          Authorization: await vapidHeader(t.endpoint, deps.publicKey, deps.privateKey),
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          TTL: "300",
          Urgency: "high",
        },
        body: await encrypt(JSON.stringify({ alertId, alias: t.alias }), t.p256dh, t.auth),
      });
      if (res.status >= 200 && res.status < 300) sent++;
      else {
        failed++;
        console.log("push refused with status", res.status);
        if (res.status === 404 || res.status === 410) await deps.forget(t.endpoint); // that phone is gone
      }
    } catch { failed++; }
  }));
  return { sent, failed };
}

// deno-lint-ignore no-explicit-any
const deno = (globalThis as any).Deno;
if (deno?.serve) {
  const env = (name: string): string => {
    const v = deno.env.get(name);
    if (!v) throw new Error(`missing secret ${name}`);
    return v;
  };
  const rpc = async (name: string, args: object) => {
    const key = env("SUPABASE_SERVICE_ROLE_KEY");
    const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`${name} failed with ${res.status}`);
    return res.status === 204 ? null : res.json();
  };
  deno.serve(async (req: Request) => {
    const { alert_id } = await req.json().catch(() => ({}));
    const result = await handle(alert_id, {
      take: (id) => rpc("take_alert_for_push", { p_alert: id }),
      forget: (endpoint) => rpc("drop_push_subscription", { p_endpoint: endpoint }),
      post: (url, init) => fetch(url, init),
      publicKey: env("VAPID_PUBLIC_KEY"),
      privateKey: env("VAPID_PRIVATE_KEY"),
    });
    return Response.json(result);
  });
}
