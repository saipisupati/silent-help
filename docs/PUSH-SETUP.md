# Turning on lock-screen alerts (founder steps, in this order)

1. **Database.** Supabase > SQL Editor. Run `supabase/patch-003-push.sql`, then `supabase/patch-004-push-send.sql`. Each should say Success.
2. **Sending function.** Supabase > Edge Functions > create a function in the editor, named exactly `send-alert-push`. Replace its code with all of `supabase/functions/send-alert-push/index.ts`. Deploy.
3. **Turn off "Verify JWT"** in that function's settings. The database calls it without a sign-in. A caller can only trigger the one real push for a real, unclaimed alert, and would need its hidden ID.
4. **Secrets.** Supabase > Edge Functions > Secrets. Add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. The private key goes only here.
5. **Trigger.** SQL Editor: run `supabase/patch-005-push-trigger.sql`.
6. **Vercel.** Project Settings > Environment Variables. Add `VITE_VAPID_PUBLIC_KEY`:
   `BPuVfQgOSkaGKVdID8DBaMdGAN3G-7e50NB5SqF10nD0sUrqDv6aCUXPt4TmnvrzFuG3KsRk06klzUw75HpozpM`
7. **Publish.** Tell the builder to merge `m4b-send` into `main`.
8. **Phone test.** Adult phone (iPhone: from the Home Screen icon): tap "Turn on alerts", allow, lock the phone. Child phone: tap a button. Note how many seconds it takes.

If no notification arrives: Supabase > Edge Functions > send-alert-push > Logs.
