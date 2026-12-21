// Drives the LIVE site with three separate browser "phones" and FAKE aliases only. Usage: node scripts/live-check.cjs <screenshot-folder>. It creates a real test room in the database.
const { chromium } = require("playwright");
const URL_ = "https://silent-help-jade.vercel.app/";
const OUT = process.argv[2];
const results = [];
const t0 = Date.now();
const log = (s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${s}`);

async function step(name, fn) {
  const s = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - s, detail: detail ?? "" });
    log(`PASS ${name}${detail ? "  (" + detail + ")" : ""}`);
  } catch (e) {
    results.push({ name, ok: false, ms: Date.now() - s, detail: String(e.message).split("\n")[0].slice(0, 220) });
    log(`FAIL ${name}  -> ${String(e.message).split("\n")[0].slice(0, 220)}`);
    throw e;
  }
}
const T = (p, id) => p.getByTestId(id);

(async () => {
  const browser = await chromium.launch();
  const mk = async (label) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => log(`${label} pageerror: ${e.message.slice(0, 160)}`));
    p.on("console", (m) => { if (m.type() === "error") log(`${label} console: ${m.text().slice(0, 160)}`); });
    p.on("response", (r) => { if (r.status() >= 400) log(`${label} http ${r.status()} ${r.request().method()} ${new URL(r.url()).host}${new URL(r.url()).pathname}`); });
    await p.goto(URL_);
    return { ctx, p };
  };
  let teacher, aide, kid, code;
  try {
    await step("live site loads the setup screen", async () => {
      ({ p: teacher } = await mk("teacher").then((x) => ({ p: x.p, ctx: x.ctx })));
      await T(teacher, "choose-create").waitFor({ timeout: 20000 });
    });
    await step("adult creates a room on the real database and gets a code", async () => {
      await T(teacher, "choose-create").click();
      await T(teacher, "alias").fill("TA-T1");
      await T(teacher, "create").click();
      await T(teacher, "room-code").waitFor({ timeout: 20000 });
      code = (await T(teacher, "room-code").innerText()).trim();
      if (!/^[A-Z2-9]{6}$/.test(code)) throw new Error("bad code " + code);
      await T(teacher, "continue").click();
      await T(teacher, "adult").waitFor();
      return "code " + code;
    });
    await step("child's device joins with the code", async () => {
      kid = (await mk("kid")).p;
      await T(kid, "choose-join").click();
      await T(kid, "code").fill(code);
      await T(kid, "role-kid").check();
      await T(kid, "alias").fill("K-T1");
      await T(kid, "join").click();
      await T(kid, "kid").waitFor({ timeout: 20000 });
    });
    await step("second adult joins with the code", async () => {
      aide = (await mk("aide")).p;
      await T(aide, "choose-join").click();
      await T(aide, "code").fill(code);
      await T(aide, "alias").fill("AIDE-T2");
      await T(aide, "join").click();
      await T(aide, "adult").waitFor({ timeout: 20000 });
    });
    await step("team strip shows both adults free", async () => {
      await T(teacher, "team").getByText("AIDE-T2").waitFor({ timeout: 12000 });
      const txt = await T(aide, "team").innerText();
      if (!/TA-T1\s+free/.test(txt) || !/AIDE-T2\s+free/.test(txt)) throw new Error("team: " + txt.replace(/\n/g, " | "));
    });

    let tTap;
    await step("child taps 'space': BOTH adult screens show it", async () => {
      tTap = Date.now();
      await kid.locator('button[data-kind="space"]').click();
      await T(kid, "sent").waitFor();
      await Promise.all([T(teacher, "alert").first().waitFor({ timeout: 15000 }), T(aide, "alert").first().waitFor({ timeout: 15000 })]);
      const kind = await T(aide, "alert").first().getAttribute("data-kind");
      const txt = await T(aide, "alert").first().innerText();
      if (kind !== "space" || !txt.includes("K-T1")) throw new Error(`kind=${kind} text=${txt}`);
      return `${((Date.now() - tTap) / 1000).toFixed(1)}s (polling only, no live connection from here)`;
    });
    await step("both adults see 'I've got it'; child does not see 'coming' yet", async () => {
      await T(teacher, "claim").waitFor(); await T(aide, "claim").waitFor();
      if (await T(kid, "coming").count()) throw new Error("coming shown too early");
    });

    let tClaim;
    await step("teacher claims: aide loses the button and sees who has it; child sees 'coming'", async () => {
      tClaim = Date.now();
      await T(teacher, "claim").click();
      await T(teacher, "status").getByText?.call; // noop guard
      await T(teacher, "status").waitFor({ timeout: 15000 });
      const mine = await T(teacher, "status").innerText();
      if (mine !== "You have it") throw new Error("teacher status: " + mine);
      await aide.waitForFunction(() => !document.querySelector('[data-testid="claim"]') && /TA-T1 has it/.test(document.body.innerText), null, { timeout: 15000 });
      await T(kid, "coming").waitFor({ timeout: 15000 });
      return `${((Date.now() - tClaim) / 1000).toFixed(1)}s until the child's screen showed 'coming'`;
    });
    await kid.screenshot({ path: OUT + "/live-kid-coming.png" });

    await step("location chip: aide sees 'TA-T1 has it · Hallway' and the team strip", async () => {
      await T(teacher, "loc-hallway").click();
      await aide.waitForFunction(() => /TA-T1 has it · Hallway/.test(document.body.innerText) && /TA-T1\s+with K-T1 \(Hallway\)/.test(document.body.innerText), null, { timeout: 15000 });
    });
    await teacher.screenshot({ path: OUT + "/live-teacher-claimed.png" });
    await aide.screenshot({ path: OUT + "/live-aide-sees.png" });

    await step("Done: child returns to the buttons; alert shows handled", async () => {
      await T(teacher, "done").click();
      await T(kid, "kid").waitFor({ timeout: 15000 });
      await aide.waitForFunction(() => /Handled by TA-T1 · Hallway/.test(document.body.innerText), null, { timeout: 15000 });
    });

    await step("REAL RACE: both adults tap 'I've got it' at the same instant, exactly one wins", async () => {
      await T(kid, "kid").waitFor({ timeout: 8000 });
      await kid.locator('button[data-kind="grownup"]').click();
      await T(teacher, "claim").waitFor({ timeout: 15000 }); await T(aide, "claim").waitFor({ timeout: 15000 });
      const tap = (p) => p.evaluate(() => document.querySelector('[data-testid="claim"]')?.click());
      await Promise.all([tap(teacher), tap(aide)]);
      await Promise.all([
        teacher.waitForFunction(() => /(You have it|has it)/.test(document.body.innerText) && !document.querySelector('[data-testid="claim"]'), null, { timeout: 15000 }),
        aide.waitForFunction(() => /(You have it|has it)/.test(document.body.innerText) && !document.querySelector('[data-testid="claim"]'), null, { timeout: 15000 }),
      ]);
      await teacher.waitForTimeout(5500); await aide.waitForTimeout(0); // let one more polling cycle settle
      const a = (await T(teacher, "status").first().innerText()), b = (await T(aide, "status").first().innerText());
      const winners = [a, b].filter((s) => s.startsWith("You have it")).length;
      if (winners !== 1) throw new Error(`teacher says "${a}", aide says "${b}"`);
      return `teacher: "${a}" | aide: "${b}"`;
    });
    await step("winner marks Done so the next test starts clean", async () => {
      const winner = (await T(teacher, "status").first().innerText()).startsWith("You have it") ? teacher : aide;
      await T(winner, "done").click();
      await T(kid, "kid").waitFor({ timeout: 15000 });
    });

    await step("unclaimed for 30+ seconds: flagged 'Nobody has this yet' on both adult screens", async () => {
      await kid.locator('button[data-kind="upset"]').click();
      await T(teacher, "claim").waitFor({ timeout: 15000 });
      if (await T(teacher, "escalated").count()) throw new Error("flagged too early");
      await teacher.waitForTimeout(36000);
      await T(teacher, "escalated").waitFor({ timeout: 10000 });
      await T(aide, "escalated").waitFor({ timeout: 10000 });
    });
    await teacher.screenshot({ path: OUT + "/live-teacher-escalated.png" });
    await step("claiming clears the flag; Done returns the child to the buttons", async () => {
      await T(aide, "claim").click();
      await aide.locator('[data-testid="alert"][data-state="claimed"] [data-testid="status"]').waitFor({ timeout: 15000 });
      await T(teacher, "escalated").waitFor({ state: "detached", timeout: 15000 });
      await T(aide, "done").click();
      await T(kid, "kid").waitFor({ timeout: 15000 });
    });

    await step("connection lost: child sees the orange retry screen, never the green check; retry delivers", async () => {
      const kctx = kid.context();
      const before = await T(teacher, "alert").count();
      await kctx.setOffline(true);
      await kid.locator('button[data-kind="space"]').click();
      await T(kid, "failed").waitFor({ timeout: 15000 });
      if (await T(kid, "sent").count()) throw new Error("green check shown while offline");
      await kctx.setOffline(false);
      await T(kid, "failed").click({ timeout: 4000 }).catch(() => {});
      await T(kid, "sent").waitFor({ timeout: 15000 });
      await teacher.waitForFunction((n) => document.querySelectorAll('[data-testid="alert"]').length === n + 1, before, { timeout: 15000 });
    });
  } catch (e) {
    log("STOPPED at first failure");
    for (const [n, p] of [["teacher", teacher], ["aide", aide], ["kid", kid]]) if (p) await p.screenshot({ path: `${OUT}/live-fail-${n}.png` }).catch(() => {});
  }
  const pass = results.filter((r) => r.ok).length;
  console.log(`\nSUMMARY: ${pass} passed, ${results.length - pass} failed, room code used: ${code ?? "none"}`);
  await browser.close();
})();
