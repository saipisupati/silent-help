import { test, expect, type Page } from "@playwright/test";
import { mockAlertCount, seedKid } from "./helpers";

// Fake devices: a small old phone, a normal phone, a tablet, and a phone on its side.
const SCREENS = [
  { name: "small phone", width: 320, height: 568 },
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "phone sideways", width: 844, height: 390 },
];

async function open(page: Page, width = 390, height = 844) {
  await seedKid(page);
  await page.setViewportSize({ width, height });
  await page.goto("/?phone=kid1");
  await expect(page.getByTestId("kid")).toBeVisible();
}

for (const s of SCREENS) {
  test.describe(s.name, () => {
    test("three big buttons, no reading, no scrolling", async ({ page }) => {
      await open(page, s.width, s.height);
      const buttons = page.locator("button.big");
      await expect(buttons).toHaveCount(3);
      for (let i = 0; i < 3; i++) {
        const box = (await buttons.nth(i).boundingBox())!;
        expect(box.width, `button ${i} width`).toBeGreaterThanOrEqual(96);
        expect(box.height, `button ${i} height`).toBeGreaterThanOrEqual(96);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(s.width);
        expect(box.y + box.height).toBeLessThanOrEqual(s.height);
      }
      expect(await page.evaluate(() => document.body.innerText.trim())).toBe("");
      const overflow = await page.evaluate(() => ({
        x: document.documentElement.scrollWidth > innerWidth,
        y: document.documentElement.scrollHeight > innerHeight,
      }));
      expect(overflow).toEqual({ x: false, y: false });
    });

    test("one tap sends, shows calm confirmation, then returns", async ({ page }) => {
      await open(page, s.width, s.height);
      await page.locator('button[data-kind="space"]').click();
      await expect(page.getByTestId("sent")).toBeVisible();
      await expect(page.getByTestId("kid")).toBeVisible({ timeout: 6000 });
      expect(await mockAlertCount(page)).toBe(1);
    });
  });
}

test("each of the three buttons sends its own kind of alert", async ({ page }) => {
  await open(page);
  for (const kind of ["space", "grownup", "upset"]) {
    await page.locator(`button[data-kind="${kind}"]`).click();
    await expect(page.getByTestId("sent")).toBeVisible();
    await expect(page.getByTestId("kid")).toBeVisible({ timeout: 6000 });
  }
  const kinds = await page.evaluate(() => JSON.parse(localStorage.getItem("sh-mock-db")!).alerts.map((a: { kind: string }) => a.kind));
  expect(kinds).toEqual(["space", "grownup", "upset"]);
});

test("the three buttons look different without color (each has its own picture)", async ({ page }) => {
  await open(page);
  const shapes = await page.locator("button.big svg").evaluateAll((els) => els.map((e) => e.innerHTML));
  expect(new Set(shapes).size).toBe(3);
});

test("a second tap during the confirmation does nothing", async ({ page }) => {
  await open(page);
  await page.locator('button[data-kind="space"]').click();
  await expect(page.getByTestId("sent")).toBeVisible();
  await page.getByTestId("sent").click({ force: true });
  await page.waitForTimeout(300);
  expect(await mockAlertCount(page)).toBe(1);
});

test("buttons have names for screen readers and adults", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("button", { name: "I need space" })).toBeVisible();
  await expect(page.getByRole("button", { name: "I need a grown-up" })).toBeVisible();
  await expect(page.getByRole("button", { name: "I'm getting upset" })).toBeVisible();
});

test("installable: manifest, icons, and offline service worker", async ({ page, context }) => {
  await open(page);
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.name).toBe("Silent Help");
  for (const icon of manifest.icons) expect((await page.request.get("/" + icon.src)).ok(), icon.src).toBe(true);
  expect((await page.request.get("/apple-touch-icon.png")).ok()).toBe(true);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId("kid")).toBeVisible();
  await context.setOffline(false);
});
