import {
  MAP_PRESETS,
  MUNICIPALITY_BENCHMARKS,
  PROPERTY_CATEGORIES,
  PROVIDERS,
  PUGLIA_PROVINCES,
  SUB_ZONES,
} from '../data/taxonomy';
import {
  ComputedAlert,
  EnrichedListing,
  FilterState,
  ListingUserMeta,
  PropertyCategory,
  PropertyListing,
  ProviderId,
  SellerType,
} from '../types';
import { computeQuickFinancials, defaultRenovationEurSqm } from './financeEngine';
import { isActiveListing } from './listingMerge';

/** Sconto minimo sulla media di zona, lavori inclusi, per segnalare un'occasione. */
export const BELOW_ZONE_THRESHOLD_PCT = -60;

export function detectSellerType(listing: PropertyListing): SellerType {
  const hasPrivateProvider = listing.providers.some((p) =>
    /^privato\b|\bda privato\b|\bno agenzi|\bsenza agenzi|\bvendita diretta\b/i.test(
      (p.agencyName || '').trim()
    )
  );
  if (hasPrivateProvider) return 'private';

  const text = `${listing.title} ${listing.description}`;
  if (
    /\b(vendita da privato|da privato|privato vende|no agenzie|senza agenzia|senza costi di agenzia|zero provvigioni|nessuna commissione|nessun costo di agenzia)\b/i.test(
      text
    )
  ) {
    return 'private';
  }
  return 'agency';
}

export function enrichListing(listing: PropertyListing, referenceDate = new Date()): EnrichedListing {
  const minProviderPrice =
    listing.providers.length > 0
      ? Math.min(...listing.providers.map((p) => p.price))
      : listing.currentPrice;
  const maxProviderPrice =
    listing.providers.length > 0
      ? Math.max(...listing.providers.map((p) => p.price))
      : listing.currentPrice;

  const effectivePrice = Math.min(listing.currentPrice, minProviderPrice);
  const pricePerSqm = Math.round(effectivePrice / Math.max(listing.sqm, 1));
  const sellerType = detectSellerType(listing);
  const estimatedAgencyFeeSavingEur =
    sellerType === 'private' ? Math.round(effectivePrice * 0.03 * 1.22) : 0;

  // Compute OMI / local market average monthly rental benchmark (€/mq/mese) for the municipality
  const bench = MUNICIPALITY_BENCHMARKS[listing.municipality];
  const baseZoneRentSqm = bench?.avgRentEurSqmMonth
    ? bench.avgRentEurSqmMonth
    : Number(Math.max(5.2, (listing.zoneBenchmarkEurSqm || 1500) * 0.0046).toFixed(1));
  const conditionRentMultiplier =
    listing.condition === 'nuovo_ristrutturato'
      ? 1.08
      : listing.condition === 'da_ristrutturare'
      ? 0.88
      : listing.condition === 'grezzo_rudere'
      ? 0.75
      : 1.0;
  // Large properties (>135 mq) have slightly lower €/mq monthly rent elasticity than medium apartments
  const sizeRentMultiplier = listing.sqm > 150 ? 0.86 : listing.sqm < 65 ? 1.06 : 1.0;
  const zoneRentEurSqmMonth = baseZoneRentSqm;
  const estimatedMonthlyRentEur = Math.round(
    (listing.sqm * baseZoneRentSqm * conditionRentMultiplier * sizeRentMultiplier) / 5
  ) * 5;
  const grossLongTermYieldPct =
    effectivePrice > 0
      ? Number((((estimatedMonthlyRentEur * 12) / effectivePrice) * 100).toFixed(1))
      : 0;

  const dropFromInitialEur = Math.max(0, listing.initialPrice - effectivePrice);
  const dropFromInitialPct =
    listing.initialPrice > 0
      ? Number(((dropFromInitialEur / listing.initialPrice) * 100).toFixed(1))
      : 0;

  const prevPrice = listing.previousPrice ?? listing.initialPrice;
  const dropRecentEur = Math.max(0, prevPrice - effectivePrice);
  const dropRecentPct =
    prevPrice > 0 ? Number(((dropRecentEur / prevPrice) * 100).toFixed(1)) : 0;

  const vsZoneAvgPct =
    listing.zoneBenchmarkEurSqm > 0
      ? Number(
          (((pricePerSqm - listing.zoneBenchmarkEurSqm) / listing.zoneBenchmarkEurSqm) * 100).toFixed(1)
        )
      : 0;

  // Un rudere costa poco al mq perché va ricostruito: il confronto equo include i lavori,
  // al netto di quelli normali per un immobile abitabile (a cui si riferisce la media di zona)
  const extraWorksEurSqm = Math.max(
    0,
    defaultRenovationEurSqm(listing.condition) - defaultRenovationEurSqm('abitabile')
  );
  const vsZoneAllInPct =
    listing.zoneBenchmarkEurSqm > 0
      ? Number(
          (
            ((pricePerSqm + extraWorksEurSqm - listing.zoneBenchmarkEurSqm) /
              listing.zoneBenchmarkEurSqm) *
            100
          ).toFixed(1)
        )
      : 0;

  const providerSpreadEur = Math.max(0, maxProviderPrice - minProviderPrice);

  const listedMs = new Date(listing.listedAt).getTime();
  const daysOnMarket = Number.isNaN(listedMs)
    ? 30
    : Math.max(0, Math.floor((referenceDate.getTime() - listedMs) / (1000 * 60 * 60 * 24)));

  const alerts: ComputedAlert[] = [];

  if (dropFromInitialPct >= 10) {
    alerts.push({
      type: 'strong_drop',
      severity: 'critical',
      label: `Ribasso -${dropFromInitialPct}%`,
      detail: `Taglio di ${formatEur(dropFromInitialEur)} rispetto a ${formatEur(listing.initialPrice)}`,
      deltaPct: -dropFromInitialPct,
      deltaEur: -dropFromInitialEur,
    });
  } else if (dropFromInitialPct > 0) {
    alerts.push({
      type: 'price_drop',
      severity: 'high',
      label: `Ribasso -${dropFromInitialPct}%`,
      detail: `Sceso di ${formatEur(dropFromInitialEur)} da ${formatEur(listing.initialPrice)}`,
      deltaPct: -dropFromInitialPct,
      deltaEur: -dropFromInitialEur,
    });
  }

  if (providerSpreadEur >= 4000 && listing.providers.length > 1) {
    const cheapest = [...listing.providers].sort((a, b) => a.price - b.price)[0];
    const priciest = [...listing.providers].sort((a, b) => b.price - a.price)[0];
    alerts.push({
      type: 'cross_provider_diff',
      severity: 'high',
      label: `Δ Portali -${formatEur(providerSpreadEur)}`,
      detail: `${PROVIDERS[cheapest.provider].short} (${formatEur(cheapest.price)}) vs ${PROVIDERS[priciest.provider].short} (${formatEur(priciest.price)})`,
      deltaEur: -providerSpreadEur,
    });
  }

  if (vsZoneAllInPct <= BELOW_ZONE_THRESHOLD_PCT) {
    alerts.push({
      type: 'below_zone_avg',
      severity: 'high',
      label: `${vsZoneAvgPct}% vs €/mq zona`,
      detail:
        `${formatEur(pricePerSqm)}/mq contro media zona ${formatEur(listing.zoneBenchmarkEurSqm)}/mq` +
        (extraWorksEurSqm > 0 ? ` (${vsZoneAllInPct}% con i lavori stimati)` : ''),
      deltaPct: vsZoneAvgPct,
    });
  }

  if (listing.auctionDate) {
    const daysToAuction = Math.ceil(
      (new Date(listing.auctionDate).getTime() - referenceDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (daysToAuction >= 0 && daysToAuction <= 60) {
      alerts.push({
        type: 'auction_deadline',
        severity: daysToAuction <= 15 ? 'critical' : 'high',
        label: `Asta tra ${daysToAuction}gg`,
        detail: `Data vendita: ${formatDateIt(listing.auctionDate)}`,
      });
    }
  } else if (listing.category === 'asta_opportunita') {
    alerts.push({
      type: 'auction_deadline',
      severity: 'high',
      label: '⚖️ Asta Giudiziaria',
      detail: 'Procedura d’asta attiva con base d’offerta scontata',
    });
  }

  if (listing.isBackOnMarket) {
    alerts.push({
      type: 'back_on_market',
      severity: 'medium',
      label: 'Rientrato sul mercato',
      detail: 'Ripubblicato di recente dopo sospensione/trattativa',
    });
  }

  if (!isActiveListing(listing)) {
    // Nessun segnale di novità o trattativa su un annuncio non più online
  } else if (daysOnMarket <= 7) {
    alerts.push({
      type: 'new_listing',
      severity: 'info',
      label: 'Nuovo annuncio',
      detail: `Pubblicato da ${daysOnMarket === 0 ? 'oggi' : `${daysOnMarket} giorni`}`,
    });
  } else if (daysOnMarket >= 90 && dropFromInitialPct === 0) {
    alerts.push({
      type: 'stale_negotiable',
      severity: 'medium',
      label: `Invenduto da ${daysOnMarket}gg`,
      detail: 'Nessun ribasso ufficiale da oltre 3 mesi: forte leva di trattativa',
    });
  }

  // Compute Deal Score (0 - 100)
  let score = 40;
  score += Math.min(24, dropFromInitialPct * 1.5);
  // Scala proporzionale fino a -90%: con un tetto basso quasi tutti gli annunci avevano lo stesso punteggio
  if (vsZoneAllInPct < 0) score += Math.min(90, Math.abs(vsZoneAllInPct)) * 0.3;
  else score -= Math.min(12, vsZoneAllInPct * 0.35);
  if (providerSpreadEur >= 5000) score += 7;
  if (listing.seaDistanceKm <= 0.5) score += 5;
  if (listing.auctionDate) score += 4;
  if (sellerType === 'private') score += 4;
  if (daysOnMarket >= 90 && dropFromInitialPct === 0) score += 4;
  const dealScore = Math.max(15, Math.min(99, Math.round(score)));

  return {
    ...listing,
    currentPrice: effectivePrice,
    pricePerSqm,
    sellerType,
    estimatedAgencyFeeSavingEur,
    zoneRentEurSqmMonth,
    estimatedMonthlyRentEur,
    grossLongTermYieldPct,
    dropFromInitialEur,
    dropFromInitialPct,
    dropRecentEur,
    dropRecentPct,
    vsZoneAvgPct,
    vsZoneAllInPct,
    providerSpreadEur,
    daysOnMarket,
    alerts,
    dealScore,
  };
}

function normalizeSearchText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isAtMostOneEdit(a: string, b: string): boolean {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      edits++;
      if (edits > 1) return false;
      if (la > lb) i++;
      else if (lb > la) j++;
      else {
        i++;
        j++;
      }
    }
  }
  if (i < la || j < lb) edits++;
  return edits <= 1;
}

function matchesSearchToken(haystack: string, haystackWords: string[], tok: string): boolean {
  if (haystack.includes(tok)) return true;
  // Tolerate 1-char mobile autocorrect typos on words >= 5 chars (e.g. "ironiche" -> "ioniche")
  if (tok.length >= 5) {
    return haystackWords.some(
      (w) => w.length >= 4 && Math.abs(w.length - tok.length) <= 1 && isAtMostOneEdit(tok, w)
    );
  }
  return false;
}

export function filterAndSortListings(
  listings: EnrichedListing[],
  filters: FilterState,
  favorites: Set<string>,
  userMetaMap: Record<string, ListingUserMeta> = {}
): EnrichedListing[] {
  const qTokens = normalizeSearchText(filters.search)
    .split(/\s+/)
    .filter(Boolean);

  const filtered = listings.filter((item) => {
    const meta = userMetaMap[item.id];
    const stage = meta?.stage || 'none';

    if (filters.hideDiscarded && stage === 'discarded' && filters.crmStage !== 'discarded') {
      return false;
    }
    if (filters.crmStage === 'active_pipeline') {
      if (stage === 'none' || stage === 'discarded') return false;
    } else if (filters.crmStage !== 'all' && stage !== filters.crmStage) {
      return false;
    }

    // Gli annunci non più online si nascondono, tranne quelli che l'utente sta seguendo
    const isFollowed = favorites.has(item.id) || (stage !== 'none' && stage !== 'discarded');
    if (!filters.showUnlisted && !isActiveListing(item) && !isFollowed) return false;

    if (filters.onlyFavorites && !favorites.has(item.id)) return false;
    if (filters.onlyWithAlerts && item.alerts.length === 0) return false;
    if (filters.sellerFilter === 'no_agency' && item.sellerType !== 'private') return false;
    if (filters.sellerFilter === 'agency' && item.sellerType !== 'agency') return false;
    if (filters.macroAreas.length > 0 && !filters.macroAreas.includes(item.macroArea)) return false;
    if (filters.provinces.length > 0 && !filters.provinces.includes(item.province)) return false;
    if (filters.subZone !== 'all' && item.subZone !== filters.subZone) return false;
    if (filters.municipality && item.municipality !== filters.municipality) return false;

    if (filters.providers.length > 0) {
      const itemProviders = item.providers.map((p) => p.provider);
      const hasProvider = filters.providers.some(
        (prov) => item.primaryProvider === prov || itemProviders.includes(prov)
      );
      if (!hasProvider) return false;
    }

    if (filters.categories.length > 0 && !filters.categories.includes(item.category)) {
      return false;
    }

    if (filters.conditions.length > 0 && !filters.conditions.includes(item.condition)) {
      return false;
    }

    if (
      filters.strategies.length > 0 &&
      !filters.strategies.some((st) => item.strategies.includes(st))
    ) {
      return false;
    }

    if (
      filters.features.length > 0 &&
      !filters.features.every((ft) => item.features.includes(ft))
    ) {
      return false;
    }

    if (filters.alertFilters.length > 0) {
      const itemAlertTypes = item.alerts.map((a) => a.type);
      const matchAlert = filters.alertFilters.some((af) => {
        if (af === 'price_drop') {
          return itemAlertTypes.includes('price_drop') || itemAlertTypes.includes('strong_drop');
        }
        return itemAlertTypes.includes(af);
      });
      if (!matchAlert) return false;
    }

    if (filters.minPrice !== '' && item.currentPrice < filters.minPrice) return false;
    if (filters.maxPrice !== '' && item.currentPrice > filters.maxPrice) return false;
    if (filters.maxEurSqm !== '' && item.pricePerSqm > filters.maxEurSqm) return false;
    if (filters.minSqm !== '' && item.sqm < filters.minSqm) return false;
    if (filters.minRooms !== '' && item.rooms < filters.minRooms) return false;
    if (filters.maxSeaDistanceKm !== '' && item.seaDistanceKm > filters.maxSeaDistanceKm) {
      return false;
    }

    if (qTokens.length > 0) {
      const macroMeta = MAP_PRESETS.find((p) => p.id === item.macroArea);
      const subMeta = SUB_ZONES.find((s) => s.id === item.subZone);
      const provMeta = PUGLIA_PROVINCES.find((p) => p.id === item.province);
      const catMeta = PROPERTY_CATEGORIES[item.category];

      const haystack = normalizeSearchText(
        [
          item.title,
          item.municipality,
          item.province,
          provMeta?.name || '',
          item.microZone,
          macroMeta?.label || '',
          macroMeta?.shortLabel || '',
          macroMeta?.description || '',
          subMeta?.label || '',
          catMeta?.label || '',
          catMeta?.desc || '',
          item.sellerType === 'private'
            ? 'privato senza agenzia no agenzie zero provvigioni vendita diretta'
            : 'agenzia immobiliare',
          item.description,
          ...item.providers.map((p) => p.agencyName),
        ].join(' ')
      );
      const haystackWords = haystack.split(/\s+/).filter(Boolean);
      if (!qTokens.every((tok) => matchesSearchToken(haystack, haystackWords, tok))) return false;
    }

    return true;
  });

  return filtered.sort((a, b) => {
    switch (filters.sortBy) {
      case 'drop_pct':
        return b.dropFromInitialPct - a.dropFromInitialPct || b.dealScore - a.dealScore;
      case 'price_asc':
        return a.currentPrice - b.currentPrice;
      case 'eur_sqm_asc':
        return a.pricePerSqm - b.pricePerSqm;
      case 'newest':
        return a.daysOnMarket - b.daysOnMarket;
      case 'yield_desc':
        return (
          computeQuickFinancials(b).estimatedNetYieldPct -
          computeQuickFinancials(a).estimatedNetYieldPct
        );
      case 'rent_yield_desc':
        return b.grossLongTermYieldPct - a.grossLongTermYieldPct || b.dealScore - a.dealScore;
      case 'deal_score':
      default:
        return b.dealScore - a.dealScore;
    }
  });
}

export function detectProviderFromUrl(url: string): ProviderId {
  const lower = url.toLowerCase();
  if (lower.includes('immobiliare.it')) return 'immobiliare';
  if (lower.includes('idealista.it')) return 'idealista';
  if (lower.includes('casa.it')) return 'casait';
  if (lower.includes('subito.it')) return 'subito';
  if (lower.includes('pvp.giustizia') || lower.includes('astegiudiziarie') || lower.includes('astalegale')) {
    return 'pvp_aste';
  }
  if (lower.includes('gate-away.com')) return 'gateaway';
  return 'agenzia_diretta';
}

export function inferMunicipalityFromText(text: string): string {
  const lower = text.toLowerCase();
  for (const city of Object.keys(MUNICIPALITY_BENCHMARKS)) {
    const slug = city.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const normalizedText = lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (normalizedText.includes(slug)) {
      return city;
    }
  }
  if (lower.includes('leuca')) return 'Castrignano del Capo';
  if (lower.includes('pescoluse')) return 'Salve';
  if (lower.includes('san-foca') || lower.includes('torre-dell-orso')) return 'Melendugno';
  if (lower.includes('torre-lapillo')) return 'Porto Cesareo';
  if (lower.includes('torre-san-giovanni')) return 'Ugento';
  if (lower.includes('savelletri') || lower.includes('torre-canne')) return 'Fasano';
  if (lower.includes('campomarino')) return 'Maruggio';
  if (lower.includes('bevagna')) return 'Manduria';
  if (lower.includes('polignano')) return 'Polignano a Mare';
  return 'Bari';
}

export function inferCategoryFromText(text: string): PropertyCategory {
  const lower = text.toLowerCase();
  if (lower.includes('asta') || lower.includes('pvp.giustizia')) return 'asta_opportunita';
  if (lower.includes('masseria') || lower.includes('trullo') || lower.includes('pajara') || lower.includes('lamia')) {
    return 'tipico_pugliese';
  }
  if (lower.includes('villa') || lower.includes('villetta')) return 'villa';
  if (lower.includes('terreno') || lower.includes('rudere') || lower.includes('uliveto')) return 'terreno_rudere';
  if (lower.includes('indipendente') || lower.includes('terracielo') || lower.includes('palazzotto')) {
    return 'indipendente';
  }
  return 'appartamento';
}

export function formatRentSqm(value: number): string {
  return `${value.toLocaleString('it-IT', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} €/mq`;
}

export function formatEur(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatDateIt(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
