begin;
create table public.campus_workspaces (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision uuid not null default gen_random_uuid(),
 snapshot jsonb not null check (jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=8388608)
);
alter table public.campus_workspaces enable row level security;
revoke all on public.campus_workspaces from public, anon, authenticated;
grant select, insert(snapshot), update(snapshot), delete on public.campus_workspaces to authenticated;
create policy own_workspace on public.campus_workspaces for all to authenticated
 using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create function public.campus_revision() returns trigger language plpgsql set search_path='' as $$
begin
 new.revision:=gen_random_uuid();
 return new;
end;
$$;
create trigger campus_revision before update on public.campus_workspaces
for each row execute function public.campus_revision();
commit;
