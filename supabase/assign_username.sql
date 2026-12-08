-- Run manually in Supabase SQL Editor as project owner, AFTER migration 004.
-- Replace BOTH sample values. Re-run for each existing account.
-- The account UUID and its trade history do not change.
do $$
declare
  account_id uuid;
  account_email text := 'replace-with-account-email@example.com';
  chosen_username text := 'replace_username';
begin
  select id into strict account_id from auth.users where lower(email)=lower(account_email);
  insert into public.login_usernames(user_id,username)
  values(account_id,lower(btrim(chosen_username)))
  on conflict(user_id) do update set username=excluded.username;
end;
$$;
-- Username: 3-30 lowercase letters, digits or underscore; must start with letter/digit.
-- Unique across accounts. A duplicate name or missing account fails instead of changing another user.
