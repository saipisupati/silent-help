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

## Plan update (after founder's updated brief)
- M2: rooms, room codes, live alerts to adults (waiting on Supabase project URL).
- M3: claim, "help is coming" for the kid, repeat then escalate at about 30 seconds, adult screen with teammate status and location chips. Assumed chips: Hallway, Back of room, Staying here. Founder to confirm or change.
- M4: push notifications with an "I've got it" button on the lock screen. Known risk: notification buttons work on Android Chrome, but I'm not sure they work on iPhone web push. Will test on real phones and report. Fallback: tapping the notification opens the claim screen.
- M5: quick log with chips (what they noticed, what set it off, what helped). M6: patterns. M7: hardening.
- Working style: batch work, short bullet updates, show evidence, lowercase commit messages from here on.

## Ground rules
- Aliases or initials only. No real names, photos, or real child data. Test with fake data.
