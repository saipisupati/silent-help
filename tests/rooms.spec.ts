import { test, expect, type BrowserContext, type Page } from "@playwright/test";

// Each browser tab is one "phone" (?phone=name). Tabs share a fake server, so tabs can talk to each other.
const phone = async (context: BrowserContext, name: string) => {
  const p = await context.newPage();
  await p.goto(`/?phone=${name}`);
  return p;
};

async function createRoom(p: Page, alias: string) {
  await p.getByTestId("choose-create").click();
  await p.getByTestId("alias").fill(alias);
  await p.getByTestId("create").click();
  const code = (await p.getByTestId("room-code").innerText()).trim();
  await p.getByTestId("continue").click();
  return code;
}
async function joinRoom(p: Page, code: string, role: "adult" | "kid", alias: string) {
  await p.getByTestId("choose-join").click();
  await p.getByTestId("code").fill(code);
  await p.getByTestId(role === "kid" ? "role-kid" : "role-adult").check();
  await p.getByTestId("alias").fill(alias);
  await p.getByTestId("join").click();
}

test("rooms: create, join, live alerts, wrong code, restart, failed send", async ({ context }) => {
  // Adult makes a room
  const teacher = await phone(context, "adult1");
  const code = await createRoom(teacher, "TA-1");
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  await expect(teacher.getByTestId("adult")).toBeVisible();
  await expect(teacher.getByTestId("empty")).toBeVisible();

  // Child's device and a second adult join with the code
  const kid = await phone(context, "kid1");
  await joinRoom(kid, code, "kid", "K-1");
  await expect(kid.getByTestId("kid")).toBeVisible();
  const aide = await phone(context, "adult2");
  await joinRoom(aide, code.toLowerCase(), "adult", "AIDE-2");
  await expect(aide.getByTestId("adult")).toBeVisible();

  // Child taps: BOTH adults see it, with the child's alias and the right kind
  await kid.locator('button[data-kind="space"]').click();
  await expect(kid.getByTestId("sent")).toBeVisible();
  for (const adult of [teacher, aide]) {
    await expect(adult.getByTestId("alert")).toHaveCount(1, { timeout: 3000 });
    await expect(adult.getByTestId("alert").first()).toHaveAttribute("data-kind", "space");
    await expect(adult.getByTestId("alert").first()).toContainText("K-1");
  }

  // A second alert shows up on top
  await expect(kid.getByTestId("kid")).toBeVisible({ timeout: 6000 });
  await kid.locator('button[data-kind="upset"]').click();
  for (const adult of [teacher, aide]) {
    await expect(adult.getByTestId("alert")).toHaveCount(2, { timeout: 3000 });
    await expect(adult.getByTestId("alert").first()).toHaveAttribute("data-kind", "upset");
  }

  // A stranger with a wrong code gets an error and no room
  const stranger = await phone(context, "adult3");
  await joinRoom(stranger, "ZZZZZZ", "adult", "X");
  await expect(stranger.getByTestId("error")).toBeVisible();
  await expect(stranger.getByTestId("adult")).toHaveCount(0);

  // Restarting a phone keeps it in its room
  await teacher.reload();
  await expect(teacher.getByTestId("adult")).toBeVisible();
  await expect(teacher.getByTestId("room-code")).toHaveText(code);
  await expect(teacher.getByTestId("alert")).toHaveCount(2);

  // If the alert can't be sent, the child must NOT see "sent". Tap again once the connection is back.
  await expect(kid.getByTestId("kid")).toBeVisible({ timeout: 6000 });
  await kid.evaluate(() => localStorage.setItem("sh-mock-fail", "1"));
  await kid.locator('button[data-kind="grownup"]').click();
  await expect(kid.getByTestId("failed")).toBeVisible();
  await expect(teacher.getByTestId("alert")).toHaveCount(2);
  await kid.evaluate(() => localStorage.removeItem("sh-mock-fail"));
  await kid.getByTestId("failed").click({ timeout: 1500 }).catch(() => {}); // or the automatic retry got there first
  await expect(kid.getByTestId("sent")).toBeVisible();
  await expect(teacher.getByTestId("alert")).toHaveCount(3, { timeout: 3000 });
  await expect(teacher.getByTestId("alert").first()).toHaveAttribute("data-kind", "grownup");
});

test("a device that lost its place in the room goes back to setup with a message", async ({ context }) => {
  const teacher = await phone(context, "adult1");
  const code = await createRoom(teacher, "TA-1");
  const kid = await phone(context, "kid1");
  await joinRoom(kid, code, "kid", "K-1");
  await expect(kid.getByTestId("kid")).toBeVisible();
  await kid.evaluate(() => {
    const db = JSON.parse(localStorage.getItem("sh-mock-db")!);
    db.members = db.members.filter((m: { user_id: string }) => m.user_id !== "kid1");
    localStorage.setItem("sh-mock-db", JSON.stringify(db));
  });
  await kid.reload();
  await expect(kid.getByTestId("setup")).toBeVisible();
  await expect(kid.getByTestId("notice")).toBeVisible();
  await expect(kid.locator("button.big")).toHaveCount(0);
});

test("holding the hidden corner for 3 seconds lets a grown-up change the child's device", async ({ context }) => {
  const teacher = await phone(context, "adult1");
  const code = await createRoom(teacher, "TA-1");
  const kid = await phone(context, "kid1");
  await joinRoom(kid, code, "kid", "K-1");
  await expect(kid.getByTestId("kid")).toBeVisible();
  await kid.mouse.move(10, 10);
  await kid.mouse.down();
  await kid.waitForTimeout(1000);
  await expect(kid.getByTestId("kid")).toBeVisible(); // a short hold does nothing
  await kid.waitForTimeout(2400);
  await kid.mouse.up();
  await expect(kid.getByTestId("setup")).toBeVisible();
});

test("10 wrong guesses lock a phone out", async ({ context }) => {
  const p = await phone(context, "guesser");
  await p.getByTestId("choose-join").click();
  for (let i = 0; i < 10; i++) {
    await p.getByTestId("code").fill("QQQQ" + (10 + i));
    await p.getByTestId("alias").fill("X");
    await p.getByTestId("join").click();
    await expect(p.getByTestId("error")).toContainText("didn't work");
  }
  await p.getByTestId("code").fill("QQQQ99");
  await p.getByTestId("join").click();
  await expect(p.getByTestId("error")).toContainText("Too many");
});

test("alias box stops at 12 characters and asks for no real names", async ({ context }) => {
  const p = await phone(context, "adult1");
  await p.getByTestId("choose-create").click();
  await p.getByTestId("alias").fill("ABCDEFGHIJKLMNOP");
  expect((await p.getByTestId("alias").inputValue()).length).toBe(12);
  await expect(p.getByText("Please do not use real names")).toBeVisible();
});
