import {
  AlertType,
  FeatureTag,
  MacroAreaId,
  PropertyCategory,
  PropertyCondition,
  ProviderId,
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
  description: string;
  badgeColor: string;
}

export const MAP_PRESETS: MapViewportPreset[] = [
  {
    id: 'all',
    label: 'Tutta la Puglia',
    shortLabel: 'Puglia',
    center: [40.92, 17.15],
    zoom: 8,
    description: 'Vista completa regionale con focus rapido su BAT e Salento',
    badgeColor: 'bg-slate-700 text-slate-100',
  },
  {
    id: 'bat',
    label: 'Provincia BAT (Barletta-Andria-Trani)',
    shortLabel: 'Focus BAT',
    center: [41.275, 16.33],
    zoom: 11,
    description: 'Trani, Barletta, Bisceglie, Andria, Margherita di Savoia, Canosa e Murgia',
    badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
  {
    id: 'salento',
    label: 'Salento (Lecce, Adriatico & Ionio)',
    shortLabel: 'Focus Salento',
    center: [40.145, 18.17],
    zoom: 10,
    description: 'Lecce, Otranto, Gallipoli, Nardò, Porto Cesareo, Castro, Leuca ed entroterra',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  {
    id: 'brindisi_alto_salento',
    label: 'Alto Salento & Valle d’Itria',
    shortLabel: 'Alto Salento',
    center: [40.73, 17.58],
    zoom: 10,
    description: 'Ostuni, Carovigno, Cisternino, Ceglie Messapica',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  {
    id: 'bari_itria',
    label: 'Terra di Bari & Costa Sud',
    shortLabel: 'Bari & Costa',
    center: [41.02, 17.05],
    zoom: 10,
    description: 'Giovinazzo, Molfetta, Bari, Polignano a Mare, Monopoli',
    badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  },
];

export const SUB_ZONES: { id: SubZoneArea; macro: MacroAreaId | 'other'; label: string }[] = [
  { id: 'bat_costa', macro: 'bat', label: 'BAT · Fascia Costiera (Trani, Barletta, Bisceglie, Margherita)' },
  { id: 'bat_murgia_entroterra', macro: 'bat', label: 'BAT · Entroterra & Murgia (Andria, Canosa, Minervino)' },
  { id: 'salento_lecce_barocco', macro: 'salento', label: 'Salento · Lecce, Nardò & Città Barocche' },
  { id: 'salento_adriatico', macro: 'salento', label: 'Salento · Costa Adriatica (San Foca, Otranto, Castro, Leuca)' },
  { id: 'salento_ionico', macro: 'salento', label: 'Salento · Costa Ionica (Porto Cesareo, Gallipoli, Ugento, Pescoluse)' },
  { id: 'salento_entroterra', macro: 'salento', label: 'Salento · Borghi & Grecìa Salentina (Specchia, Maglie, Matino)' },
  { id: 'altre_puglia', macro: 'other', label: 'Altre aree Puglia (Ostuni, Valle d’Itria, Costa Bari)' },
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
    label: 'Masseria / Pajara / Pietra',
    icon: '🏛️',
    desc: 'Pajara salentina, lamia, masseria, trullo o volte a stella in pietra',
  },
  asta_opportunita: {
    label: 'Asta / Stralcio / Nuda Prop.',
    icon: '⚖️',
    desc: 'Procedura esecutiva tribunale Trani/Lecce o vendita scontata',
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
  volte_pietra: 'Volte a Stella / Pietra / Tufo',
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
  report_periodico: { label: 'Digest Riepilogativo BAT & Salento', emoji: '📊' },
};

// Benchmark indicativi €/mq per comuni chiave BAT & Salento (usati anche per l'import di nuovi URL)
export const MUNICIPALITY_BENCHMARKS: Record<
  string,
  { macroArea: MacroAreaId; subZone: SubZoneArea; province: 'BT' | 'LE' | 'BA' | 'BR'; lat: number; lng: number; avgEurSqm: number; seaKm: number }
> = {
  Trani: { macroArea: 'bat', subZone: 'bat_costa', province: 'BT', lat: 41.2737, lng: 16.4162, avgEurSqm: 2150, seaKm: 0.4 },
  Barletta: { macroArea: 'bat', subZone: 'bat_costa', province: 'BT', lat: 41.3196, lng: 16.2819, avgEurSqm: 1780, seaKm: 0.6 },
  Bisceglie: { macroArea: 'bat', subZone: 'bat_costa', province: 'BT', lat: 41.2409, lng: 16.5022, avgEurSqm: 1850, seaKm: 0.5 },
  Andria: { macroArea: 'bat', subZone: 'bat_murgia_entroterra', province: 'BT', lat: 41.2279, lng: 16.2957, avgEurSqm: 1420, seaKm: 11.5 },
  'Margherita di Savoia': { macroArea: 'bat', subZone: 'bat_costa', province: 'BT', lat: 41.3742, lng: 16.1489, avgEurSqm: 1550, seaKm: 0.2 },
  'Canosa di Puglia': { macroArea: 'bat', subZone: 'bat_murgia_entroterra', province: 'BT', lat: 41.2225, lng: 16.0664, avgEurSqm: 980, seaKm: 21.0 },
  'Minervino Murge': { macroArea: 'bat', subZone: 'bat_murgia_entroterra', province: 'BT', lat: 41.0844, lng: 16.0785, avgEurSqm: 720, seaKm: 34.0 },
  Trinitapoli: { macroArea: 'bat', subZone: 'bat_murgia_entroterra', province: 'BT', lat: 41.3578, lng: 16.0897, avgEurSqm: 1050, seaKm: 6.5 },
  Lecce: { macroArea: 'salento', subZone: 'salento_lecce_barocco', province: 'LE', lat: 40.3515, lng: 18.175, avgEurSqm: 1750, seaKm: 11.0 },
  Otranto: { macroArea: 'salento', subZone: 'salento_adriatico', province: 'LE', lat: 40.1439, lng: 18.4912, avgEurSqm: 2650, seaKm: 0.4 },
  Gallipoli: { macroArea: 'salento', subZone: 'salento_ionico', province: 'LE', lat: 40.0559, lng: 17.9926, avgEurSqm: 2250, seaKm: 0.3 },
  Nardò: { macroArea: 'salento', subZone: 'salento_ionico', province: 'LE', lat: 40.1797, lng: 18.0315, avgEurSqm: 1620, seaKm: 5.0 },
  'Porto Cesareo': { macroArea: 'salento', subZone: 'salento_ionico', province: 'LE', lat: 40.2633, lng: 17.8924, avgEurSqm: 2300, seaKm: 0.3 },
  Castro: { macroArea: 'salento', subZone: 'salento_adriatico', province: 'LE', lat: 40.0067, lng: 18.4239, avgEurSqm: 2480, seaKm: 0.3 },
  Melendugno: { macroArea: 'salento', subZone: 'salento_adriatico', province: 'LE', lat: 40.2747, lng: 18.4044, avgEurSqm: 2050, seaKm: 1.2 },
  'Castrignano del Capo': { macroArea: 'salento', subZone: 'salento_adriatico', province: 'LE', lat: 39.8051, lng: 18.3585, avgEurSqm: 2150, seaKm: 1.0 },
  Salve: { macroArea: 'salento', subZone: 'salento_ionico', province: 'LE', lat: 39.8391, lng: 18.2568, avgEurSqm: 2100, seaKm: 1.5 },
  Specchia: { macroArea: 'salento', subZone: 'salento_entroterra', province: 'LE', lat: 39.9389, lng: 18.2983, avgEurSqm: 1120, seaKm: 11.0 },
  Galatina: { macroArea: 'salento', subZone: 'salento_lecce_barocco', province: 'LE', lat: 40.1738, lng: 18.1694, avgEurSqm: 1080, seaKm: 17.0 },
  Matino: { macroArea: 'salento', subZone: 'salento_entroterra', province: 'LE', lat: 40.0329, lng: 18.1353, avgEurSqm: 1050, seaKm: 10.5 },
  Ostuni: { macroArea: 'brindisi_alto_salento', subZone: 'altre_puglia', province: 'BR', lat: 40.7289, lng: 17.5773, avgEurSqm: 2350, seaKm: 7.0 },
  Monopoli: { macroArea: 'bari_itria', subZone: 'altre_puglia', province: 'BA', lat: 40.9522, lng: 17.3021, avgEurSqm: 2550, seaKm: 0.4 },
};
