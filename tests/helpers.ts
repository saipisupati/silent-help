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

import type { BrowserContext } from "@playwright/test";

// Each browser tab is one "phone" (?phone=name). Tabs share a fake server, so tabs can talk to each other.
export const phone = async (context: BrowserContext, name: string) => {
  const p = await context.newPage();
  await p.goto(`/?phone=${name}`);
  return p;
};

export async function createRoom(p: Page, alias: string) {
  await p.getByTestId("choose-create").click();
  await p.getByTestId("alias").fill(alias);
  await p.getByTestId("create").click();
  const code = (await p.getByTestId("room-code").innerText()).trim();
  await p.getByTestId("continue").click();
  return code;
}

export async function joinRoom(p: Page, code: string, role: "adult" | "kid", alias: string) {
  await p.getByTestId("choose-join").click();
  await p.getByTestId("code").fill(code);
  await p.getByTestId(role === "kid" ? "role-kid" : "role-adult").check();
  await p.getByTestId("alias").fill(alias);
  await p.getByTestId("join").click();
}

// A room with one teacher (TA-1), one aide (AIDE-2) and one child's device (K-1), all joined.
export async function classroom(context: BrowserContext) {
  const teacher = await phone(context, "adult1");
  const code = await createRoom(teacher, "TA-1");
  const kid = await phone(context, "kid1");
  await joinRoom(kid, code, "kid", "K-1");
  const aide = await phone(context, "adult2");
  await joinRoom(aide, code, "adult", "AIDE-2");
  await kid.getByTestId("kid").waitFor();
  await aide.getByTestId("adult").waitFor();
  return { teacher, aide, kid, code };
}
