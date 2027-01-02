-- Il monitor orario legge le preferenze di notifica del dispositivo a cui sta per scrivere.
-- L'endpoint push è un indirizzo lungo e casuale, noto solo al dispositivo e ai secret del
-- monitor: chi non lo conosce non ottiene nulla. Non restituisce dati personali.
create or replace function public.radar_push_settings(p_endpoint text)
returns jsonb
language sql
stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'prefs', p.app_state->'notificationPrefs',
    'rules', p.app_state->'alertRules'
  )
  from public.puglia_radar_profiles p
  where length(p_endpoint) > 100
    and p.push_subscription->>'endpoint' = p_endpoint
  order by p.updated_at desc
  limit 1;
$$;
revoke all on function public.radar_push_settings(text) from public;
grant execute on function public.radar_push_settings(text) to anon, authenticated;
