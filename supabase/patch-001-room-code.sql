-- Patch 001: fixes "function gen_random_bytes(integer) does not exist" when creating a room.
-- Run this once in the Supabase SQL Editor on a project that already ran the first version of schema.sql.
-- (A fresh project can just run the current schema.sql instead.)
create or replace function public.new_room_code() returns text
language plpgsql as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- 31 characters, no look-alikes (0/O, 1/I/L)
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex'); -- built-in random source; first 6 bytes are fully random
  result text := '';
begin
  for i in 0..5 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
  end loop;
  return result;
end $$;
