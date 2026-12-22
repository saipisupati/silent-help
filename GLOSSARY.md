# Glossary

One-line plain explanations of every technical term used in this project.

- **Repo (repository):** A saved, versioned folder of the project's files, kept online on GitHub.
- **Milestone:** A small chunk of work that ends in something you can watch working.
- **Web push:** Notifications sent to a phone by a website, even when the site isn't open.
- **Headless browser:** A real browser with no visible window that scripts can control, used to test the app automatically.
- **Row Level Security (RLS):** Database rules that say who may read or write each row of data.
- **Realtime:** Updates that show up on every connected screen within about a second, with no refresh.
- **Fake data:** Made-up aliases and events used for testing. No real children's data is ever used.
- **React:** A popular toolkit for building screens out of reusable pieces.
- **TypeScript:** JavaScript with labels on data that catch many mistakes before the app runs.
- **Vite:** A tool that bundles the code into a fast website and runs a preview.
- **PWA (progressive web app):** A website that can be added to a phone's home screen and behave like an app.
- **Manifest:** A small file that tells the phone the app's name and icon so it can be installed.
- **Service worker:** A helper script in the browser that lets the app load with no internet and later receive push notifications.
- **Playwright:** A tool that drives a browser by script, so tests can tap buttons like a person would.
- **npm:** The public library store where code packages are downloaded from.
- **Tap target:** The area a finger has to hit. Bigger is easier, especially mid-meltdown.
- **aria-label:** A hidden name on a button for screen readers. It isn't shown on screen.
- **Anonymous sign-in:** Each phone gets a hidden ID with no email or password, so we have no real accounts.
- **Mock (fake server):** A pretend server inside the browser, used only by automated tests so tabs can play kid and teacher phones.
- **Realtime:** The server pushes changes to phones the moment they happen. We also check every 4 seconds as a backup.
- **Environment variable:** A setting kept outside the code (like the server address), set in the hosting dashboard.
- **RPC (checked action):** A named action in the database (like "claim alert") that enforces rules before changing anything.
- **Build:** Turning our code into the files a phone downloads.
- **Branch:** A separate line of work in the repo, so unfinished changes don't affect the live app until merged.
- **Merge:** Combining a branch's changes back into the main line.
- **Escalate:** Make an alert louder or more visible when nobody has responded.
- **Replica identity (full):** A database setting that sends complete rows with live updates, so phones see changes reliably.
- **Race condition:** Two things happening at nearly the same instant and fighting over the result. Here: two adults tapping "I've got it" together.
- **Service worker:** A small background script the phone keeps for a web app. It can open the app offline and receive pushes.
- **Push subscription:** The private address a server uses to send a notification to one phone.
- **VAPID keys:** A public and private key pair that proves a push came from our server.
- **Edge Function:** A small piece of our code that runs on Supabase's servers.
- **Database trigger:** A rule that runs something automatically when a row is added.
- **Verify JWT:** A Supabase switch that rejects function calls without a sign-in.
