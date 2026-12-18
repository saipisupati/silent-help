// The three things a child can ask for. These are the only values that ever leave the kid screen.
export type HelpKind = "space" | "grownup" | "upset";

// Milestone 1: no network yet. Milestone 2 will replace the body with a call to the shared room.
export async function sendAlert(kind: HelpKind): Promise<void> {
  if (typeof navigator.vibrate === "function") navigator.vibrate(30);
  console.debug("alert (local only)", kind);
}
