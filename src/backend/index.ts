import type { Backend } from "../types";
import { createMockBackend } from "./mock";
import { createSupabaseBackend } from "./supabase";

// In a test build each browser tab is a different "phone", picked with ?phone=name in the address.
export const MOCK = import.meta.env.VITE_BACKEND === "mock";
export const PHONE_ID = MOCK ? new URLSearchParams(location.search).get("phone") ?? "p1" : "";

// Returns null when the app has no server settings. Screens then say so out loud, and never pretend to work.
export function getBackend(): Backend | null {
  if (MOCK) return createMockBackend(PHONE_ID);
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_KEY;
  if (!url || !key) return null;
  return createSupabaseBackend(url, key);
}
