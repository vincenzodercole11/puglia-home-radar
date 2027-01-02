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

alter table public.puglia_radar_profiles enable row level security;

-- Il codice team era scelto liberamente e apriva l'intera riga a chi lo indovinava.
-- L'app non legge mai i profili altrui: ognuno vede solo il proprio.
drop policy if exists "Read own or shared team profile" on public.puglia_radar_profiles;
drop function if exists public.get_my_radar_team_code();

drop policy if exists "Read own profile" on public.puglia_radar_profiles;
create policy "Read own profile"
  on public.puglia_radar_profiles for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Insert own profile" on public.puglia_radar_profiles;
create policy "Insert own profile"
  on public.puglia_radar_profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Update own profile" on public.puglia_radar_profiles;
create policy "Update own profile"
  on public.puglia_radar_profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Protegge anche dalle versioni dell'app non ancora aggiornate.
create or replace function public.guard_radar_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.app_state := new.app_state
    #- '{telegramCfg,botToken}'
    #- '{telegramCfg,githubPat}';

  -- Il ruolo admin si assegna solo dalla dashboard, non dall'app
  if auth.uid() is not null and new.role = 'admin' then
    if tg_op = 'INSERT' then
      new.role := 'standard';
    elsif old.role <> 'admin' then
      new.role := old.role;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_radar_profile on public.puglia_radar_profiles;
create trigger guard_radar_profile
  before insert or update on public.puglia_radar_profiles
  for each row execute function public.guard_radar_profile();

-- Ripulisce i token già salvati (il trigger fa il lavoro).
update public.puglia_radar_profiles set updated_at = updated_at;
