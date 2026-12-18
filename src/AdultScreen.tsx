import { useEffect, useRef, useState } from "react";
import { KindIcon } from "./icons";
import type { AlertRow, Backend, Device } from "./types";

const LABEL = { space: "needs space", grownup: "needs a grown-up", upset: "is getting upset" } as const;

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

export function AdultScreen({ backend, device, onLeave }: { backend: Backend; device: Device; onLeave: () => void }) {
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [aliases, setAliases] = useState<Record<string, string>>({});
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(Date.now());
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    let stopped = false;
    async function refresh() {
      try {
        const [a, m] = await Promise.all([backend.listAlerts(device.roomId), backend.listMembers(device.roomId)]);
        if (stopped) return;
        setAliases(Object.fromEntries(m.map((x) => [x.userId, x.alias])));
        setAlerts(a);
        setOnline(true);
        // Buzz for alerts that arrive while this screen is open (not for ones already there when it opened).
        if (seen.current === null) seen.current = new Set(a.map((x) => x.id));
        else {
          const fresh = a.filter((x) => !seen.current!.has(x.id));
          fresh.forEach((x) => seen.current!.add(x.id));
          if (fresh.length && typeof navigator.vibrate === "function") navigator.vibrate([200, 100, 200]);
        }
      } catch { if (!stopped) setOnline(false); }
    }
    void refresh();
    const stop = backend.subscribe(device.roomId, () => void refresh());
    const tick = window.setInterval(() => setNow(Date.now()), 15000);
    return () => { stopped = true; stop(); window.clearInterval(tick); };
  }, [backend, device.roomId]);

  return (
    <main className="adult" data-testid="adult">
      <header>
        <div>
          <div className="small">Room code</div>
          <div className="code-small" data-testid="room-code">{device.code}</div>
        </div>
        <div className="right">
          <div className="small">You are {device.alias}</div>
          <button className="link" data-testid="leave" onClick={onLeave}>Switch device</button>
        </div>
      </header>

      {!online && <p className="warn" data-testid="offline">No connection. New alerts may not show up until it comes back.</p>}

      {alerts.length === 0 ? (
        <p className="empty" data-testid="empty">No alerts. This screen updates by itself.</p>
      ) : (
        <ul className="alerts" data-testid="alerts">
          {alerts.map((a) => (
            <li key={a.id} className={`alert ${a.kind}`} data-testid="alert" data-kind={a.kind}>
              <span className="chip"><KindIcon kind={a.kind} /></span>
              <span className="what"><strong>{aliases[a.kidUserId] ?? "Child"}</strong> {LABEL[a.kind]}</span>
              <span className="when">{ago(a.createdAt, now)}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
