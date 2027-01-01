-- Only the owner's RLS-visible changes are delivered to authenticated subscribers.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'campus_workspaces'
  ) then
    alter publication supabase_realtime add table public.campus_workspaces;
  end if;
end;
$$;
