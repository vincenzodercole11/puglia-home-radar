import {
  AlertType,
  FeatureTag,
  MacroAreaId,
  PropertyCategory,
  PropertyCondition,
  ProviderId,
  PugliaProvince,
  PurchaseStrategy,
  ReminderKind,
  SubZoneArea,
} from '../types';

export interface MapViewportPreset {
  id: MacroAreaId | 'all';
  label: string;
  shortLabel: string;
  center: [number, number];
  zoom: number;
  radiusMeters?: number;
  colorHex: string;
  description: string;
  badgeColor: string;
}

export const MAP_PRESETS: MapViewportPreset[] = [
  {
    id: 'all',
    label: 'Tutta la Puglia (7 Macrozone)',
    shortLabel: 'Tutta Puglia',
    center: [40.95, 16.95],
    zoom: 8,
    colorHex: '#f59e0b',
    description: 'Panoramica completa regionale dal Gargano a Santa Maria di Leuca',
    badgeColor: 'bg-slate-700 text-slate-100',
  },
  {
    id: 'gargano_daunia',
    label: '1. Gargano, Daunia & Tavoliere (FG)',
    shortLabel: 'Gargano & FG',
    center: [41.74, 15.88],
    zoom: 9,
    radiusMeters: 38000,
    colorHex: '#14b8a6',
    description: 'Vieste, Peschici, Mattinata, Manfredonia, Foggia, Lucera, Monte Sant’Angelo',
    badgeColor: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  },
  {
    id: 'bat',
    label: '2. Costa Imperiale BAT & Alta Murgia (BT)',
    shortLabel: 'BAT & Murgia',
    center: [41.275, 16.28],
    zoom: 10,
    radiusMeters: 26000,
    colorHex: '#0ea5e9',
    description: 'Trani, Barletta, Bisceglie, Margherita di Savoia, Andria, Canosa di Puglia',
    badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
  {
    id: 'terra_di_bari',
    label: '3. Bari, Costa Sud & Murgia dei Trulli (BA)',
    shortLabel: 'Bari & Costa',
    center: [40.98, 16.95],
    zoom: 10,
    radiusMeters: 34000,
    colorHex: '#6366f1',
    description: 'Bari, Giovinazzo, Molfetta, Polignano a Mare, Monopoli, Alberobello, Altamura, Conversano',
    badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  },
  {
    id: 'valle_ditria_brindisi',
    label: '4. Valle d’Itria & Alto Salento (BR)',
    shortLabel: 'Valle d’Itria',
    center: [40.71, 17.58],
    zoom: 10,
    radiusMeters: 27000,
    colorHex: '#22c55e',
    description: 'Ostuni, Fasano, Cisternino, Locorotondo, Martina Franca, Ceglie Messapica, Carovigno, Brindisi',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  {
    id: 'taranto_arco_ionico',
    label: '5. Taranto, Gravine & Dune Ioniche (TA)',
    shortLabel: 'Arco Ionico TA',
    center: [40.44, 17.32],
    zoom: 10,
    radiusMeters: 32000,
    colorHex: '#ec4899',
    description: 'Taranto, Manduria (San Pietro in Bevagna), Maruggio (Campomarino), Pulsano, Castellaneta, Massafra',
    badgeColor: 'bg-pink-500/20 text-pink-300 border-pink-500/40',
  },
  {
    id: 'salento_adriatico_lecce',
    label: '6. Lecce Barocca & Salento Adriatico (LE)',
    shortLabel: 'Lecce & Adriatico',
    center: [40.22, 18.31],
    zoom: 10,
    radiusMeters: 26000,
    colorHex: '#f59e0b',
    description: 'Lecce, Melendugno (San Foca/Torre dell’Orso), Otranto, Santa Cesarea, Castro, Galatina, Maglie',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  {
    id: 'salento_ionico_leuca',
    label: '7. Salento Ionico & Capo di Leuca (LE)',
    shortLabel: 'Gallipoli & Leuca',
    center: [40.01, 18.12],
    zoom: 10,
    radiusMeters: 28000,
    colorHex: '#f97316',
    description: 'Porto Cesareo, Nardò, Gallipoli, Ugento, Salve (Pescoluse), Santa Maria di Leuca, Tricase, Specchia',
    badgeColor: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  },
];

export const PUGLIA_PROVINCES: { id: PugliaProvince; name: string }[] = [
  { id: 'FG', name: 'Foggia (FG)' },
  { id: 'BT', name: 'Barletta-Andria-Trani (BT)' },
  { id: 'BA', name: 'Bari (BA)' },
  { id: 'BR', name: 'Brindisi (BR)' },
  { id: 'TA', name: 'Taranto (TA)' },
  { id: 'LE', name: 'Lecce (LE)' },
];

export const SUB_ZONES: { id: SubZoneArea; macro: MacroAreaId; label: string }[] = [
  { id: 'gargano_costa', macro: 'gargano_daunia', label: 'Gargano · Costa & Perle Marine (Vieste, Peschici, Mattinata, Manfredonia)' },
  { id: 'daunia_tavoliere', macro: 'gargano_daunia', label: 'Daunia & Tavoliere (Foggia, Lucera, Monte Sant’Angelo)' },
  { id: 'bat_costa', macro: 'bat', label: 'BAT · Fascia Costiera (Trani, Barletta, Bisceglie, Margherita)' },
  { id: 'bat_murgia_entroterra', macro: 'bat', label: 'BAT · Alta Murgia & Ofanto (Andria, Canosa di Puglia)' },
  { id: 'bari_citta_costa_nord', macro: 'terra_di_bari', label: 'Bari · Capoluogo & Costa Nord (Bari, Giovinazzo, Molfetta)' },
  { id: 'bari_costa_sud', macro: 'terra_di_bari', label: 'Bari · Costa Sud & Scogliere (Polignano a Mare, Monopoli)' },
  { id: 'bari_murgia_trulli', macro: 'terra_di_bari', label: 'Bari · Entroterra, Trulli & Murgia (Alberobello, Conversano, Altamura)' },
  { id: 'valle_ditria', macro: 'valle_ditria_brindisi', label: 'Valle d’Itria · Borghi & Trulli (Ostuni, Cisternino, Locorotondo, Martina Franca, Ceglie)' },
  { id: 'alto_salento_brindisi', macro: 'valle_ditria_brindisi', label: 'Alto Salento & Costa Brindisi (Fasano, Carovigno, Brindisi)' },
  { id: 'taranto_dune_est', macro: 'taranto_arco_ionico', label: 'Arco Ionico Est · Dune & Primitivo (Manduria, Maruggio/Campomarino, Pulsano)' },
  { id: 'taranto_citta_gravine', macro: 'taranto_arco_ionico', label: 'Taranto & Costa Ovest / Gravine (Taranto, Castellaneta, Massafra)' },
  { id: 'salento_lecce_barocco', macro: 'salento_adriatico_lecce', label: 'Salento · Lecce, Galatina & Entroterra Barocco' },
  { id: 'salento_adriatico', macro: 'salento_adriatico_lecce', label: 'Salento · Costa Adriatica (Melendugno, Otranto, Santa Cesarea, Castro)' },
  { id: 'salento_ionico', macro: 'salento_ionico_leuca', label: 'Salento · Costa Ionica (Porto Cesareo, Nardò, Gallipoli, Ugento)' },
  { id: 'capo_di_leuca', macro: 'salento_ionico_leuca', label: 'Capo di Leuca & Sud Salento (Pescoluse/Salve, Leuca, Tricase, Specchia)' },
];

export const PROVIDERS: Record<
  ProviderId,
  { id: ProviderId; name: string; short: string; color: string; domain: string; badgeClass: string }
> = {
  immobiliare: {
    id: 'immobiliare',
    name: 'Immobiliare.it',
    short: 'Immobiliare',
    color: '#ef4444',
    domain: 'immobiliare.it',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-500/30',
  },
  idealista: {
    id: 'idealista',
    name: 'Idealista',
    short: 'Idealista',
    color: '#84cc16',
    domain: 'idealista.it',
    badgeClass: 'bg-lime-500/15 text-lime-300 border-lime-500/30',
  },
  casait: {
    id: 'casait',
    name: 'Casa.it',
    short: 'Casa.it',
    color: '#f97316',
    domain: 'casa.it',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  },
  subito: {
    id: 'subito',
    name: 'Subito.it',
    short: 'Subito',
    color: '#ec4899',
    domain: 'subito.it',
    badgeClass: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
  },
  pvp_aste: {
    id: 'pvp_aste',
    name: 'PVP / Aste Giudiziarie',
    short: 'Aste PVP',
    color: '#a855f7',
    domain: 'pvp.giustizia.it',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
  gateaway: {
    id: 'gateaway',
    name: 'Gate-away / Charming',
    short: 'Gate-away',
    color: '#06b6d4',
    domain: 'gate-away.com',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  agenzia_diretta: {
    id: 'agenzia_diretta',
    name: 'Agenzie Locali Dirette',
    short: 'Agenzia Diretta',
    color: '#3b82f6',
    domain: 'agenzialocale.it',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  },
};

export const PROPERTY_CATEGORIES: Record<PropertyCategory, { label: string; icon: string; desc: string }> = {
  appartamento: {
    label: 'Appartamento / Attico',
    icon: '🏢',
    desc: 'Bilocale, trilocale, quadrilocale o attico urbano/marino',
  },
  indipendente: {
    label: 'Indipendente / Terracielo',
    icon: '🏠',
    desc: 'Casa singola, palazzotto storico, piano terra con area solare',
  },
  villa: {
    label: 'Villa / Villetta',
    icon: '🏡',
    desc: 'Villa unifamiliare, bifamiliare o villetta vicino al mare',
  },
  tipico_pugliese: {
    label: 'Trullo / Masseria / Pajara / Pietra',
    icon: '🏛️',
    desc: 'Trullo Valle d’Itria, masseria, pajara salentina, lamia o volte a stella',
  },
  asta_opportunita: {
    label: 'Asta / Stralcio / Nuda Prop.',
    icon: '⚖️',
    desc: 'Procedura esecutiva tribunali pugliesi o vendita scontata',
  },
  terreno_rudere: {
    label: 'Uliveto / Rudere Edificabile',
    icon: '🌿',
    desc: 'Terreno agricolo/edificabile con fabbricato rurale da recuperare',
  },
};

export const PROPERTY_CONDITIONS: Record<PropertyCondition, { label: string; badge: string }> = {
  nuovo_ristrutturato: {
    label: 'Nuovo / Ristrutturato',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  abitabile: {
    label: 'Buono / Abitabile',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  da_ristrutturare: {
    label: 'Da ristrutturare (Plusvalenza)',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  grezzo_rudere: {
    label: 'Grezzo / Rudere storico',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
};

export const PURCHASE_STRATEGIES: Record<PurchaseStrategy, { label: string; short: string }> = {
  prima_casa: { label: 'Prima Casa / Residenziale', short: 'Prima Casa' },
  casa_vacanze: { label: 'Casa Vacanze / Mare', short: 'Casa Mare' },
  investimento_bnb: { label: 'Investimento B&B / Affitti Brevi', short: 'Rendita B&B' },
};

export const FEATURE_TAGS: Record<FeatureTag, string> = {
  vista_mare: 'Vista Mare / Fronte Mare',
  terrazzo: 'Terrazzo / Area Solare',
  giardino_terreno: 'Giardino / Uliveto',
  box_posto_auto: 'Box / Posto Auto',
  volte_pietra: 'Trullo / Volte a Stella / Pietra',
  ascensore: 'Ascensore',
  piscina_possibile: 'Piscina / Autorizzabile',
  frazionabile: 'Frazionabile in 2+ unità',
};

export const ALERT_TAXONOMY: Record<
  AlertType,
  { label: string; shortLabel: string; colorClass: string; pinColor: string; description: string }
> = {
  strong_drop: {
    label: 'Forte Ribasso (≥ 10%)',
    shortLabel: 'Ribasso ≥10%',
    colorClass: 'bg-rose-500/20 text-rose-200 border-rose-500/50',
    pinColor: '#f43f5e',
    description: 'Prezzo tagliato di almeno il 10% rispetto alla prima pubblicazione',
  },
  price_drop: {
    label: 'Ribasso di Prezzo',
    shortLabel: 'Ribasso Prezzo',
    colorClass: 'bg-amber-500/20 text-amber-200 border-amber-500/50',
    pinColor: '#f59e0b',
    description: 'Riduzione di prezzo rilevata sullo storico annuncio',
  },
  cross_provider_diff: {
    label: 'Arbitraggio Multi-Provider',
    shortLabel: 'Prezzo ≠ Portali',
    colorClass: 'bg-violet-500/20 text-violet-200 border-violet-500/50',
    pinColor: '#8b5cf6',
    description: 'Lo stesso immobile è quotato a prezzi diversi su più portali/agenzie',
  },
  below_zone_avg: {
    label: 'Sotto Media €/mq Zona (≤ -18%)',
    shortLabel: 'Sotto €/mq OMI',
    colorClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/50',
    pinColor: '#10b981',
    description: 'Prezzo al mq nettamente inferiore al benchmark medio della microzona',
  },
  auction_deadline: {
    label: 'Asta in Scadenza (< 35 gg)',
    shortLabel: 'Asta Imminente',
    colorClass: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-500/50',
    pinColor: '#d946ef',
    description: 'Data udienza / scadenza presentazione offerta ravvicinata',
  },
  stale_negotiable: {
    label: 'Fermo > 90gg (Trattabile)',
    shortLabel: 'Fermo >90gg',
    colorClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50',
    pinColor: '#06b6d4',
    description: 'Immobile invenduto da oltre 3 mesi: elevato margine di negoziazione',
  },
  new_listing: {
    label: 'Nuova Uscita (< 7 gg)',
    shortLabel: 'Nuovo Annuncio',
    colorClass: 'bg-sky-500/20 text-sky-200 border-sky-500/50',
    pinColor: '#38bdf8',
    description: 'Pubblicato negli ultimi 7 giorni sui portali monitorati',
  },
  back_on_market: {
    label: 'Rientrato sul Mercato',
    shortLabel: 'Rientrato',
    colorClass: 'bg-orange-500/20 text-orange-200 border-orange-500/50',
    pinColor: '#fb923c',
    description: 'Immobile ripubblicato dopo sospensione o cambio mandato agenzia',
  },
};

export const REMINDER_KINDS: Record<ReminderKind, { label: string; emoji: string }> = {
  visita_sopralluogo: { label: 'Visita / Sopralluogo Immobile', emoji: '📍' },
  ricontatto_agenzia: { label: 'Ricontatto Agenzia / Trattativa', emoji: '📞' },
  verifica_ribasso: { label: 'Verifica Ribasso / Target Prezzo', emoji: '📉' },
  scadenza_asta_proposta: { label: 'Scadenza Asta o Proposta Acquisto', emoji: '⚖️' },
  report_periodico: { label: 'Digest Riepilogativo Puglia', emoji: '📊' },
};

// Benchmark €/mq acquisto e €/mq/mese affitto medio residenziale per i 50 comuni strategici sulle 7 Macrozone della Puglia
export const MUNICIPALITY_BENCHMARKS: Record<
  string,
  {
    macroArea: MacroAreaId;
    subZone: SubZoneArea;
    province: PugliaProvince;
    lat: number;
    lng: number;
    avgEurSqm: number;
    avgRentEurSqmMonth: number;
    seaKm: number;
  }
> = {
  // 1. GARGANO & DAUNIA (FG)
  Vieste: { macroArea: 'gargano_daunia', subZone: 'gargano_costa', province: 'FG', lat: 41.8821, lng: 16.1795, avgEurSqm: 2250, avgRentEurSqmMonth: 9.6, seaKm: 0.3 },
  Peschici: { macroArea: 'gargano_daunia', subZone: 'gargano_costa', province: 'FG', lat: 41.9472, lng: 16.0138, avgEurSqm: 2300, avgRentEurSqmMonth: 9.8, seaKm: 0.3 },
  Mattinata: { macroArea: 'gargano_daunia', subZone: 'gargano_costa', province: 'FG', lat: 41.7088, lng: 16.0518, avgEurSqm: 1950, avgRentEurSqmMonth: 8.6, seaKm: 1.5 },
  Manfredonia: { macroArea: 'gargano_daunia', subZone: 'gargano_costa', province: 'FG', lat: 41.6295, lng: 15.9158, avgEurSqm: 1480, avgRentEurSqmMonth: 7.2, seaKm: 0.4 },
  Foggia: { macroArea: 'gargano_daunia', subZone: 'daunia_tavoliere', province: 'FG', lat: 41.4622, lng: 15.5446, avgEurSqm: 1280, avgRentEurSqmMonth: 6.9, seaKm: 32.0 },
  Lucera: { macroArea: 'gargano_daunia', subZone: 'daunia_tavoliere', province: 'FG', lat: 41.5082, lng: 15.3359, avgEurSqm: 980, avgRentEurSqmMonth: 5.5, seaKm: 48.0 },
  "Monte Sant'Angelo": { macroArea: 'gargano_daunia', subZone: 'daunia_tavoliere', province: 'FG', lat: 41.7067, lng: 15.9554, avgEurSqm: 1050, avgRentEurSqmMonth: 5.8, seaKm: 7.0 },

  // 2. BAT & ALTA MURGIA (BT)
  Trani: { macroArea: 'bat', subZone: 'bat_costa', province: 'BT', lat: 41.2737, lng: 16.4162, avgEurSqm: 2150, avgRentEurSqmMonth: 9.4, seaKm: 0.4 },
  Barletta: { macroArea: 'bat', subZone: 'bat_costa', province: 'BT', lat: 41.3196, lng: 16.2819, avgEurSqm: 1780, avgRentEurSqmMonth: 8.2, seaKm: 0.6 },
  Bisceglie: { macroArea: 'bat', subZone: 'bat_costa', province: 'BT', lat: 41.2409, lng: 16.5022, avgEurSqm: 1850, avgRentEurSqmMonth: 8.4, seaKm: 0.5 },
  'Margherita di Savoia': { macroArea: 'bat', subZone: 'bat_costa', province: 'BT', lat: 41.3742, lng: 16.1489, avgEurSqm: 1550, avgRentEurSqmMonth: 7.6, seaKm: 0.2 },
  Andria: { macroArea: 'bat', subZone: 'bat_murgia_entroterra', province: 'BT', lat: 41.2279, lng: 16.2957, avgEurSqm: 1420, avgRentEurSqmMonth: 6.8, seaKm: 11.5 },
  'Canosa di Puglia': { macroArea: 'bat', subZone: 'bat_murgia_entroterra', province: 'BT', lat: 41.2225, lng: 16.0664, avgEurSqm: 980, avgRentEurSqmMonth: 5.4, seaKm: 21.0 },

  // 3. TERRA DI BARI (BA)
  Bari: { macroArea: 'terra_di_bari', subZone: 'bari_citta_costa_nord', province: 'BA', lat: 41.1171, lng: 16.8719, avgEurSqm: 2350, avgRentEurSqmMonth: 10.8, seaKm: 0.8 },
  Molfetta: { macroArea: 'terra_di_bari', subZone: 'bari_citta_costa_nord', province: 'BA', lat: 41.2012, lng: 16.5983, avgEurSqm: 1820, avgRentEurSqmMonth: 8.3, seaKm: 0.5 },
  Giovinazzo: { macroArea: 'terra_di_bari', subZone: 'bari_citta_costa_nord', province: 'BA', lat: 41.1878, lng: 16.6725, avgEurSqm: 2050, avgRentEurSqmMonth: 9.1, seaKm: 0.3 },
  'Polignano a Mare': { macroArea: 'terra_di_bari', subZone: 'bari_costa_sud', province: 'BA', lat: 40.9961, lng: 17.2189, avgEurSqm: 3150, avgRentEurSqmMonth: 12.6, seaKm: 0.3 },
  Monopoli: { macroArea: 'terra_di_bari', subZone: 'bari_costa_sud', province: 'BA', lat: 40.9522, lng: 17.3021, avgEurSqm: 2550, avgRentEurSqmMonth: 11.2, seaKm: 0.4 },
  Alberobello: { macroArea: 'terra_di_bari', subZone: 'bari_murgia_trulli', province: 'BA', lat: 40.784, lng: 17.2375, avgEurSqm: 2150, avgRentEurSqmMonth: 9.5, seaKm: 19.0 },
  Conversano: { macroArea: 'terra_di_bari', subZone: 'bari_murgia_trulli', province: 'BA', lat: 40.9678, lng: 17.1142, avgEurSqm: 1580, avgRentEurSqmMonth: 7.8, seaKm: 9.0 },
  Altamura: { macroArea: 'terra_di_bari', subZone: 'bari_murgia_trulli', province: 'BA', lat: 40.8273, lng: 16.5529, avgEurSqm: 1520, avgRentEurSqmMonth: 7.2, seaKm: 43.0 },

  // 4. VALLE D'ITRIA & ALTO SALENTO (BR + Martina/Locorotondo)
  Ostuni: { macroArea: 'valle_ditria_brindisi', subZone: 'valle_ditria', province: 'BR', lat: 40.7289, lng: 17.5773, avgEurSqm: 2350, avgRentEurSqmMonth: 10.4, seaKm: 6.5 },
  Cisternino: { macroArea: 'valle_ditria_brindisi', subZone: 'valle_ditria', province: 'BR', lat: 40.7423, lng: 17.4257, avgEurSqm: 2050, avgRentEurSqmMonth: 9.2, seaKm: 13.5 },
  'Ceglie Messapica': { macroArea: 'valle_ditria_brindisi', subZone: 'valle_ditria', province: 'BR', lat: 40.6468, lng: 17.5159, avgEurSqm: 1550, avgRentEurSqmMonth: 7.4, seaKm: 17.0 },
  Locorotondo: { macroArea: 'valle_ditria_brindisi', subZone: 'valle_ditria', province: 'BA', lat: 40.7534, lng: 17.3282, avgEurSqm: 2000, avgRentEurSqmMonth: 9.0, seaKm: 16.5 },
  'Martina Franca': { macroArea: 'valle_ditria_brindisi', subZone: 'valle_ditria', province: 'TA', lat: 40.7037, lng: 17.3361, avgEurSqm: 1550, avgRentEurSqmMonth: 7.5, seaKm: 22.0 },
  Fasano: { macroArea: 'valle_ditria_brindisi', subZone: 'alto_salento_brindisi', province: 'BR', lat: 40.8351, lng: 17.3601, avgEurSqm: 2400, avgRentEurSqmMonth: 10.5, seaKm: 4.0 },
  Carovigno: { macroArea: 'valle_ditria_brindisi', subZone: 'alto_salento_brindisi', province: 'BR', lat: 40.7069, lng: 17.6584, avgEurSqm: 1850, avgRentEurSqmMonth: 8.5, seaKm: 5.5 },
  Brindisi: { macroArea: 'valle_ditria_brindisi', subZone: 'alto_salento_brindisi', province: 'BR', lat: 40.6327, lng: 17.9418, avgEurSqm: 1320, avgRentEurSqmMonth: 7.1, seaKm: 0.6 },

  // 5. TARANTO & ARCO IONICO (TA)
  Taranto: { macroArea: 'taranto_arco_ionico', subZone: 'taranto_citta_gravine', province: 'TA', lat: 40.4644, lng: 17.247, avgEurSqm: 1150, avgRentEurSqmMonth: 6.6, seaKm: 0.5 },
  Manduria: { macroArea: 'taranto_arco_ionico', subZone: 'taranto_dune_est', province: 'TA', lat: 40.4028, lng: 17.6331, avgEurSqm: 1280, avgRentEurSqmMonth: 6.5, seaKm: 8.5 },
  Maruggio: { macroArea: 'taranto_arco_ionico', subZone: 'taranto_dune_est', province: 'TA', lat: 40.3228, lng: 17.5714, avgEurSqm: 1780, avgRentEurSqmMonth: 8.6, seaKm: 1.8 },
  Pulsano: { macroArea: 'taranto_arco_ionico', subZone: 'taranto_dune_est', province: 'TA', lat: 40.3845, lng: 17.3556, avgEurSqm: 1350, avgRentEurSqmMonth: 7.2, seaKm: 2.0 },
  Castellaneta: { macroArea: 'taranto_arco_ionico', subZone: 'taranto_citta_gravine', province: 'TA', lat: 40.6288, lng: 16.9389, avgEurSqm: 1320, avgRentEurSqmMonth: 6.7, seaKm: 16.0 },
  Massafra: { macroArea: 'taranto_arco_ionico', subZone: 'taranto_citta_gravine', province: 'TA', lat: 40.5886, lng: 17.1147, avgEurSqm: 1120, avgRentEurSqmMonth: 6.1, seaKm: 9.5 },

  // 6. LECCE BAROCCA & SALENTO ADRIATICO (LE)
  Lecce: { macroArea: 'salento_adriatico_lecce', subZone: 'salento_lecce_barocco', province: 'LE', lat: 40.3515, lng: 18.175, avgEurSqm: 1750, avgRentEurSqmMonth: 9.2, seaKm: 11.0 },
  Galatina: { macroArea: 'salento_adriatico_lecce', subZone: 'salento_lecce_barocco', province: 'LE', lat: 40.1738, lng: 18.1694, avgEurSqm: 1080, avgRentEurSqmMonth: 6.2, seaKm: 17.0 },
  Maglie: { macroArea: 'salento_adriatico_lecce', subZone: 'salento_lecce_barocco', province: 'LE', lat: 40.1194, lng: 18.2991, avgEurSqm: 1120, avgRentEurSqmMonth: 6.4, seaKm: 13.5 },
  Melendugno: { macroArea: 'salento_adriatico_lecce', subZone: 'salento_adriatico', province: 'LE', lat: 40.2747, lng: 18.4044, avgEurSqm: 2050, avgRentEurSqmMonth: 9.1, seaKm: 1.2 },
  Otranto: { macroArea: 'salento_adriatico_lecce', subZone: 'salento_adriatico', province: 'LE', lat: 40.1439, lng: 18.4912, avgEurSqm: 2650, avgRentEurSqmMonth: 10.8, seaKm: 0.4 },
  'Santa Cesarea Terme': { macroArea: 'salento_adriatico_lecce', subZone: 'salento_adriatico', province: 'LE', lat: 40.036, lng: 18.4589, avgEurSqm: 2300, avgRentEurSqmMonth: 9.7, seaKm: 0.3 },
  Castro: { macroArea: 'salento_adriatico_lecce', subZone: 'salento_adriatico', province: 'LE', lat: 40.0067, lng: 18.4239, avgEurSqm: 2480, avgRentEurSqmMonth: 10.3, seaKm: 0.3 },

  // 7. SALENTO IONICO & CAPO DI LEUCA (LE)
  'Porto Cesareo': { macroArea: 'salento_ionico_leuca', subZone: 'salento_ionico', province: 'LE', lat: 40.2633, lng: 17.8924, avgEurSqm: 2300, avgRentEurSqmMonth: 9.9, seaKm: 0.3 },
  Nardò: { macroArea: 'salento_ionico_leuca', subZone: 'salento_ionico', province: 'LE', lat: 40.1797, lng: 18.0315, avgEurSqm: 1620, avgRentEurSqmMonth: 7.6, seaKm: 5.0 },
  Gallipoli: { macroArea: 'salento_ionico_leuca', subZone: 'salento_ionico', province: 'LE', lat: 40.0559, lng: 17.9926, avgEurSqm: 2250, avgRentEurSqmMonth: 9.8, seaKm: 0.3 },
  Ugento: { macroArea: 'salento_ionico_leuca', subZone: 'salento_ionico', province: 'LE', lat: 39.9272, lng: 18.1614, avgEurSqm: 1750, avgRentEurSqmMonth: 7.8, seaKm: 4.5 },
  Salve: { macroArea: 'salento_ionico_leuca', subZone: 'capo_di_leuca', province: 'LE', lat: 39.8391, lng: 18.2568, avgEurSqm: 2100, avgRentEurSqmMonth: 9.0, seaKm: 1.5 },
  'Castrignano del Capo': { macroArea: 'salento_ionico_leuca', subZone: 'capo_di_leuca', province: 'LE', lat: 39.8051, lng: 18.3585, avgEurSqm: 2150, avgRentEurSqmMonth: 9.1, seaKm: 1.0 },
  Tricase: { macroArea: 'salento_ionico_leuca', subZone: 'capo_di_leuca', province: 'LE', lat: 39.9306, lng: 18.3553, avgEurSqm: 1450, avgRentEurSqmMonth: 6.9, seaKm: 2.5 },
  Specchia: { macroArea: 'salento_ionico_leuca', subZone: 'capo_di_leuca', province: 'LE', lat: 39.9389, lng: 18.2983, avgEurSqm: 1120, avgRentEurSqmMonth: 5.9, seaKm: 11.0 },
};
