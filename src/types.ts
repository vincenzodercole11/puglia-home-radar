export type MacroAreaId =
  | 'gargano_daunia'
  | 'bat'
  | 'terra_di_bari'
  | 'valle_ditria_brindisi'
  | 'taranto_arco_ionico'
  | 'salento_adriatico_lecce'
  | 'salento_ionico_leuca';

export type PugliaProvince = 'FG' | 'BT' | 'BA' | 'BR' | 'TA' | 'LE';

export type SubZoneArea =
  | 'gargano_costa'
  | 'daunia_tavoliere'
  | 'bat_costa'
  | 'bat_murgia_entroterra'
  | 'bari_citta_costa_nord'
  | 'bari_costa_sud'
  | 'bari_murgia_trulli'
  | 'valle_ditria'
  | 'alto_salento_brindisi'
  | 'taranto_dune_est'
  | 'taranto_citta_gravine'
  | 'salento_lecce_barocco'
  | 'salento_adriatico'
  | 'salento_ionico'
  | 'capo_di_leuca';

export type ProviderId =
  | 'immobiliare'
  | 'idealista'
  | 'casait'
  | 'subito'
  | 'pvp_aste'
  | 'gateaway'
  | 'agenzia_diretta';

export type PropertyCategory =
  | 'appartamento'
  | 'indipendente'
  | 'villa'
  | 'tipico_pugliese'
  | 'asta_opportunita'
  | 'terreno_rudere';

export type PropertyCondition =
  | 'nuovo_ristrutturato'
  | 'abitabile'
  | 'da_ristrutturare'
  | 'grezzo_rudere';

export type PurchaseStrategy =
  | 'prima_casa'
  | 'casa_vacanze'
  | 'investimento_bnb';

export type AlertType =
  | 'price_drop'
  | 'strong_drop'
  | 'cross_provider_diff'
  | 'below_zone_avg'
  | 'new_listing'
  | 'stale_negotiable'
  | 'auction_deadline'
  | 'back_on_market';

export type FeatureTag =
  | 'vista_mare'
  | 'terrazzo'
  | 'giardino_terreno'
  | 'box_posto_auto'
  | 'volte_pietra'
  | 'ascensore'
  | 'piscina_possibile'
  | 'frazionabile';

export interface PricePoint {
  date: string; // YYYY-MM-DD
  price: number;
  provider: ProviderId;
  note?: string;
}

export interface ProviderOffer {
  provider: ProviderId;
  url: string;
  price: number;
  agencyName: string;
  lastChecked: string; // ISO string
  externalId?: string;
}

export interface PropertyListing {
  id: string;
  title: string;
  macroArea: MacroAreaId;
  subZone: SubZoneArea;
  province: PugliaProvince;
  municipality: string;
  microZone: string;
  lat: number;
  lng: number;
  seaDistanceKm: number;
  category: PropertyCategory;
  condition: PropertyCondition;
  strategies: PurchaseStrategy[];
  features: FeatureTag[];
  sqm: number;
  rooms: number;
  bathrooms: number;
  floor?: string;
  energyClass?: string;
  currentPrice: number;
  initialPrice: number;
  previousPrice?: number;
  lastPriceChangeDate?: string;
  listedAt: string; // YYYY-MM-DD
  auctionDate?: string; // YYYY-MM-DD if auction
  zoneBenchmarkEurSqm: number;
  primaryProvider: ProviderId;
  providers: ProviderOffer[];
  priceHistory: PricePoint[];
  description: string;
  isBackOnMarket?: boolean;
  /** Assente = attivo. 'removed': pagina eliminata; 'not_seen': non più trovato sui portali */
  status?: 'active' | 'not_seen' | 'removed';
  lastSeenAt?: string; // ISO string
  firstSeenAt?: string; // ISO string
  /** Solo modifiche locali: prezzo live nel momento in cui si è registrato un prezzo a mano */
  livePriceAtEdit?: number;
  isCustomWatchlist?: boolean;
  imageUrl?: string;
  notes?: string;
}

export interface ComputedAlert {
  type: AlertType;
  severity: 'critical' | 'high' | 'medium' | 'info';
  label: string;
  detail: string;
  deltaPct?: number;
  deltaEur?: number;
}

export type SellerType = 'private' | 'agency';
export type SellerFilter = 'all' | 'no_agency' | 'agency';

export interface EnrichedListing extends PropertyListing {
  pricePerSqm: number;
  sellerType: SellerType;
  estimatedAgencyFeeSavingEur: number;
  zoneRentEurSqmMonth: number;
  estimatedMonthlyRentEur: number;
  grossLongTermYieldPct: number;
  dropFromInitialEur: number;
  dropFromInitialPct: number;
  dropRecentEur: number;
  dropRecentPct: number;
  vsZoneAvgPct: number;
  /** Come vsZoneAvgPct, ma con i lavori stimati inclusi nel prezzo */
  vsZoneAllInPct: number;
  providerSpreadEur: number;
  daysOnMarket: number;
  alerts: ComputedAlert[];
  dealScore: number; // 0 - 100 composite attractiveness score
}

export type ReminderKind =
  | 'visita_sopralluogo'
  | 'ricontatto_agenzia'
  | 'verifica_ribasso'
  | 'scadenza_asta_proposta'
  | 'report_periodico';

export interface TelegramReminder {
  id: string;
  title: string;
  kind: ReminderKind;
  dueAt: string; // ISO datetime
  listingId?: string;
  listingTitle?: string;
  municipality?: string;
  targetPrice?: number;
  notes?: string;
  repeat: 'once' | 'daily' | 'weekly';
  sent: boolean;
  lastSentAt?: string;
  createdAt: string;
}

export interface SavedAlertRule {
  id: string;
  name: string;
  macroArea: MacroAreaId | 'all';
  /** Più zone nella stessa regola; se presente prevale su macroArea */
  macroAreas?: MacroAreaId[];
  municipality: string;
  sellerFilter?: SellerFilter;
  maxPrice?: number;
  maxEurSqm?: number;
  minDropPct?: number;
  categories: PropertyCategory[];
  notifyTelegram: boolean;
  active: boolean;
}

export type CrmStage =
  | 'none'
  | 'shortlist'
  | 'to_call'
  | 'visit_scheduled'
  | 'visited'
  | 'negotiating'
  | 'discarded';

export interface ListingUserMeta {
  stage: CrmStage;
  personalNotes: string;
  checkedItems: string[];
  customOfferEur?: number;
  rating?: number; // 1..5
  updatedAt: string;
}

export interface FilterState {
  search: string;
  sellerFilter: SellerFilter;
  /** Vuoto = tutta la Puglia */
  macroAreas: MacroAreaId[];
  provinces: PugliaProvince[];
  subZone: SubZoneArea | 'all';
  municipality: string;
  providers: ProviderId[];
  categories: PropertyCategory[];
  conditions: PropertyCondition[];
  strategies: PurchaseStrategy[];
  features: FeatureTag[];
  alertFilters: AlertType[];
  crmStage: CrmStage | 'all' | 'active_pipeline';
  hideDiscarded: boolean;
  showUnlisted: boolean;
  minPrice: number | '';
  maxPrice: number | '';
  maxEurSqm: number | '';
  minSqm: number | '';
  minRooms: number | '';
  maxSeaDistanceKm: number | '';
  onlyWithAlerts: boolean;
  onlyFavorites: boolean;
  sortBy:
    | 'deal_score'
    | 'drop_pct'
    | 'price_asc'
    | 'eur_sqm_asc'
    | 'newest'
    | 'yield_desc'
    | 'rent_yield_desc';
}

export interface TelegramConfig {
  botToken: string;
  chatId: string;
  autoNotifyDrops: boolean;
  digestFrequency: 'off' | 'daily' | 'twice_daily';
  githubOwner?: string;
  githubRepo?: string;
  githubPat?: string;
}

export type UserRole = 'admin' | 'standard' | 'partner' | 'viewer';

export interface RadarUserProfile {
  id: string;
  displayName: string;
  email?: string;
  role: UserRole;
  teamCode?: string;
  pinCode?: string;
  isCloud: boolean;
  avatarColor: string;
  createdAt: string;
}

export interface NotificationPrefs {
  /** Interruttore generale delle notifiche push */
  enabled: boolean;
  drops: boolean;
  newListings: boolean;
  reminders: boolean;
  digest: boolean;
  /** Ribasso minimo da notificare; 0 = tutti */
  minDropPct: number;
  /** Tipi di immobile per ribassi e nuovi annunci; vuoto = tutti */
  categories: PropertyCategory[];
}

export interface UserWorkspaceSnapshot {
  favorites: string[];
  userMetaMap: Record<string, ListingUserMeta>;
  customListings: PropertyListing[];
  reminders: TelegramReminder[];
  alertRules: SavedAlertRule[];
  telegramCfg: TelegramConfig;
  notificationPrefs?: NotificationPrefs;
  updatedAt: string;
}
