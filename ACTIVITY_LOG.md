# Activity Log

A running, dated record of everything done on this project, in order. For documentation purposes.
Newest entries go at the bottom. BUILD_LOG.md has the per-milestone summaries.

## 2026-12-18

- Founder shared the app idea (Silent Help), the v1 scope, and the working rules.
- Builder checked the working environment: Node 22, npm, git, Docker, and a headless test browser are available. Supabase and Vercel sites were blocked.
- Founder approved network access to supabase.com and vercel.com for this environment. Nothing was created or deployed on either.
- Builder proposed 8 milestones (0 to 7) and named the two biggest stack risks (late or missed push alerts on iPhone, and the room code being the only lock).
- Founder agreed to a private GitHub repo as the shared home for code and logs. Founder created `silent-help` and connected GitHub to this session.
- Builder created BUILD_LOG.md and GLOSSARY.md and pushed them (Milestone 0 done).
- Founder approved installing the starter packages for Milestone 1.
- Builder installed packages with npm: react, react-dom (app); typescript, vite, @vitejs/plugin-react, vite-plugin-pwa, @types/react, @types/react-dom, @playwright/test (build and test tools). No other installs.
- Builder wrote the kid screen: 3 full-screen buttons (blue "space", green "grown-up", orange "upset"), each with its own picture, no visible words. One tap shows a calm green check screen for 4 seconds. Extra taps during that time are ignored.
- Builder added the install-to-home-screen setup (manifest, icons, offline service worker).
- Builder wrote 12 automated tests and ran them: all pass (see BUILD_LOG.md for what they cover).
- Builder took screenshots and spotted a problem: the "space" picture had its two arrowheads bunched into a diamond. Fixed by spreading the figures apart and drawing a clean two-way arrow. Re-ran all tests after the fix.
- Screenshots saved in docs/screenshots/. Everything uses fake or no data. No accounts created, nothing deployed, nobody contacted.
- Founder approved moving to Milestone 2 and will create the Supabase account and project (the builder can't create accounts).
- Builder drafted supabase/schema.sql: tables for rooms, members, alerts; read-only access for phones that joined a room; all writes go through checked functions (create room, join room, send alert, claim alert). First-come claim is enforced inside the database. Wrong room-code guesses are limited to 10 per 10 minutes. NOT yet run or tested.
- Founder shared an updated brief: adult screen needs teammate status and location chips (like Hallway), the lock-screen notification should have an "I've got it" button, unclaimed alerts escalate after about 30 seconds, work should be batched, git commit messages should be all lowercase, and updates should be short bullets with evidence. The prototype is private, so screens are rebuilt from the written description.
- Founder is creating the Supabase project (form reviewed: GitHub link set to none, Data API on, automatic API grants off, automatic RLS on).
- Founder created the Supabase project (name silent_help, free plan) and ran supabase/schema.sql in the SQL Editor. Result: "Success. No rows returned." Rules not tested yet.
- Founder approved allowing the project's own web address for this environment, so the builder can test the database from here. (Address not written here on purpose.)
- Founder entered the Supabase publishable key through the secure form (the builder never saw it). It works for sign-up requests.
- Builder tried to test the database rules from the build container. First run showed the proxy replaces the Authorization header, so signed-in requests arrived as anonymous. Evidence: a garbage token and a real token got the identical "no authorization" answer. All results from that run (10 pass, 16 fail) are invalid and were not counted, including 4 false passes.
- Anonymous sign-ins were confirmed ON (the builder created 5 throwaway anonymous users during testing; they hold no data). The earlier run before this also created no rooms (every create_room call was refused).
- Builder wrote supabase/rules-test.sql to run the same checks inside the Supabase SQL Editor. Not yet run.
