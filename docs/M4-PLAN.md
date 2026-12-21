# Milestone 4 plan: push notifications (DRAFT, nothing built)

Goal: an alert reaches every adult's phone when the phone is locked or the app is closed. It repeats about every 30 seconds until someone claims it. Tapping it opens the claim screen.

## How it would work
1. **Turn on alerts (per adult phone).** After setup, an adult taps "Turn on alerts". The phone creates a push subscription and saves it in a new locked table (adults in the room only; nobody can read it back). iPhone needs the app added to the Home Screen first, and permission must come from a tap.
2. **Sending.** A small Supabase Edge Function sends a push to every adult subscription in the room when an alert is created. Pushes are encrypted. The text is minimal: an alias and a generic line, never a real name.
3. **Repeat.** A timer inside the database (pg_cron) checks every 30 seconds for alerts nobody has claimed and sends another push, up to a cap. A claim sends a replacing notification ("TA-1 has it") so other phones stop nagging.
4. **Tapping it.** The notification opens the app to the claim button. On Android Chrome, the notification can also carry an "I've got it" button. On iPhone I do not yet know if buttons work, so the plan does not depend on them.

## Steps (each ends in a demo)
- **4a:** service worker, "Turn on alerts" button, subscription saved. Demo: phone says alerts are on; one row appears.
- **4b:** send on new alert. Demo: lock a phone, child taps, notification arrives. We measure seconds. **Go/no-go checkpoint for iPhone.**
- **4c:** repeat every 30 seconds with a cap, and replace on claim.
- **4d:** tap opens claim; Android action button; iPhone check.

## Tests
- Automated: the service worker's push and tap handlers (using the browser's test hooks), the message builder (checks no real names, only aliases), and the repeat rules.
- Real phones (yours): Android Chrome, iPhone Home Screen app. Locked, app closed, Focus or Do Not Disturb on. Seconds from tap to buzz.
- I cannot test real push delivery from this container.

## What I need from you (nothing yet, only at build time)
- **Keys:** a push key pair. Safest: you run one command on your laptop (`npx web-push generate-vapid-keys`), send me the PUBLIC key, and paste the PRIVATE key only into Supabase's secrets page. No laptop with Node: tell me and we will find another way.
- **Deploying the sender:** you paste the function code into Supabase's browser editor and run one SQL script. No tokens or logins for me.
- **Contact line for push services:** push requires a contact. We use the website address, not your email.
- **Decided (2026-12-21):** the lock screen shows only the alias and "needs help". No alert kind.
- **Proposed default, not yet confirmed:** stop repeating after 10 pushes (about 5 minutes).

## Risks
1. **iPhone reliability.** Push works only for Home Screen apps, delivery is not guaranteed, and I do not know how Focus modes treat it. Checkpoint after 4b.
2. **Permission.** If an adult taps "Don't allow" on iPhone, the prompt will not show again for that app. They would have to fix it in Settings.
3. **Free Supabase pauses after about a week of no use** (as far as I know), which silences every alert. A real classroom needs a paid plan.
4. **Lock screen privacy.** Anyone who can see a locked phone sees the text.
5. **Dead subscriptions.** Phones that stop receiving must be cleaned up.

## If iPhone push is not good enough (needs your decision and money)
- A native iPhone app wrapper (Apple developer account, about $99 a year, TestFlight).
- Text messages through a paid service (per-message cost, needs phone numbers).
- Pilot with the app kept open on charged phones. Not safe for real classroom use.

## Costs in this milestone
None expected. Free-tier limits are far above what a classroom uses.
