# Build Log: Silent Help

## Milestone 0: Setup (done)
**What I did:** Created the project folder, this log, and the glossary.
**What works:** Files exist locally. Nothing to run yet.
**What's broken:** Nothing known.
**What I need from you:** OK to install the starter packages for Milestone 1 (list in my message).
**What's next:** Milestone 1 (kid screen).
**How tested:** Pushed to GitHub and confirmed the remote main branch matches the local commit.

## Milestone 1: Kid screen (done, pending your phone check)
**What I did:** Built the kid screen as a React + TypeScript web app. Three full-screen buttons, each with a different color and a different picture (two figures apart for "I need space", tall and small figure for "I need a grown-up", upset face for "I'm getting upset"). No words on screen. A tap shows a calm green check for 4 seconds, then returns to the buttons. Taps during the check are ignored so one tap equals one alert. Set up install-to-home-screen and offline loading.
**What works:** All 12 automated tests pass. They check, on a small phone, a normal phone, a tablet and a phone on its side: exactly 3 buttons, each at least 96 pixels each way and fully on screen; no visible text; no scrolling; tap shows the check screen and then returns; the three pictures are different; buttons have hidden names for screen readers; the app has an install manifest, icons, and loads with the network off.
**What's broken or missing:** The tap does not send anything anywhere yet (that is Milestone 2). The 4 second check screen is a placeholder until "help is coming" arrives in Milestone 3.
**What I'm unsure about:** I tested in a simulated phone browser, not a real phone. I haven't verified on a real phone that "Add to Home Screen" works, that buttons feel right to a real child's finger, or that the picture meanings are clear to kids. Please try it, and ideally show a teacher.
**Screenshots:** docs/screenshots/ (m1-phone.png, m1-sideways.png, m1-phone-sent.png)
**What I need from you:** (1) Your reaction to the look. (2) Optional: ask your teacher contact whether the three pictures make sense. I won't contact anyone myself. (3) OK to create a Supabase account and project for Milestone 2.
**What's next:** Milestone 2 (rooms, room codes, live alerts to adults).
**How tested:** `npm test` runs a production build and 12 Playwright tests. Also type-checked with `tsc`. Reviewed screenshots by eye and fixed one icon.

## Milestone 2, part 1: database and rules (done, tested in Supabase)
**What I did:** Set up the database in your Supabase project: rooms, members, alerts, plus four checked actions (create room, join room, send alert, claim alert). Phones can only read rooms they joined. All writes go through the checked actions.
**What works:** `supabase/rules-test.sql` ran in your SQL Editor: **27 passed, 0 failed.** It covers: adult creates a room and gets a 6 character code; kid and a second adult join (lowercase code works); an outsider reads nothing from rooms, members or alerts; a wrong code returns nothing; nobody can write to tables directly; 10 wrong guesses get nothing and the 11th is blocked, even with the right code; bad alert kinds, adults sending kid alerts, and outsiders sending alerts are rejected; first adult to claim wins and the second gets false; a kid can see the alert was claimed but can't claim or edit it; aliases over 12 characters and unknown roles are rejected.
**Bugs found and fixed by testing:** (1) room creation failed because the code generator used a helper (gen_random_bytes) that wasn't reachable. Replaced with a built-in random source (patch-001). (2) Two typos in my own test script.
**Not covered, so don't treat as proven:**
- Two adults tapping in the same millisecond. The test claims one after the other. The real protection is that the claim only succeeds while the claimed_by field is empty, which I reasoned about but didn't stress-test.
- The test ran inside the database with fake users switched in. It did not go through the real phone-to-server path with real sign-in tokens, and it did not test live (realtime) delivery. Those get checked on real phones.
- The test passes some "cannot" checks on any error, so a check could pass for a different reason than intended. I'd say it's unlikely here, but I didn't read each error.
- I can't test the signed-in path from the build container (its network proxy replaces the sign-in token header), so app-to-database testing will happen on a deployed copy on your phones.

## Milestone 3: live-site test (builder, 2026-12-21)
**How tested:** `scripts/live-check.cjs`: three separate headless browsers against https://silent-help-jade.vercel.app and the real Supabase database, fake aliases only. **Final run: 15 of 15 passed.** It covers create and join, both adults seeing an alert, claim, the child's coming screen, location chip and team strip, Done, a real two-adult race (one winner), the 30 second flag, and an offline send with retry.
**Earlier runs:** one stopped on a bug in the test script itself; one stopped because a single request to the site was refused (403). The same kind of 403 hit one small file (registerSW.js) in the passing run. Cause unknown; possibly the host or this container's proxy reacting to automated traffic. Watch for it on real phones.
**Not covered:** real phones, buzzing, Home Screen behavior, and live-connection speed (this container cannot hold the live connection, so only the 4 second backup check was exercised).
**Setup change:** this session moved to a new cloud environment named silent-help (founder approved), without the saved Supabase key that was interfering with sign-in.

## Milestone 2: real-phone test (done by founder, 2026-12-19)
**Result, as reported by the founder from their own phones against the live copy:** the real connection works (kid tap showed the green check and the adult screen got "K-1 needs space" right away); a phone works as an adult; failed send showed the orange retry screen and the alert arrived after retry; Add to Home Screen on iPhone opens full screen; no lock-screen notification (expected, push isn't built).
**Not measured or checked:** exact delay in seconds, and whether the alert was waiting on the adult screen after unlocking.

## Milestone 3: claim, "help is coming", repeat, teammate status, location chips (merged to main 2026-12-20; database checks pass; real-phone test pending)
**Database result (founder ran it in Supabase after patch-002): 39 passed, 0 failed.** That includes the 12 new location and finish checks.
**What I did:**
- Adult screen: every unclaimed alert has a big "I've got it" button. After a claim the other adults see "TA-1 has it" and lose the button. The adult who claimed gets three location chips (Hallway, Back of room, Staying here) and a Done button. Finished alerts show "Handled by ...".
- Team strip at the top: each adult is "free" or "with K-1 (Hallway)".
- Repeat: an unclaimed alert turns red ("Nobody has this yet") after 30 seconds and the adult screens buzz again every 30 seconds until someone claims it.
- Child's device: once a grown-up claims the child's alert, the screen shows a calm blue picture of a grown-up walking toward a child (no words). Done returns it to the buttons. Tapping it returns to the buttons early and it does not come back for that alert.
- Database: patch-002-claim-flow.sql adds a location and a finished time to alerts, plus two checked actions (set location, finish). Only the adult who claimed can use them. 12 new database checks were added to rules-test.sql (39 total).
**What works (23 automated tests pass, run against the fake server):** claim flow end to end; the other adult loses the button and sees who has it; the child's "coming" screen appears and clears; chips update the other adult's screen live; team strip; Done; two adults tapping at the same instant gives exactly one winner (repeated 15 times, 15 passes); 30 second flag and repeat buzz (tested with a fast-forwarded clock: 2 repeats, then none after a claim); the child can dismiss the coming screen.
**Bugs found by testing:** my fake server let two tabs both "win" a claim (a flaw in the fake, not the database), so I made it take turns like the real one. Also 3 apostrophe typos in the new SQL test names, caught by my quote check before you ran anything.
**What is NOT proven:**
- The simultaneous-tap guarantee on the REAL database is reasoned (the claim only succeeds while the claimed-by field is empty, and the test claims one after the other), not stress-tested.
- The repeat only works while an adult has the app open. A phone with the app closed or locked gets nothing until push notifications exist (Milestone 4). So the "escalate" part of the spec is only half done.
- Real-phone behavior of buzzing: iPhone Safari does not support the vibrate command at all, as far as I know, so iPhones will not buzz. That is another reason push (Milestone 4) matters.
- A child's device can read all alerts in its room (it only uses its own). Fine for v1 with fake data, but worth tightening before real use.
**Screenshots:** docs/screenshots/m3-*.png
**What I need from you:** run the phone test for Milestone 3 (see the chat message) once the live copy finishes updating.
**What's next:** Milestone 4 (push notifications, the biggest risk) after the live copy is updated and tested on phones.

## Milestone 2, part 2: rooms and live alerts in the app (built, tested against a FAKE server only)
**What I did:** Built the adult setup screen (create a room and get a code, or join with a code as a grown-up or a child's device), the adult alert screen (newest first, kid alias, kind, time, buzz on new alerts), and wired the kid screen to send. A phone remembers its room. Live updates use Supabase realtime plus a check every 4 seconds as backup. Installed one package: @supabase/supabase-js.
**Safety behaviors I added on purpose:**
- If an alert fails to send, the child sees an orange "try again" screen with a big arrow, never the green check. It retries once on its own after 3 seconds, and a tap retries again.
- If the app has no server settings, it says so and shows no working-looking buttons. The fake server only exists in test builds.
- A phone that loses its place in the room goes back to setup with a message.
- A grown-up holds the top-left corner of the child's screen for 3 seconds to change the device's room. It's invisible and has no words.
- The alias box allows 12 characters and asks for no real names.
**What works (19 automated tests pass):** the 6 kid-screen checks from Milestone 1 (now run from a joined child device); a full flow with four "phones": adult creates a room, child and second adult join (lowercase code works), the child's tap appears on BOTH adult screens with the right kind and alias, a second alert goes on top, a wrong code gets an error, a restart keeps the room, a failed send shows the retry screen and not the check, and the retry arrives; lost membership returns to setup; the 3 second corner hold works and a 1 second hold doesn't; 10 wrong guesses lock a phone out; the alias limit; and an unconfigured build refuses to pretend.
**What is NOT proven:**
- These tests use a fake server in the browser. They prove the screens behave, not that the real Supabase connection works. The code that talks to Supabase compiles, but it has never run against your project.
- I can't test the real connection from this container (its proxy replaces the sign-in token). The first real test happens on a deployed copy on your phones.
- Live delivery speed over the real network is unknown.
**Known rough edges:** "Switch device" on the adult screen has no "are you sure?" yet. Alerts older than the newest 20 aren't shown. No claim button yet (Milestone 3).
**Security note:** `npm audit` reports moderate issues in a build-time tool (glob, inside the installable-app plugin). It isn't shipped to phones. The suggested fix is a forced downgrade, so I left it. I'll revisit it before any real classroom use.
**Screenshots:** docs/screenshots/m2-*.png
**What I need from you:** (1) A free Vercel account so we can deploy and test on real phones. (2) Then you add two settings in Vercel yourself (project address and publishable key, listed in .env.example), so the key never goes through chat. I'll ask before deploying anything.
**What's next:** deploy, test on your phones, then Milestone 3 (claim, "help is coming", repeat and escalate, teammate status, location chips).
**How tested:** `npm test` = type check + 19 Playwright tests against two builds. Screenshots reviewed by eye.

## Plan update (after founder's updated brief)
- M2: rooms, room codes, live alerts to adults (waiting on Supabase project URL).
- M3: claim, "help is coming" for the kid, repeat then escalate at about 30 seconds, adult screen with teammate status and location chips. Assumed chips: Hallway, Back of room, Staying here. Founder to confirm or change.
- M4: push notifications with an "I've got it" button on the lock screen. Known risk: notification buttons work on Android Chrome, but I'm not sure they work on iPhone web push. Will test on real phones and report. Fallback: tapping the notification opens the claim screen.
- M5: quick log with chips (what they noticed, what set it off, what helped). M6: patterns. M7: hardening.
- Working style: batch work, short bullet updates, show evidence, lowercase commit messages from here on.

## Stack change proposal: host Netlify instead of Vercel (pending founder OK)
**Reason:** the founder doesn't want to use the old school-email Vercel account, and GitHub sign-in is tied to that email. Netlify can be signed up with a personal email and connected to the repo. The app is plain static files, so the host is easy to swap. Added netlify.toml.
**Not verified:** I haven't used Netlify from here. Its free plan terms for commercial use should be checked before any real rollout.

## Ground rules
- Aliases or initials only. No real names, photos, or real child data. Test with fake data.

## Milestone 4a: turn on alerts (on branch m4a-push, not live)
**Done:** adult screen has a "Turn on alerts" button that saves the phone's push subscription. One subscription per phone. Leaving the room removes it. The app now has its own background script (src/sw.ts) and still opens without a connection.
**Does not do yet:** no notification is sent. That is step 4b.
**How tested:** `npm test`, 26 of 26 pass (3 new, with the phone's notification features faked). Database: 48 of 48 rule checks pass on a local Postgres with a stand-in for Supabase sign-in, on a fresh setup and on top of the live schema. Not yet run in Supabase. Not tried on a real phone.
**Hidden until set up:** the button only appears once the public push key is added in Vercel (VITE_VAPID_PUBLIC_KEY).
**Known limit:** if a phone leaves a room with no connection, its saved subscription stays until it joins again.
**For 4b:** the sender should only send to known push services (Google, Apple, Mozilla, Microsoft), because anyone can save an https address.
**Added:** workbox-precaching (one package). **Screenshot:** docs/screenshots/m4a-turn-on-alerts.png
**What I need from you:** push key pair (`npx web-push generate-vapid-keys`), then later run supabase/patch-003-push.sql.

## Milestone 4b: sending the alert (on branch m4b-send, not live)
**Done:** a Supabase function that encrypts and sends a push to every adult phone in the room, a database trigger that calls it for each new alert, and the notification itself (alias and "needs help" only). Tapping it brings the app forward.
**Choice made:** the encryption is written directly with standard browser crypto, with no sending library, because I could not confirm the usual one runs in Supabase.
**How tested:** 31 of 31 app tests, including an exact match with the standard's published encryption example (RFC 8291) and a simulated push in the test browser. 53 of 53 database checks on a temporary local Postgres, with stand-ins for Supabase sign-in and pg_net.
**Not tested:** the function has never run inside Supabase, no push has gone through Apple or Google, and no real phone has received one. I assume Supabase still provides SUPABASE_SERVICE_ROLE_KEY to functions.
**Next:** follow docs/PUSH-SETUP.md. Then 4c (repeat until claimed).
