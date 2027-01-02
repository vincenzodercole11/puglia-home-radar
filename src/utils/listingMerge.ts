import { PropertyListing } from '../types';

/**
 * Unisce la modifica locale di un annuncio (prezzo registrato a mano, portale collegato)
 * con la versione live, così la copia locale non nasconde i ribassi rilevati dopo.
 */
export function mergeLocalListing(live: PropertyListing, local: PropertyListing): PropertyListing {
  if (local.isCustomWatchlist) return local;

  const liveKeys = new Set(live.providers.map((p) => p.url));
  const extraProviders = local.providers.filter((p) => !liveKeys.has(p.url));

  // Le versioni precedenti non salvavano il prezzo live di riferimento: lo ricaviamo
  const priceAtEdit = local.livePriceAtEdit ?? local.previousPrice ?? local.currentPrice;
  const manualPriceStillValid =
    live.currentPrice === priceAtEdit && local.currentPrice !== live.currentPrice;

  const historyKey = (h: PropertyListing['priceHistory'][number]) => `${h.date}|${h.price}|${h.provider}`;
  const known = new Set(live.priceHistory.map(historyKey));
  const priceHistory = [
    ...live.priceHistory,
    ...local.priceHistory.filter((h) => !known.has(historyKey(h))),
  ].sort((a, b) => a.date.localeCompare(b.date));

  if (!manualPriceStillValid) {
    return {
      ...live,
      providers: [...live.providers, ...extraProviders],
      priceHistory,
    };
  }
  return {
    ...live,
    currentPrice: local.currentPrice,
    previousPrice: local.previousPrice,
    lastPriceChangeDate: local.lastPriceChangeDate,
    initialPrice: Math.max(live.initialPrice, local.initialPrice),
    providers: [
      // Il prezzo registrato a mano riguarda il portale principale
      ...live.providers.map((p, i) => (i === 0 ? { ...p, price: local.providers[0]?.price ?? p.price } : p)),
      ...extraProviders,
    ],
    priceHistory,
  };
}

export function mergeListings(live: PropertyListing[], local: PropertyListing[]): PropertyListing[] {
  const map = new Map(live.map((l) => [l.id, l]));
  for (const l of local) {
    const base = map.get(l.id);
    map.set(l.id, base ? mergeLocalListing(base, l) : l);
  }
  return [...map.values()];
}

export function isActiveListing(l: PropertyListing): boolean {
  return !l.status || l.status === 'active';
}
