import { useEffect, useMemo, useRef, useState } from "react";
import { AdultScreen } from "./AdultScreen";
import { getBackend } from "./backend";
import { clearDevice, loadDevice, saveDevice } from "./device";
import { KidScreen } from "./KidScreen";
import { Setup } from "./Setup";
import type { Backend, Device, HelpKind } from "./types";

const SEND_TIMEOUT_MS = 8000;

export function App() {
  const backend = useMemo(() => getBackend(), []);
  const [device, setDevice] = useState<Device | null>(() => loadDevice());
  const [notice, setNotice] = useState<string | undefined>();
  const [checked, setChecked] = useState(false);

  // On start, make sure this phone is still a member of its room (a lost sign-in means it is not).
  useEffect(() => {
    if (!backend || !device) { setChecked(true); return; }
    let live = true;
    backend.isMember(device.roomId).then(
      (ok) => {
        if (!live) return;
        if (!ok) { clearDevice(); setDevice(null); setNotice("This device was signed out of its room. Join again with the room code."); }
        setChecked(true);
      },
      () => { if (live) setChecked(true); }, // offline: keep going, errors will show where they matter
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend]);

  if (!backend) {
    return (
      <main className="setup" data-testid="not-configured">
        <h1>Silent Help</h1>
        <p className="error">This copy of the app is not connected to its server, so it can't send or receive alerts. Ask whoever set it up to finish the setup.</p>
      </main>
    );
  }
  if (!checked) return <main className="setup" aria-busy="true" />;

  if (!device) {
    return <Setup backend={backend} notice={notice} onDone={(d) => { saveDevice(d); setNotice(undefined); setDevice(d); }} />;
  }

  // Leaving also removes this phone's saved alert address. If that fails (no connection), still leave.
  const leave = () => { void backend.removePush().catch(() => {}); clearDevice(); setDevice(null); };

  if (device.role === "kid") {
    return <KidApp backend={backend} device={device} onLeave={leave} />;
  }
  return <AdultScreen backend={backend} device={device} onLeave={leave} />;
}

// The child's device: sends alerts, and shows "help is coming" once a grown-up has claimed this child's alert.
function KidApp({ backend, device, onLeave }: { backend: Backend; device: Device; onLeave: () => void }) {
  const [coming, setComing] = useState<string | null>(null);
  const dismissed = useRef<string | null>(null);

  useEffect(() => {
    let live = true;
    async function refresh() {
      try {
        const me = await backend.me();
        const mine = (await backend.listAlerts(device.roomId)).filter((x) => x.kidUserId === me);
        const active = mine.find((x) => x.claimedBy && !x.resolvedAt && x.id !== dismissed.current);
        if (live) setComing(active ? active.id : null);
      } catch { /* offline: keep whatever the screen shows */ }
    }
    void refresh();
    const stop = backend.subscribe(device.roomId, () => void refresh());
    return () => { live = false; stop(); };
  }, [backend, device.roomId]);

  const send = (kind: HelpKind) =>
    Promise.race([
      backend.sendAlert(device.roomId, kind),
      new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("timeout")), SEND_TIMEOUT_MS)),
    ]);

  return (
    <KidScreen
      onSend={send}
      onAdultExit={onLeave}
      coming={coming}
      onDismissComing={(id) => { dismissed.current = id; setComing(null); }}
    />
  );
}
