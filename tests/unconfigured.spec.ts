import { test, expect } from "@playwright/test";

// A build with no server settings must say so. It must never show working-looking buttons that send nothing.
test("an app with no server settings refuses to pretend", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("silenthelp.device", JSON.stringify({ roomId: "r1", code: "ABC234", role: "kid", alias: "K-1" }));
  });
  await page.goto("http://localhost:4174/");
  await expect(page.getByTestId("not-configured")).toBeVisible();
  await expect(page.locator("button.big")).toHaveCount(0);
});
