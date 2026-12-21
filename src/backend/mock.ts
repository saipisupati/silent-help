import type { AlertRow, Backend, HelpKind, Location, Member, Role } from "../types";

// A FAKE server that lives in the browser's storage. Used ONLY by automated tests (VITE_BACKEND=mock).
// Several browser tabs in one test share it, which lets a test play "kid phone" and "teacher phone" at once.
// It copies the rules loosely. The real rules are proven by supabase/rules-test.sql, not by this.
const KEY = "sh-mock-db";
interface DB {
  rooms: { id: string; code: string }[];
  members: { room_id: string; user_id: string; role: Role; alias: string }[];
  alerts: AlertRow[];
  attempts: Record<string, number>;
  subs?: Record<string, { roomId: string; endpoint: string }>;
}
const read = (): DB => JSON.parse(localStorage.getItem(KEY) ?? '{"rooms":[],"members":[],"alerts":[],"attempts":{}}');
const write = (db: DB) => localStorage.setItem(KEY, JSON.stringify(db));
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const makeCode = () => Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * 31)]).join("");

export function createMockBackend(userId: string): Backend {
  return {
    async me() { return userId; },

    async createRoom(alias) {
      const db = read();
      const room = { id: uid(), code: makeCode() };
      db.rooms.push(room);
      db.members.push({ room_id: room.id, user_id: userId, role: "adult", alias });
      write(db);
      return { roomId: room.id, code: room.code };
    },

    async joinRoom(code, role, alias) {
      const db = read();
      if ((db.attempts[userId] ?? 0) >= 10) throw new Error("too_many_tries");
      const room = db.rooms.find((r) => r.code === code.trim().toUpperCase());
      if (!room) { db.attempts[userId] = (db.attempts[userId] ?? 0) + 1; write(db); return null; }
      db.members = db.members.filter((m) => !(m.room_id === room.id && m.user_id === userId));
      db.members.push({ room_id: room.id, user_id: userId, role, alias });
      write(db);
      return { roomId: room.id };
    },

    async isMember(roomId) {
      return read().members.some((m) => m.room_id === roomId && m.user_id === userId);
    },

    async sendAlert(roomId, kind: HelpKind) {
      if (localStorage.getItem("sh-mock-fail") === "1") throw new Error("network down (test)");
      const db = read();
      if (!db.members.some((m) => m.room_id === roomId && m.user_id === userId && m.role === "kid")) throw new Error("not a kid device");
      db.alerts.push({ id: uid(), roomId, kidUserId: userId, kind, createdAt: new Date().toISOString(), claimedBy: null, claimedAt: null });
      write(db);
    },

    async claimAlert(alertId) {
      // Take turns across browser tabs, like the real database does for a claim.
      return navigator.locks.request("sh-mock-claim", async () => {
        const db = read();
        const a = db.alerts.find((x) => x.id === alertId);
        const isAdult = a && db.members.some((m) => m.room_id === a.roomId && m.user_id === userId && m.role === "adult");
        if (!a || !isAdult || a.claimedBy) return false;
        a.claimedBy = userId; a.claimedAt = new Date().toISOString();
        write(db);
        return true;
      });
    },

    async setLocation(alertId, location: Location) {
      const db = read();
      const a = db.alerts.find((x) => x.id === alertId);
      if (!a || a.claimedBy !== userId || a.resolvedAt) return false;
      a.location = location;
      write(db);
      return true;
    },

    async resolveAlert(alertId) {
      const db = read();
      const a = db.alerts.find((x) => x.id === alertId);
      if (!a || a.claimedBy !== userId || a.resolvedAt) return false;
      a.resolvedAt = new Date().toISOString();
      write(db);
      return true;
    },

    async savePush(roomId, s) {
      const db = read();
      if (!db.members.some((m) => m.room_id === roomId && m.user_id === userId && m.role === "adult")) throw new Error("not an adult in this room");
      db.subs = { ...db.subs, [userId]: { roomId, endpoint: s.endpoint } };
      write(db);
    },

    async removePush() {
      const db = read();
      if (db.subs) delete db.subs[userId];
      write(db);
    },

    async listAlerts(roomId) {
      const db = read();
      if (!db.members.some((m) => m.room_id === roomId && m.user_id === userId)) return [];
      return db.alerts.filter((a) => a.roomId === roomId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20);
    },

    async listMembers(roomId): Promise<Member[]> {
      const db = read();
      if (!db.members.some((m) => m.room_id === roomId && m.user_id === userId)) return [];
      return db.members.filter((m) => m.room_id === roomId).map((m) => ({ userId: m.user_id, role: m.role, alias: m.alias }));
    },

    subscribe(_roomId, onChange) {
      const onStorage = (e: StorageEvent) => { if (e.key === KEY) onChange(); };
      window.addEventListener("storage", onStorage);
      const poll = window.setInterval(onChange, 400);
      return () => { window.removeEventListener("storage", onStorage); window.clearInterval(poll); };
    },
  };
}

// Test helper: pretend a phone lost its membership.
export function mockForget(userId: string) {
  const db = read();
  db.members = db.members.filter((m) => m.user_id !== userId);
  write(db);
}
