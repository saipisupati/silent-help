import { useEffect, useRef, useState, type ReactNode } from "react";
import { sendAlert, type HelpKind } from "./alerts";

// No visible words anywhere on this screen. Each button has its own color AND its own picture,
// so it still works for a child who can't tell colors apart. aria-labels are for screen readers
// and for adults setting the device up, and are not shown.
const BUTTONS: { kind: HelpKind; label: string; icon: ReactNode }[] = [
  {
    kind: "space",
    label: "I need space",
    // Two figures with arrows pointing apart
    icon: (
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="16" cy="40" r="11" /><rect x="5" y="54" width="22" height="34" rx="9" />
        <circle cx="104" cy="40" r="11" /><rect x="93" y="54" width="22" height="34" rx="9" />
        <path d="M40 66 H80 M40 66 l11 -11 M40 66 l11 11 M80 66 l-11 -11 M80 66 l-11 11" className="stroke" />
      </svg>
    ),
  },
  {
    kind: "grownup",
    label: "I need a grown-up",
    // A tall figure next to a small one
    icon: (
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="42" cy="26" r="15" /><rect x="24" y="46" width="36" height="58" rx="14" />
        <circle cx="90" cy="62" r="10" /><rect x="80" y="76" width="20" height="28" rx="8" />
      </svg>
    ),
  },
  {
    kind: "upset",
    label: "I'm getting upset",
    // A face with a wavy mouth and furrowed brows
    icon: (
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="46" className="ring" />
        <circle cx="42" cy="52" r="5" /><circle cx="78" cy="52" r="5" />
        <path d="M30 36 L50 42 M90 36 L70 42" className="stroke" />
        <path d="M38 84 q8 -10 14 0 t14 0 t14 0" className="stroke" />
      </svg>
    ),
  },
];

const SENT_SCREEN_MS = 4000;

export function KidScreen() {
  const [sent, setSent] = useState<HelpKind | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function tap(kind: HelpKind) {
    if (sent) return; // ignore extra taps so one tap is one alert
    setSent(kind);
    void sendAlert(kind);
    timer.current = window.setTimeout(() => setSent(null), SENT_SCREEN_MS);
  }

  if (sent) {
    return (
      <main className="sent" data-testid="sent" role="status" aria-label="Sent">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="50" className="ring" />
          <path d="M34 62 L53 80 L88 42" className="stroke" />
        </svg>
      </main>
    );
  }

  return (
    <main className="kid" data-testid="kid">
      {BUTTONS.map((b) => (
        <button key={b.kind} className={`big ${b.kind}`} aria-label={b.label} data-kind={b.kind} onClick={() => tap(b.kind)}>
          {b.icon}
        </button>
      ))}
    </main>
  );
}
