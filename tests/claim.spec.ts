import { test, expect } from "@playwright/test";
import { classroom, createRoom, joinRoom } from "./helpers";

test("claim: the other adult sees who has it, the child sees help is coming, location chips, team strip, done", async ({ context }) => {
  const { teacher, aide, kid } = await classroom(context);

  // Both adults start free
  await expect(teacher.getByTestId("teammate")).toHaveCount(2);
  await expect(teacher.getByTestId("team")).toContainText("TA-1 free");
  await expect(teacher.getByTestId("team")).toContainText("AIDE-2 free");

  await kid.locator('button[data-kind="upset"]').click();
  await expect(teacher.getByTestId("claim")).toBeVisible({ timeout: 3000 });
  await expect(aide.getByTestId("claim")).toBeVisible({ timeout: 3000 });
  await expect(kid.getByTestId("coming")).toHaveCount(0); // nobody has it yet

  // Teacher claims
  await teacher.getByTestId("claim").click();
  await expect(teacher.getByTestId("status")).toHaveText("You have it");
  await expect(aide.getByTestId("claim")).toHaveCount(0, { timeout: 3000 });
  await expect(aide.getByTestId("status")).toHaveText("TA-1 has it");
  await expect(kid.getByTestId("coming")).toBeVisible({ timeout: 3000 });
  await expect(aide.getByTestId("team")).toContainText("TA-1 with K-1");
  await expect(aide.getByTestId("team")).toContainText("AIDE-2 free");

  // The aide has no chips or Done button on someone else's alert
  await expect(aide.getByTestId("done")).toHaveCount(0);
  await expect(aide.getByTestId("loc-hallway")).toHaveCount(0);

  // Teacher says where they are going
  await teacher.getByTestId("loc-hallway").click();
  await expect(teacher.getByTestId("loc-hallway")).toHaveAttribute("aria-pressed", "true");
  await expect(aide.getByTestId("status")).toHaveText("TA-1 has it · Hallway", { timeout: 3000 });
  await expect(aide.getByTestId("team")).toContainText("TA-1 with K-1 (Hallway)");
  await teacher.getByTestId("loc-back").click();
  await expect(aide.getByTestId("status")).toHaveText("TA-1 has it · Back of room", { timeout: 3000 });

  // Done: the child goes back to the buttons, the alert is marked handled
  await teacher.getByTestId("done").click();
  await expect(kid.getByTestId("kid")).toBeVisible({ timeout: 3000 });
  await expect(kid.getByTestId("coming")).toHaveCount(0);
  await expect(aide.getByTestId("alert")).toHaveAttribute("data-state", "finished");
  await expect(aide.getByTestId("status")).toHaveText("Handled by TA-1 · Back of room");
  await expect(aide.getByTestId("team")).toContainText("TA-1 free");
});

test("race: two adults tap I've got it together and exactly one wins", async ({ context }) => {
  const { teacher, aide, kid } = await classroom(context);
  await kid.locator('button[data-kind="space"]').click();
  await expect(teacher.getByTestId("claim")).toBeVisible({ timeout: 3000 });
  await expect(aide.getByTestId("claim")).toBeVisible({ timeout: 3000 });

  // Click both buttons at the same instant (no waiting for the page to settle). If the other adult already won
  // and the button is gone, nothing happens, like a real tap on a button that just disappeared.
  const tap = (p: typeof teacher) => p.evaluate(() => (document.querySelector('[data-testid="claim"]') as HTMLElement | null)?.click());
  await Promise.all([tap(teacher), tap(aide)]);

  for (const p of [teacher, aide]) await expect(p.getByTestId("claim")).toHaveCount(0, { timeout: 3000 });
  const texts = [await teacher.getByTestId("status").innerText(), await aide.getByTestId("status").innerText()];
  expect(texts.filter((t) => t === "You have it")).toHaveLength(1);
  expect(texts.filter((t) => /has it$/.test(t))).toHaveLength(1);
  await expect(kid.getByTestId("coming")).toBeVisible({ timeout: 3000 });
});

test("the child can tap the coming screen to go back to the buttons, and it does not come back", async ({ context }) => {
  const { teacher, kid } = await classroom(context);
  await kid.locator('button[data-kind="grownup"]').click();
  await teacher.getByTestId("claim").click();
  await expect(kid.getByTestId("coming")).toBeVisible({ timeout: 3000 });
  await kid.getByTestId("coming").click();
  await expect(kid.getByTestId("kid")).toBeVisible();
  await kid.waitForTimeout(1200);
  await expect(kid.getByTestId("coming")).toHaveCount(0);
});

test("escalation: an unclaimed alert is flagged and buzzes again about every 30 seconds, until someone claims it", async ({ context }) => {
  // Teacher's phone runs on a fake clock so the test does not wait 60 real seconds
  const teacher = await context.newPage();
  await teacher.addInitScript(() => {
    (window as unknown as { __buzz: unknown[] }).__buzz = [];
    navigator.vibrate = (p) => { (window as unknown as { __buzz: unknown[] }).__buzz.push(p); return true; };
  });
  await teacher.clock.install();
  await teacher.goto("/?phone=adult1");
  const code = await createRoom(teacher, "TA-1");
  const kid = await context.newPage();
  await kid.goto("/?phone=kid1");
  await joinRoom(kid, code, "kid", "K-1");
  await kid.getByTestId("kid").waitFor();

  const repeats = () => teacher.evaluate(() => (window as unknown as { __buzz: unknown[] }).__buzz.filter((p) => Array.isArray(p) && p.length === 5).length);

  await kid.locator('button[data-kind="upset"]').click();
  await expect(teacher.getByTestId("alert")).toHaveCount(1, { timeout: 3000 });
  await expect(teacher.getByTestId("escalated")).toHaveCount(0);
  expect(await repeats()).toBe(0);

  await teacher.clock.fastForward(31_000);
  await expect(teacher.getByTestId("escalated")).toBeVisible();
  await expect.poll(repeats).toBe(1);

  await teacher.clock.fastForward(31_000);
  await expect.poll(repeats).toBe(2);

  // Claiming stops it
  await teacher.getByTestId("claim").click();
  await expect(teacher.getByTestId("escalated")).toHaveCount(0);
  await teacher.clock.fastForward(61_000);
  expect(await repeats()).toBe(2);
});
