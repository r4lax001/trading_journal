begin;

-- Only provisioned journal members can see the all-time totals.
create or replace function public.journal_leaderboard(p_currency text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  result jsonb;
begin
  if not exists (select 1 from public.login_usernames where user_id = viewer) then
    raise insufficient_privilege;
  end if;
  if p_currency is null or p_currency not in ('USD','THB','GBP','EUR') then
    raise invalid_parameter_value;
  end if;

  with scores as (
    select n.user_id, p.avatar_path, coalesce(nullif(p.display_name,''), n.username) as name,
      coalesce(sum(t.net_pnl_cents) filter (where t.net_pnl_cents > 0),0) as profit,
      coalesce(sum(t.net_pnl_cents) filter (where t.net_pnl_cents < 0),0) as loss,
      count(t.id) as trades
    from public.login_usernames n
    left join public.profiles p on p.user_id = n.user_id
    left join public.trades t on t.user_id = n.user_id and t.currency = p_currency
    group by n.user_id, n.username, p.display_name, p.avatar_path
  )
  select jsonb_agg(jsonb_build_object(
    'name', name, 'me', user_id = viewer, 'profit', profit::text,
    'avatar_path', avatar_path, 'loss', loss::text, 'trades', trades
  ) order by profit + loss desc, name, user_id) into result from scores;
  return result;
end;
$$;
revoke all on function public.journal_leaderboard(text) from public, anon;
grant execute on function public.journal_leaderboard(text) to authenticated;
commit;
