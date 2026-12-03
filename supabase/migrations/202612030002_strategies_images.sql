begin;

create table public.strategies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 100),
  created_at timestamptz not null default now(),
  unique(user_id, name)
);
alter table public.strategies enable row level security;
alter table public.strategies force row level security;
create policy strategies_read on public.strategies for select to authenticated using (user_id = (select auth.uid()));
create policy strategies_create on public.strategies for insert to authenticated with check (user_id = (select auth.uid()));
revoke all on public.strategies from public, anon, authenticated;
grant select on public.strategies to authenticated;
grant insert (name, user_id) on public.strategies to authenticated;

-- Preserve existing strategy history and automatically remember future selections.
insert into public.strategies(user_id, name)
select distinct user_id, btrim(strategy) from public.trades where btrim(strategy) <> ''
on conflict do nothing;
create function public.remember_trade_strategy() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if btrim(new.strategy) <> '' then
    insert into public.strategies(user_id,name) values(new.user_id,btrim(new.strategy)) on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.remember_trade_strategy() from public;
create trigger remember_strategy after insert or update of strategy on public.trades
for each row execute function public.remember_trade_strategy();

alter table public.trades add column image_path text;
alter table public.trades add constraint trade_image_owner_path check (
  image_path is null or (
    image_path like user_id::text || '/' || id::text || '/%'
    and image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|webp)$'
  )
);
grant update(image_path) on public.trades to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('trade-images','trade-images',false,3145728,array['image/png','image/jpeg','image/webp']);

create policy trade_images_read on storage.objects for select to authenticated
using (bucket_id = 'trade-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy trade_images_upload on storage.objects for insert to authenticated
with check (bucket_id = 'trade-images' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.trades t where t.user_id = (select auth.uid()) and t.id::text = (storage.foldername(name))[2]));
create policy trade_images_delete on storage.objects for delete to authenticated
using (bucket_id = 'trade-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
