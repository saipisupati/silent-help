import { useCallback, useEffect, useRef, useState } from "react";
import { AlertsSetting } from "./AlertsSetting";
import { KindIcon } from "./icons";
import type { AlertRow, Backend, Device, Location, Member } from "./types";

const ESCALATE_MS = 30_000; // an unclaimed alert is repeated every 30 seconds
const TICK_MS = 5_000;
const LABEL = { space: "needs space", grownup: "needs a grown-up", upset: "is getting upset" } as const;
const LOCATIONS: { id: Location; label: string }[] = [
  { id: "hallway", label: "Hallway" },
  { id: "back", label: "Back of room" },
  { id: "here", label: "Staying here" },
];
const LOC_LABEL: Record<Location, string> = { hallway: "Hallway", back: "Back of room", here: "Staying here" };

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}
const buzz = (pattern: number | number[]) => { if (typeof navigator.vibrate === "function") navigator.vibrate(pattern); };

export function AdultScreen({ backend, device, onLeave }: { backend: Backend; device: Device; onLeave: () => void }) {
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [meId, setMeId] = useState("");
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const alertsRef = useRef<AlertRow[]>([]);
  alertsRef.current = alerts;
  const lastBuzz = useRef<Record<string, number>>({});
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const [a, m] = await Promise.all([backend.listAlerts(device.roomId), backend.listMembers(device.roomId)]);
      if (!mounted.current) return;
      setMembers(m);
      setAlerts(a);
      setOnline(true);
      // Buzz once for each alert that arrives while this screen is open (not for ones already there on open).
      if (seen.current === null) seen.current = new Set(a.map((x) => x.id));
      else {
        const fresh = a.filter((x) => !seen.current!.has(x.id));
        fresh.forEach((x) => seen.current!.add(x.id));
        if (fresh.length) buzz([200, 100, 200]);
      }
    } catch { if (mounted.current) setOnline(false); }
  }, [backend, device.roomId]);

  useEffect(() => {
    mounted.current = true;
    backend.me().then((id) => { if (mounted.current) setMeId(id); }, () => {});
    void refresh();
    const stop = backend.subscribe(device.roomId, () => void refresh());
    // Every few seconds: update the clock, and buzz again for alerts nobody has claimed for 30 seconds.
    const tick = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      for (const a of alertsRef.current) {
        if (a.claimedBy || a.resolvedAt) continue;
        const created = Date.parse(a.createdAt);
        const last = lastBuzz.current[a.id] ?? created;
        if (t - created >= ESCALATE_MS && t - last >= ESCALATE_MS) {
          lastBuzz.current[a.id] = t;
          buzz([300, 150, 300, 150, 300]);
        }
      }
    }, TICK_MS);
    return () => { mounted.current = false; stop(); window.clearInterval(tick); };
  }, [backend, device.roomId, refresh]);

  const alias = (id: string | null) => (id ? members.find((m) => m.userId === id)?.alias ?? "A grown-up" : "");

  async function act(id: string, fn: () => Promise<unknown>) {
    setError(""); setBusy(id);
    try { await fn(); } catch { setError("That didn't go through. Check the connection and try again."); }
    setBusy(null);
    await refresh();
  }

  // Unclaimed first, then in progress, then finished. Newest first inside each group.
  const group = (a: AlertRow) => (a.resolvedAt ? 2 : a.claimedBy ? 1 : 0);
  const sorted = [...alerts].sort((x, y) => group(x) - group(y) || y.createdAt.localeCompare(x.createdAt));

  // Teammate status: who is free, and who is with which child.
  const busyWith = new Map<string, AlertRow>();
  for (const a of alerts) if (a.claimedBy && !a.resolvedAt) busyWith.set(a.claimedBy, a);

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

      <ul className="team" data-testid="team">
        {members.filter((m) => m.role === "adult").map((m) => {
          const a = busyWith.get(m.userId);
          const kid = a ? alias(a.kidUserId) : "";
          return (
            <li key={m.userId} className={a ? "busy" : "free"} data-testid="teammate">
              <strong>{m.alias}</strong>{" "}
              {a ? `with ${kid || "a child"}${a.location ? ` (${LOC_LABEL[a.location]})` : ""}` : "free"}
            </li>
          );
        })}
      </ul>

      <AlertsSetting backend={backend} roomId={device.roomId} />

      {!online && <p className="warn" data-testid="offline">No connection. New alerts may not show up until it comes back.</p>}
      {error && <p className="error" role="alert" data-testid="error">{error}</p>}

      {alerts.length === 0 ? (
        <p className="empty" data-testid="empty">No alerts. This screen updates by itself.</p>
      ) : (
        <ul className="alerts" data-testid="alerts">
          {sorted.map((a) => {
            const unclaimed = !a.claimedBy && !a.resolvedAt;
            const escalated = unclaimed && now - Date.parse(a.createdAt) >= ESCALATE_MS;
            const mine = a.claimedBy === meId && meId !== "";
            const finished = !!a.resolvedAt;
            return (
              <li key={a.id} className={`alert ${a.kind}${escalated ? " escalated" : ""}${finished ? " finished" : ""}`}
                  data-testid="alert" data-kind={a.kind} data-state={finished ? "finished" : unclaimed ? "open" : "claimed"}>
                <span className="chip"><KindIcon kind={a.kind} /></span>
                <span className="what">
                  <strong>{alias(a.kidUserId) || "Child"}</strong> {LABEL[a.kind]}
                  {escalated && <span className="alarm" data-testid="escalated"> Nobody has this yet</span>}
                  {a.claimedBy && !finished && (
                    <span className="status" data-testid="status">{mine ? "You have it" : `${alias(a.claimedBy)} has it`}{a.location ? ` · ${LOC_LABEL[a.location]}` : ""}</span>
                  )}
                  {finished && <span className="status" data-testid="status">Handled by {mine ? "you" : alias(a.claimedBy)}{a.location ? ` · ${LOC_LABEL[a.location]}` : ""}</span>}
                </span>
                <span className="when">{ago(a.createdAt, now)}</span>

                {unclaimed && (
                  <button className="claim" data-testid="claim" disabled={busy === a.id} onClick={() => act(a.id, () => backend.claimAlert(a.id))}>
                    I've got it
                  </button>
                )}

                {mine && !finished && (
                  <div className="mine">
                    <div className="locs" role="group" aria-label="Where are you taking them?">
                      {LOCATIONS.map((l) => (
                        <button key={l.id} className={`loc${a.location === l.id ? " on" : ""}`} data-testid={`loc-${l.id}`} aria-pressed={a.location === l.id}
                          disabled={busy === a.id} onClick={() => act(a.id, () => backend.setLocation(a.id, l.id))}>{l.label}</button>
                      ))}
                    </div>
                    <button className="done" data-testid="done" disabled={busy === a.id} onClick={() => act(a.id, () => backend.resolveAlert(a.id))}>Done</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
