import { PHONE_ID } from "./backend";
import type { Device } from "./types";

const KEY = "silenthelp.device" + (PHONE_ID ? "." + PHONE_ID : "");

export function loadDevice(): Device | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (d && typeof d.roomId === "string" && (d.role === "adult" || d.role === "kid")) return d as Device;
  } catch { /* fall through */ }
  return null;
}
export const saveDevice = (d: Device) => localStorage.setItem(KEY, JSON.stringify(d));
export const clearDevice = () => localStorage.removeItem(KEY);
