import { useEffect, useState } from "react";
import { currentPush, enablePush, pushSupported, VAPID_PUBLIC_KEY } from "./push";
import type { Backend } from "./types";

type State = "checking" | "off" | "saving" | "on" | "denied" | "unsupported" | "failed";

// The "Turn on alerts" control on the adult screen. Hidden until the app has a push key.
export function AlertsSetting({ backend, roomId }: { backend: Backend; roomId: string }) {
  const [state, setState] = useState<State>("checking");

  useEffect(() => {
    if (!VAPID_PUBLIC_KEY) return;
    let live = true;
    const set = (s: State) => { if (live) setState(s); };
    if (!pushSupported()) set("unsupported");
    else if (Notification.permission === "denied") set("denied");
    else currentPush().then(async (sub) => {
      if (!sub) return set("off");
      await backend.savePush(roomId, sub); // keep the saved copy fresh, for example after changing rooms
      set("on");
    }).catch(() => set("failed"));
    return () => { live = false; };
  }, [backend, roomId]);

  if (!VAPID_PUBLIC_KEY || state === "checking") return null;

  async function turnOn() {
    setState("saving");
    try {
      const sub = await enablePush();
      if (sub === "denied") return setState(Notification.permission === "denied" ? "denied" : "off");
      await backend.savePush(roomId, sub);
      setState("on");
    } catch { setState("failed"); }
  }

  return (
    <div className="push" data-testid="push" data-state={state}>
      {(state === "off" || state === "saving" || state === "failed") && (
        <button className="push-on" data-testid="push-on" disabled={state === "saving"} onClick={turnOn}>
          {state === "saving" ? "Turning on..." : "Turn on alerts"}
        </button>
      )}
      {state === "failed" && <p className="error" role="alert">Alerts could not be turned on. Check the connection and try again.</p>}
      {state === "on" && <p className="small">Alerts are on for this phone.</p>}
      {state === "denied" && <p className="warn">Notifications are blocked. Allow them for Silent Help in this phone's settings.</p>}
      {state === "unsupported" && <p className="small">This phone can't get lock-screen alerts here. On iPhone, add Silent Help to the Home Screen and open it from there.</p>}
    </div>
  );
}
