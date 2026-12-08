begin;
grant delete on public.strategies to authenticated;
create policy strategies_delete on public.strategies for delete to authenticated using (user_id = (select auth.uid()));
-- Editing notes must not re-create a deleted library entry from historical trades.
create or replace function public.remember_trade_strategy() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if TG_OP = 'UPDATE' then
    if new.strategy is not distinct from old.strategy then return new; end if;
  end if;
  if btrim(new.strategy) <> '' then
    insert into public.strategies(user_id,name) values(new.user_id,btrim(new.strategy)) on conflict do nothing;
  end if;
  return new;
end;
$$;
create table public.login_usernames (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9_]{2,29}$')
);
alter table public.login_usernames enable row level security;
revoke all on public.login_usernames from public, anon, authenticated;
grant select on public.login_usernames to authenticated;
create policy username_read_self on public.login_usernames for select to authenticated using(user_id=(select auth.uid()));
grant all on public.login_usernames to service_role;
create function public.resolve_login_username(p_username text) returns text
language sql security definer set search_path = '' as $$
  select u.email::text from public.login_usernames n join auth.users u on u.id=n.user_id where n.username=lower(p_username);
$$;
revoke all on function public.resolve_login_username(text) from public, anon, authenticated;
grant execute on function public.resolve_login_username(text) to service_role;
commit;
