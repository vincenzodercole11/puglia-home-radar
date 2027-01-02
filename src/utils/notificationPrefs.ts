import defaults from '../data/defaultNotificationPrefs.json';
import { NotificationPrefs, PropertyCategory } from '../types';

export function normalizePrefs(raw?: Partial<NotificationPrefs> | null): NotificationPrefs {
  return { ...(defaults as NotificationPrefs), ...(raw || {}) };
}

export function wantsDrop(prefs: NotificationPrefs, category: PropertyCategory, dropPct: number): boolean {
  return (
    prefs.enabled &&
    prefs.drops &&
    dropPct >= prefs.minDropPct &&
    (prefs.categories.length === 0 || prefs.categories.includes(category))
  );
}
