import type { PushSub } from "./push";

export type HelpKind = "space" | "grownup" | "upset";
export type Role = "adult" | "kid";
export type Location = "hallway" | "back" | "here";

// What this phone remembers about itself between visits. Aliases only, never real names.
export interface Device {
  roomId: string;
  code: string;
  role: Role;
  alias: string;
}

export interface AlertRow {
  id: string;
  roomId: string;
  kidUserId: string;
  kind: HelpKind;
  createdAt: string;
  claimedBy: string | null;
  claimedAt: string | null;
  location?: Location | null;
  resolvedAt?: string | null;
}

export interface Member {
  userId: string;
  role: Role;
  alias: string;
}

// Everything the screens need from the server. Two versions exist:
// a real one (Supabase) and a fake one used only by automated tests.
export interface Backend {
  me(): Promise<string>;
  createRoom(alias: string): Promise<{ roomId: string; code: string }>;
  /** Returns null when the code is wrong. Throws Error("too_many_tries") when guessing too much. */
  joinRoom(code: string, role: Role, alias: string): Promise<{ roomId: string } | null>;
  isMember(roomId: string): Promise<boolean>;
  sendAlert(roomId: string, kind: HelpKind): Promise<void>;
  /** True if THIS phone won the claim. False if another adult already has it. */
  claimAlert(alertId: string): Promise<boolean>;
  setLocation(alertId: string, location: Location): Promise<boolean>;
  resolveAlert(alertId: string): Promise<boolean>;
  /** Adults only. One saved subscription per phone; saving again replaces it. */
  savePush(roomId: string, sub: PushSub): Promise<void>;
  removePush(): Promise<void>;
  listAlerts(roomId: string): Promise<AlertRow[]>;
  listMembers(roomId: string): Promise<Member[]>;
  /** Calls onChange whenever something in the room may have changed. Returns a stop function. */
  subscribe(roomId: string, onChange: () => void): () => void;
}
