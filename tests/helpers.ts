import type { Page } from "@playwright/test";

// Puts a child's device that has ALREADY joined a room into the fake server, so kid-screen tests can start there.
export async function seedKid(page: Page, phone = "kid1") {
  await page.addInitScript((phone) => {
    if (localStorage.getItem("sh-mock-db")) return;
    localStorage.setItem("sh-mock-db", JSON.stringify({
      rooms: [{ id: "r1", code: "ABC234" }],
      members: [{ room_id: "r1", user_id: phone, role: "kid", alias: "K-1" }],
      alerts: [], attempts: {},
    }));
    localStorage.setItem("silenthelp.device." + phone, JSON.stringify({ roomId: "r1", code: "ABC234", role: "kid", alias: "K-1" }));
  }, phone);
}

export const mockAlertCount = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("sh-mock-db") ?? "{}").alerts?.length ?? 0);
