// NOTE: This script needs a normal machine (your laptop). It did NOT work from the build container, whose network proxy replaces the Authorization header, so its results there were invalid. In the container use supabase/rules-test.sql instead.
// Checks the database rules against a real Supabase project, using fake aliases only.
// Usage: SUPABASE_URL=https://xxxx.supabase.co SUPABASE_KEY=<publishable key> node scripts/db-rules.mjs
const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_KEY ?? "proxy-injected";
if (!URL_) { console.error("set SUPABASE_URL"); process.exit(2); }

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { (ok ? pass++ : fail++); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  <- " + extra}`); };

async function newUser() {
  const r = await fetch(`${URL_}/auth/v1/signup`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: "{}" });
  const d = await r.json();
  if (!d.access_token) throw new Error("sign-in failed: " + JSON.stringify(d));
  return { token: d.access_token, id: d.user.id, anon: d.user.is_anonymous };
}
const H = (u) => ({ apikey: KEY, Authorization: `Bearer ${u.token}`, "Content-Type": "application/json" });
async function rpc(u, fn, args) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: H(u), body: JSON.stringify(args) });
  const text = await r.text(); let body; try { body = JSON.parse(text); } catch { body = text; }
  return { ok: r.ok, status: r.status, body };
}
async function select(u, table) {
  const r = await fetch(`${URL_}/rest/v1/${table}?select=*`, { headers: H(u) });
  const body = await r.json().catch(() => null);
  return { ok: r.ok, status: r.status, body };
}
async function write(u, method, table, payload) {
  const r = await fetch(`${URL_}/rest/v1/${table}`, { method, headers: { ...H(u), Prefer: "return=representation" }, body: JSON.stringify(payload) });
  return { ok: r.ok, status: r.status, body: await r.text() };
}

const adultA = await newUser(), kidB = await newUser(), outsiderC = await newUser(), adultD = await newUser(), guesserE = await newUser();
check("phones get hidden anonymous IDs", [adultA, kidB, outsiderC, adultD, guesserE].every((u) => u.anon === true));

const made = await rpc(adultA, "create_room", { p_alias: "TA-1" });
const room = Array.isArray(made.body) ? made.body[0] : made.body;
check("adult can create a room and gets a 6 character code", made.ok && /^[A-Z2-9]{6}$/.test(room?.code ?? ""), JSON.stringify(made.body));

const joinKid = await rpc(kidB, "join_room", { p_code: room.code, p_role: "kid", p_alias: "K-1" });
check("kid device joins with the code", joinKid.ok && joinKid.body === room.room_id, JSON.stringify(joinKid.body));
const joinAdult2 = await rpc(adultD, "join_room", { p_code: room.code.toLowerCase(), p_role: "adult", p_alias: "AIDE-2" });
check("second adult joins (lowercase code still works)", joinAdult2.ok && joinAdult2.body === room.room_id, JSON.stringify(joinAdult2.body));

// Outsider sees nothing
for (const t of ["rooms", "members", "alerts"]) {
  const r = await select(outsiderC, t);
  check(`outsider reads 0 rows from ${t}`, r.ok && Array.isArray(r.body) && r.body.length === 0, JSON.stringify(r.body));
}
const wrong = await rpc(outsiderC, "join_room", { p_code: "ZZZZZZ", p_role: "adult", p_alias: "X" });
check("wrong code returns nothing", wrong.ok && wrong.body === null, JSON.stringify(wrong.body));

// Direct writes are blocked
const direct = await write(outsiderC, "POST", "alerts", { room_id: room.room_id, kid_user_id: outsiderC.id, kind: "space" });
check("outsider cannot write an alert directly", !direct.ok, direct.body);
const direct2 = await write(adultA, "POST", "alerts", { room_id: room.room_id, kid_user_id: adultA.id, kind: "space" });
check("even a member cannot write an alert directly", !direct2.ok, direct2.body);
const direct3 = await write(adultA, "POST", "rooms", { code: "HACKME" });
check("nobody can create a room directly", !direct3.ok, direct3.body);

// Throttle: 10 wrong guesses, then blocked
let blocked = false;
for (let i = 0; i < 12; i++) {
  const r = await rpc(guesserE, "join_room", { p_code: "QQQQ" + (10 + i), p_role: "adult", p_alias: "X" });
  if (!r.ok) { blocked = i >= 10; break; }
}
check("after 10 wrong guesses, more guesses are blocked", blocked);
const afterBlockRight = await rpc(guesserE, "join_room", { p_code: room.code, p_role: "adult", p_alias: "X" });
check("a blocked phone can't get in even with the right code", !afterBlockRight.ok, JSON.stringify(afterBlockRight.body));

// Alerts
const bad = await rpc(kidB, "send_alert", { p_room: room.room_id, p_kind: "pizza" });
check("unknown alert kind is rejected", !bad.ok, JSON.stringify(bad.body));
const adultSend = await rpc(adultA, "send_alert", { p_room: room.room_id, p_kind: "space" });
check("an adult device cannot send a kid alert", !adultSend.ok, JSON.stringify(adultSend.body));
const outsiderSend = await rpc(outsiderC, "send_alert", { p_room: room.room_id, p_kind: "space" });
check("an outsider cannot send an alert into the room", !outsiderSend.ok, JSON.stringify(outsiderSend.body));
const sent = await rpc(kidB, "send_alert", { p_room: room.room_id, p_kind: "grownup" });
check("kid sends an alert", sent.ok && typeof sent.body === "string", JSON.stringify(sent.body));
const alertId = sent.body;

const seenA = await select(adultA, "alerts"), seenD = await select(adultD, "alerts"), seenC = await select(outsiderC, "alerts");
check("both adults see the alert", seenA.body?.length === 1 && seenD.body?.length === 1);
check("outsider still sees nothing", seenC.body?.length === 0);

// Claiming
const kidClaim = await rpc(kidB, "claim_alert", { p_alert: alertId });
check("kid device cannot claim", kidClaim.ok && kidClaim.body === false, JSON.stringify(kidClaim.body));
const outsiderClaim = await rpc(outsiderC, "claim_alert", { p_alert: alertId });
check("outsider cannot claim", outsiderClaim.ok && outsiderClaim.body === false, JSON.stringify(outsiderClaim.body));
const [c1, c2] = await Promise.all([rpc(adultA, "claim_alert", { p_alert: alertId }), rpc(adultD, "claim_alert", { p_alert: alertId })]);
const winners = [c1, c2].filter((c) => c.body === true).length;
check("two adults claim at the same moment: exactly one wins", winners === 1, JSON.stringify([c1.body, c2.body]));
const after = await select(kidB, "alerts");
check("kid can see the alert is claimed", !!after.body?.[0]?.claimed_by, JSON.stringify(after.body));
const late = await rpc(adultA, "claim_alert", { p_alert: alertId });
check("a late claim gets false", late.body === false);

// Alias limits
const longAlias = await rpc(adultA, "join_room", { p_code: room.code, p_role: "adult", p_alias: "ABCDEFGHIJKLMNOPQRS" });
check("aliases longer than 12 characters are rejected", !longAlias.ok, JSON.stringify(longAlias.body));
const badRole = await rpc(adultA, "join_room", { p_code: room.code, p_role: "admin", p_alias: "A" });
check("unknown role is rejected", !badRole.ok, JSON.stringify(badRole.body));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
