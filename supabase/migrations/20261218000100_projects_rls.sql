-- Run this migration in the Supabase project used by BriefReady.
-- Create the expected table when setting up a fresh Supabase project. Existing project
-- tables are left intact; verify their user_id column is UUID before applying the policies.
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled Project',
  request_text text not null default '',
  analysis jsonb,
  client_reply text not null default '',
  brief text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists projects_user_id_updated_at_idx
on public.projects (user_id, updated_at desc);

alter table public.projects enable row level security;

drop policy if exists "Users can read their own BriefReady projects" on public.projects;
drop policy if exists "Users can create their own BriefReady projects" on public.projects;
drop policy if exists "Users can update their own BriefReady projects" on public.projects;
drop policy if exists "Users can delete their own BriefReady projects" on public.projects;

create policy "Users can read their own BriefReady projects"
on public.projects for select to authenticated
using (auth.uid() = user_id);

create policy "Users can create their own BriefReady projects"
on public.projects for insert to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own BriefReady projects"
on public.projects for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete their own BriefReady projects"
on public.projects for delete to authenticated
using (auth.uid() = user_id);

-- Refresh the API schema cache so the new table is immediately available to the app.
notify pgrst, 'reload schema';
