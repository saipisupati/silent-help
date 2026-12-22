import { test, expect, type Page } from "@playwright/test";
import { createRoom, phone } from "./helpers";

// The test browser has no real push service, so the phone's notification features are faked here.
async function fakePhone(page: Page, answer: "granted" | "denied") {
  await page.addInitScript((answer) => {
    let permission: NotificationPermission = (sessionStorage.getItem("perm") as NotificationPermission) ?? "default";
    Object.defineProperty(Notification, "permission", { get: () => permission });
    Notification.requestPermission = async () => { permission = answer; sessionStorage.setItem("perm", answer); return answer; };
    const sub = { toJSON: () => ({ endpoint: "https://push.example.invalid/abc", keys: { p256dh: "k", auth: "a" } }) };
    PushManager.prototype.subscribe = async () => { sessionStorage.setItem("subbed", "1"); return sub as unknown as PushSubscription; };
    PushManager.prototype.getSubscription = async () => (sessionStorage.getItem("subbed") ? (sub as unknown as PushSubscription) : null);
  }, answer);
}
const saved = (p: Page) => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem("sh-mock-db") ?? "{}").subs ?? {}));

test("turn on alerts saves one subscription, stays on after reload, and leaving removes it", async ({ context }) => {
  const teacher = await context.newPage();
  await fakePhone(teacher, "granted");
  await teacher.goto("/?phone=adult1");
  await createRoom(teacher, "TA-1");
  expect(await saved(teacher)).toHaveLength(0);

  await teacher.getByTestId("push-on").click();
  await expect(teacher.getByText("Alerts are on for this phone.")).toBeVisible();
  expect(await saved(teacher)).toHaveLength(1);

  await teacher.reload();
  await expect(teacher.getByText("Alerts are on for this phone.")).toBeVisible();
  expect(await saved(teacher)).toHaveLength(1);

  await teacher.getByTestId("leave").click();
  await expect.poll(async () => (await saved(teacher)).length).toBe(0);
});

test("saying no shows how to fix it and saves nothing", async ({ context }) => {
  const teacher = await context.newPage();
  await fakePhone(teacher, "denied");
  await teacher.goto("/?phone=adult1");
  await createRoom(teacher, "TA-1");
  await teacher.getByTestId("push-on").click();
  await expect(teacher.getByText("Notifications are blocked.")).toBeVisible();
  expect(await saved(teacher)).toHaveLength(0);
});

test("a phone without push support says so and the rest of the screen still works", async ({ context }) => {
  await context.addInitScript(() => { delete (window as { PushManager?: unknown }).PushManager; });
  const teacher = await phone(context, "adult1");
  await createRoom(teacher, "TA-1");
  await expect(teacher.getByTestId("push")).toHaveAttribute("data-state", "unsupported");
  await expect(teacher.getByTestId("empty")).toBeVisible();
});

test("a push shows only the alias and 'needs help'", async ({ context, page }) => {
  await context.grantPermissions(["notifications"]);
  const cdp = await context.newCDPSession(page);
  let registrationId = "";
  cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => { registrationId = e.registrations[0]?.registrationId ?? registrationId; });
  await cdp.send("ServiceWorker.enable");
  await page.goto("/?phone=adult1");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => registrationId).not.toBe("");
  await cdp.send("ServiceWorker.deliverPushMessage", {
    origin: "http://localhost:4173", registrationId, data: JSON.stringify({ alertId: "a1", alias: "K-1" }),
  });
  await expect.poll(() => page.evaluate(async () => {
    const list = await (await navigator.serviceWorker.ready).getNotifications();
    return list.map((n) => [n.title, n.body]);
  })).toEqual([["K-1 needs help", ""]]);
});
