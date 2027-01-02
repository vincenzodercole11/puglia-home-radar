import { PropertyListing, TelegramReminder } from '../types';
import { getSupabaseClient } from './userAuth';

const CACHE_KEY = 'phr_private_listings_v1';

export type RadarData =
  | { status: 'ok'; listings: PropertyListing[] | null; reminders: TelegramReminder[]; hasMonitorKey: boolean }
  | { status: 'signed_out' | 'denied' | 'error' };

/** Gli annunci sono privati: il database li restituisce solo all'account proprietario. */
export async function readRadarData(): Promise<RadarData> {
  const sb = getSupabaseClient();
  if (!sb) return { status: 'error' };
  const { data: auth, error: authError } = await sb.auth.getSession();
  if (authError) return { status: 'error' };
  if (!auth.session) return { status: 'signed_out' };
  const { data, error } = await sb.rpc('radar_read');
  if (error) return { status: 'error' };
  if (!data) return { status: 'denied' };
  return {
    status: 'ok',
    listings: data.listings,
    reminders: data.reminders || [],
    hasMonitorKey: Boolean(data.hasMonitorKey),
  };
}

export async function publishToMonitor(
  reminders: TelegramReminder[],
  custom: PropertyListing[]
): Promise<{ error?: string }> {
  const { error } = (await getSupabaseClient()?.rpc('radar_publish', {
    p_reminders: reminders,
    p_custom: custom,
  })) || { error: { message: 'Cloud non configurato' } };
  return { error: error?.message };
}

export async function newMonitorKey(): Promise<{ key?: string; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Cloud non configurato' };
  const { data, error } = await sb.rpc('radar_new_monitor_key');
  return error ? { error: error.message } : { key: data as string };
}

/** Copia sul dispositivo per consultare gli annunci senza rete; si cancella uscendo dall'account. */
export function loadCachedListings(): PropertyListing[] {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function cacheListings(listings: PropertyListing[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(listings));
  } catch {
    // spazio esaurito: l'app funziona lo stesso quando c'è rete
  }
}

export function clearCachedListings(): void {
  localStorage.removeItem(CACHE_KEY);
  localStorage.removeItem('phr_known_prices_v1');
}
