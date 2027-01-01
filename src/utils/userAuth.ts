import { Capacitor } from '@capacitor/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  RadarUserProfile,
  SavedAlertRule,
  TelegramConfig,
  UserRole,
  UserWorkspaceSnapshot,
} from '../types';
import { AppUpdater } from './appUpdater';

export const ROLE_META: Record<
  UserRole,
  { label: string; short: string; icon: string; badgeClass: string; desc: string }
> = {
  admin: {
    label: 'Admin Proprietario',
    short: 'Admin',
    icon: '👑',
    badgeClass: 'border-amber-500/50 bg-amber-500/20 text-amber-200',
    desc: 'Accesso completo: preferiti, CRM, prezzi, configurazione Cloud/Supabase e sync GitHub.',
  },
  standard: {
    label: 'Acquirente Personale',
    short: 'Utente',
    icon: '🏠',
    badgeClass: 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200',
    desc: 'Spazio privato isolato: propri preferiti, note trattativa CRM, regole alert e Chat ID Telegram personale.',
  },
  partner: {
    label: 'Partner / Famiglia',
    short: 'Team',
    icon: '🤝',
    badgeClass: 'border-sky-500/50 bg-sky-500/20 text-sky-200',
    desc: 'Collabora con lo stesso Codice Team condividendo shortlist, visite e note immobiliari.',
  },
  viewer: {
    label: 'Ospite (Sola Lettura)',
    short: 'Ospite',
    icon: '👁️',
    badgeClass: 'border-slate-600 bg-slate-800 text-slate-300',
    desc: 'Può esplorare mappa, filtri e simulatore mutuo/ROI ma non può modificare o cancellare dati.',
  },
};

export function canUserEditWorkspace(role: UserRole): boolean {
  return role !== 'viewer';
}

export function canUserManageSystem(role: UserRole): boolean {
  return role === 'admin';
}

const PROFILES_LIST_KEY = 'phr_profiles_registry_v1';
const ACTIVE_PROFILE_KEY = 'phr_active_profile_id_v1';
const SUPABASE_RUNTIME_CFG_KEY = 'phr_supabase_cfg_v1';

const LEGACY_KEYS = {
  customListings: 'phr_custom_listings_v2',
  favorites: 'phr_favorites_v2',
  userMeta: 'phr_user_meta_v1',
  reminders: 'phr_reminders_v2',
  alertRules: 'phr_alert_rules_v2',
  telegramCfg: 'phr_telegram_cfg_v1',
};

const AVATAR_COLORS = [
  'bg-amber-500 text-slate-950',
  'bg-emerald-500 text-slate-950',
  'bg-sky-500 text-slate-950',
  'bg-violet-500 text-white',
  'bg-rose-500 text-white',
  'bg-teal-400 text-slate-950',
];

export function pickAvatarColor(index: number): string {
  return AVATAR_COLORS[index % AVATAR_COLORS.length];
}

export function getDefaultAlertRules(): SavedAlertRule[] {
  return [
    {
      id: 'rule-bat-1',
      name: 'BAT & Murgia · Ribassi o < 2.100 €/mq',
      macroArea: 'bat',
      municipality: '',
      maxPrice: 260000,
      maxEurSqm: 2100,
      categories: [],
      notifyTelegram: true,
      active: true,
    },
    {
      id: 'rule-salento-2',
      name: 'Salento Ionico & Leuca · Occasioni entro 230k',
      macroArea: 'salento_ionico_leuca',
      municipality: '',
      maxPrice: 230000,
      minDropPct: 8,
      categories: [],
      notifyTelegram: true,
      active: true,
    },
    {
      id: 'rule-itria-3',
      name: 'Valle d’Itria & Dune Ioniche · Sotto media €/mq',
      macroArea: 'taranto_arco_ionico',
      municipality: '',
      maxPrice: 250000,
      categories: [],
      notifyTelegram: true,
      active: true,
    },
  ];
}

export function getDefaultTelegramConfig(): TelegramConfig {
  return {
    botToken: '',
    chatId: '',
    autoNotifyDrops: true,
    digestFrequency: 'daily',
    githubOwner: 'vincenzodercole11',
    githubRepo: 'puglia-home-radar',
    githubPat: '',
  };
}

export function loadProfilesRegistry(): RadarUserProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_LIST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // fallback below
  }

  const initialProfiles: RadarUserProfile[] = [
    {
      id: 'default',
      displayName: 'Principale (Admin)',
      role: 'admin',
      isCloud: false,
      avatarColor: AVATAR_COLORS[0],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'guest_demo',
      displayName: 'Ospite Demo',
      role: 'viewer',
      isCloud: false,
      avatarColor: AVATAR_COLORS[3],
      createdAt: new Date().toISOString(),
    },
  ];
  saveProfilesRegistry(initialProfiles);
  return initialProfiles;
}

export function saveProfilesRegistry(profiles: RadarUserProfile[]): void {
  try {
    localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(profiles));
  } catch {
    // ignore quota errors
  }
}

export function loadActiveProfileId(profiles: RadarUserProfile[]): string {
  const saved = localStorage.getItem(ACTIVE_PROFILE_KEY);
  if (saved && profiles.some((p) => p.id === saved)) return saved;
  return profiles[0]?.id || 'default';
}

export function saveActiveProfileId(profileId: string): void {
  localStorage.setItem(ACTIVE_PROFILE_KEY, profileId);
}

function profileStorageKey(profileId: string, field: keyof typeof LEGACY_KEYS): string {
  if (profileId === 'default') return LEGACY_KEYS[field];
  return `phr_u_${profileId}_${field}`;
}

export function loadWorkspaceForProfile(profileId: string): UserWorkspaceSnapshot {
  const safeParse = <T>(raw: string | null, fallback: T): T => {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };

  return {
    favorites: safeParse<string[]>(
      localStorage.getItem(profileStorageKey(profileId, 'favorites')),
      []
    ),
    userMetaMap: safeParse(
      localStorage.getItem(profileStorageKey(profileId, 'userMeta')),
      {}
    ),
    customListings: safeParse(
      localStorage.getItem(profileStorageKey(profileId, 'customListings')),
      []
    ),
    reminders: safeParse(
      localStorage.getItem(profileStorageKey(profileId, 'reminders')),
      []
    ),
    alertRules: safeParse(
      localStorage.getItem(profileStorageKey(profileId, 'alertRules')),
      getDefaultAlertRules()
    ),
    telegramCfg: safeParse(
      localStorage.getItem(profileStorageKey(profileId, 'telegramCfg')),
      getDefaultTelegramConfig()
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function saveWorkspaceForProfile(
  profileId: string,
  snapshot: UserWorkspaceSnapshot
): void {
  try {
    localStorage.setItem(
      profileStorageKey(profileId, 'favorites'),
      JSON.stringify(snapshot.favorites)
    );
    localStorage.setItem(
      profileStorageKey(profileId, 'userMeta'),
      JSON.stringify(snapshot.userMetaMap)
    );
    localStorage.setItem(
      profileStorageKey(profileId, 'customListings'),
      JSON.stringify(snapshot.customListings)
    );
    localStorage.setItem(
      profileStorageKey(profileId, 'reminders'),
      JSON.stringify(snapshot.reminders)
    );
    localStorage.setItem(
      profileStorageKey(profileId, 'alertRules'),
      JSON.stringify(snapshot.alertRules)
    );
    localStorage.setItem(
      profileStorageKey(profileId, 'telegramCfg'),
      JSON.stringify(snapshot.telegramCfg)
    );
  } catch {
    // ignore storage quota errors
  }
}

export interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
}

const DEFAULT_SUPABASE_URL = 'https://snnivmxqcwdchwrsvxtr.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_jiqQPgUXU32NVse7u39VRg_EQvipY4m';

export function getSupabaseConfig(): SupabaseRuntimeConfig | null {
  try {
    const raw = localStorage.getItem(SUPABASE_RUNTIME_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SupabaseRuntimeConfig;
      if (parsed?.url?.startsWith('https://') && parsed?.anonKey?.length > 20) {
        return { url: parsed.url.trim(), anonKey: parsed.anonKey.trim() };
      }
    }
  } catch {
    // ignore
  }
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const envUrl = metaEnv?.VITE_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL;
  const envKey = metaEnv?.VITE_SUPABASE_ANON_KEY?.trim() || DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey };
  }
  return null;
}

export function saveSupabaseRuntimeConfig(cfg: SupabaseRuntimeConfig | null): void {
  if (!cfg || !cfg.url.trim() || !cfg.anonKey.trim()) {
    localStorage.removeItem(SUPABASE_RUNTIME_CFG_KEY);
  } else {
    localStorage.setItem(
      SUPABASE_RUNTIME_CFG_KEY,
      JSON.stringify({ url: cfg.url.trim(), anonKey: cfg.anonKey.trim() })
    );
  }
  cachedClient = null;
  cachedClientSig = '';
}

let cachedClient: SupabaseClient | null = null;
let cachedClientSig = '';

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const sig = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedClientSig === sig) return cachedClient;

  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: !Capacitor.isNativePlatform(),
      flowType: 'pkce',
    },
  });
  cachedClientSig = sig;
  return cachedClient;
}

/**
 * Triggers Google OAuth safely across Web, PWA, and Native Capacitor Android APK:
 * - On Native Android APK: uses skipBrowserRedirect + AppUpdater.openUrl (system Chrome)
 *   with pugliaradar://auth/callback Deep Link to avoid Google 403 disallowed_useragent!
 */
export async function startGoogleOAuthLogin(): Promise<{ error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Configura prima Supabase URL e Anon Key nella tab Cloud.' };

  if (Capacitor.isNativePlatform()) {
    const { data, error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: 'pugliaradar://auth/callback',
        skipBrowserRedirect: true,
      },
    });
    if (error) return { error: error.message };
    if (data?.url) {
      await AppUpdater.openUrl({ url: data.url });
    }
    return {};
  }

  const redirectUrl = `${window.location.origin}${window.location.pathname}`;
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: redirectUrl,
    },
  });
  return error ? { error: error.message } : {};
}

export async function handleNativeOAuthCallbackPayload(payload: string): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb || !payload) return false;
  try {
    const fakeUrl = new URL(`https://pugliaradar.local/callback${payload}`);
    const code = fakeUrl.searchParams.get('code');
    if (code) {
      const { error } = await sb.auth.exchangeCodeForSession(code);
      return !error;
    }
    const hashParams = new URLSearchParams(fakeUrl.hash.replace(/^#/, ''));
    const accessToken = hashParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token');
    if (accessToken && refreshToken) {
      const { error } = await sb.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      return !error;
    }
  } catch {
    return false;
  }
  return false;
}

export async function pullCloudUserWorkspace(userId: string): Promise<{
  profileMeta?: { displayName: string; role: UserRole; teamCode?: string };
  workspace?: UserWorkspaceSnapshot;
} | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data, error } = await sb
    .from('puglia_radar_profiles')
    .select('display_name, role, team_code, app_state')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;
  const role = (['admin', 'standard', 'partner', 'viewer'].includes(data.role)
    ? data.role
    : 'standard') as UserRole;

  return {
    profileMeta: {
      displayName: data.display_name || 'Utente Cloud',
      role,
      teamCode: data.team_code || undefined,
    },
    workspace:
      data.app_state && typeof data.app_state === 'object' && Array.isArray(data.app_state.favorites)
        ? (data.app_state as UserWorkspaceSnapshot)
        : undefined,
  };
}

export async function pushCloudUserWorkspace(
  userId: string,
  email: string | undefined,
  profile: RadarUserProfile,
  workspace: UserWorkspaceSnapshot
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase non configurato' };

  let pushSubJson: unknown = null;
  try {
    const rawSub = localStorage.getItem('phr_webpush_sub_v1');
    if (rawSub) pushSubJson = JSON.parse(rawSub);
  } catch {
    // ignore
  }

  const { error } = await sb.from('puglia_radar_profiles').upsert(
    {
      user_id: userId,
      email: email || profile.email || null,
      display_name: profile.displayName,
      role: profile.role,
      team_code: profile.teamCode || null,
      app_state: workspace,
      telegram_chat_id: workspace.telegramCfg.chatId || null,
      push_subscription: pushSubJson,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  return error ? { ok: false, error: error.message } : { ok: true };
}

export const SUPABASE_RLS_SCHEMA_SQL = `-- Schema Multi-Utente & Row-Level Security per Puglia Radar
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

create index if not exists idx_puglia_radar_profiles_team_code
  on public.puglia_radar_profiles(team_code)
  where team_code is not null and team_code <> '';

alter table public.puglia_radar_profiles enable row level security;

create or replace function public.get_my_radar_team_code()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select team_code from public.puglia_radar_profiles where user_id = auth.uid();
$$;

create policy "Read own or shared team profile"
  on public.puglia_radar_profiles for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (
      team_code is not null
      and team_code <> ''
      and team_code = public.get_my_radar_team_code()
    )
  );

create policy "Insert own profile"
  on public.puglia_radar_profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Update own profile"
  on public.puglia_radar_profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
`;
