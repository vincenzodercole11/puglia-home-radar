-- Annunci e reminder del radar: leggibili solo dal proprietario, scrivibili solo dal monitor.
-- Le tabelle stanno nello schema private, non esposto dalle API: si passa solo da queste funzioni.
create schema if not exists private;

create table if not exists private.radar_settings (
  only_row boolean primary key default true check (only_row),
  owner_id uuid references auth.users (id) on delete set null,
  monitor_key_sha256 text
);
create table if not exists private.radar_data (
  name text primary key check (name in ('listings', 'reminders')),
  data jsonb not null check (jsonb_typeof(data) = 'array'),
  updated_at timestamptz not null default now()
);
alter table private.radar_settings enable row level security;
alter table private.radar_data enable row level security;
revoke all on private.radar_settings, private.radar_data from public, anon, authenticated;

-- Il proprietario è l'unico admin presente all'installazione; non cambia da solo in seguito.
insert into private.radar_settings (owner_id)
select (select user_id from public.puglia_radar_profiles where role = 'admin' order by updated_at limit 1)
on conflict (only_row) do nothing;

create or replace function private.is_radar_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.radar_settings where owner_id = auth.uid());
$$;

create or replace function private.check_radar_monitor(p_key text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from private.radar_settings
    where monitor_key_sha256 = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
  ) then
    raise exception 'chiave del monitor non valida' using errcode = '42501';
  end if;
end $$;

-- App: null se l'account non è quello del proprietario
create or replace function public.radar_read()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'listings', (select data from private.radar_data where name = 'listings'),
    'reminders', (select data from private.radar_data where name = 'reminders'),
    'hasMonitorKey', (select monitor_key_sha256 is not null from private.radar_settings)
  )
  where private.is_radar_owner();
$$;

-- App: crea la chiave del monitor e la mostra una volta sola; nel database resta solo l'impronta
create or replace function public.radar_new_monitor_key()
returns text language plpgsql security definer set search_path = '' as $$
declare
  new_key text := 'radar_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not private.is_radar_owner() then
    raise exception 'riservato al proprietario' using errcode = '42501';
  end if;
  update private.radar_settings
  set monitor_key_sha256 = encode(sha256(convert_to(new_key, 'UTF8')), 'hex')
  where only_row;
  return new_key;
end $$;

-- App: consegna al monitor i reminder e gli annunci inseriti a mano.
-- Gli annunci raccolti dai portali non si toccano: solo il monitor ne tiene lo storico.
create or replace function public.radar_publish(p_reminders jsonb, p_custom jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_radar_owner() then
    raise exception 'riservato al proprietario' using errcode = '42501';
  end if;
  insert into private.radar_data (name, data) values ('reminders', p_reminders)
  on conflict (name) do update set data = excluded.data, updated_at = now();

  update private.radar_data d
  set data = (
        select coalesce(jsonb_agg(c), '[]') from jsonb_array_elements(p_custom) c
        where not exists (
          select 1 from jsonb_array_elements(d.data) l
          where l->>'id' = c->>'id' and not coalesce((l->>'isCustomWatchlist')::boolean, false)
        )
      ) || (
        select coalesce(jsonb_agg(l), '[]') from jsonb_array_elements(d.data) l
        where not coalesce((l->>'isCustomWatchlist')::boolean, false)
           or not exists (select 1 from jsonb_array_elements(p_custom) c where c->>'id' = l->>'id')
      ),
      updated_at = now()
  where name = 'listings';
end $$;

create or replace function public.radar_monitor_load(p_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_radar_monitor(p_key);
  return (select coalesce(jsonb_object_agg(name, data), '{}') from private.radar_data);
end $$;

-- Ciò che l'app ha consegnato mentre il monitor girava non va perso.
create or replace function public.radar_monitor_save(
  p_key text, p_listings jsonb default null, p_reminders jsonb default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_radar_monitor(p_key);
  if p_listings is not null then
    if jsonb_array_length(p_listings) = 0 then
      raise exception 'elenco annunci vuoto: salvataggio rifiutato';
    end if;
    insert into private.radar_data as d (name, data) values ('listings', p_listings)
    on conflict (name) do update set
      data = excluded.data || (
        select coalesce(jsonb_agg(l), '[]') from jsonb_array_elements(d.data) l
        where coalesce((l->>'isCustomWatchlist')::boolean, false)
          and not exists (select 1 from jsonb_array_elements(excluded.data) n where n->>'id' = l->>'id')
      ),
      updated_at = now();
  end if;
  if p_reminders is not null then
    insert into private.radar_data as d (name, data) values ('reminders', p_reminders)
    on conflict (name) do update set
      data = (
        select coalesce(jsonb_agg(coalesce(
          (select n from jsonb_array_elements(excluded.data) n where n->>'id' = r->>'id' limit 1), r
        )), '[]') from jsonb_array_elements(d.data) r
      ),
      updated_at = now();
  end if;
end $$;

revoke all on function private.is_radar_owner(), private.check_radar_monitor(text) from public, anon, authenticated;
revoke all on function public.radar_read(), public.radar_new_monitor_key(), public.radar_publish(jsonb, jsonb),
  public.radar_monitor_load(text), public.radar_monitor_save(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.radar_read(), public.radar_new_monitor_key(), public.radar_publish(jsonb, jsonb) to authenticated;
grant execute on function public.radar_monitor_load(text), public.radar_monitor_save(text, jsonb, jsonb) to anon;
