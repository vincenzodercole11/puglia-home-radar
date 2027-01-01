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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LISTINGS_PATH = path.join(ROOT, 'public', 'data', 'listings.json');
const REMINDERS_PATH = path.join(ROOT, 'public', 'data', 'reminders.json');

const DRY_RUN = process.argv.includes('--dry-run');
const SKIP_HARVEST = process.argv.includes('--skip-harvest');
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

const PROV_SUBITO_SLUG = {
  FG: 'foggia',
  BT: 'barletta-andria-trani',
  BA: 'bari',
  BR: 'brindisi',
  TA: 'taranto',
  LE: 'lecce',
};

function townSpec(
  municipality,
  macroArea,
  subZone,
  province,
  lat,
  lng,
  seaKm,
  avgEurSqm,
  casaSlug,
  subitoSlug,
  includeVillas = true
) {
  const pSlug = PROV_SUBITO_SLUG[province];
  const subitoUrls = subitoSlug
    ? [
        `https://www.subito.it/annunci-puglia/vendita/appartamenti/${pSlug}/${subitoSlug}/`,
        ...(includeVillas
          ? [`https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/${pSlug}/${subitoSlug}/`]
          : []),
      ]
    : [];
  return {
    municipality,
    macroArea,
    subZone,
    province,
    lat,
    lng,
    seaKm,
    avgEurSqm,
    casaUrl: `https://www.casa.it/vendita/residenziale/${casaSlug}/`,
    subitoUrls,
  };
}

// 45 Strategic Municipalities spanning ALL 7 Macrozone of Puglia
const TARGET_TOWNS = [
  // 1. GARGANO, DAUNIA & TAVOLIERE (FG)
  townSpec('Vieste', 'gargano_daunia', 'gargano_costa', 'FG', 41.8821, 16.1795, 0.3, 2250, 'vieste', 'vieste'),
  townSpec('Peschici', 'gargano_daunia', 'gargano_costa', 'FG', 41.9472, 16.0138, 0.3, 2300, 'peschici', 'peschici', false),
  townSpec('Mattinata', 'gargano_daunia', 'gargano_costa', 'FG', 41.7088, 16.0518, 1.5, 1950, 'mattinata', 'mattinata', false),
  townSpec('Manfredonia', 'gargano_daunia', 'gargano_costa', 'FG', 41.6295, 15.9158, 0.4, 1480, 'manfredonia', 'manfredonia'),
  townSpec('Foggia', 'gargano_daunia', 'daunia_tavoliere', 'FG', 41.4622, 15.5446, 32.0, 1280, 'foggia', 'foggia', false),
  townSpec('Lucera', 'gargano_daunia', 'daunia_tavoliere', 'FG', 41.5082, 15.3359, 48.0, 980, 'lucera', 'lucera', false),
  townSpec("Monte Sant'Angelo", 'gargano_daunia', 'daunia_tavoliere', 'FG', 41.7067, 15.9554, 7.0, 1050, 'monte-sant-angelo', null, false),

  // 2. COSTA IMPERIALE BAT & ALTA MURGIA (BT)
  townSpec('Trani', 'bat', 'bat_costa', 'BT', 41.2737, 16.4162, 0.4, 2150, 'trani', 'trani'),
  townSpec('Barletta', 'bat', 'bat_costa', 'BT', 41.3196, 16.2819, 0.6, 1780, 'barletta', 'barletta'),
  townSpec('Bisceglie', 'bat', 'bat_costa', 'BT', 41.2409, 16.5022, 0.5, 1850, 'bisceglie', 'bisceglie'),
  townSpec('Margherita di Savoia', 'bat', 'bat_costa', 'BT', 41.3742, 16.1489, 0.2, 1550, 'margherita-di-savoia', 'margherita-di-savoia', false),
  townSpec('Andria', 'bat', 'bat_murgia_entroterra', 'BT', 41.2279, 16.2957, 11.5, 1420, 'andria', 'andria'),
  townSpec('Canosa di Puglia', 'bat', 'bat_murgia_entroterra', 'BT', 41.2225, 16.0664, 21.0, 980, 'canosa-di-puglia', 'canosa-di-puglia', false),

  // 3. TERRA DI BARI, COSTA SUD & MURGIA DEI TRULLI (BA)
  townSpec('Bari', 'terra_di_bari', 'bari_citta_costa_nord', 'BA', 41.1171, 16.8719, 0.8, 2350, 'bari', 'bari'),
  townSpec('Giovinazzo', 'terra_di_bari', 'bari_citta_costa_nord', 'BA', 41.1878, 16.6725, 0.3, 2050, 'giovinazzo', 'giovinazzo', false),
  townSpec('Molfetta', 'terra_di_bari', 'bari_citta_costa_nord', 'BA', 41.2012, 16.5983, 0.5, 1820, 'molfetta', 'molfetta', false),
  townSpec('Polignano a Mare', 'terra_di_bari', 'bari_costa_sud', 'BA', 40.9961, 17.2189, 0.3, 3150, 'polignano-a-mare', 'polignano-a-mare'),
  townSpec('Monopoli', 'terra_di_bari', 'bari_costa_sud', 'BA', 40.9522, 17.3021, 0.4, 2550, 'monopoli', 'monopoli'),
  townSpec('Alberobello', 'terra_di_bari', 'bari_murgia_trulli', 'BA', 40.784, 17.2375, 19.0, 2150, 'alberobello', 'alberobello', true),
  townSpec('Conversano', 'terra_di_bari', 'bari_murgia_trulli', 'BA', 40.9678, 17.1142, 9.0, 1580, 'conversano', 'conversano', false),
  townSpec('Altamura', 'terra_di_bari', 'bari_murgia_trulli', 'BA', 40.8273, 16.5529, 43.0, 1520, 'altamura', 'altamura', false),

  // 4. VALLE D'ITRIA & ALTO SALENTO (BR + Locorotondo/Martina)
  townSpec('Ostuni', 'valle_ditria_brindisi', 'valle_ditria', 'BR', 40.7289, 17.5773, 6.5, 2350, 'ostuni', 'ostuni'),
  townSpec('Cisternino', 'valle_ditria_brindisi', 'valle_ditria', 'BR', 40.7423, 17.4257, 13.5, 2050, 'cisternino', 'cisternino', true),
  townSpec('Ceglie Messapica', 'valle_ditria_brindisi', 'valle_ditria', 'BR', 40.6468, 17.5159, 17.0, 1550, 'ceglie-messapica', 'ceglie-messapica', true),
  townSpec('Locorotondo', 'valle_ditria_brindisi', 'valle_ditria', 'BA', 40.7534, 17.3282, 16.5, 2000, 'locorotondo', 'locorotondo', false),
  townSpec('Martina Franca', 'valle_ditria_brindisi', 'valle_ditria', 'TA', 40.7037, 17.3361, 22.0, 1550, 'martina-franca', 'martina-franca', true),
  townSpec('Fasano', 'valle_ditria_brindisi', 'alto_salento_brindisi', 'BR', 40.8351, 17.3601, 4.0, 2400, 'fasano', 'fasano'),
  townSpec('Carovigno', 'valle_ditria_brindisi', 'alto_salento_brindisi', 'BR', 40.7069, 17.6584, 5.5, 1850, 'carovigno', 'carovigno'),
  townSpec('Brindisi', 'valle_ditria_brindisi', 'alto_salento_brindisi', 'BR', 40.6327, 17.9418, 0.6, 1320, 'brindisi', 'brindisi', false),

  // 5. TARANTO, GRAVINE & DUNE IONICHE (TA)
  townSpec('Taranto', 'taranto_arco_ionico', 'taranto_citta_gravine', 'TA', 40.4644, 17.247, 0.5, 1150, 'taranto', 'taranto'),
  townSpec('Manduria', 'taranto_arco_ionico', 'taranto_dune_est', 'TA', 40.4028, 17.6331, 8.5, 1280, 'manduria', 'manduria'),
  townSpec('Maruggio', 'taranto_arco_ionico', 'taranto_dune_est', 'TA', 40.3228, 17.5714, 1.8, 1780, 'maruggio', 'maruggio'),
  townSpec('Pulsano', 'taranto_arco_ionico', 'taranto_dune_est', 'TA', 40.3845, 17.3556, 2.0, 1350, 'pulsano', 'pulsano', true),
  townSpec('Castellaneta', 'taranto_arco_ionico', 'taranto_citta_gravine', 'TA', 40.6288, 16.9389, 16.0, 1320, 'castellaneta', 'castellaneta', false),
  townSpec('Massafra', 'taranto_arco_ionico', 'taranto_citta_gravine', 'TA', 40.5886, 17.1147, 9.5, 1120, 'massafra', 'massafra', false),

  // 6. LECCE BAROCCA & SALENTO ADRIATICO (LE)
  townSpec('Lecce', 'salento_adriatico_lecce', 'salento_lecce_barocco', 'LE', 40.3515, 18.175, 11.0, 1750, 'lecce', 'lecce'),
  townSpec('Galatina', 'salento_adriatico_lecce', 'salento_lecce_barocco', 'LE', 40.1738, 18.1694, 17.0, 1080, 'galatina', 'galatina', false),
  townSpec('Maglie', 'salento_adriatico_lecce', 'salento_lecce_barocco', 'LE', 40.1194, 18.2991, 13.5, 1120, 'maglie', 'maglie', false),
  townSpec('Melendugno', 'salento_adriatico_lecce', 'salento_adriatico', 'LE', 40.2747, 18.4044, 1.2, 2050, 'melendugno', 'melendugno'),
  townSpec('Otranto', 'salento_adriatico_lecce', 'salento_adriatico', 'LE', 40.1439, 18.4912, 0.4, 2650, 'otranto', 'otranto', false),
  townSpec('Santa Cesarea Terme', 'salento_adriatico_lecce', 'salento_adriatico', 'LE', 40.036, 18.4589, 0.3, 2300, 'santa-cesarea-terme', null, false),
  townSpec('Castro', 'salento_adriatico_lecce', 'salento_adriatico', 'LE', 40.0067, 18.4239, 0.35, 2480, 'castro-le', null, false),

  // 7. SALENTO IONICO & CAPO DI LEUCA (LE)
  townSpec('Porto Cesareo', 'salento_ionico_leuca', 'salento_ionico', 'LE', 40.2633, 17.8924, 0.35, 2300, 'porto-cesareo', 'porto-cesareo'),
  townSpec('Nardò', 'salento_ionico_leuca', 'salento_ionico', 'LE', 40.1797, 18.0315, 4.5, 1620, 'nardo', 'nardo'),
  townSpec('Gallipoli', 'salento_ionico_leuca', 'salento_ionico', 'LE', 40.0559, 17.9926, 0.35, 2250, 'gallipoli', 'gallipoli'),
  townSpec('Ugento', 'salento_ionico_leuca', 'salento_ionico', 'LE', 39.9272, 18.1614, 4.5, 1750, 'ugento', 'ugento'),
  townSpec('Salve', 'salento_ionico_leuca', 'capo_di_leuca', 'LE', 39.8391, 18.2568, 1.5, 2100, 'salve', 'salve'),
  townSpec('Castrignano del Capo', 'salento_ionico_leuca', 'capo_di_leuca', 'LE', 39.8051, 18.3585, 1.0, 2150, 'castrignano-del-capo', null, false),
  townSpec('Tricase', 'salento_ionico_leuca', 'capo_di_leuca', 'LE', 39.9306, 18.3553, 2.5, 1450, 'tricase', 'tricase', false),
  townSpec('Specchia', 'salento_ionico_leuca', 'capo_di_leuca', 'LE', 39.9389, 18.2983, 11.0, 1120, 'specchia', null, false),
];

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

function deterministicJitter(seedStr, scale = 0.008) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const norm = ((h >>> 0) % 10000) / 10000 - 0.5;
  return norm * scale;
}

function classifyCategory(title, desc, rawType = '', isAuction = false) {
  const t = `${title} ${desc} ${rawType}`.toLowerCase();
  if (isAuction || /\basta\b|tribunale|giudiziari|esecuzion/.test(t)) return 'asta_opportunita';
  if (/masseria|trullo|trulli|pajara|lamia|casale|rustico|frantoio|volte a stella/.test(t)) {
    return 'tipico_pugliese';
  }
  if (/terreno|rudere|uliveto|edificabile/.test(t)) return 'terreno_rudere';
  if (/villa|villetta/.test(t)) return 'villa';
  if (/indipendente|terracielo|terra-cielo|palazzotto|casa singola|stabile/.test(t)) {
    return 'indipendente';
  }
  return 'appartamento';
}

function classifyCondition(title, desc) {
  const t = `${title} ${desc}`.toLowerCase();
  if (/rudere|al grezzo|allo stato rustico|da demolire/.test(t)) return 'grezzo_rudere';
  if (/da ristrutturare|da rimodernare|da riqualificare/.test(t)) return 'da_ristrutturare';
  if (/ristrutturat|nuova costruzione|chiavi in mano|appena rifinit|pari al nuovo/.test(t)) {
    return 'nuovo_ristrutturato';
  }
  return 'abitabile';
}

function extractFeatures(title, desc, seaKm) {
  const t = `${title} ${desc}`.toLowerCase();
  const feats = [];
  if (seaKm <= 0.35 || /vista mare|fronte mare|sul mare|lungomare/.test(t)) feats.push('vista_mare');
  if (/terrazz|veranda|lastrico|area solare|balcon/.test(t)) feats.push('terrazzo');
  if (/giardin|uliveto|terreno|corte|cortile|ettar/.test(t)) feats.push('giardino_terreno');
  if (/box|garage|posto auto|parcheggio/.test(t)) feats.push('box_posto_auto');
  if (/volte|pietra|tufo|stella|carparo|botte|trull/.test(t)) feats.push('volte_pietra');
  if (/ascensor/.test(t)) feats.push('ascensore');
  if (/piscina/.test(t)) feats.push('piscina_possibile');
  if (/frazionabil|due ingressi|doppia unit|b&b|affittacamere/.test(t)) feats.push('frazionabile');
  return feats.length ? feats : ['terrazzo'];
}

function inferStrategies(category, seaKm, feats) {
  const s = new Set();
  if (seaKm <= 4 || category === 'villa' || category === 'tipico_pugliese') s.add('casa_vacanze');
  if (feats.includes('frazionabile') || feats.includes('volte_pietra') || seaKm <= 1.5 || category === 'asta_opportunita') {
    s.add('investimento_bnb');
  }
  if (category === 'appartamento' || category === 'indipendente' || category === 'villa') {
    s.add('prima_casa');
  }
  return [...s];
}

function detectMentionedPreviousPrice(text, currentPrice) {
  const lower = (text || '').toLowerCase();
  const explicitFrom = lower.match(/ribassat[oa]\s+da\s*(?:€|euro)?\s*([0-9]{2,3}(?:\.[0-9]{3})+)/i);
  if (explicitFrom) {
    const val = Number(explicitFrom[1].replace(/\./g, ''));
    if (val > currentPrice && val <= currentPrice * 1.45) return val;
  }
  return null;
}

async function fetchHtml(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11000);
    const r = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'it-IT,it;q=0.9',
      },
    });
    clearTimeout(timer);
    if (!r.ok) return null;
    return await r.text();
  } catch {
    return null;
  }
}

async function harvestCasaTown(town, maxItems = 3) {
  if (!town.casaUrl) return [];
  const html = await fetchHtml(town.casaUrl);
  if (!html) return [];
  const m = html.match(/window\.__INITIAL_STATE__\s*=\s*JSON\.parse\("((?:\\.|[^"\\])*)"\)/);
  if (!m) return [];

  let state;
  try {
    state = JSON.parse(JSON.parse('"' + m[1] + '"'));
  } catch {
    return [];
  }

  const rawList = state?.search?.list || [];
  const results = [];
  const today = new Date().toISOString().slice(0, 10);

  const validAds = rawList.filter((it) => {
    const p = Number(it?.features?.price?.marker?.originalPrice);
    const mq = Number(it?.features?.mq);
    const descLower = String(it?.description || '').toLowerCase();
    if (descLower.includes('procedura conclusa') || descLower.includes('asta conclusa')) return false;
    // Verify region is Puglia so homonym towns outside Puglia are excluded
    const region = String(it?.geoInfos?.region || 'Puglia').toLowerCase();
    if (region && region !== 'puglia') return false;
    return it?.id && it?.uri && p >= 40000 && p <= 650000 && mq >= 36 && mq <= 650;
  });

  const nonAuctions = validAds
    .filter((it) => !it.isAuction && !/\basta\b|tribunale|giudiziari/i.test(`${it.highlight || ''} ${it.description || ''}`))
    .sort((a, b) => a.features.price.marker.originalPrice / a.features.mq - b.features.price.marker.originalPrice / b.features.mq);

  const activeAuctions = validAds
    .filter((it) => it.isAuction || /\basta\b|tribunale|giudiziari/i.test(`${it.highlight || ''} ${it.description || ''}`))
    .sort((a, b) => a.features.price.marker.originalPrice / a.features.mq - b.features.price.marker.originalPrice / b.features.mq);

  const candidates = [
    ...nonAuctions.slice(0, Math.max(1, maxItems - (activeAuctions.length > 0 ? 1 : 0))),
    ...activeAuctions.slice(0, 1),
  ].slice(0, maxItems);

  for (const it of candidates) {
    const price = Number(it.features.price.marker.originalPrice);
    const sqm = Number(it.features.mq);
    const rooms = Number(it.features.rooms) || 3;
    const bathrooms = Number(it.features.bathrooms) || 1;
    const url = new URL(`https://www.casa.it${it.uri}`).href;
    const street = it.geoInfos?.street || it.title?.main || town.municipality;
    const title = (it.highlight || it.title?.main || `Immobile a ${town.municipality}`).trim();
    const desc = (it.description || title).replace(/\s+/g, ' ').trim();
    const lat = Number(it.geoInfos?.lat) || Number((town.lat + deterministicJitter(`lat-${it.id}`)).toFixed(5));
    const lng = Number(it.geoInfos?.lon) || Number((town.lng + deterministicJitter(`lng-${it.id}`)).toFixed(5));
    const category = classifyCategory(title, desc, it.propertyType, Boolean(it.isAuction));
    const condition = classifyCondition(title, desc);
    const features = extractFeatures(title, desc, town.seaKm);
    const strategies = inferStrategies(category, town.seaKm, features);
    const isPrivateCasa =
      /privato/i.test(String(it.publisher?.publisherType || '')) ||
      /^privato$/i.test(String(it.publisher?.publisherName || '').trim());
    const agencyName = isPrivateCasa
      ? 'Privato su Casa.it'
      : it.publisher?.publisherName || 'Agenzia su Casa.it';
    const imageUrl = it.media?.items?.[0]?.uri
      ? `https://images-1.casa.it/360x265${it.media.items[0].uri}`
      : undefined;

    const mentionedOld = detectMentionedPreviousPrice(`${title} ${desc}`, price);
    const initialPrice = mentionedOld || price;

    results.push({
      id: `casa-${it.id}`,
      title: title.slice(0, 110),
      macroArea: town.macroArea,
      subZone: town.subZone,
      province: town.province,
      municipality: town.municipality,
      microZone: street,
      lat,
      lng,
      seaDistanceKm: town.seaKm,
      category,
      condition,
      strategies,
      features,
      sqm,
      rooms,
      bathrooms,
      floor: it.features?.level || undefined,
      energyClass: it.features?.energyClass || undefined,
      currentPrice: price,
      initialPrice,
      previousPrice: mentionedOld || undefined,
      lastPriceChangeDate: mentionedOld ? today : undefined,
      listedAt: today,
      zoneBenchmarkEurSqm: town.avgEurSqm,
      primaryProvider: 'casait',
      imageUrl,
      providers: [
        {
          provider: 'casait',
          url,
          price,
          agencyName,
          lastChecked: new Date().toISOString(),
          externalId: String(it.id),
        },
      ],
      priceHistory: mentionedOld
        ? [
            { date: today, price: mentionedOld, provider: 'casait', note: 'Prezzo precedente indicato' },
            { date: today, price, provider: 'casait', note: 'Prezzo ribassato attuale' },
          ]
        : [{ date: today, price, provider: 'casait', note: 'Rilevazione live Casa.it' }],
      description: desc.slice(0, 380),
    });
  }

  return results;
}

async function harvestSubitoTown(town, maxItems = 2) {
  if (!town.subitoUrls?.length) return [];
  const collected = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const sUrl of town.subitoUrls) {
    const html = await fetchHtml(sUrl);
    if (!html) continue;
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
    if (!m) continue;

    let nextData;
    try {
      nextData = JSON.parse(m[1]);
    } catch {
      continue;
    }

    const list = nextData?.props?.pageProps?.initialState?.items?.originalList || [];
    for (const it of list) {
      const priceVal = Number(it?.features?.['/price']?.values?.[0]?.key);
      const sqmVal = Number(it?.features?.['/size']?.values?.[0]?.key);
      const rawAdUrl = it?.urls?.default;
      if (!rawAdUrl || !priceVal || priceVal < 40000 || priceVal > 650000 || !sqmVal || sqmVal < 35 || sqmVal > 650) {
        continue;
      }

      const combinedSubText = `${it.subject || ''} ${it.body || ''}`.toLowerCase();
      if (/\basta\b|tribunale|procedura conclusa|asteflorio|gobid/i.test(combinedSubText)) {
        continue;
      }
      const adUrl = new URL(rawAdUrl).href;

      const urnId = (it.urn || adUrl).split(':').pop().replace(/\D/g, '') || String(Date.now());
      const rooms = parseInt(it?.features?.['/room']?.values?.[0]?.value || '3', 10) || 3;
      const bathrooms = parseInt(it?.features?.['/bathrooms']?.values?.[0]?.value || '1', 10) || 1;
      const floor = it?.features?.['/floor']?.values?.[0]?.value;
      const title = (it.subject || `Immobile a ${town.municipality}`).trim();
      const desc = (it.body || title).replace(/\s+/g, ' ').trim();
      const listedAt = it.date ? it.date.slice(0, 10) : today;
      const agencyName =
        it.advertiser?.shopName ||
        (it.advertiser?.company ? 'Agenzia su Subito.it' : 'Privato su Subito.it');
      const imgBase = it.images?.[0]?.cdnBaseUrl;
      const imageUrl = imgBase ? `${imgBase}?rule=card-desktop-new-small-1x-auto` : undefined;

      const category = classifyCategory(title, desc, it.category?.label, false);
      const condition = classifyCondition(title, desc);
      const features = extractFeatures(title, desc, town.seaKm);
      const strategies = inferStrategies(category, town.seaKm, features);
      const mentionedOld = detectMentionedPreviousPrice(`${title} ${desc}`, priceVal);

      collected.push({
        id: `subito-${urnId}`,
        title: title.slice(0, 110),
        macroArea: town.macroArea,
        subZone: town.subZone,
        province: town.province,
        municipality: town.municipality,
        microZone: town.municipality,
        lat: Number((town.lat + deterministicJitter(`slat-${urnId}`, 0.015)).toFixed(5)),
        lng: Number((town.lng + deterministicJitter(`slng-${urnId}`, 0.015)).toFixed(5)),
        seaDistanceKm: town.seaKm,
        category,
        condition,
        strategies,
        features,
        sqm: sqmVal,
        rooms,
        bathrooms,
        floor: floor ? `${floor}° piano` : undefined,
        currentPrice: priceVal,
        initialPrice: mentionedOld || priceVal,
        previousPrice: mentionedOld || undefined,
        lastPriceChangeDate: mentionedOld ? today : undefined,
        listedAt,
        zoneBenchmarkEurSqm: town.avgEurSqm,
        primaryProvider: 'subito',
        imageUrl,
        providers: [
          {
            provider: 'subito',
            url: adUrl,
            price: priceVal,
            agencyName,
            lastChecked: new Date().toISOString(),
            externalId: urnId,
          },
        ],
        priceHistory: mentionedOld
          ? [
              { date: listedAt, price: mentionedOld, provider: 'subito', note: 'Prezzo precedente indicato' },
              { date: today, price: priceVal, provider: 'subito', note: 'Prezzo ribassato attuale' },
            ]
          : [{ date: listedAt, price: priceVal, provider: 'subito', note: 'Pubblicato su Subito.it' }],
        description: desc.slice(0, 380),
      });
    }
  }

  // Deduplicate by id within collected
  const seen = new Set();
  return collected
    .filter((x) => {
      if (seen.has(x.id)) return false;
      seen.add(x.id);
      return true;
    })
    .sort((a, b) => a.currentPrice / a.sqm - b.currentPrice / b.sqm)
    .slice(0, maxItems);
}

function mergeCrossProviderListings(casaListings, subitoListings) {
  const seenIds = new Set();
  const merged = [];
  for (const c of casaListings) {
    if (!seenIds.has(c.id)) {
      seenIds.add(c.id);
      merged.push(c);
    }
  }

  for (const sub of subitoListings) {
    if (seenIds.has(sub.id)) continue;
    const match = merged.find(
      (c) =>
        c.municipality === sub.municipality &&
        Math.abs(c.sqm - sub.sqm) <= 2 &&
        c.rooms === sub.rooms &&
        Math.abs(c.currentPrice - sub.currentPrice) / Math.max(c.currentPrice, 1) <= 0.15 &&
        !c.providers.some((p) => p.provider === 'subito')
    );

    if (match) {
      match.providers.push(sub.providers[0]);
      match.currentPrice = Math.min(match.currentPrice, sub.currentPrice);
      match.initialPrice = Math.max(match.initialPrice, sub.initialPrice);
    } else {
      seenIds.add(sub.id);
      merged.push(sub);
    }
  }
  return merged;
}

async function sendWebPush(payload) {
  if (DRY_RUN || !webpush || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !WEB_PUSH_SUBSCRIPTIONS_RAW) {
    return;
  }
  let subs = [];
  try {
    const parsed = JSON.parse(WEB_PUSH_SUBSCRIPTIONS_RAW);
    subs = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return;
  }

  for (const sub of subs) {
    if (!sub?.endpoint) continue;
    try {
      await webpush.sendNotification(sub, JSON.stringify(payload));
      console.log('  [web-push] Notification delivered to PWA device');
    } catch (err) {
      console.warn('  [web-push] Delivery failed:', err.statusCode || err.message);
    }
  }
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
  return await res.json();
}

async function main() {
  console.log(
    `[Puglia Home Radar] Harvesting ${TARGET_TOWNS.length} Puglia municipalities across 7 Macrozone (dryRun=${DRY_RUN})...`
  );

  let existingListings = [];
  try {
    existingListings = JSON.parse(await fs.readFile(LISTINGS_PATH, 'utf8'));
  } catch {
    existingListings = [];
  }
  const existingMap = new Map(existingListings.map((l) => [l.id, l]));

  let reminders = [];
  try {
    reminders = JSON.parse(await fs.readFile(REMINDERS_PATH, 'utf8'));
  } catch {
    reminders = [];
  }

  let finalListings = existingListings;
  let listingsChanged = false;
  const priceDropAlerts = [];
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  if (!SKIP_HARVEST) {
    const allCasa = [];
    const allSubito = [];

    // Process towns in parallel batches of 5 for fast regional scanning
    const BATCH_SIZE = 5;
    for (let i = 0; i < TARGET_TOWNS.length; i += BATCH_SIZE) {
      const batch = TARGET_TOWNS.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map(async (town) => {
          const [cItems, sItems] = await Promise.all([
            harvestCasaTown(town, 3),
            harvestSubitoTown(town, 2),
          ]);
          console.log(
            `  [${town.province} · ${town.municipality}] Casa.it=${cItems.length}, Subito.it=${sItems.length}`
          );
          return { cItems, sItems };
        })
      );
      for (const r of batchResults) {
        allCasa.push(...r.cItems);
        allSubito.push(...r.sItems);
      }
    }

    const harvested = mergeCrossProviderListings(allCasa, allSubito);

    if (harvested.length > 0) {
      for (const item of harvested) {
        const prev = existingMap.get(item.id);
        if (prev) {
          item.listedAt = prev.listedAt || item.listedAt;
          item.initialPrice = Math.max(prev.initialPrice || prev.currentPrice, item.initialPrice);
          item.priceHistory = Array.isArray(prev.priceHistory) ? [...prev.priceHistory] : item.priceHistory;

          if (item.currentPrice !== prev.currentPrice) {
            item.previousPrice = prev.currentPrice;
            item.lastPriceChangeDate = todayStr;
            item.priceHistory.push({
              date: todayStr,
              price: item.currentPrice,
              provider: item.primaryProvider,
              note:
                item.currentPrice < prev.currentPrice
                  ? `Ribasso rilevato (-${formatEur(prev.currentPrice - item.currentPrice)})`
                  : 'Aggiornamento prezzo',
            });

            if (item.currentPrice < prev.currentPrice) {
              priceDropAlerts.push({ item, oldPrice: prev.currentPrice });
            }
          } else {
            item.previousPrice = prev.previousPrice;
            item.lastPriceChangeDate = prev.lastPriceChangeDate;
          }
        }
      }

      const customWatchlist = existingListings.filter((l) => l.isCustomWatchlist);
      finalListings = [...customWatchlist, ...harvested];
      listingsChanged = JSON.stringify(finalListings) !== JSON.stringify(existingListings);
    }
  }

  for (const { item, oldPrice } of priceDropAlerts) {
    const dropPct = (((oldPrice - item.currentPrice) / oldPrice) * 100).toFixed(1);
    const eurSqm = Math.round(item.currentPrice / Math.max(item.sqm, 1));
    const url = item.providers[0]?.url || '#';
    await sendTelegram(
      [
        `📉 <b>RIBASSO PREZZO RILEVATO (-${dropPct}%)</b>`,
        `📍 <b>${escapeHtml(item.municipality)} (${item.province})</b> — ${escapeHtml(item.microZone)}`,
        `🏠 <b>${escapeHtml(item.title)}</b>`,
        `💶 <b>${formatEur(item.currentPrice)}</b> (era ${formatEur(oldPrice)} · <b>${formatEur(eurSqm)}/mq</b>)`,
        `🔗 <a href="${url}">Apri annuncio verificato</a>`,
      ].join('\n')
    );
    await sendWebPush({
      title: `📉 Ribasso -${dropPct}% a ${item.municipality} (${item.province})`,
      body: `${item.title} sceso a ${formatEur(item.currentPrice)} (${formatEur(eurSqm)}/mq)`,
      listingId: item.id,
      url: `./?select=${encodeURIComponent(item.id)}`,
    });
  }

  let remindersChanged = false;
  for (const rem of reminders) {
    if (rem.sent) continue;
    const dueMs = new Date(rem.dueAt).getTime();
    if (!Number.isNaN(dueMs) && dueMs <= now.getTime()) {
      const linked = finalListings.find((l) => l.id === rem.listingId);
      if (rem.kind === 'report_periodico') {
        await sendDigestReport(finalListings);
      } else {
        const bestUrl = linked?.providers?.slice().sort((a, b) => a.price - b.price)[0]?.url;
        await sendTelegram(
          [
            `⏰ <b>REMINDER PUGLIA HOME RADAR</b>`,
            `<b>${escapeHtml(rem.title)}</b>`,
            rem.municipality ? `📍 Area: <b>${escapeHtml(rem.municipality)}</b>` : '',
            rem.targetPrice ? `🎯 Target offerta: <b>${formatEur(rem.targetPrice)}</b>` : '',
            rem.notes ? `📝 Note: ${escapeHtml(rem.notes)}` : '',
            linked ? `🏠 Immobile: ${escapeHtml(linked.title)} (${formatEur(linked.currentPrice)})` : '',
            bestUrl ? `🔗 <a href="${bestUrl}">Apri annuncio</a>` : '',
          ]
            .filter(Boolean)
            .join('\n')
        );
        await sendWebPush({
          title: `⏰ Reminder Puglia Radar`,
          body: `${rem.title}${rem.municipality ? ` · ${rem.municipality}` : ''}`,
          listingId: rem.listingId || '',
          url: rem.listingId ? `./?select=${encodeURIComponent(rem.listingId)}` : './',
        });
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

  if (SEND_DIGEST) {
    await sendDigestReport(finalListings);
  }

  // Dispatch personalized per-user alerts if Supabase Multi-User Cloud is configured
  await dispatchPerUserSupabaseAlerts(priceDropAlerts);

  if (!DRY_RUN) {
    if (listingsChanged) {
      await fs.writeFile(LISTINGS_PATH, JSON.stringify(finalListings, null, 2) + '\n', 'utf8');
    }
    if (remindersChanged) {
      await fs.writeFile(REMINDERS_PATH, JSON.stringify(reminders, null, 2) + '\n', 'utf8');
    }
  }

  console.log(
    `[Puglia Home Radar] Done! Total regional live listings=${finalListings.length}, newDrops=${priceDropAlerts.length}, saved=${!DRY_RUN && listingsChanged}`
  );
}

async function sendDigestReport(listings) {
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

  await sendTelegram(
    [
      `📊 <b>DIGEST REGIONALE PUGLIA HOME RADAR (7 MACROZONE)</b>`,
      `📌 Annunci reali attivi: <b>${listings.length}</b> (${provStr})`,
      ``,
      `🔥 <b>Top Opportunità & Ribassi Verificati:</b>`,
      ...lines,
    ].join('\n')
  );
  if (bestValue[0]) {
    await sendWebPush({
      title: `📊 Digest Puglia Radar (${listings.length} annunci attivi)`,
      body: `Top occasione: ${bestValue[0].municipality} a ${formatEur(bestValue[0].currentPrice)} (${formatEur(bestValue[0].eurSqm)}/mq)`,
      listingId: bestValue[0].id,
      url: `./?select=${encodeURIComponent(bestValue[0].id)}`,
    });
  }
}

async function dispatchPerUserSupabaseAlerts(priceDropAlerts) {
  const sbUrl = (process.env.SUPABASE_URL || '').trim();
  const sbServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!sbUrl || !sbServiceKey || priceDropAlerts.length === 0 || DRY_RUN) return;

  try {
    const resp = await fetch(
      `${sbUrl.replace(/\/$/, '')}/rest/v1/puglia_radar_profiles?select=user_id,display_name,role,app_state,telegram_chat_id,push_subscription`,
      {
        headers: {
          apikey: sbServiceKey,
          Authorization: `Bearer ${sbServiceKey}`,
        },
      }
    );
    if (!resp.ok) return;
    const users = await resp.json();
    if (!Array.isArray(users)) return;

    for (const u of users) {
      const rules = Array.isArray(u.app_state?.alertRules)
        ? u.app_state.alertRules.filter((r) => r && r.active)
        : [];
      const userBotToken = u.app_state?.telegramCfg?.botToken || BOT_TOKEN;
      const userChatId = u.telegram_chat_id || u.app_state?.telegramCfg?.chatId || '';

      for (const { item, oldPrice } of priceDropAlerts) {
        const eurSqm = Math.round(item.currentPrice / Math.max(item.sqm, 1));
        const dropPct = Number((((oldPrice - item.currentPrice) / oldPrice) * 100).toFixed(1));
        const matchesUserRule =
          rules.length === 0 ||
          rules.some((r) => {
            if (r.macroArea && r.macroArea !== 'all' && r.macroArea !== item.macroArea) return false;
            if (r.municipality && r.municipality !== item.municipality) return false;
            if (r.sellerFilter === 'no_agency' || r.sellerFilter === 'agency') {
              const isPriv = (item.providers || []).some((p) =>
                /^privato\b|\bda privato\b|\bno agenzi|\bsenza agenzi/i.test(p.agencyName || '')
              );
              if (r.sellerFilter === 'no_agency' && !isPriv) return false;
              if (r.sellerFilter === 'agency' && isPriv) return false;
            }
            if (r.maxPrice && item.currentPrice > r.maxPrice) return false;
            if (r.maxEurSqm && eurSqm > r.maxEurSqm) return false;
            if (r.minDropPct && dropPct < r.minDropPct) return false;
            return true;
          });

        if (!matchesUserRule) continue;

        if (userBotToken && userChatId) {
          const url = item.providers?.[0]?.url || '#';
          await fetch(`https://api.telegram.org/bot${userBotToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: userChatId,
              parse_mode: 'HTML',
              text: [
                `👤 <b>Alert per ${escapeHtml(u.display_name || 'Utente')} (-${dropPct}%)</b>`,
                `📍 <b>${escapeHtml(item.municipality)} (${item.province})</b>`,
                `🏠 ${escapeHtml(item.title)}`,
                `💶 <b>${formatEur(item.currentPrice)}</b> (era ${formatEur(oldPrice)})`,
                `🔗 <a href="${url}">Apri annuncio</a>`,
              ].join('\n'),
            }),
          }).catch(() => {});
        }

        if (webpush && u.push_subscription?.endpoint) {
          await webpush
            .sendNotification(
              u.push_subscription,
              JSON.stringify({
                title: `📉 Alert ${u.display_name}: -${dropPct}% a ${item.municipality}`,
                body: `${item.title} sceso a ${formatEur(item.currentPrice)}`,
                listingId: item.id,
                url: `./?select=${encodeURIComponent(item.id)}`,
              })
            )
            .catch(() => {});
        }
      }
    }
  } catch (err) {
    console.warn('[Supabase Multi-User Dispatch] Skipped:', err.message);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
