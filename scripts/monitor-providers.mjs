#!/usr/bin/env node
/**
 * Puglia Home Radar — Regional Multi-Provider Harvester (All 7 Puglia Macrozones)
 *
 * Pulls REAL live property ads with verified direct links & photos from Casa.it + Subito.it
 * across all 6 Puglia provinces (FG, BT, BA, BR, TA, LE) organized into 7 Macrozone:
 *  1. Gargano, Daunia & Tavoliere (FG)
 *  2. Costa Imperiale BAT & Alta Murgia (BT)
 *  3. Terra di Bari, Costa Sud & Murgia dei Trulli (BA)
 *  4. Valle d'Itria & Alto Salento (BR / BA / TA)
 *  5. Taranto, Gravine & Dune Ioniche (TA)
 *  6. Lecce Barocca & Salento Adriatico (LE)
 *  7. Salento Ionico & Capo di Leuca (LE)
 */

import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let webpush = null;
try {
  webpush = require('web-push');
} catch {
  webpush = null;
}

import {
  applyPresence,
  escapeHtml,
  formatEur,
  formatNewListingsMessage,
  interpretAdPage,
  isActiveListing,
  isScanDue,
  lastScanAt,
  matchesAnyRule,
  nextDueAt,
  parseCasaPage,
  parseSubitoPages,
  pushFilter,
  reconcileListings,
  selectPresenceChecks,
} from './lib/radar-core.mjs';
import { TARGET_TOWNS } from './lib/towns.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LISTINGS_PATH = path.join(ROOT, 'public', 'data', 'listings.json');
const REMINDERS_PATH = path.join(ROOT, 'public', 'data', 'reminders.json');

const DEFAULT_RULES_PATH = path.join(ROOT, 'src', 'data', 'defaultAlertRules.json');

const SUPABASE_PUBLIC_PATH = path.join(ROOT, 'src', 'data', 'supabasePublic.json');

const DRY_RUN = process.argv.includes('--dry-run');
const SKIP_HARVEST = process.argv.includes('--skip-harvest');
const FORCE_SCAN = process.env.FORCE_SCAN === 'true' || process.argv.includes('--force-scan');
const MONITOR_KEY = (process.env.RADAR_MONITOR_KEY || '').trim();
const SEND_DIGEST = process.env.SEND_DIGEST === 'true' || process.argv.includes('--digest');
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
const WEB_PUSH_SUBSCRIPTIONS_RAW = process.env.WEB_PUSH_SUBSCRIPTIONS || '';

if (webpush && VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  try {
    webpush.setVapidDetails('mailto:radar@pugliaradar.app', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  } catch (e) {
    console.warn('VAPID setup skipped:', e.message);
  }
}

const sleep = (t) => new Promise((resolve) => setTimeout(resolve, t));

/** Regole per il canale Telegram principale: secret ALERT_RULES_JSON, altrimenti quelle predefinite. */
async function loadChannelRules() {
  if (process.env.ALERT_RULES_JSON) {
    try {
      const parsed = JSON.parse(process.env.ALERT_RULES_JSON);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      /* segnalato sotto */
    }
    console.warn('ALERT_RULES_JSON non valido: uso le regole predefinite');
  }
  return JSON.parse(await fs.readFile(DEFAULT_RULES_PATH, 'utf8'));
}

async function fetchPage(url) {
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(11000),
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'it-IT,it;q=0.9',
      },
    });
    return { status: r.status, url: r.url, html: r.ok ? await r.text() : null };
  } catch {
    return { status: 0, url, html: null };
  }
}

async function mapInBatches(items, size, fn) {
  const out = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  }
  return out;
}

async function harvestTown(town) {
  const [casa, ...subito] = await Promise.all([town.casaUrl, ...town.subitoUrls].map(fetchPage));
  const casaPage = parseCasaPage(casa.html, town);
  const subitoPage = parseSubitoPages(
    subito.map((p) => p.html),
    town
  );
  const show = (p) => (p.ok ? p.ads.length : 'non letto');
  console.log(
    `  [${town.province} · ${town.municipality}] Casa.it=${show(casaPage)}, Subito.it=${
      town.subitoUrls.length ? show(subitoPage) : '-'
    }`
  );
  return [casaPage, subitoPage];
}

async function checkPresence(listing) {
  const verdicts = [];
  for (const offer of listing.providers.filter((p) => p.externalId)) {
    verdicts.push(interpretAdPage(await fetchPage(offer.url), offer.externalId));
  }
  if (verdicts.includes('online')) return 'online';
  return verdicts.length > 0 && verdicts.every((v) => v === 'gone') ? 'gone' : 'unknown';
}

function channelSubscriptions() {
  try {
    const parsed = JSON.parse(WEB_PUSH_SUBSCRIPTIONS_RAW);
    return (Array.isArray(parsed) ? parsed : [parsed]).filter((sub) => sub?.endpoint);
  } catch {
    return [];
  }
}

async function pushTo(sub, payload) {
  if (DRY_RUN || !webpush || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return false;
  try {
    await webpush.sendNotification(sub, JSON.stringify(payload));
    console.log('  [web-push] Notifica accettata dal servizio push');
    return true;
  } catch (err) {
    console.warn('  [web-push] Invio fallito:', err.statusCode || err.message);
    return false;
  }
}

/** Chiama una funzione del database con la chiave pubblica, riprovando sugli errori temporanei. */
async function cloudRpc(name, args) {
  const pub = JSON.parse(await fs.readFile(SUPABASE_PUBLIC_PATH, 'utf8'));
  const url = (process.env.SUPABASE_URL || pub.url).trim().replace(/\/$/, '');
  const key = (process.env.SUPABASE_ANON_KEY || pub.publishableKey).trim();
  for (let attempt = 1; ; attempt++) {
    try {
      const resp = await fetch(`${url}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(20000),
      });
      const text = await resp.text();
      if (!resp.ok) throw new Error(`HTTP ${resp.status} ${text.slice(0, 200)}`);
      return text ? JSON.parse(text) : null;
    } catch (err) {
      console.warn(`  [cloud] ${name} (tentativo ${attempt}):`, err.message);
      if (attempt === 3) throw err;
      await sleep(attempt * 2000);
    }
  }
}

/** Preferenze scelte nell'app per il dispositivo; null se non è collegato a un profilo cloud. */
const loadPushSettings = (endpoint) =>
  cloudRpc('radar_push_settings', { p_endpoint: endpoint }).catch(() => null);

async function loadDevices(defaultRules) {
  const devices = [];
  for (const sub of channelSubscriptions()) {
    const settings = await loadPushSettings(sub.endpoint);
    console.log(
      `  [web-push] Dispositivo ${devices.length + 1}: ${
        settings ? "preferenze lette dall'app" : 'preferenze predefinite'
      }`
    );
    devices.push({
      sub,
      accepts: pushFilter({ prefs: settings?.prefs, rules: settings?.rules || defaultRules }),
    });
  }
  return devices;
}

/**
 * Invia ai dispositivi che accettano questo tipo di notifica. Restituisce true anche se
 * qualcuno l'ha disattivata: è una scelta, non un invio fallito da ritentare.
 */
async function pushToDevices(devices, type, payload) {
  let handled = false;
  for (const { sub, accepts } of devices) {
    if (!accepts[type]) handled = true;
    else if (await pushTo(sub, payload)) handled = true;
  }
  return handled;
}

/** Invia un messaggio e restituisce true solo se Telegram lo ha accettato. */
async function telegramTo(token, chatId, text) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json();
      if (data.ok) return true;
      console.warn(`  [telegram] Errore ${data.error_code}: ${data.description}`);
      if (data.error_code !== 429 && data.error_code < 500) return false;
      await sleep(Math.min(data.parameters?.retry_after || attempt * 2, 30) * 1000);
    } catch (err) {
      // Il messaggio d'errore di fetch non contiene l'URL, quindi nemmeno il token
      console.warn('  [telegram] Errore di rete:', err.name);
      await sleep(attempt * 2000);
    }
  }
  return false;
}

async function sendTelegram(htmlText) {
  if (!BOT_TOKEN || !CHAT_ID || DRY_RUN) {
    // I log di GitHub Actions sono pubblici: l'anteprima si vede solo in prova
    if (!DRY_RUN) return false;
    console.log('\n--- [TELEGRAM PREVIEW / NON INVIATO] ---');
    console.log(htmlText.replace(/<[^>]+>/g, ''));
    console.log('----------------------------------------');
    return false;
  }
  return telegramTo(BOT_TOKEN, CHAT_ID, htmlText);
}

const dropPctOf = ({ item, oldPrice }) =>
  Number((((oldPrice - item.currentPrice) / oldPrice) * 100).toFixed(1));

function formatDropMessage({ item, oldPrice }, heading = 'RIBASSO PREZZO RILEVATO') {
  const eurSqm = Math.round(item.currentPrice / Math.max(item.sqm, 1));
  return [
    `📉 <b>${escapeHtml(heading)} (-${dropPctOf({ item, oldPrice })}%)</b>`,
    `📍 <b>${escapeHtml(item.municipality)} (${item.province})</b> — ${escapeHtml(item.microZone)}`,
    `🏠 <b>${escapeHtml(item.title)}</b>`,
    `💶 <b>${formatEur(item.currentPrice)}</b> (era ${formatEur(oldPrice)} · <b>${formatEur(eurSqm)}/mq</b>)`,
    `🔗 <a href="${item.providers[0]?.url || ''}">Apri annuncio</a>`,
  ].join('\n');
}

const selectUrl = (id) => `./?select=${encodeURIComponent(id)}`;

const dropPush = (drop) => ({
  title: `📉 Ribasso -${dropPctOf(drop)}% a ${drop.item.municipality} (${drop.item.province})`,
  body: `${drop.item.title} sceso a ${formatEur(drop.item.currentPrice)}`,
  listingId: drop.item.id,
  url: selectUrl(drop.item.id),
});

const newListingsPush = (items) => ({
  title:
    items.length === 1
      ? `🆕 Nuovo annuncio a ${items[0].municipality} (${items[0].province})`
      : `🆕 ${items.length} nuovi annunci nel radar`,
  body: items
    .slice(0, 3)
    .map((l) => `${l.municipality}: ${formatEur(l.currentPrice)}, ${l.sqm} mq`)
    .join(' · '),
  listingId: items[0].id,
  url: selectUrl(items[0].id),
});

async function readJson(file, fallback) {
  let raw;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
  // Un file corrotto deve fermare il job: ripartire da zero cancellerebbe lo storico
  return JSON.parse(raw);
}

async function main() {
  // Se il cloud non risponde il job si ferma: ripartire da zero cancellerebbe lo storico
  const stored = MONITOR_KEY ? await cloudRpc('radar_monitor_load', { p_key: MONITOR_KEY }) : {};
  const existing = stored.listings || (await readJson(LISTINGS_PATH, []));
  const reminders = stored.reminders || (await readJson(REMINDERS_PATH, []));
  const now = new Date();
  let listings = existing;
  let drops = [];
  let added = [];

  const scan = !SKIP_HARVEST && (FORCE_SCAN || isScanDue(lastScanAt(existing), now));
  console.log(
    scan
      ? `[Puglia Home Radar] Scansione di ${TARGET_TOWNS.length} comuni in 7 macrozone (dryRun=${DRY_RUN})...`
      : '[Puglia Home Radar] Portali già letti in questa fascia: controllo solo i reminder'
  );

  if (scan) {
    const pages = (await mapInBatches(TARGET_TOWNS, 5, harvestTown)).flat();
    if (!pages.some((p) => p.ok)) {
      console.warn('::warning::Nessuna pagina leggibile: portali irraggiungibili o formato cambiato');
    }
    const merged = reconcileListings(existing, pages, now);
    const toCheck = selectPresenceChecks(merged.missing, now);
    const results = new Map(
      await mapInBatches(toCheck, 5, async (l) => [l.id, await checkPresence(l)])
    );
    listings = applyPresence(merged.listings, merged.missing, results, now);
    drops = merged.drops;
    // Al primo avvio tutto è "nuovo": non ha senso notificarlo
    added = existing.length > 0 ? merged.added : [];
  }

  const profiles = await loadCloudProfiles();
  // Se il proprietario del canale ha un profilo cloud valgono le regole salvate nell'app
  const owner = CHAT_ID && profiles.find((u) => u.chatId === CHAT_ID);
  const channelRules = owner ? owner.rules : await loadChannelRules();
  const devices = await loadDevices(channelRules);
  console.log(`  [web-push] Dispositivi configurati: ${devices.length}`);
  if (WEB_PUSH_SUBSCRIPTIONS_RAW && devices.length === 0) {
    console.warn('::warning::WEB_PUSH_SUBSCRIPTIONS non è leggibile: incolla il token completo, da [{ a }]');
  }

  for (const drop of drops) {
    await sendTelegram(formatDropMessage(drop));
    for (const { sub, accepts } of devices) {
      if (accepts.drop(drop.item, dropPctOf(drop))) await pushTo(sub, dropPush(drop));
    }
  }

  const channelNew = added.filter((l) => matchesAnyRule(l, channelRules, { type: 'new' }));
  if (channelNew.length > 0) await sendTelegram(formatNewListingsMessage(channelNew));
  for (const { sub, accepts } of devices) {
    const wanted = added.filter(accepts.newListing);
    if (wanted.length > 0) await pushTo(sub, newListingsPush(wanted));
  }

  await dispatchProfileAlerts(profiles, drops, added);

  const activeListings = listings.filter(isActiveListing);
  let remindersChanged = false;
  for (const rem of reminders) {
    const dueMs = new Date(rem.dueAt).getTime();
    if (rem.sent || Number.isNaN(dueMs) || dueMs > now.getTime()) continue;

    let delivered;
    if (rem.kind === 'report_periodico') {
      delivered = await sendDigestReport(activeListings, devices);
    } else {
      const linked = listings.find((l) => l.id === rem.listingId);
      const bestUrl = linked?.providers?.slice().sort((a, b) => a.price - b.price)[0]?.url;
      const viaTelegram = await sendTelegram(
        [
          `⏰ <b>REMINDER PUGLIA HOME RADAR</b>`,
          `<b>${escapeHtml(rem.title)}</b>`,
          rem.municipality ? `📍 Area: <b>${escapeHtml(rem.municipality)}</b>` : '',
          rem.targetPrice ? `🎯 Target offerta: <b>${formatEur(rem.targetPrice)}</b>` : '',
          rem.notes ? `📝 Note: ${escapeHtml(rem.notes)}` : '',
          linked ? `🏠 Immobile: ${escapeHtml(linked.title)} (${formatEur(linked.currentPrice)})` : '',
          linked && !isActiveListing(linked) ? `⚠️ Annuncio non più rilevato sui portali` : '',
          bestUrl ? `🔗 <a href="${bestUrl}">Apri annuncio</a>` : '',
        ]
          .filter(Boolean)
          .join('\n')
      );
      const viaPush = await pushToDevices(devices, 'reminders', {
        title: `⏰ Reminder Puglia Radar`,
        body: `${rem.title}${rem.municipality ? ` · ${rem.municipality}` : ''}`,
        listingId: rem.listingId || '',
        url: rem.listingId ? selectUrl(rem.listingId) : './',
      });
      delivered = viaTelegram || viaPush;
    }

    // Non consegnato: resta in agenda e si riprova alla prossima esecuzione
    if (!delivered) continue;
    rem.lastSentAt = now.toISOString();
    const next = nextDueAt(rem, now);
    if (next) rem.dueAt = next;
    else rem.sent = true;
    remindersChanged = true;
  }

  if (SEND_DIGEST) await sendDigestReport(activeListings, devices);

  const listingsChanged = JSON.stringify(listings) !== JSON.stringify(existing);
  if (!DRY_RUN && MONITOR_KEY) {
    const payload = {
      ...(listingsChanged || !stored.listings ? { p_listings: listings } : {}),
      ...(remindersChanged || !stored.reminders ? { p_reminders: reminders } : {}),
    };
    if (Object.keys(payload).length > 0) {
      await cloudRpc('radar_monitor_save', { p_key: MONITOR_KEY, ...payload });
      console.log(`  [cloud] Salvati nell'archivio privato: ${Object.keys(payload).join(', ')}`);
    }
  } else if (!DRY_RUN) {
    if (listingsChanged) {
      await fs.writeFile(LISTINGS_PATH, JSON.stringify(listings, null, 2) + '\n', 'utf8');
    }
    if (remindersChanged) {
      await fs.writeFile(REMINDERS_PATH, JSON.stringify(reminders, null, 2) + '\n', 'utf8');
    }
  }

  console.log(
    `[Puglia Home Radar] Fine. Attivi=${activeListings.length}, non più rilevati=${
      listings.length - activeListings.length
    }, nuovi=${added.length}, ribassi=${drops.length}, salvato=${!DRY_RUN && listingsChanged}`
  );
}

async function sendDigestReport(listings, devices) {
  const byProv = listings.reduce((acc, l) => {
    acc[l.province] = (acc[l.province] || 0) + 1;
    return acc;
  }, {});
  const provStr = Object.entries(byProv)
    .map(([p, c]) => `${p}: <b>${c}</b>`)
    .join(' · ');

  const bestValue = listings
    .map((l) => {
      const eurSqm = Math.round(l.currentPrice / Math.max(l.sqm, 1));
      const vsZone = l.zoneBenchmarkEurSqm
        ? Number((((eurSqm - l.zoneBenchmarkEurSqm) / l.zoneBenchmarkEurSqm) * 100).toFixed(1))
        : 0;
      const dropPct =
        l.initialPrice > l.currentPrice
          ? Number((((l.initialPrice - l.currentPrice) / l.initialPrice) * 100).toFixed(1))
          : 0;
      return { ...l, eurSqm, vsZone, dropPct };
    })
    .sort((a, b) => b.dropPct * 3 - b.vsZone - (a.dropPct * 3 - a.vsZone))
    .slice(0, 7);

  const lines = bestValue.map((d, idx) => {
    const url = d.providers?.[0]?.url || '#';
    const tag = d.dropPct > 0 ? `-${d.dropPct}%` : `${d.vsZone}% vs zona`;
    return `${idx + 1}. <b>${escapeHtml(d.municipality)} (${d.province})</b> — <a href="${url}">${escapeHtml(d.title)}</a>\n   💶 <b>${formatEur(d.currentPrice)}</b> (${formatEur(d.eurSqm)}/mq · <b>${tag}</b>)`;
  });

  const viaTelegram = await sendTelegram(
    [
      `📊 <b>DIGEST REGIONALE PUGLIA HOME RADAR (7 MACROZONE)</b>`,
      `📌 Annunci reali attivi: <b>${listings.length}</b> (${provStr})`,
      ``,
      `🔥 <b>Top Opportunità & Ribassi Verificati:</b>`,
      ...lines,
    ].join('\n')
  );
  let viaPush = false;
  if (bestValue[0]) {
    viaPush = await pushToDevices(devices, 'digest', {
      title: `📊 Digest Puglia Radar (${listings.length} annunci attivi)`,
      body: `Top occasione: ${bestValue[0].municipality} a ${formatEur(bestValue[0].currentPrice)} (${formatEur(bestValue[0].eurSqm)}/mq)`,
      listingId: bestValue[0].id,
      url: `./?select=${encodeURIComponent(bestValue[0].id)}`,
    });
  }
  return viaTelegram || viaPush;
}

async function loadCloudProfiles() {
  const sbUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const sbServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!sbUrl || !sbServiceKey || DRY_RUN) return [];
  try {
    const resp = await fetch(
      `${sbUrl}/rest/v1/puglia_radar_profiles?select=display_name,app_state,telegram_chat_id,push_subscription`,
      { headers: { apikey: sbServiceKey, Authorization: `Bearer ${sbServiceKey}` } }
    );
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const rows = await resp.json();
    return rows.map((u) => ({
      name: u.display_name || 'Utente',
      rules: Array.isArray(u.app_state?.alertRules) ? u.app_state.alertRules : [],
      chatId: String(u.telegram_chat_id || u.app_state?.telegramCfg?.chatId || '').trim(),
      push: u.push_subscription?.endpoint ? u.push_subscription : null,
      accepts: pushFilter({ prefs: u.app_state?.notificationPrefs, rules: u.app_state?.alertRules }),
    }));
  } catch (err) {
    console.warn('[Supabase] Profili non caricati:', err.message);
    return [];
  }
}

/** Alert personali: il bot è sempre quello del canale, i token degli utenti non vanno nel cloud. */
async function dispatchProfileAlerts(profiles, drops, added) {
  const channelEndpoints = new Set(channelSubscriptions().map((s) => s.endpoint));
  for (const user of profiles) {
    // Chi riceve già il canale principale non deve ricevere doppioni
    const chatId = BOT_TOKEN && user.chatId !== CHAT_ID ? user.chatId : '';
    const push = user.push && !channelEndpoints.has(user.push.endpoint) ? user.push : null;

    for (const drop of drops) {
      const dropPct = dropPctOf(drop);
      if (chatId && matchesAnyRule(drop.item, user.rules, { type: 'drop', dropPct })) {
        await telegramTo(BOT_TOKEN, chatId, formatDropMessage(drop, `Alert per ${user.name}`));
      }
      if (push && user.accepts.drop(drop.item, dropPct)) await pushTo(push, dropPush(drop));
    }

    const matching = added.filter((l) => matchesAnyRule(l, user.rules, { type: 'new' }));
    if (chatId && matching.length > 0) {
      await telegramTo(BOT_TOKEN, chatId, formatNewListingsMessage(matching));
    }
    const wanted = added.filter(user.accepts.newListing);
    if (push && wanted.length > 0) await pushTo(push, newListingsPush(wanted));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
