#!/usr/bin/env node
/**
 * Puglia Home Radar — Multi-Provider Price Drop & Telegram Reminder Worker
 * Executed every 4 hours by GitHub Actions (.github/workflows/monitor-and-telegram.yml)
 * or locally via `npm run monitor:dry`.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LISTINGS_PATH = path.join(ROOT, 'public', 'data', 'listings.json');
const REMINDERS_PATH = path.join(ROOT, 'public', 'data', 'reminders.json');

const DRY_RUN = process.argv.includes('--dry-run');
const SEND_DIGEST = process.env.SEND_DIGEST === 'true' || process.argv.includes('--digest');
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';

function formatEur(n) {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(n);
}

function escapeHtml(s = '') {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function sendTelegram(htmlText) {
  if (DRY_RUN || !BOT_TOKEN || !CHAT_ID) {
    console.log('\n--- [TELEGRAM PREVIEW / DRY-RUN] ---');
    console.log(htmlText.replace(/<[^>]+>/g, ''));
    console.log('------------------------------------');
    return { ok: true, simulated: true };
  }

  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: CHAT_ID,
      text: htmlText,
      parse_mode: 'HTML',
      disable_web_page_preview: false,
    }),
  });
  const data = await res.json();
  if (!data.ok) {
    console.error('Telegram API error:', data.description);
  }
  return data;
}

/**
 * Extracts structured JSON-LD / OpenGraph price from standard public HTML pages.
 * Respects HTTP status codes: never attempts to bypass anti-bot challenges (403/429/503).
 */
async function probePublicOfferPrice(url) {
  if (!url || !url.startsWith('http')) return null;
  // Skip generic category root URLs used in demo seed data; only probe specific listing pages
  const parsed = new URL(url);
  const segments = parsed.pathname.split('/').filter(Boolean);
  const looksLikeSpecificAd =
    /\d{5,}/.test(parsed.pathname) || segments.length >= 4;
  if (!looksLikeSpecificAd) return null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PugliaHomeRadarMonitor/1.0 (+https://github.com)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timeout);

    if (!resp.ok) {
      console.log(`  [skip] ${parsed.hostname} returned HTTP ${resp.status} (protected/unavailable)`);
      return null;
    }

    const html = await resp.text();
    // 1. Check OpenGraph product:price:amount
    const ogMatch = html.match(/property=["']product:price:amount["']\s+content=["']([0-9.]+)["']/i);
    if (ogMatch) {
      const val = Number(ogMatch[1]);
      if (val >= 15000 && val <= 15000000) return val;
    }

    // 2. Check JSON-LD schema.org Offer price
    const jsonLdMatch = html.match(/"price"\s*:\s*"?([0-9]{5,8})"?/);
    if (jsonLdMatch) {
      const val = Number(jsonLdMatch[1]);
      if (val >= 15000 && val <= 15000000) return val;
    }
    return null;
  } catch {
    return null;
  }
}

async function main() {
  console.log(`[Puglia Home Radar] Starting monitor run (dryRun=${DRY_RUN})...`);
  const listings = JSON.parse(await fs.readFile(LISTINGS_PATH, 'utf8'));
  const reminders = JSON.parse(await fs.readFile(REMINDERS_PATH, 'utf8'));

  let listingsChanged = false;
  let remindersChanged = false;
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  // 1. Check specific watched URLs for price drops
  for (const item of listings) {
    for (const offer of item.providers || []) {
      const detectedPrice = await probePublicOfferPrice(offer.url);
      if (detectedPrice && detectedPrice !== offer.price) {
        const oldMin = item.currentPrice;
        offer.price = detectedPrice;
        offer.lastChecked = now.toISOString();

        const newMin = Math.min(...item.providers.map((p) => p.price));
        item.previousPrice = oldMin;
        item.currentPrice = newMin;
        item.lastPriceChangeDate = todayStr;
        item.priceHistory = item.priceHistory || [];
        item.priceHistory.push({
          date: todayStr,
          price: detectedPrice,
          provider: offer.provider,
          note: detectedPrice < oldMin ? 'Ribasso rilevato automaticamente' : 'Variazione prezzo rilevata',
        });
        listingsChanged = true;

        if (newMin < oldMin) {
          const dropPct = (((oldMin - newMin) / oldMin) * 100).toFixed(1);
          const eurSqm = Math.round(newMin / Math.max(item.sqm, 1));
          await sendTelegram(
            [
              `📉 <b>NUOVO RIBASSO PREZZO (-${dropPct}%)</b>`,
              `📍 <b>${escapeHtml(item.municipality)} (${item.province})</b> — ${escapeHtml(item.microZone)}`,
              `🏠 <b>${escapeHtml(item.title)}</b>`,
              `💶 <b>${formatEur(newMin)}</b> (era ${formatEur(oldMin)} · <b>${formatEur(eurSqm)}/mq</b>)`,
              `🔗 <a href="${offer.url}">Apri annuncio su ${escapeHtml(offer.provider)}</a>`,
            ].join('\n')
          );
        }
      }
    }

    // Check auction approaching (exact 14 or 7 days notice)
    if (item.auctionDate) {
      const daysToAuction = Math.ceil(
        (new Date(item.auctionDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (daysToAuction === 14 || daysToAuction === 7 || daysToAuction === 2) {
        await sendTelegram(
          [
            `⚖️ <b>ALERT ASTA IN SCADENZA TRA ${daysToAuction} GIORNI</b>`,
            `📍 <b>${escapeHtml(item.municipality)} (${item.province})</b>`,
            `🏠 ${escapeHtml(item.title)}`,
            `💶 Offerta minima: <b>${formatEur(item.currentPrice)}</b> (${formatEur(Math.round(item.currentPrice / item.sqm))}/mq)`,
            `📅 Data vendita: <b>${item.auctionDate}</b>`,
          ].join('\n')
        );
      }
    }
  }

  // 2. Process due Telegram Reminders
  for (const rem of reminders) {
    if (rem.sent) continue;
    const dueMs = new Date(rem.dueAt).getTime();
    if (!Number.isNaN(dueMs) && dueMs <= now.getTime()) {
      const linked = listings.find((l) => l.id === rem.listingId);
      if (rem.kind === 'report_periodico') {
        await sendDigestReport(listings);
      } else {
        const bestUrl = linked?.providers?.slice().sort((a, b) => a.price - b.price)[0]?.url;
        await sendTelegram(
          [
            `⏰ <b>REMINDER PUGLIA HOME RADAR</b>`,
            `<b>${escapeHtml(rem.title)}</b>`,
            rem.municipality ? `📍 Area: <b>${escapeHtml(rem.municipality)}</b>` : '',
            rem.targetPrice ? `🎯 Target offerta: <b>${formatEur(rem.targetPrice)}</b>` : '',
            rem.notes ? `📝 Note: ${escapeHtml(rem.notes)}` : '',
            linked
              ? `🏠 Immobile: ${escapeHtml(linked.title)} (${formatEur(linked.currentPrice)})`
              : '',
            bestUrl ? `🔗 <a href="${bestUrl}">Apri annuncio</a>` : '',
          ]
            .filter(Boolean)
            .join('\n')
        );
      }

      rem.lastSentAt = now.toISOString();
      if (rem.repeat === 'daily') {
        rem.dueAt = new Date(dueMs + 24 * 3600 * 1000).toISOString();
      } else if (rem.repeat === 'weekly') {
        rem.dueAt = new Date(dueMs + 7 * 24 * 3600 * 1000).toISOString();
      } else {
        rem.sent = true;
      }
      remindersChanged = true;
    }
  }

  // 3. Optional manual or scheduled Digest
  if (SEND_DIGEST) {
    await sendDigestReport(listings);
  }

  if (!DRY_RUN) {
    if (listingsChanged) {
      await fs.writeFile(LISTINGS_PATH, JSON.stringify(listings, null, 2) + '\n', 'utf8');
    }
    if (remindersChanged) {
      await fs.writeFile(REMINDERS_PATH, JSON.stringify(reminders, null, 2) + '\n', 'utf8');
    }
  }

  console.log(
    `[Puglia Home Radar] Completed. listings total=${listings.length}, listingsChanged=${listingsChanged}, remindersChanged=${remindersChanged}`
  );
}

async function sendDigestReport(listings) {
  const bat = listings.filter((l) => l.macroArea === 'bat');
  const salento = listings.filter((l) => l.macroArea === 'salento');
  const topDrops = listings
    .map((l) => ({
      ...l,
      dropPct: l.initialPrice > 0 ? Number((((l.initialPrice - l.currentPrice) / l.initialPrice) * 100).toFixed(1)) : 0,
      eurSqm: Math.round(l.currentPrice / Math.max(l.sqm, 1)),
    }))
    .filter((l) => l.dropPct > 0)
    .sort((a, b) => b.dropPct - a.dropPct)
    .slice(0, 6);

  const lines = topDrops.map((d, idx) => {
    const url = d.providers?.[0]?.url || '#';
    return `${idx + 1}. <b>${escapeHtml(d.municipality)} (${d.province})</b> — <a href="${url}">${escapeHtml(d.title)}</a>\n   💶 <b>${formatEur(d.currentPrice)}</b> (<b>-${d.dropPct}%</b> · ${formatEur(d.eurSqm)}/mq)`;
  });

  await sendTelegram(
    [
      `📊 <b>DIGEST PUGLIA HOME RADAR · BAT & SALENTO</b>`,
      `📌 Monitorati: <b>${listings.length}</b> immobili (BAT: <b>${bat.length}</b> · Salento: <b>${salento.length}</b>)`,
      ``,
      `🔥 <b>Migliori Ribassi Attivi:</b>`,
      ...lines,
    ].join('\n')
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
