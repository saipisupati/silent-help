import { createClient } from "@supabase/supabase-js";
import type { AlertRow, Backend, HelpKind, Location, Member, Role } from "../types";

// The real backend. Every write goes through the checked database actions (see supabase/schema.sql).
export function createSupabaseBackend(url: string, key: string): Backend {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });

  let session: Promise<string> | null = null;
  function me(): Promise<string> {
    if (!session) {
      session = (async () => {
        const { data } = await sb.auth.getSession();
        if (data.session) return data.session.user.id;
        const { data: made, error } = await sb.auth.signInAnonymously();
        if (error || !made.user) throw new Error(error?.message ?? "sign_in_failed");
        return made.user.id;
      })().catch((e) => {
        session = null; // try again next time
        throw e;
      });
    }
    return session;
  }

  return {
    me,

    async createRoom(alias) {
      await me();
      const { data, error } = await sb.rpc("create_room", { p_alias: alias });
      if (error) throw new Error(error.message);
      const row = Array.isArray(data) ? data[0] : data;
      return { roomId: row.room_id as string, code: row.code as string };
    },

    async joinRoom(code, role: Role, alias) {
      await me();
      const { data, error } = await sb.rpc("join_room", { p_code: code, p_role: role, p_alias: alias });
      if (error) throw new Error(/too many tries/i.test(error.message) ? "too_many_tries" : error.message);
      return data ? { roomId: data as string } : null;
    },

    async isMember(roomId) {
      const id = await me();
      const { data, error } = await sb.from("members").select("user_id").eq("room_id", roomId).eq("user_id", id);
      if (error) throw new Error(error.message);
      return (data?.length ?? 0) > 0;
    },

    async sendAlert(roomId, kind: HelpKind) {
      await me();
      const { error } = await sb.rpc("send_alert", { p_room: roomId, p_kind: kind });
      if (error) throw new Error(error.message);
    },

    async claimAlert(alertId) {
      await me();
      const { data, error } = await sb.rpc("claim_alert", { p_alert: alertId });
      if (error) throw new Error(error.message);
      return data === true;
    },

    async setLocation(alertId, location: Location) {
      await me();
      const { data, error } = await sb.rpc("set_alert_location", { p_alert: alertId, p_location: location });
      if (error) throw new Error(error.message);
      return data === true;
    },

    async resolveAlert(alertId) {
      await me();
      const { data, error } = await sb.rpc("resolve_alert", { p_alert: alertId });
      if (error) throw new Error(error.message);
      return data === true;
    },

    async savePush(roomId, s) {
      await me();
      const { error } = await sb.rpc("save_push_subscription", { p_room: roomId, p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth });
      if (error) throw new Error(error.message);
    },

    async removePush() {
      await me();
      const { error } = await sb.rpc("remove_push_subscription");
      if (error) throw new Error(error.message);
    },

    async listAlerts(roomId) {
      await me();
      const { data, error } = await sb
        .from("alerts")
        .select("id, room_id, kid_user_id, kind, created_at, claimed_by, claimed_at, location, resolved_at")
        .eq("room_id", roomId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw new Error(error.message);
      return (data ?? []).map(
        (r): AlertRow => ({
          id: r.id, roomId: r.room_id, kidUserId: r.kid_user_id, kind: r.kind as HelpKind,
          createdAt: r.created_at, claimedBy: r.claimed_by, claimedAt: r.claimed_at,
          location: (r.location as Location | null) ?? null, resolvedAt: r.resolved_at ?? null,
        }),
      );
    },

    async listMembers(roomId) {
      await me();
      const { data, error } = await sb.from("members").select("user_id, role, alias").eq("room_id", roomId);
      if (error) throw new Error(error.message);
      return (data ?? []).map((m): Member => ({ userId: m.user_id, role: m.role as Role, alias: m.alias }));
    },

    subscribe(roomId, onChange) {
      // Live updates. A slow check every 4 seconds backs it up in case the live connection drops.
      const channel = sb
        .channel(`room-${roomId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "alerts", filter: `room_id=eq.${roomId}` }, onChange)
        .subscribe();
      const poll = window.setInterval(onChange, 4000);
      return () => {
        window.clearInterval(poll);
        void sb.removeChannel(channel);
      };
    },
  };
}
