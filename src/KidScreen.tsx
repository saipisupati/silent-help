import { useEffect, useRef, useState } from "react";
import { CheckIcon, ComingIcon, KindIcon, RetryIcon } from "./icons";
import type { HelpKind } from "./types";

// No visible words anywhere on this screen. Each button has its own color AND its own picture.
// aria-labels are for screen readers and adults setting the device up, and are not shown.
const BUTTONS: { kind: HelpKind; label: string }[] = [
  { kind: "space", label: "I need space" },
  { kind: "grownup", label: "I need a grown-up" },
  { kind: "upset", label: "I'm getting upset" },
];

const SENT_SCREEN_MS = 4000;
const AUTO_RETRY_MS = 3000;
const CORNER_HOLD_MS = 3000;

type State = { name: "idle" } | { name: "sent"; kind: HelpKind } | { name: "failed"; kind: HelpKind };

export function KidScreen({ onSend, onAdultExit, coming, onDismissComing }: {
  onSend: (kind: HelpKind) => Promise<void>;
  onAdultExit: () => void;
  /** Id of this child's alert that a grown-up has claimed, or null. */
  coming: string | null;
  onDismissComing: (alertId: string) => void;
}) {
  const [state, setState] = useState<State>({ name: "idle" });
  const timers = useRef<number[]>([]);
  const cornerTimer = useRef<number | undefined>(undefined);
  const stateRef = useRef(state);
  stateRef.current = state;

  const clearTimers = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = []; };
  useEffect(() => () => { clearTimers(); window.clearTimeout(cornerTimer.current); }, []);

  function attempt(kind: HelpKind, autoRetryLeft: number) {
    clearTimers();
    setState({ name: "sent", kind });
    if (typeof navigator.vibrate === "function") navigator.vibrate(30);
    onSend(kind).then(
      () => { timers.current.push(window.setTimeout(() => setState({ name: "idle" }), SENT_SCREEN_MS)); },
      () => {
        // The alert did NOT go out. Never leave the child thinking help is coming.
        clearTimers();
        setState({ name: "failed", kind });
        if (typeof navigator.vibrate === "function") navigator.vibrate([80, 60, 80]);
        if (autoRetryLeft > 0) timers.current.push(window.setTimeout(() => {
          if (stateRef.current.name === "failed") attempt(kind, autoRetryLeft - 1);
        }, AUTO_RETRY_MS));
      },
    );
  }

  const corner = (
    // Adults hold the top-left corner for 3 seconds to change this device's room. Invisible, no words.
    <div
      className="corner"
      data-testid="adult-corner"
      onPointerDown={() => { cornerTimer.current = window.setTimeout(onAdultExit, CORNER_HOLD_MS); }}
      onPointerUp={() => window.clearTimeout(cornerTimer.current)}
      onPointerLeave={() => window.clearTimeout(cornerTimer.current)}
      onPointerCancel={() => window.clearTimeout(cornerTimer.current)}
    />
  );

  if (state.name === "failed") {
    return (
      <>
        <button className="failed" data-testid="failed" aria-label="Not sent. Tap to try again" onClick={() => attempt(state.kind, 1)}>
          <RetryIcon />
        </button>
        {corner}
      </>
    );
  }

  if (coming) {
    // A grown-up has the alert. Calm blue, a grown-up walking toward a child. Tap to go back to the buttons.
    return (
      <>
        <button className="coming" data-testid="coming" aria-label="Help is coming" onClick={() => onDismissComing(coming)}>
          <ComingIcon />
        </button>
        {corner}
      </>
    );
  }

  if (state.name === "sent") {
    return (
      <>
        <main className="sent" data-testid="sent" role="status" aria-label="Sent"><CheckIcon /></main>
        {corner}
      </>
    );
  }

  return (
    <>
      <main className="kid" data-testid="kid">
        {BUTTONS.map((b) => (
          <button key={b.kind} className={`big ${b.kind}`} aria-label={b.label} data-kind={b.kind} onClick={() => attempt(b.kind, 1)}>
            <KindIcon kind={b.kind} />
          </button>
        ))}
      </main>
      {corner}
    </>
  );
}
