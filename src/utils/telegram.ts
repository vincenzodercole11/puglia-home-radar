import { PROVIDERS, REMINDER_KINDS } from '../data/taxonomy';
import { EnrichedListing, TelegramConfig, TelegramReminder } from '../types';
import { formatDateIt, formatEur } from './alertEngine';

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
  const batCount = listings.filter((l) => l.macroArea === 'bat').length;
  const salentoCount = listings.filter((l) => l.macroArea === 'salento').length;
  const drops = [...listings]
    .filter((l) => l.dropFromInitialPct > 0)
    .sort((a, b) => b.dropFromInitialPct - a.dropFromInitialPct)
    .slice(0, 5);

  const topLines = drops.map((d, i) => {
    const best = [...d.providers].sort((a, b) => a.price - b.price)[0];
    return `${i + 1}. <b>${escapeHtml(d.municipality)}</b> · <a href="${best?.url || '#'}">${escapeHtml(d.title)}</a>\n   💶 <b>${formatEur(d.currentPrice)}</b> (<b>-${d.dropFromInitialPct}%</b>, ${formatEur(d.pricePerSqm)}/mq)`;
  });

  return [
    `📊 <b>DIGEST PUGLIA HOME RADAR (BAT & SALENTO)</b>`,
    `📅 Aggiornamento del ${formatDateIt(new Date().toISOString())}`,
    `📌 Monitorati: <b>${listings.length}</b> immobili (BAT: <b>${batCount}</b> · Salento: <b>${salentoCount}</b>)`,
    ``,
    `🔥 <b>Top 5 Ribassi Attivi:</b>`,
    ...topLines,
  ].join('\n');
}

export async function syncFileToGitHubRepo(
  config: TelegramConfig,
  repoFilePath: string,
  jsonContent: unknown,
  commitMessage: string
): Promise<{ ok: boolean; error?: string }> {
  const { githubOwner, githubRepo, githubPat } = config;
  if (!githubOwner || !githubRepo || !githubPat) {
    return {
      ok: false,
      error: 'Inserisci Owner, Repo e Personal Access Token GitHub nella tab Configurazione.',
    };
  }

  const apiUrl = `https://api.github.com/repos/${githubOwner.trim()}/${githubRepo.trim()}/contents/${repoFilePath}`;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${githubPat.trim()}`,
    'Content-Type': 'application/json',
  };

  try {
    let sha: string | undefined;
    const getResp = await fetch(apiUrl, { headers });
    if (getResp.ok) {
      const existing = await getResp.json();
      sha = existing.sha;
    }

    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(jsonContent, null, 2))));
    const putResp = await fetch(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: commitMessage,
        content: encoded,
        ...(sha ? { sha } : {}),
      }),
    });

    if (!putResp.ok) {
      const errData = await putResp.json().catch(() => ({}));
      return { ok: false, error: errData.message || `GitHub HTTP ${putResp.status}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Errore sync GitHub API',
    };
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
