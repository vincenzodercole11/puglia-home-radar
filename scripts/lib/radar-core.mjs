/**
 * Logica pura del radar: parsing delle pagine, riconciliazione con lo storico,
 * regole di alert e testi dei messaggi. Nessun accesso a rete o disco: testabile.
 */

export function formatEur(n) {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(n);
}

export function escapeHtml(s = '') {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function deterministicJitter(seedStr, scale = 0.008) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const norm = ((h >>> 0) % 10000) / 10000 - 0.5;
  return norm * scale;
}

export function classifyCategory(title, desc, rawType = '', isAuction = false) {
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

export function classifyCondition(title, desc) {
  const t = `${title} ${desc}`.toLowerCase();
  if (/rudere|al grezzo|stato grezzo|stato di grezzo|(?:allo|al) (?:stato )?rustico|rustico avanzato|da demolire/.test(t)) return 'grezzo_rudere';
  if (/da ristrutturare|da rimodernare|da riqualificare/.test(t)) return 'da_ristrutturare';
  if (/ristrutturat|nuova costruzione|chiavi in mano|appena rifinit|pari al nuovo/.test(t)) {
    return 'nuovo_ristrutturato';
  }
  return 'abitabile';
}

export function extractFeatures(title, desc) {
  const t = `${title} ${desc}`.toLowerCase();
  const feats = [];
  if (/vista (?:sul |al |del )?mare|vista \S+ (?:sul |al )?mare|fronte mare|fronte al mare|affacci\S* (?:direttamente )?sul mare|direttamente sul mare/.test(t)) feats.push('vista_mare');
  if (/terrazz|veranda|lastrico|area solare|balcon/.test(t)) feats.push('terrazzo');
  if (/giardin|uliveto|terreno|corte|cortile|ettar/.test(t)) feats.push('giardino_terreno');
  if (/box|garage|posto auto|parcheggio/.test(t)) feats.push('box_posto_auto');
  if (/volte|pietra|tufo|stella|carparo|botte|trull/.test(t)) feats.push('volte_pietra');
  if (/ascensor/.test(t)) feats.push('ascensore');
  if (/piscina/.test(t)) feats.push('piscina_possibile');
  if (/frazionabil|due ingressi|doppia unit|b&b|affittacamere/.test(t)) feats.push('frazionabile');
  return feats;
}

export function inferStrategies(category, seaKm, feats) {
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

export function detectMentionedPreviousPrice(text, currentPrice) {
  const lower = (text || '').toLowerCase();
  const explicitFrom = lower.match(/ribassat[oa]\s+da\s*(?:€|euro)?\s*([0-9]{2,3}(?:\.[0-9]{3})+)/i);
  if (explicitFrom) {
    const val = Number(explicitFrom[1].replace(/\./g, ''));
    if (val > currentPrice && val <= currentPrice * 1.45) return val;
  }
  return null;
}


const byEurSqm = (a, b) => a.currentPrice / a.sqm - b.currentPrice / b.sqm;
const inRange = (l, minSqm) =>
  l.currentPrice >= 40000 && l.currentPrice <= 650000 && l.sqm >= minSqm && l.sqm <= 650;

/**
 * Ogni parser restituisce:
 *  - ok: la pagina è stata letta (se false l'assenza di un annuncio non significa nulla)
 *  - ads: TUTTI gli annunci leggibili, per aggiornare quelli già seguiti
 *  - candidateIds: i pochi migliori per €/mq, da aggiungere se non ancora seguiti
 *  - endedIds: aste dichiarate concluse
 */
const unreadable = (provider, town) => ({
  provider,
  municipality: town.municipality,
  ok: false,
  ads: [],
  candidateIds: [],
  endedIds: [],
});

export function parseCasaPage(html, town, maxItems = 3, now = new Date()) {
  const fail = unreadable('casait', town);
  const m = (html || '').match(/window\.__INITIAL_STATE__\s*=\s*JSON\.parse\("((?:\\.|[^"\\])*)"\)/);
  if (!m) return fail;
  let rawList;
  try {
    rawList = JSON.parse(JSON.parse('"' + m[1] + '"'))?.search?.list;
  } catch {
    return fail;
  }
  if (!Array.isArray(rawList) || rawList.length === 0) return fail;

  const today = now.toISOString().slice(0, 10);
  const endedIds = [];
  const auctionIds = new Set();
  const ads = [];
  const parsable = rawList.filter((it) => {
    if (!it?.id || !it?.uri) return false;
    const descLower = String(it.description || '').toLowerCase();
    if (descLower.includes('procedura conclusa') || descLower.includes('asta conclusa')) {
      endedIds.push(`casa-${it.id}`);
      return false;
    }
    // Esclude i comuni omonimi fuori regione
    if (String(it.geoInfos?.region || 'Puglia').toLowerCase() !== 'puglia') return false;
    return Number(it.features?.price?.marker?.originalPrice) > 0 && Number(it.features?.mq) > 0;
  });

  for (const it of parsable) {
    if (it.isAuction || /\basta\b|tribunale|giudiziari/i.test(`${it.highlight || ''} ${it.description || ''}`)) {
      auctionIds.add(`casa-${it.id}`);
    }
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
    const features = extractFeatures(title, desc);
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

    ads.push({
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
          lastChecked: now.toISOString(),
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

  const eligible = ads.filter((l) => inRange(l, 36)).sort(byEurSqm);
  const auctions = eligible.filter((l) => auctionIds.has(l.id)).slice(0, 1);
  const regular = eligible.filter((l) => !auctionIds.has(l.id));
  const candidateIds = [...regular.slice(0, Math.max(1, maxItems - auctions.length)), ...auctions]
    .slice(0, maxItems)
    .map((l) => l.id);

  return { ...fail, ok: true, ads, candidateIds, endedIds };
}

export function parseSubitoPages(htmlPages, town, maxItems = 2, now = new Date()) {
  const result = unreadable('subito', town);
  const today = now.toISOString().slice(0, 10);
  const ads = [];
  const seen = new Set();
  let readable = 0;

  for (const html of htmlPages) {
    const m = (html || '').match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
    if (!m) continue;
    let list;
    try {
      list = JSON.parse(m[1])?.props?.pageProps?.initialState?.items?.originalList;
    } catch {
      continue;
    }
    if (!Array.isArray(list)) continue;
    readable++;
    for (const it of list) {
      const priceVal = Number(it?.features?.['/price']?.values?.[0]?.key);
      const sqmVal = Number(it?.features?.['/size']?.values?.[0]?.key);
      const rawAdUrl = it?.urls?.default;
      if (!rawAdUrl || !priceVal || !sqmVal) continue;
      // Gli annunci d'asta su Subito sono vetrine di terzi: non li seguiamo
      const combinedSubText = `${it.subject || ''} ${it.body || ''}`.toLowerCase();
      if (/\basta\b|tribunale|procedura conclusa|asteflorio|gobid/i.test(combinedSubText)) continue;
      const adUrl = new URL(rawAdUrl).href;

      const urnId = (it.urn || adUrl).split(':').pop().replace(/\D/g, '');
      if (!urnId || seen.has(urnId)) continue;
      seen.add(urnId);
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
      const features = extractFeatures(title, desc);
      const strategies = inferStrategies(category, town.seaKm, features);
      const mentionedOld = detectMentionedPreviousPrice(`${title} ${desc}`, priceVal);

      ads.push({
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
            lastChecked: now.toISOString(),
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

  return {
    ...result,
    ok: htmlPages.length > 0 && readable === htmlPages.length,
    ads,
    candidateIds: ads
      .filter((l) => inRange(l, 35))
      .sort(byEurSqm)
      .slice(0, maxItems)
      .map((l) => l.id),
  };
}

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
/** Dopo quanto un annuncio mai più visto diventa "non più rilevato". */
export const NOT_SEEN_AFTER_MS = 48 * HOUR;
/** Per quanto conserviamo un annuncio dopo l'ultima rilevazione. */
export const RETENTION_MS = 60 * DAY;
const STALE_PROVIDER_MS = 7 * DAY;
const BACK_ON_MARKET_MS = 14 * DAY;

const ID_PREFIX = { casait: 'casa', subito: 'subito' };

function adKey(offer) {
  const prefix = ID_PREFIX[offer.provider];
  return prefix && offer.externalId ? `${prefix}-${offer.externalId}` : null;
}

const ms = (iso) => {
  const t = new Date(iso || '').getTime();
  return Number.isNaN(t) ? 0 : t;
};

/** Porta un annuncio salvato dalle versioni precedenti al formato con storico. */
function upgradeLegacy(listing) {
  if (listing.lastSeenAt || listing.isCustomWatchlist) return { ...listing };
  const lastSeen = Math.max(0, ...listing.providers.map((p) => ms(p.lastChecked)));
  const upgraded = {
    ...listing,
    status: 'active',
    lastSeenAt: lastSeen ? new Date(lastSeen).toISOString() : undefined,
    features: extractFeatures(listing.title, listing.description),
    condition: classifyCondition(listing.title, listing.description),
  };
  // La differenza di prezzo fra due portali veniva registrata come ribasso
  if (listing.providers.length > 1 && listing.priceHistory.length <= 1) {
    upgraded.initialPrice = listing.currentPrice;
  }
  return upgraded;
}

const REFRESHED_FIELDS = [
  'title', 'microZone', 'category', 'condition', 'strategies', 'features', 'sqm', 'rooms',
  'bathrooms', 'floor', 'energyClass', 'zoneBenchmarkEurSqm', 'imageUrl', 'description',
];

/**
 * Unisce le pagine appena lette con gli annunci già seguiti, senza mai eliminare
 * un annuncio solo perché è uscito dai primi per €/mq o perché un portale non risponde.
 */
export function reconcileListings(existing, pages, now = new Date()) {
  const nowIso = now.toISOString();
  const today = nowIso.slice(0, 10);
  const fresh = new Map(pages.flatMap((p) => p.ads).map((ad) => [ad.id, ad]));
  const ended = new Set(pages.flatMap((p) => p.endedIds));
  const readable = new Set(pages.filter((p) => p.ok).map((p) => `${p.provider}|${p.municipality}`));
  const consumed = new Set();
  const drops = [];
  const missing = [];

  const listings = existing.map((raw) => {
    const prev = upgradeLegacy(raw);
    const keys = prev.providers.map(adKey);
    keys.forEach((k) => k && consumed.add(k));

    const seenOffers = prev.providers.map((offer, i) => {
      const ad = keys[i] && fresh.get(keys[i]);
      return ad ? { ...offer, ...ad.providers[0] } : null;
    });

    if (!seenOffers.some(Boolean)) {
      const trackable = prev.providers.filter((_, i) => keys[i]);
      if (trackable.length === 0) return prev;
      if (keys.some((k) => ended.has(k))) return { ...prev, status: 'removed' };
      if (
        prev.status !== 'removed' &&
        trackable.every((o) => readable.has(`${o.provider}|${prev.municipality}`))
      ) {
        missing.push(prev);
      }
      return prev;
    }

    const providers = prev.providers
      .map((offer, i) => seenOffers[i] || offer)
      .filter((offer, i) => seenOffers[i] || now.getTime() - ms(offer.lastChecked) < STALE_PROVIDER_MS);
    const providerDropped = prev.providers.some((o, i) => seenOffers[i] && seenOffers[i].price < o.price);
    const currentPrice = Math.min(...providers.map((o) => o.price));

    const next = { ...prev, providers, currentPrice, status: 'active', lastSeenAt: nowIso };
    const primaryAd = fresh.get(prev.id);
    if (primaryAd && !prev.isCustomWatchlist) {
      for (const f of REFRESHED_FIELDS) next[f] = primaryAd[f];
    }
    if (prev.status === 'removed') {
      next.isBackOnMarket = true;
      next.backOnMarketAt = nowIso;
    } else if (prev.backOnMarketAt && now.getTime() - ms(prev.backOnMarketAt) > BACK_ON_MARKET_MS) {
      delete next.isBackOnMarket;
      delete next.backOnMarketAt;
    }

    if (currentPrice !== prev.currentPrice) {
      const isDrop = currentPrice < prev.currentPrice;
      next.previousPrice = prev.currentPrice;
      next.lastPriceChangeDate = today;
      next.initialPrice = Math.max(prev.initialPrice || prev.currentPrice, currentPrice);
      next.priceHistory = [
        ...(prev.priceHistory || []),
        {
          date: today,
          price: currentPrice,
          provider: providers.find((o) => o.price === currentPrice).provider,
          note: isDrop
            ? `Ribasso rilevato (-${formatEur(prev.currentPrice - currentPrice)})`
            : 'Aggiornamento prezzo',
        },
      ];
      if (isDrop && providerDropped) drops.push({ item: next, oldPrice: prev.currentPrice });
    }
    return next;
  });

  const added = [];
  const candidateIds = new Set(
    // Casa.it prima: gli annunci Subito corrispondenti vengono agganciati come secondo portale
    [...pages]
      .sort((a, b) => a.provider.localeCompare(b.provider))
      .flatMap((p) => p.candidateIds)
  );
  for (const id of candidateIds) {
    if (consumed.has(id)) continue;
    consumed.add(id);
    const ad = fresh.get(id);
    const offer = ad.providers[0];
    const twin = listings.find(
      (l) =>
        l.status === 'active' &&
        !l.isCustomWatchlist &&
        l.municipality === ad.municipality &&
        Math.abs(l.sqm - ad.sqm) <= 2 &&
        l.rooms === ad.rooms &&
        Math.abs(l.currentPrice - ad.currentPrice) / l.currentPrice <= 0.15 &&
        !l.providers.some((p) => p.provider === offer.provider)
    );
    if (twin) {
      twin.providers = [...twin.providers, offer];
      if (offer.price < twin.currentPrice) {
        // Prezzo diverso su un altro portale: non è un ribasso del venditore
        if (twin.initialPrice === twin.currentPrice) twin.initialPrice = offer.price;
        twin.currentPrice = offer.price;
        twin.priceHistory = [
          ...twin.priceHistory,
          { date: today, price: offer.price, provider: offer.provider, note: 'Prezzo più basso su altro portale' },
        ];
      }
      continue;
    }
    const created = { ...ad, status: 'active', lastSeenAt: nowIso, firstSeenAt: nowIso };
    listings.push(created);
    added.push(created);
  }

  return { listings, drops, added, missing };
}

/** Annunci assenti dalle pagine da ricontrollare uno a uno, i meno recenti per primi. */
export function selectPresenceChecks(missing, now = new Date(), limit = 40) {
  return missing
    .filter((l) => now.getTime() - ms(l.presenceCheckedAt) > 12 * HOUR)
    .sort((a, b) => ms(a.presenceCheckedAt) - ms(b.presenceCheckedAt))
    .slice(0, limit);
}

/** Interpreta la risposta della pagina del singolo annuncio; nel dubbio 'unknown'. */
export function interpretAdPage({ status, url, html }, externalId) {
  if (status === 404 || status === 410) return 'gone';
  if (status !== 200 || !html) return 'unknown';
  if (!String(url || '').includes(String(externalId))) return 'unknown';
  if (/annuncio (?:non è più|non più|non è) (?:disponibile|attivo|online)|annuncio (?:è )?scaduto/i.test(html)) {
    // Il testo può comparire anche negli script di una pagina valida: non basta come prova
    return 'unknown';
  }
  return 'online';
}

/** Applica gli esiti dei controlli ed elimina solo ciò che non si vede da 60 giorni. */
export function applyPresence(listings, missing, results, now = new Date()) {
  const missingIds = new Set(missing.map((l) => l.id));
  return listings
    .map((l) => {
      if (!missingIds.has(l.id)) return l;
      const result = results.get(l.id);
      const next = result ? { ...l, presenceCheckedAt: now.toISOString() } : { ...l };
      if (result === 'online') {
        next.status = 'active';
        next.lastSeenAt = now.toISOString();
      } else if (result === 'gone') {
        next.status = 'removed';
      } else if (now.getTime() - ms(l.lastSeenAt) > NOT_SEEN_AFTER_MS) {
        next.status = 'not_seen';
      }
      return next;
    })
    .filter(
      (l) =>
        l.isCustomWatchlist ||
        isActiveListing(l) ||
        !l.lastSeenAt ||
        now.getTime() - ms(l.lastSeenAt) <= RETENTION_MS
    );
}

export const isActiveListing = (l) => !l.status || l.status === 'active';

const PRIVATE_SELLER = /^privato\b|\bda privato\b|\bno agenzi|\bsenza agenzi/i;

/**
 * minDropPct vale solo per i ribassi: un annuncio appena comparso non può averne uno.
 */
export function matchesRule(item, rule, event) {
  if (!rule || !rule.active) return false;
  const zones = rule.macroAreas?.length
    ? rule.macroAreas
    : rule.macroArea && rule.macroArea !== 'all'
      ? [rule.macroArea]
      : [];
  if (zones.length > 0 && !zones.includes(item.macroArea)) return false;
  if (rule.municipality && rule.municipality !== item.municipality) return false;
  if (rule.categories?.length && !rule.categories.includes(item.category)) return false;
  if (rule.sellerFilter === 'no_agency' || rule.sellerFilter === 'agency') {
    const isPrivate = (item.providers || []).some((p) => PRIVATE_SELLER.test(p.agencyName || ''));
    if (isPrivate !== (rule.sellerFilter === 'no_agency')) return false;
  }
  if (rule.maxPrice && item.currentPrice > rule.maxPrice) return false;
  if (rule.maxEurSqm && item.currentPrice / Math.max(item.sqm, 1) > rule.maxEurSqm) return false;
  if (event.type === 'drop' && rule.minDropPct && event.dropPct < rule.minDropPct) return false;
  return true;
}

/** Senza regole attive si riceve tutto, come nelle versioni precedenti. */
export function matchesAnyRule(item, rules, event) {
  const active = (rules || []).filter((r) => r?.active);
  return active.length === 0 || active.some((r) => matchesRule(item, r, event));
}

const escapeAttr = (s) => escapeHtml(s).replace(/"/g, '&quot;');

export function formatNewListingsMessage(items, maxItems = 8) {
  const lines = items.slice(0, maxItems).map((l) => {
    const eurSqm = Math.round(l.currentPrice / Math.max(l.sqm, 1));
    return [
      `📍 <b>${escapeHtml(l.municipality)} (${l.province})</b> — <a href="${escapeAttr(l.providers[0]?.url || '')}">${escapeHtml(l.title)}</a>`,
      `   💶 <b>${formatEur(l.currentPrice)}</b> · ${l.sqm} mq · ${formatEur(eurSqm)}/mq`,
    ].join('\n');
  });
  const extra = items.length - maxItems;
  return [
    `🆕 <b>${items.length === 1 ? 'NUOVO ANNUNCIO' : `${items.length} NUOVI ANNUNCI`} NEL RADAR</b>`,
    ...lines,
    ...(extra > 0 ? [`… e ${extra === 1 ? 'un altro' : `altri ${extra}`} nell'app`] : []),
  ].join('\n');
}

/** Prossima scadenza futura di un promemoria ricorrente; null se è una tantum. */
export function nextDueAt(reminder, now = new Date()) {
  const step = reminder.repeat === 'daily' ? DAY : reminder.repeat === 'weekly' ? 7 * DAY : 0;
  if (!step) return null;
  const due = ms(reminder.dueAt);
  const periods = Math.max(1, Math.floor((now.getTime() - due) / step) + 1);
  return new Date(due + periods * step).toISOString();
}

const DEFAULT_PREFS = {
  enabled: true,
  drops: true,
  newListings: true,
  reminders: true,
  digest: true,
  minDropPct: 0,
  categories: [],
};

/** Decide cosa inviare a un dispositivo in base alle scelte fatte nell'app. */
export function pushFilter({ prefs, rules } = {}) {
  const p = { ...DEFAULT_PREFS, ...(prefs || {}) };
  const categoryOk = (item) => !p.categories?.length || p.categories.includes(item.category);
  return {
    drop: (item, dropPct) => p.enabled && p.drops && dropPct >= p.minDropPct && categoryOk(item),
    newListing: (item) =>
      p.enabled && p.newListings && categoryOk(item) && matchesAnyRule(item, rules, { type: 'new' }),
    reminders: p.enabled && p.reminders,
    digest: p.enabled && p.digest,
  };
}

export const SCAN_HOURS = [8, 12, 16, 20];

/**
 * true se dall'ultima lettura dei portali è iniziata una nuova fascia (ora italiana).
 * Confronta le fasce e non l'ora esatta perché GitHub può avviare il job in ritardo.
 */
export function isScanDue(lastScan, now = new Date()) {
  const last = new Date(lastScan).getTime();
  if (Number.isNaN(last)) return true;
  const slotOf = (ms) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Rome',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(ms)
        .map((p) => [p.type, p.value])
    );
    const day = Date.UTC(+parts.year, +parts.month - 1, +parts.day) / 86400000;
    return day * SCAN_HOURS.length + SCAN_HOURS.filter((h) => h <= +parts.hour).length;
  };
  return slotOf(now.getTime()) > slotOf(last);
}

/** Ultima lettura riuscita di un annuncio sui portali. */
export function lastScanAt(listings) {
  const times = listings
    .filter((l) => !l.isCustomWatchlist)
    .flatMap((l) => l.providers.map((p) => Date.parse(p.lastChecked)))
    .filter((t) => !Number.isNaN(t));
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
}
