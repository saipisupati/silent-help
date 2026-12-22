-- Rules check for Silent Help. Paste ALL of this into the Supabase SQL Editor and click Run.
-- STATUS: 39 checks passed in Supabase on 2026-12-20. All 48 (9 new for Milestone 4a) passed on a local Postgres on 2026-12-21, not yet in Supabase. Run patch-003 and patch-004 first. 4b adds 5 checks (53 total).
-- It uses fake users only. It ends with an error ON PURPOSE: the error text is the report, and the error
-- also rolls everything back, so no test rooms or alerts are left in your database.
-- Not covered here: two adults tapping at the exact same millisecond. This script claims one after the other.
-- The database guards the real race (the claim only succeeds while claimed_by is still empty).

do $test$
declare
  a uuid := gen_random_uuid();  -- adult 1
  b uuid := gen_random_uuid();  -- kid device
  c uuid := gen_random_uuid();  -- outsider
  d uuid := gen_random_uuid();  -- adult 2
  e uuid := gen_random_uuid();  -- code guesser
  v_room uuid; v_code text; v_alert uuid;
  ok boolean; c1 boolean; c2 boolean; i int;
  report text := '';
  n_pass int; n_fail int;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  select r.room_id, r.code into v_room, v_code from public.create_room('TA-1') r;
  ok := v_room is not null and v_code ~ '^[A-Z2-9]{6}$';
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'adult creates a room and gets a 6 character code' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  ok := coalesce((public.join_room(v_code, 'kid', 'K-1') = v_room), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'kid device joins with the code' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', d::text, true);
  set local role authenticated;
  ok := coalesce((public.join_room(lower(v_code), 'adult', 'AIDE-2') = v_room), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'second adult joins (lowercase code still works)' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;
  ok := coalesce(((select count(*) from public.rooms) = 0), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'outsider reads 0 rows from rooms' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;
  ok := coalesce(((select count(*) from public.members) = 0), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'outsider reads 0 rows from members' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;
  ok := coalesce(((select count(*) from public.alerts) = 0), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'outsider reads 0 rows from alerts' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;
  ok := coalesce((public.join_room('ZZZZZZ', 'adult', 'X') is null), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'wrong code returns nothing' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;
  begin
    insert into public.alerts (room_id, kid_user_id, kind) values (v_room, c, 'space');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'outsider cannot write an alert directly' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    insert into public.alerts (room_id, kid_user_id, kind) values (v_room, a, 'space');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'even a member cannot write an alert directly' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    insert into public.rooms (code) values ('HACKME');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'nobody can create a room directly' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', e::text, true);
  set local role authenticated;
  ok := true;
  for i in 1..10 loop
    if public.join_room('QQQQ' || i, 'adult', 'X') is not null then ok := false; end if;
  end loop;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || '10 wrong guesses are answered with nothing' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', e::text, true);
  set local role authenticated;
  begin
    perform public.join_room('QQQQ99', 'adult', 'X');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the 11th guess is blocked' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', e::text, true);
  set local role authenticated;
  begin
    perform public.join_room(v_code, 'adult', 'X');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'a blocked phone cannot get in even with the right code' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  begin
    perform public.send_alert(v_room, 'pizza');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'unknown alert kind is rejected' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    perform public.send_alert(v_room, 'space');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'an adult device cannot send a kid alert' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;
  begin
    perform public.send_alert(v_room, 'space');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'an outsider cannot send an alert into the room' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  v_alert := public.send_alert(v_room, 'grownup');
  ok := v_alert is not null;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'kid sends an alert' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  ok := coalesce(((select count(*) from public.alerts) = 1), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'adult 1 sees the alert' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', d::text, true);
  set local role authenticated;
  ok := coalesce(((select count(*) from public.alerts) = 1), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'adult 2 sees the alert' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;
  ok := coalesce(((select count(*) from public.alerts) = 0), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'outsider still sees nothing' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  ok := coalesce((public.claim_alert(v_alert) = false), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'kid device cannot claim' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;
  ok := coalesce((public.claim_alert(v_alert) = false), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'outsider cannot claim' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  c1 := public.claim_alert(v_alert);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', d::text, true);
  set local role authenticated;
  c2 := public.claim_alert(v_alert);
  ok := c1 and not c2;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'first adult to claim wins, second adult gets false' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  ok := coalesce(((select claimed_by from public.alerts where id = v_alert) = a), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'kid can see the alert has been claimed' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    update public.alerts set claimed_by = d where id = v_alert;
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'an adult cannot edit an alert directly (no stealing a claim)' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    perform public.join_room(v_code, 'adult', 'ABCDEFGHIJKLMNOPQRS');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'aliases longer than 12 characters are rejected' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    perform public.join_room(v_code, 'admin', 'A');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'unknown role is rejected' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', d::text, true);
  set local role authenticated;
  ok := coalesce((public.set_alert_location(v_alert, 'hallway') = false), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'a second adult cannot set the location on an alert claimed by someone else' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  ok := coalesce((public.set_alert_location(v_alert, 'hallway') = false), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the child cannot set a location' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    perform public.set_alert_location(v_alert, 'kitchen');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'an unknown location is rejected' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  ok := coalesce((public.set_alert_location(v_alert, 'hallway') = true), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the adult who claimed can set the location' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  ok := coalesce(((select location from public.alerts where id = v_alert) = 'hallway'), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the child can see the location' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', d::text, true);
  set local role authenticated;
  ok := coalesce((public.resolve_alert(v_alert) = false), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'a second adult cannot finish an alert claimed by someone else' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  ok := coalesce((public.resolve_alert(v_alert) = false), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the child cannot finish an alert' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;
  ok := coalesce((public.resolve_alert(v_alert) = false), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'an outsider cannot finish an alert' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  ok := coalesce((public.resolve_alert(v_alert) = true), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the adult who claimed can finish the alert' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  ok := coalesce((public.resolve_alert(v_alert) = false), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'finishing twice does nothing the second time' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  ok := coalesce(((select resolved_at from public.alerts where id = v_alert) is not null), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the child can see the alert is finished' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  ok := coalesce((public.set_alert_location(v_alert, 'back') = false), false);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the location of a finished alert can no longer be changed' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    perform public.save_push_subscription(v_room, 'https://push.example.invalid/1', 'key', 'secret');
    ok := true;
  exception when others then
    ok := false;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'an adult can save a push subscription' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    perform public.save_push_subscription(v_room, 'https://push.example.invalid/2', 'key', 'secret');
    ok := true;
  exception when others then
    ok := false;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'saving again replaces it' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  begin
    perform public.save_push_subscription(v_room, 'https://push.example.invalid/3', 'key', 'secret');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'a child device cannot save a push subscription' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;
  begin
    perform public.save_push_subscription(v_room, 'https://push.example.invalid/4', 'key', 'secret');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'an outsider cannot save a push subscription' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    perform count(*) from public.push_subscriptions;
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'nobody can read saved subscriptions from the app' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    perform public.save_push_subscription(v_room, 'http://plain.example.invalid', 'key', 'secret');
    ok := false;
  exception when others then
    ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'a non-https address is refused' || E'\n';
  reset role;
  ok := (select count(*) = 1 and bool_and(endpoint like '%/2') from public.push_subscriptions where user_id = a);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'exactly one row is kept for that phone' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  begin
    perform public.remove_push_subscription();
    ok := true;
  exception when others then
    ok := false;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'a phone can remove its own subscription' || E'\n';
  reset role;
  ok := not exists (select 1 from public.push_subscriptions where user_id = a);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the removed row is gone' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  perform public.save_push_subscription(v_room, 'https://push.example.invalid/adult', 'key', 'secret');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  v_alert := public.send_alert(v_room, 'upset');
  begin
    perform * from public.take_alert_for_push(v_alert);
    ok := false;
  exception when others then ok := true;
  end;
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'a phone cannot call the sending action' || E'\n';
  reset role;
  set local role service_role;
  ok := (select count(*) = 1 and bool_and(t.alias = 'K-1') from public.take_alert_for_push(v_alert) t);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the sender gets the adult phone and the child alias' || E'\n';
  ok := (select count(*) = 0 from public.take_alert_for_push(v_alert));
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the same alert is not sent twice' || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', b::text, true);
  set local role authenticated;
  v_alert := public.send_alert(v_room, 'space');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  perform public.claim_alert(v_alert);
  reset role;
  set local role service_role;
  ok := (select count(*) = 0 from public.take_alert_for_push(v_alert));
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'a claimed alert is not sent' || E'\n';
  perform public.drop_push_subscription('https://push.example.invalid/adult');
  reset role;
  ok := not exists (select 1 from public.push_subscriptions where user_id = a);
  report := report || case when ok then 'PASS  ' else 'FAIL  ' end || 'the sender can remove a dead subscription' || E'\n';
  reset role;
  n_pass := (length(report) - length(replace(report, 'PASS', ''))) / 4;
  n_fail := (length(report) - length(replace(report, 'FAIL', ''))) / 4;
  raise exception E'RULES CHECK RESULT: % passed, % failed\n\n%\n(This error is expected. Nothing was saved.)', n_pass, n_fail, report;
end
$test$;
