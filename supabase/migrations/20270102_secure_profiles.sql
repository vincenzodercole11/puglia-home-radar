-- Puglia Radar: tabella profili, isolamento per utente e rimozione dei token dal cloud.
-- Eseguibile più volte, sia su un progetto nuovo sia su uno già in uso.

create table if not exists public.puglia_radar_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text not null default 'Utente',
  role text not null default 'standard' check (role in ('admin', 'standard', 'partner', 'viewer')),
  team_code text,
  app_state jsonb not null default '{}'::jsonb,
  telegram_chat_id text,
  push_subscription jsonb,
  updated_at timestamptz not null default now()
);

create schema if not exists private;
grant usage on schema private to authenticated;

alter table public.puglia_radar_profiles enable row level security;

-- Il codice team era scelto liberamente e apriva l'intera riga a chi lo indovinava.
-- L'app non legge mai i profili altrui: ognuno vede solo il proprio.
drop policy if exists "Read own or shared team profile" on public.puglia_radar_profiles;
drop function if exists public.get_my_radar_team_code();
drop function if exists private.get_my_radar_team_code();

drop policy if exists "Read own profile" on public.puglia_radar_profiles;
create policy "Read own profile"
  on public.puglia_radar_profiles for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Admin: il primo profilo creato, oppure chi lo è già.
create or replace function private.can_assign_admin_role()
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select
    not exists (select 1 from public.puglia_radar_profiles)
    or exists (
      select 1
      from public.puglia_radar_profiles p
      where p.user_id = (select auth.uid()) and p.role = 'admin'
    );
$$;
revoke all on function private.can_assign_admin_role() from public;
grant execute on function private.can_assign_admin_role() to authenticated;

drop policy if exists "Insert own profile" on public.puglia_radar_profiles;
create policy "Insert own profile"
  on public.puglia_radar_profiles for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (role <> 'admin' or (select private.can_assign_admin_role()))
  );

drop policy if exists "Update own profile" on public.puglia_radar_profiles;
create policy "Update own profile"
  on public.puglia_radar_profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (role <> 'admin' or (select private.can_assign_admin_role()))
  );

-- Crea il profilo alla registrazione.
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_role text;
  clean_name text;
begin
  if not exists (select 1 from public.puglia_radar_profiles) then
    assigned_role := 'admin';
  else
    assigned_role := 'standard';
  end if;

  clean_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Utente'
  );

  insert into public.puglia_radar_profiles (user_id, email, display_name, role)
  values (new.id, new.email, clean_name, assigned_role)
  on conflict (user_id) do nothing;

  return new;
end;
$$;
revoke all on function private.handle_new_auth_user() from public;

drop trigger if exists on_auth_user_created_puglia_radar on auth.users;
create trigger on_auth_user_created_puglia_radar
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

-- Scarta i token in scrittura: protegge anche dalle versioni dell'app non aggiornate.
create or replace function private.strip_radar_tokens()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.app_state := new.app_state
    #- '{telegramCfg,botToken}'
    #- '{telegramCfg,githubPat}';
  return new;
end;
$$;
revoke all on function private.strip_radar_tokens() from public;

drop trigger if exists strip_radar_tokens on public.puglia_radar_profiles;
create trigger strip_radar_tokens
  before insert or update on public.puglia_radar_profiles
  for each row execute function private.strip_radar_tokens();

-- Ripulisce i token già salvati (il trigger fa il lavoro).
update public.puglia_radar_profiles set updated_at = updated_at;
