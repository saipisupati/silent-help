import { test, expect } from "@playwright/test";
import { createECDH, createPublicKey, verify, randomUUID } from "node:crypto";
import { encrypt, handle, knownPushService, vapidHeader, type Target } from "../supabase/functions/send-alert-push/index";

// The worked example published in the push encryption standard (RFC 8291, appendix A). All public test values.
const RFC = {
  text: "When I grow up, I want to be a watermelon",
  p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  fixed: {
    salt: "DGv6ra1nlYgDCS1FRnbzlw",
    publicKey: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
    privateKey: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  },
  out: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};
const pair = () => { const k = createECDH("prime256v1"); k.generateKeys(); return { pub: k.getPublicKey().toString("base64url"), priv: k.getPrivateKey().toString("base64url") }; };

test("encryption matches the standard's worked example exactly", async () => {
  const out = await encrypt(RFC.text, RFC.p256dh, RFC.auth, RFC.fixed);
  expect(Buffer.from(out).toString("base64url")).toBe(RFC.out);
});

test("the signed header verifies with the public key", async () => {
  const k = pair();
  const header = await vapidHeader("https://web.push.apple.com/abc", k.pub, k.priv);
  const [, jwt] = header.match(/^vapid t=([^,]+), k=/)!;
  const [h, p, sig] = jwt.split(".");
  const raw = Buffer.from(k.pub, "base64url");
  const key = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33).toString("base64url") } });
  expect(verify("sha256", Buffer.from(`${h}.${p}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url"))).toBe(true);
  expect(JSON.parse(Buffer.from(p, "base64url").toString()).aud).toBe("https://web.push.apple.com");
});

test("only real push services are contacted", async () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x", "https://db5.notify.windows.com/x"])
    expect(knownPushService(ok), ok).toBe(true);
  for (const bad of ["http://web.push.apple.com/x", "https://example.com/x", "https://push.apple.com.evil.example/x", "https://fcm.googleapis.com:8443/x", "nonsense"])
    expect(knownPushService(bad), bad).toBe(false);
});

test("sends to every adult phone, drops dead ones, and survives failures", async () => {
  const k = pair();
  const target = (path: string): Target => ({ alias: "K-1", endpoint: `https://web.push.apple.com/${path}`, p256dh: RFC.p256dh, auth: RFC.auth });
  const posted: string[] = [], forgotten: string[] = [];
  const deps = {
    take: async () => [target("ok"), target("gone"), target("throws"), { ...target("x"), endpoint: "https://example.com/x" }],
    forget: async (e: string) => { forgotten.push(e); },
    post: async (url: string) => {
      posted.push(url);
      if (url.endsWith("throws")) throw new Error("network");
      return { status: url.endsWith("gone") ? 410 : 201 };
    },
    publicKey: k.pub, privateKey: k.priv,
  };
  expect(await handle(randomUUID(), deps)).toEqual({ sent: 1, failed: 3 });
  expect(posted).toHaveLength(3);
  expect(forgotten).toEqual(["https://web.push.apple.com/gone"]);
  expect(await handle("not-an-id", deps)).toEqual({ sent: 0, failed: 0 });
});
