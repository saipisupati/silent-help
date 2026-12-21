import { defineConfig } from "@playwright/test";

// Two builds are tested, each served the way a phone would get it:
//  1. port 4173: a TEST build with a fake in-browser server (VITE_BACKEND=mock), so tabs can play kid phone and teacher phone.
//  2. port 4174: a build with NO server settings, to prove it refuses to pretend to work.
export default defineConfig({
  testDir: "tests",
  timeout: 45_000,
  use: {
    baseURL: "http://localhost:4173",
    launchOptions: { executablePath: process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium" },
  },
  webServer: [
    {
      command: "VITE_BACKEND=mock VITE_VAPID_PUBLIC_KEY=BAAA npx vite build --outDir dist-test && npx vite preview --bypass-lock --outDir dist-test --port 4173",
      url: "http://localhost:4173",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "npx vite build --outDir dist-unconfigured && npx vite preview --bypass-lock --outDir dist-unconfigured --port 4174",
      url: "http://localhost:4174",
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
