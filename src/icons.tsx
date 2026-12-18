import type { HelpKind } from "./types";

// Pictures only. No words. Shared by the kid screen and the adult alert list.
export function KindIcon({ kind }: { kind: HelpKind }) {
  if (kind === "space")
    return (
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="16" cy="40" r="11" /><rect x="5" y="54" width="22" height="34" rx="9" />
        <circle cx="104" cy="40" r="11" /><rect x="93" y="54" width="22" height="34" rx="9" />
        <path d="M40 66 H80 M40 66 l11 -11 M40 66 l11 11 M80 66 l-11 -11 M80 66 l-11 11" className="stroke" />
      </svg>
    );
  if (kind === "grownup")
    return (
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="42" cy="26" r="15" /><rect x="24" y="46" width="36" height="58" rx="14" />
        <circle cx="90" cy="62" r="10" /><rect x="80" y="76" width="20" height="28" rx="8" />
      </svg>
    );
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="46" className="ring" />
      <circle cx="42" cy="52" r="5" /><circle cx="78" cy="52" r="5" />
      <path d="M30 36 L50 42 M90 36 L70 42" className="stroke" />
      <path d="M38 84 q8 -10 14 0 t14 0 t14 0" className="stroke" />
    </svg>
  );
}

export const CheckIcon = () => (
  <svg viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="50" className="ring" />
    <path d="M34 62 L53 80 L88 42" className="stroke" />
  </svg>
);

// "Not sent, tap to try again": a circular arrow.
export const RetryIcon = () => (
  <svg viewBox="0 0 120 120" aria-hidden="true">
    <path d="M92 40 A40 40 0 1 0 98 66" className="stroke" />
    <path d="M96 18 V42 H72" className="stroke" />
  </svg>
);
