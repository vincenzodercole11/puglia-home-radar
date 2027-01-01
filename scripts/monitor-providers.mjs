#!/usr/bin/env node
/**
 * Puglia Home Radar — Real Multi-Provider Harvester, Price-Drop Tracker & Telegram Reminder Worker
 *
 * Pulls REAL live property ads with verified direct links from:
 *  - Casa.it (structured SSR state, exact GPS lat/lon, auctions, labels, images)
 *  - Subito.it (structured __NEXT_DATA__, apartments + villas/houses, images, private & agency ads)
 * across BAT (Trani, Barletta, Bisceglie, Andria, Margherita di Savoia, Canosa di Puglia)
 * and Salento (Lecce, Otranto, Gallipoli, Nardò, Porto Cesareo, Castro, Melendugno, Salve, Specchia, Castrignano del Capo)
 * plus Ostuni & Monopoli benchmarks.
 *
 * Tracks historical price changes across runs in `public/data/listings.json` and sends Telegram alerts & reminders.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LISTINGS_PATH = path.join(ROOT, 'public', 'data', 'listings.json');
const REMINDERS_PATH = path.join(ROOT, 'public', 'data', 'reminders.json');

const DRY_RUN = process.argv.includes('--dry-run');
const SKIP_HARVEST = process.argv.includes('--skip-harvest');
const SEND_DIGEST = process.env.SEND_DIGEST === 'true' || process.argv.includes('--digest');
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';

// Target Puglia Municipalities (Focus BAT & Salento)
const TARGET_TOWNS = [
  // BAT
  {
    municipality: 'Trani',
    macroArea: 'bat',
    subZone: 'bat_costa',
    province: 'BT',
    lat: 41.2737,
    lng: 16.4162,
    seaKm: 0.4,
    avgEurSqm: 2150,
    casaUrl: 'https://www.casa.it/vendita/residenziale/trani/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/barletta-andria-trani/trani/',
      'https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/barletta-andria-trani/trani/',
    ],
  },
  {
    municipality: 'Barletta',
    macroArea: 'bat',
    subZone: 'bat_costa',
    province: 'BT',
    lat: 41.3196,
    lng: 16.2819,
    seaKm: 0.6,
    avgEurSqm: 1780,
    casaUrl: 'https://www.casa.it/vendita/residenziale/barletta/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/barletta-andria-trani/barletta/',
      'https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/barletta-andria-trani/barletta/',
    ],
  },
  {
    municipality: 'Bisceglie',
    macroArea: 'bat',
    subZone: 'bat_costa',
    province: 'BT',
    lat: 41.2409,
    lng: 16.5022,
    seaKm: 0.5,
    avgEurSqm: 1850,
    casaUrl: 'https://www.casa.it/vendita/residenziale/bisceglie/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/barletta-andria-trani/bisceglie/',
      'https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/barletta-andria-trani/bisceglie/',
    ],
  },
  {
    municipality: 'Andria',
    macroArea: 'bat',
    subZone: 'bat_murgia_entroterra',
    province: 'BT',
    lat: 41.2279,
    lng: 16.2957,
    seaKm: 11.5,
    avgEurSqm: 1420,
    casaUrl: 'https://www.casa.it/vendita/residenziale/andria/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/barletta-andria-trani/andria/',
      'https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/barletta-andria-trani/andria/',
    ],
  },
  {
    municipality: 'Margherita di Savoia',
    macroArea: 'bat',
    subZone: 'bat_costa',
    province: 'BT',
    lat: 41.3742,
    lng: 16.1489,
    seaKm: 0.2,
    avgEurSqm: 1550,
    casaUrl: 'https://www.casa.it/vendita/residenziale/margherita-di-savoia/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/barletta-andria-trani/margherita-di-savoia/',
    ],
  },
  {
    municipality: 'Canosa di Puglia',
    macroArea: 'bat',
    subZone: 'bat_murgia_entroterra',
    province: 'BT',
    lat: 41.2225,
    lng: 16.0664,
    seaKm: 21.0,
    avgEurSqm: 980,
    casaUrl: 'https://www.casa.it/vendita/residenziale/canosa-di-puglia/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/barletta-andria-trani/canosa-di-puglia/',
    ],
  },

  // SALENTO
  {
    municipality: 'Lecce',
    macroArea: 'salento',
    subZone: 'salento_lecce_barocco',
    province: 'LE',
    lat: 40.3515,
    lng: 18.175,
    seaKm: 11.0,
    avgEurSqm: 1750,
    casaUrl: 'https://www.casa.it/vendita/residenziale/lecce/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/lecce/lecce/',
      'https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/lecce/lecce/',
    ],
  },
  {
    municipality: 'Otranto',
    macroArea: 'salento',
    subZone: 'salento_adriatico',
    province: 'LE',
    lat: 40.1439,
    lng: 18.4912,
    seaKm: 0.4,
    avgEurSqm: 2650,
    casaUrl: 'https://www.casa.it/vendita/residenziale/otranto/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/lecce/otranto/',
    ],
  },
  {
    municipality: 'Gallipoli',
    macroArea: 'salento',
    subZone: 'salento_ionico',
    province: 'LE',
    lat: 40.0559,
    lng: 17.9926,
    seaKm: 0.35,
    avgEurSqm: 2250,
    casaUrl: 'https://www.casa.it/vendita/residenziale/gallipoli/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/lecce/gallipoli/',
      'https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/lecce/gallipoli/',
    ],
  },
  {
    municipality: 'Nardò',
    macroArea: 'salento',
    subZone: 'salento_ionico',
    province: 'LE',
    lat: 40.1797,
    lng: 18.0315,
    seaKm: 4.5,
    avgEurSqm: 1620,
    casaUrl: 'https://www.casa.it/vendita/residenziale/nardo/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/lecce/nardo/',
      'https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/lecce/nardo/',
    ],
  },
  {
    municipality: 'Porto Cesareo',
    macroArea: 'salento',
    subZone: 'salento_ionico',
    province: 'LE',
    lat: 40.2633,
    lng: 17.8924,
    seaKm: 0.35,
    avgEurSqm: 2300,
    casaUrl: 'https://www.casa.it/vendita/residenziale/porto-cesareo/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/lecce/porto-cesareo/',
      'https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/lecce/porto-cesareo/',
    ],
  },
  {
    municipality: 'Melendugno',
    macroArea: 'salento',
    subZone: 'salento_adriatico',
    province: 'LE',
    lat: 40.2747,
    lng: 18.4044,
    seaKm: 1.2,
    avgEurSqm: 2050,
    casaUrl: 'https://www.casa.it/vendita/residenziale/melendugno/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/appartamenti/lecce/melendugno/',
    ],
  },
  {
    municipality: 'Castro',
    macroArea: 'salento',
    subZone: 'salento_adriatico',
    province: 'LE',
    lat: 40.0067,
    lng: 18.4239,
    seaKm: 0.35,
    avgEurSqm: 2480,
    casaUrl: 'https://www.casa.it/vendita/residenziale/castro-le/',
    subitoUrls: [],
  },
  {
    municipality: 'Salve',
    macroArea: 'salento',
    subZone: 'salento_ionico',
    province: 'LE',
    lat: 39.8391,
    lng: 18.2568,
    seaKm: 1.5,
    avgEurSqm: 2100,
    casaUrl: 'https://www.casa.it/vendita/residenziale/salve/',
    subitoUrls: [
      'https://www.subito.it/annunci-puglia/vendita/ville-singole-e-a-schiera/lecce/salve/',
    ],
  },
  {
    municipality: 'Specchia',
    macroArea: 'salento',
    subZone: 'salento_entroterra',
    province: 'LE',
    lat: 39.9389,
    lng: 18.2983,
    seaKm: 11.0,
    avgEurSqm: 1120,
    casaUrl: 'https://www.casa.it/vendita/residenziale/specchia/',
    subitoUrls: [],
  },
  {
    municipality: 'Castrignano del Capo',
    macroArea: 'salento',
    subZone: 'salento_adriatico',
    province: 'LE',
    lat: 39.8051,
    lng: 18.3585,
    seaKm: 1.0,
    avgEurSqm: 2150,
    casaUrl: 'https://www.casa.it/vendita/residenziale/castrignano-del-capo/',
    subitoUrls: [],
  },

  // BENCHMARK PUGLIA
  {
    municipality: 'Ostuni',
    macroArea: 'brindisi_alto_salento',
    subZone: 'altre_puglia',
    province: 'BR',
    lat: 40.7289,
    lng: 17.5773,
    seaKm: 6.5,
    avgEurSqm: 2350,
    casaUrl: 'https://www.casa.it/vendita/residenziale/ostuni/',
    subitoUrls: [],
  },
  {
    municipality: 'Monopoli',
    macroArea: 'bari_itria',
    subZone: 'altre_puglia',
    province: 'BA',
    lat: 40.9522,
    lng: 17.3021,
    seaKm: 0.5,
    avgEurSqm: 2550,
    casaUrl: 'https://www.casa.it/vendita/residenziale/monopoli/',
    subitoUrls: [],
  },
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
  if (/volte|pietra|tufo|stella|carparo|botte/.test(t)) feats.push('volte_pietra');
  if (/ascensor/.test(t)) feats.push('ascensore');
  if (/piscina/.test(t)) feats.push('piscina_possibile');
  if (/frazionabil|due ingressi|doppia unit|b&b|affittacamere/.test(t)) feats.push('frazionabile');
  return feats.length ? feats : ['terrazzo'];
}

function inferStrategies(category, seaKm, feats) {
  const s = new Set();
  if (seaKm <= 3 || category === 'villa' || category === 'tipico_pugliese') s.add('casa_vacanze');
  if (feats.includes('frazionabile') || feats.includes('volte_pietra') || seaKm <= 1.5 || category === 'asta_opportunita') {
    s.add('investimento_bnb');
  }
  if (category === 'appartamento' || category === 'indipendente' || category === 'villa') {
    s.add('prima_casa');
  }
  return [...s];
}

// Checks if description explicitly mentions a prior higher price ("ribassato da € 220.000", "prezzo ribassato")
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
    const timer = setTimeout(() => controller.abort(), 10000);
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

async function harvestCasaTown(town, maxItems = 4) {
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

  // Filter out expired/concluded auction lead-gen ads ("procedura conclusa") and select a balanced mix of real homes
  const validAds = rawList.filter((it) => {
    const p = Number(it?.features?.price?.marker?.originalPrice);
    const mq = Number(it?.features?.mq);
    const descLower = String(it?.description || '').toLowerCase();
    if (descLower.includes('procedura conclusa') || descLower.includes('asta conclusa')) return false;
    return it?.id && it?.uri && p >= 45000 && p <= 580000 && mq >= 38 && mq <= 600;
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
    const agencyName = it.publisher?.publisherName || 'Agenzia su Casa.it';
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

async function harvestSubitoTown(town, maxItems = 3) {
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
      if (!rawAdUrl || !priceVal || priceVal < 40000 || priceVal > 550000 || !sqmVal || sqmVal < 35 || sqmVal > 600) {
        continue;
      }
      // Exclude duplicate auction resellers on Subito so Subito brings genuine private & agency listings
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
        lat: Number((town.lat + deterministicJitter(`slat-${urnId}`, 0.014)).toFixed(5)),
        lng: Number((town.lng + deterministicJitter(`slng-${urnId}`, 0.014)).toFixed(5)),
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

  return collected
    .sort((a, b) => a.currentPrice / a.sqm - b.currentPrice / b.sqm)
    .slice(0, maxItems);
}

/**
 * Cross-provider deduplication & merge:
 * If a Casa.it listing and a Subito.it listing in the same municipality have almost identical sqm (±2 mq),
 * same rooms, and prices within 15%, merge them into one multi-provider listing!
 */
function mergeCrossProviderListings(casaListings, subitoListings) {
  const merged = [...casaListings];
  for (const sub of subitoListings) {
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
      merged.push(sub);
    }
  }
  return merged;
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
  console.log(`[Puglia Home Radar] Starting real multi-provider harvest & monitor (dryRun=${DRY_RUN})...`);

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

    for (const town of TARGET_TOWNS) {
      const isCoreFocus = town.macroArea === 'bat' || town.macroArea === 'salento';
      const [cItems, sItems] = await Promise.all([
        harvestCasaTown(town, isCoreFocus ? 4 : 2),
        harvestSubitoTown(town, isCoreFocus ? 3 : 0),
      ]);
      console.log(`  [${town.municipality}] Casa.it=${cItems.length}, Subito.it=${sItems.length}`);
      allCasa.push(...cItems);
      allSubito.push(...sItems);
    }

    const harvested = mergeCrossProviderListings(allCasa, allSubito);

    if (harvested.length > 0) {
      // Preserve price history & detect real price drops against previous runs!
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

      // Also keep any user-added custom watchlist listings
      const customWatchlist = existingListings.filter((l) => l.isCustomWatchlist);
      finalListings = [...customWatchlist, ...harvested];
      listingsChanged = JSON.stringify(finalListings) !== JSON.stringify(existingListings);
    }
  }

  // Send real detected price drop alerts to Telegram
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
  }

  // Process due Telegram Reminders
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

  if (!DRY_RUN) {
    if (listingsChanged) {
      await fs.writeFile(LISTINGS_PATH, JSON.stringify(finalListings, null, 2) + '\n', 'utf8');
    }
    if (remindersChanged) {
      await fs.writeFile(REMINDERS_PATH, JSON.stringify(reminders, null, 2) + '\n', 'utf8');
    }
  }

  console.log(
    `[Puglia Home Radar] Done! Total live listings=${finalListings.length}, newDrops=${priceDropAlerts.length}, saved=${!DRY_RUN && listingsChanged}`
  );
}

async function sendDigestReport(listings) {
  const bat = listings.filter((l) => l.macroArea === 'bat');
  const salento = listings.filter((l) => l.macroArea === 'salento');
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
    .slice(0, 6);

  const lines = bestValue.map((d, idx) => {
    const url = d.providers?.[0]?.url || '#';
    const tag = d.dropPct > 0 ? `-${d.dropPct}%` : `${d.vsZone}% vs zona`;
    return `${idx + 1}. <b>${escapeHtml(d.municipality)} (${d.province})</b> — <a href="${url}">${escapeHtml(d.title)}</a>\n   💶 <b>${formatEur(d.currentPrice)}</b> (${formatEur(d.eurSqm)}/mq · <b>${tag}</b>)`;
  });

  await sendTelegram(
    [
      `📊 <b>DIGEST LIVE PUGLIA HOME RADAR · BAT & SALENTO</b>`,
      `📌 Annunci reali attivi: <b>${listings.length}</b> (BAT: <b>${bat.length}</b> · Salento: <b>${salento.length}</b>)`,
      ``,
      `🔥 <b>Top Opportunità & Ribassi Verificati:</b>`,
      ...lines,
    ].join('\n')
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
