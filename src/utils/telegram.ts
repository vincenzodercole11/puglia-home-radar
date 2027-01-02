import { PROVIDERS, REMINDER_KINDS } from '../data/taxonomy';
import { EnrichedListing, PropertyListing, TelegramConfig, TelegramReminder } from '../types';
import { formatDateIt, formatEur, formatRentSqm } from './alertEngine';

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  htmlText: string
): Promise<{ ok: boolean; error?: string }> {
  if (!botToken.trim() || !chatId.trim()) {
    return {
      ok: false,
      error: 'Configura prima Bot Token e Chat ID nel pannello Telegram.',
    };
  }

  try {
    const resp = await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId.trim(),
        text: htmlText,
        parse_mode: 'HTML',
        disable_web_page_preview: false,
      }),
    });
    const data = await resp.json();
    if (!data.ok) {
      return { ok: false, error: data.description || 'Errore API Telegram' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Errore di rete verso Telegram',
    };
  }
}

export async function detectTelegramChatId(
  botToken: string
): Promise<{ ok: boolean; chatId?: string; chatTitle?: string; error?: string }> {
  if (!botToken.trim()) {
    return { ok: false, error: 'Inserisci prima il Bot Token fornito da @BotFather.' };
  }

  try {
    const resp = await fetch(`https://api.telegram.org/bot${botToken.trim()}/getUpdates`);
    const data = await resp.json();
    if (!data.ok) {
      return { ok: false, error: data.description || 'Token non valido' };
    }
    const updates = Array.isArray(data.result) ? data.result : [];
    for (let i = updates.length - 1; i >= 0; i--) {
      const msg =
        updates[i].message ||
        updates[i].channel_post ||
        updates[i].edited_message;
      if (msg?.chat?.id) {
        const title =
          msg.chat.title ||
          [msg.chat.first_name, msg.chat.last_name].filter(Boolean).join(' ') ||
          msg.chat.username ||
          'Chat rilevata';
        return { ok: true, chatId: String(msg.chat.id), chatTitle: title };
      }
    }
    return {
      ok: false,
      error: 'Nessun messaggio trovato: apri il tuo Bot su Telegram, premi Avvia (/start) o scrivi "ciao" e riprova.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Impossibile contattare Telegram',
    };
  }
}

export function formatListingTelegramHtml(item: EnrichedListing, headerPrefix = '🏠 SCHEDA RADAR PUGLIA'): string {
  const dropLine =
    item.dropFromInitialEur > 0
      ? `\n📉 <b>Ribasso:</b> -${item.dropFromInitialPct}% (-${formatEur(item.dropFromInitialEur)} da ${formatEur(item.initialPrice)})`
      : '';

  const alertsLine =
    item.alerts.length > 0
      ? `\n🚨 <b>Segnali:</b> ${item.alerts.map((a) => a.label).join(' · ')}`
      : '';

  const links = [...item.providers]
    .sort((a, b) => a.price - b.price)
    .map(
      (p) =>
        `• <a href="${p.url}">${PROVIDERS[p.provider].name}</a>: <b>${formatEur(p.price)}</b> (${escapeHtml(p.agencyName)})`
    )
    .join('\n');

  return [
    `<b>${escapeHtml(headerPrefix)}</b>`,
    `📍 <b>${escapeHtml(item.municipality)} (${item.province})</b> — ${escapeHtml(item.microZone)}`,
    `<b>${escapeHtml(item.title)}</b>`,
    ``,
    `💶 <b>Prezzo attuale:</b> ${formatEur(item.currentPrice)} (${formatEur(item.pricePerSqm)}/mq | ${item.vsZoneAvgPct > 0 ? '+' : ''}${item.vsZoneAvgPct}% vs zona)`,
    `👤 <b>Venditore:</b> ${
      item.sellerType === 'private'
        ? `Privato · Senza Agenzia (risparmio provvigioni ~${formatEur(item.estimatedAgencyFeeSavingEur)})`
        : escapeHtml(item.providers[0]?.agencyName || 'Agenzia Immobiliare')
    }`,
    `🔑 <b>Affitto medio zona:</b> ${formatRentSqm(item.zoneRentEurSqmMonth)}/mese (~${formatEur(item.estimatedMonthlyRentEur)}/mese · Resa 4+4: <b>${item.grossLongTermYieldPct}%</b>)`,
    `📐 <b>Dati:</b> ${item.sqm} mq · ${item.rooms} locali · Mare a ${item.seaDistanceKm} km · Score <b>${item.dealScore}/100</b>${dropLine}${alertsLine}`,
    ``,
    `🔗 <b>Provider monitorati:</b>`,
    links,
  ].join('\n');
}

export function formatReminderTelegramHtml(
  reminder: TelegramReminder,
  linkedListing?: EnrichedListing
): string {
  const meta = REMINDER_KINDS[reminder.kind];
  const lines = [
    `${meta.emoji} <b>REMINDER PUGLIA HOME RADAR</b>`,
    `<b>${escapeHtml(reminder.title)}</b>`,
    `🗓️ <b>Scadenza:</b> ${new Date(reminder.dueAt).toLocaleString('it-IT')}`,
    `🏷️ <b>Tipo:</b> ${escapeHtml(meta.label)}`,
  ];

  if (reminder.municipality) {
    lines.push(`📍 <b>Comune/Area:</b> ${escapeHtml(reminder.municipality)}`);
  }
  if (reminder.targetPrice) {
    lines.push(`🎯 <b>Target Prezzo / Offerta:</b> ${formatEur(reminder.targetPrice)}`);
  }
  if (reminder.notes) {
    lines.push(`📝 <b>Note:</b> ${escapeHtml(reminder.notes)}`);
  }
  if (linkedListing) {
    const bestUrl = [...linkedListing.providers].sort((a, b) => a.price - b.price)[0]?.url;
    lines.push(
      ``,
      `🏠 <b>Immobile collegato:</b> ${escapeHtml(linkedListing.title)} — <b>${formatEur(linkedListing.currentPrice)}</b> (${formatEur(linkedListing.pricePerSqm)}/mq)`,
      bestUrl ? `🔗 <a href="${bestUrl}">Apri annuncio miglior prezzo</a>` : ''
    );
  }

  return lines.filter(Boolean).join('\n');
}

export function formatDigestTelegramHtml(listings: EnrichedListing[]): string {
  const byProv = listings.reduce<Record<string, number>>((acc, l) => {
    acc[l.province] = (acc[l.province] || 0) + 1;
    return acc;
  }, {});
  const provSummary = Object.entries(byProv)
    .map(([k, v]) => `${k}: <b>${v}</b>`)
    .join(' · ');

  const bestDeals = [...listings]
    .sort((a, b) => b.dealScore - a.dealScore)
    .slice(0, 6);

  const topLines = bestDeals.map((d, i) => {
    const best = [...d.providers].sort((a, b) => a.price - b.price)[0];
    const tag = d.dropFromInitialPct > 0 ? `-${d.dropFromInitialPct}%` : `${d.vsZoneAvgPct}% vs zona`;
    return `${i + 1}. <b>${escapeHtml(d.municipality)} (${d.province})</b> · <a href="${best?.url || '#'}">${escapeHtml(d.title)}</a>\n   💶 <b>${formatEur(d.currentPrice)}</b> (<b>${tag}</b>, ${formatEur(d.pricePerSqm)}/mq)`;
  });

  return [
    `📊 <b>DIGEST PUGLIA HOME RADAR (7 MACROZONE)</b>`,
    `📅 Aggiornamento del ${formatDateIt(new Date().toISOString())}`,
    `📌 Monitorati: <b>${listings.length}</b> immobili (${provSummary})`,
    ``,
    `🔥 <b>Top 6 Opportunità & Ribassi:</b>`,
    ...topLines,
  ].join('\n');
}

/** Il repo del radar è pubblico: le informazioni di trattativa non devono finirci. */
export function redactReminder(rem: TelegramReminder): TelegramReminder {
  const { notes: _notes, targetPrice: _targetPrice, ...rest } = rem;
  return rest;
}

/**
 * Aggiunge gli annunci inseriti a mano al file live senza toccare quelli raccolti dal cron,
 * che è l'unico a tenerne lo storico.
 */
export function mergeIntoRemoteListings(
  remote: PropertyListing[],
  custom: PropertyListing[]
): PropertyListing[] {
  const harvestedIds = new Set(remote.filter((l) => !l.isCustomWatchlist).map((l) => l.id));
  const added = custom.filter((l) => !harvestedIds.has(l.id));
  const addedIds = new Set(added.map((l) => l.id));
  return [...added, ...remote.filter((l) => !addedIds.has(l.id))];
}

export async function syncWorkspaceToGitHub(
  config: TelegramConfig,
  reminders: TelegramReminder[],
  customListings: PropertyListing[]
): Promise<{ ok: boolean; error?: string; redacted?: boolean }> {
  const { githubOwner, githubRepo, githubPat } = config;
  if (!githubOwner || !githubRepo || !githubPat) {
    return {
      ok: false,
      error: 'Inserisci Owner, Repo e Personal Access Token GitHub nella tab Configurazione.',
    };
  }

  const repoUrl = `https://api.github.com/repos/${githubOwner.trim()}/${githubRepo.trim()}`;
  const request = async (url: string, init: RequestInit = {}, accept = 'application/vnd.github+json') => {
    const resp = await fetch(url, {
      cache: 'no-store',
      ...init,
      headers: { Accept: accept, Authorization: `Bearer ${githubPat.trim()}` },
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.message || `GitHub HTTP ${resp.status}`);
    }
    return resp.json();
  };

  const updateFile = async <T>(path: string, message: string, update: (remote: T) => T) => {
    const url = `${repoUrl}/contents/${path}`;
    // Lo sha va letto prima del contenuto: se il cron scrive nel frattempo GitHub rifiuta il salvataggio
    const { sha } = await request(url);
    const remote = (await request(url, {}, 'application/vnd.github.raw+json')) as T;
    const json = JSON.stringify(update(remote), null, 2) + '\n';
    await request(url, {
      method: 'PUT',
      body: JSON.stringify({ message, content: btoa(unescape(encodeURIComponent(json))), sha }),
    });
  };

  try {
    const repo = await request(repoUrl);
    const redacted = repo.private !== true;
    await updateFile<TelegramReminder[]>(
      'public/data/reminders.json',
      'chore(radar): sync telegram reminders from web UI',
      () => (redacted ? reminders.map(redactReminder) : reminders)
    );
    await updateFile<PropertyListing[]>(
      'public/data/listings.json',
      'chore(radar): sync custom listings from web UI',
      (remote) => mergeIntoRemoteListings(remote, customListings)
    );
    return { ok: true, redacted };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Errore sync GitHub API',
    };
  }
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
