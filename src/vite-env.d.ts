/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_KEY?: string;
  /** Public half of the push key pair. Safe to be public. Without it the "Turn on alerts" button stays hidden. */
  readonly VITE_VAPID_PUBLIC_KEY?: string;
  /** Set to "mock" ONLY in automated tests. Never in a real build. */
  readonly VITE_BACKEND?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
