import { TelegramReminder } from '../types';

const DAY = 24 * 3600 * 1000;

/** Segna il promemoria come inviato; se è ricorrente lo sposta alla prossima scadenza futura. */
export function advanceReminder(rem: TelegramReminder, now = new Date()): TelegramReminder {
  const lastSentAt = now.toISOString();
  const step = rem.repeat === 'daily' ? DAY : rem.repeat === 'weekly' ? 7 * DAY : 0;
  if (!step) return { ...rem, sent: true, lastSentAt };
  const due = new Date(rem.dueAt).getTime();
  const periods = Math.max(1, Math.floor((now.getTime() - due) / step) + 1);
  return { ...rem, sent: false, lastSentAt, dueAt: new Date(due + periods * step).toISOString() };
}
