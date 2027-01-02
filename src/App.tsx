import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  Download,
  ExternalLink,
  Filter,
  List,
  Map as MapIcon,
  Plus,
  Radar,
  Scale,
  Send,
  Smartphone,
  Star,
  TrendingDown,
  UserCheck,
  X,
} from 'lucide-react';
import { AddListingModal } from './components/AddListingModal';
import { CompareModal } from './components/CompareModal';
import { FilterSidebar } from './components/FilterSidebar';
import { ListingDetailDrawer } from './components/ListingDetailDrawer';
import { MarketAnalyticsModal } from './components/MarketAnalyticsModal';
import { BeforeInstallPromptEvent, MobileAppModal } from './components/MobileAppModal';
import { UserAuthModal } from './components/UserAuthModal';
import {
  canUserEditWorkspace,
  getSupabaseClient,
  handleNativeOAuthCallbackPayload,
  loadActiveProfileId,
  loadProfilesRegistry,
  loadWorkspaceForProfile,
  mergeLocalSecrets,
  pickAvatarColor,
  pullCloudUserWorkspace,
  pushCloudUserWorkspace,
  ROLE_META,
  saveActiveProfileId,
  saveProfilesRegistry,
  saveWorkspaceForProfile,
} from './utils/userAuth';
import {
  AppUpdater,
  fetchLatestReleaseInfo,
  isNativeAndroidApk,
  NativeAppInfo,
  RemoteReleaseInfo,
} from './utils/appUpdater';
import { PugliaMap } from './components/PugliaMap';
import { TelegramCenterModal } from './components/TelegramCenterModal';
import {
  ALERT_TAXONOMY,
  MAP_PRESETS,
  MUNICIPALITY_BENCHMARKS,
  PROPERTY_CATEGORIES,
  PROVIDERS,
} from './data/taxonomy';
import {
  EnrichedListing,
  FilterState,
  ListingUserMeta,
  MacroAreaId,
  NotificationPrefs,
  PropertyListing,
  ProviderId,
  RadarUserProfile,
  SavedAlertRule,
  TelegramConfig,
  TelegramReminder,
  UserRole,
} from './types';
import { computeQuickFinancials, CRM_STAGES } from './utils/financeEngine';
import { handleExternalLinkClick, normalizeExternalUrl } from './utils/openExternal';
import { isActiveListing, mergeListings } from './utils/listingMerge';
import {
  cacheListings,
  clearCachedListings,
  loadCachedListings,
  publishToMonitor,
  RadarData,
  readRadarData,
} from './utils/radarCloud';
import { toggleZone, zonesLabel } from './utils/zones';
import { normalizePrefs, wantsDrop } from './utils/notificationPrefs';
import { sendLocalPwaNotification } from './utils/pwaPush';
import { advanceReminder } from './utils/reminders';
import {
  BELOW_ZONE_THRESHOLD_PCT,
  detectProviderFromUrl,
  enrichListing,
  filterAndSortListings,
  formatEur,
  formatRentSqm,
  inferCategoryFromText,
  inferMunicipalityFromText,
} from './utils/alertEngine';
import {
  escapeHtml,
  formatDigestTelegramHtml,
  formatListingTelegramHtml,
  formatReminderTelegramHtml,
  sendTelegramMessage,
} from './utils/telegram';

const INITIAL_FILTERS: FilterState = {
  search: '',
  sellerFilter: 'all',
  macroAreas: [],
  provinces: [],
  subZone: 'all',
  municipality: '',
  providers: [],
  categories: [],
  conditions: [],
  strategies: [],
  features: [],
  alertFilters: [],
  crmStage: 'all',
  hideDiscarded: true,
  showUnlisted: false,
  minPrice: '',
  maxPrice: '',
  maxEurSqm: '',
  minSqm: '',
  minRooms: '',
  maxSeaDistanceKm: '',
  onlyWithAlerts: false,
  onlyFavorites: false,
  sortBy: 'deal_score',
};

const STORAGE_KEYS = {
  customListings: 'phr_custom_listings_v2',
  priceOverrides: 'phr_price_overrides_v2',
  favorites: 'phr_favorites_v2',
  userMeta: 'phr_user_meta_v1',
  reminders: 'phr_reminders_v2',
  alertRules: 'phr_alert_rules_v2',
  telegramCfg: 'phr_telegram_cfg_v1',
};

function safeExternalUrl(raw?: string): string {
  if (!raw) return '#';
  try {
    return new URL(raw.trim()).href;
  } catch {
    return encodeURI(raw.trim());
  }
}

export function App() {
  const [profiles, setProfiles] = useState<RadarUserProfile[]>(() => loadProfilesRegistry());
  const [activeProfileId, setActiveProfileId] = useState<string>(() =>
    loadActiveProfileId(loadProfilesRegistry())
  );
  const initialWs = useMemo(() => loadWorkspaceForProfile(activeProfileId), []);

  const [baseListings, setBaseListings] = useState<PropertyListing[]>(loadCachedListings);
  const [radarStatus, setRadarStatus] = useState<RadarData['status'] | 'loading'>('loading');
  const [hasMonitorKey, setHasMonitorKey] = useState<boolean>(false);
  const [customListings, setCustomListings] = useState<PropertyListing[]>(
    () => initialWs.customListings
  );
  const [favorites, setFavorites] = useState<Set<string>>(
    () => new Set(initialWs.favorites)
  );
  const [userMetaMap, setUserMetaMap] = useState<Record<string, ListingUserMeta>>(
    () => initialWs.userMetaMap
  );
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState<boolean>(false);
  const [showAnalyticsModal, setShowAnalyticsModal] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [reminders, setReminders] = useState<TelegramReminder[]>(() => initialWs.reminders);
  const [alertRules, setAlertRules] = useState<SavedAlertRule[]>(() => initialWs.alertRules);
  const [telegramCfg, setTelegramCfg] = useState<TelegramConfig>(() => initialWs.telegramCfg);

  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(() =>
    normalizePrefs(initialWs.notificationPrefs)
  );
  // Il controllo periodico degli annunci vive in un effetto avviato una volta sola
  const notificationPrefsRef = useRef(notificationPrefs);
  notificationPrefsRef.current = notificationPrefs;

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0],
    [profiles, activeProfileId]
  );

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [mapFitTrigger, setMapFitTrigger] = useState<number>(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'split' | 'map' | 'list'>('map');
  const [showMobileFilters, setShowMobileFilters] = useState<boolean>(false);
  const [showTelegramModal, setShowTelegramModal] = useState<boolean>(false);
  const [reminderSeedListing, setReminderSeedListing] = useState<EnrichedListing | null>(null);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [showAppModal, setShowAppModal] = useState<boolean>(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [nativeInfo, setNativeInfo] = useState<NativeAppInfo | null>(null);
  const [latestRelease, setLatestRelease] = useState<RemoteReleaseInfo | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState<RemoteReleaseInfo | null>(null);
  const [updateProgressPct, setUpdateProgressPct] = useState<number | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState<boolean>(false);
  const [autoUpdateApk, setAutoUpdateApk] = useState<boolean>(() => {
    return localStorage.getItem('phr_auto_update_apk') !== 'false';
  });
  const [lastHourlySyncLabel, setLastHourlySyncLabel] = useState<string>('In caricamento...');
  const [toast, setToast] = useState<string | null>(null);

  const isNativeAndroid = useMemo(() => isNativeAndroidApk(), []);

  const triggerNativeApkUpdate = async (release: RemoteReleaseInfo) => {
    if (!isNativeAndroid) return;
    try {
      setUpdateProgressPct(1);
      const res = await AppUpdater.downloadAndInstall({ url: release.apkUrl });
      if (res.status === 'permission_requested') {
        notifyToast('Attiva "Consenti da questa sorgente" per completare l’auto-update!');
      } else {
        notifyToast(`🚀 Apertura installer Puglia Radar v${release.versionName}...`);
      }
    } catch (err) {
      notifyToast(
        `Errore auto-update: ${err instanceof Error ? err.message : 'riprova dal menu App'}`
      );
    } finally {
      setUpdateProgressPct(null);
    }
  };

  const checkForApkUpdates = async (allowAutoStart: boolean) => {
    setIsCheckingUpdate(true);
    try {
      const remote = await fetchLatestReleaseInfo();
      if (remote) setLatestRelease(remote);
      if (!isNativeAndroid || !remote) return;

      const local = await AppUpdater.getAppInfo();
      setNativeInfo(local);

      if (remote.versionCode > local.versionCode) {
        setUpdateAvailable(remote);
        if (allowAutoStart && autoUpdateApk) {
          await triggerNativeApkUpdate(remote);
        }
      } else {
        setUpdateAvailable(null);
      }
    } catch {
      // Ignore transient network failures
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      isNativeAndroid;
    setIsStandalone(standalone);

    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);

    let listenerPromise: ReturnType<typeof AppUpdater.addListener> | null = null;
    if (isNativeAndroid) {
      listenerPromise = AppUpdater.addListener('downloadProgress', (ev) => {
        setUpdateProgressPct(ev.percent);
      });
    }

    checkForApkUpdates(true);

    const onVisChange = () => {
      if (document.visibilityState === 'visible' && isNativeAndroid) {
        checkForApkUpdates(false);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      document.removeEventListener('visibilitychange', onVisChange);
      if (listenerPromise) {
        listenerPromise.then((h) => h.remove()).catch(() => {});
      }
    };
  }, []);

  const notifyToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  // Scarica gli annunci privati dal cloud e notifica i ribassi rispetto all'ultima visita su questo dispositivo
  const loadLiveListings = async (announceRefresh = false) => {
    const bust = `v=${Date.now()}`;
    const rawGithubListings = `https://raw.githubusercontent.com/vincenzodercole11/puglia-home-radar/main/public/data/listings.json?${bust}`;

    const applyData = (data: PropertyListing[]) => {
      if (!Array.isArray(data) || data.length === 0) return;
      setBaseListings(data);

      // Compute latest lastChecked timestamp across providers
      const timestamps = data
        .flatMap((d) => d.providers.map((p) => new Date(p.lastChecked).getTime()))
        .filter((t) => !Number.isNaN(t));
      if (timestamps.length > 0) {
        const latest = new Date(Math.max(...timestamps));
        setLastHourlySyncLabel(
          latest.toLocaleString('it-IT', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          })
        );
      } else {
        setLastHourlySyncLabel('Live');
      }

      // Check for newly dropped prices compared to last seen snapshot on this device -> send PWA notification!
      try {
        const prevMap: Record<string, number> = JSON.parse(
          localStorage.getItem('phr_known_prices_v1') || '{}'
        );
        const hadPrevSnapshot = Object.keys(prevMap).length > 0;
        const nextMap: Record<string, number> = { ...prevMap };
        let notifiedCount = 0;

        for (const item of data) {
          const prevPrice = prevMap[item.id];
          if (
            hadPrevSnapshot &&
            prevPrice &&
            item.currentPrice < prevPrice &&
            notifiedCount < 3 &&
            wantsDrop(
              notificationPrefsRef.current,
              item.category,
              ((prevPrice - item.currentPrice) / prevPrice) * 100
            )
          ) {
            const diff = prevPrice - item.currentPrice;
            sendLocalPwaNotification(
              `📉 Ribasso a ${item.municipality} (-${formatEur(diff)})`,
              `${item.title} sceso a ${formatEur(item.currentPrice)}!`,
              item.id
            );
            notifiedCount++;
          }
          nextMap[item.id] = item.currentPrice;
        }
        localStorage.setItem('phr_known_prices_v1', JSON.stringify(nextMap));
      } catch {
        // ignore storage quota errors
      }

      if (announceRefresh) {
        notifyToast(`🔄 Annunci sincronizzati (${data.filter(isActiveListing).length} offerte attive)!`);
      }
    };

    const cloud = await readRadarData();
    setRadarStatus(cloud.status);
    if (cloud.status === 'ok') {
      setHasMonitorKey(cloud.hasMonitorKey);
      if (cloud.reminders.length > 0) setReminders((prev) => (prev.length > 0 ? prev : cloud.reminders));
      if (cloud.listings) {
        cacheListings(cloud.listings);
        applyData(cloud.listings);
        return;
      }
    }
    // Transizione: finché il monitor non scrive sul cloud valgono ancora i file pubblici
    try {
      const r = await fetch(rawGithubListings, { cache: 'no-store' });
      if (r.ok) applyData(await r.json());
    } catch {
      // senza rete restano gli annunci in memoria sul dispositivo
    }
  };

  useEffect(() => {
    loadLiveListings(false);

    // Poll every 15 minutes while app/PWA is open so hourly GitHub updates arrive automatically
    const pollTimer = setInterval(() => loadLiveListings(false), 15 * 60 * 1000);

    // Select listing if opened from a PWA Push Notification (?select=<id> or postMessage)
    const params = new URLSearchParams(window.location.search);
    const selectParam = params.get('select');
    if (selectParam) {
      setSelectedId(selectParam);
    }

    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'SELECT_LISTING' && ev.data.listingId) {
        setSelectedId(ev.data.listingId);
      }
    };
    navigator.serviceWorker?.addEventListener('message', onSwMessage);

    return () => {
      clearInterval(pollTimer);
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, []);

  // Handle Bookmarklet & Android Native Share Sheet / PWA Share Target (?import_url=... or ?import_text=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawUrlParam = params.get('import_url') || '';
    const rawTextParam = params.get('import_text') || '';
    const extractedFromText = (rawTextParam.match(/https?:\/\/[^\s"'<>]+/i) || [])[0] || '';
    const importUrl = rawUrlParam.startsWith('http') ? rawUrlParam : extractedFromText;
    if (!importUrl) return;

    const importTitle =
      params.get('import_title') ||
      rawTextParam.replace(/https?:\/\/[^\s]+/g, '').trim() ||
      'Immobile condiviso da App';
    const importPrice = Number(params.get('import_price')) || 175000;
    const importSqm = Number(params.get('import_sqm')) || 90;
    const city = inferMunicipalityFromText(`${importUrl} ${importTitle}`);
    const bench = MUNICIPALITY_BENCHMARKS[city] || MUNICIPALITY_BENCHMARKS.Trani;
    const provider = detectProviderFromUrl(importUrl);
    const today = new Date().toISOString().slice(0, 10);

    const imported: PropertyListing = {
      id: `bmk-${Date.now()}`,
      title: importTitle.slice(0, 90),
      macroArea: bench.macroArea,
      subZone: bench.subZone,
      province: bench.province,
      municipality: city,
      microZone: city,
      lat: Number((bench.lat + (Math.random() - 0.5) * 0.01).toFixed(4)),
      lng: Number((bench.lng + (Math.random() - 0.5) * 0.01).toFixed(4)),
      seaDistanceKm: bench.seaKm,
      category: inferCategoryFromText(`${importUrl} ${importTitle}`),
      condition: 'abitabile',
      strategies: ['prima_casa', 'casa_vacanze'],
      features: ['terrazzo'],
      sqm: importSqm,
      rooms: 3,
      bathrooms: 1,
      currentPrice: importPrice,
      initialPrice: importPrice,
      listedAt: today,
      zoneBenchmarkEurSqm: bench.avgEurSqm,
      primaryProvider: provider,
      providers: [
        {
          provider,
          url: importUrl,
          price: importPrice,
          agencyName: PROVIDERS[provider].name,
          lastChecked: new Date().toISOString(),
        },
      ],
      priceHistory: [{ date: today, price: importPrice, provider, note: 'Catturato da Bookmarklet' }],
      description: `Importato con 1-click Bookmarklet da ${PROVIDERS[provider].name}.`,
      isCustomWatchlist: true,
    };

    setCustomListings((prev) => [imported, ...prev]);
    setSelectedId(imported.id);
    window.history.replaceState({}, '', window.location.pathname);
    notifyToast(`Immobile a ${city} importato dal Bookmarklet!`);
  }, []);

  const requireEditPermission = (actionLabel = 'modificare i dati'): boolean => {
    if (!canUserEditWorkspace(activeProfile.role)) {
      notifyToast(
        `🔒 Profilo "${activeProfile.displayName}" in sola lettura (Ospite): cambia profilo per ${actionLabel}.`
      );
      return false;
    }
    return true;
  };

  // Switch active user profile and load its isolated workspace
  const handleSwitchProfile = (nextProfileId: string) => {
    saveWorkspaceForProfile(activeProfile.id, {
      favorites: [...favorites],
      userMetaMap,
      customListings,
      reminders,
      alertRules,
      telegramCfg,
      notificationPrefs,
      updatedAt: new Date().toISOString(),
    });
    const nextWs = loadWorkspaceForProfile(nextProfileId);
    setActiveProfileId(nextProfileId);
    saveActiveProfileId(nextProfileId);
    setFavorites(new Set(nextWs.favorites));
    setUserMetaMap(nextWs.userMetaMap);
    setCustomListings(nextWs.customListings);
    setReminders(nextWs.reminders);
    setAlertRules(nextWs.alertRules);
    setTelegramCfg(nextWs.telegramCfg);
    setNotificationPrefs(normalizePrefs(nextWs.notificationPrefs));
    setSelectedId(null);
    setCompareIds([]);
    const found = profiles.find((p) => p.id === nextProfileId);
    if (found) {
      notifyToast(
        `${ROLE_META[found.role].icon} Utente attivo: ${found.displayName} (${ROLE_META[found.role].label})`
      );
    }
  };

  // Sync authenticated Supabase Cloud user session + Android Deep Link OAuth callback
  const syncFromSupabaseSession = async () => {
    const sb = getSupabaseClient();
    if (!sb) {
      setCloudUserId(null);
      setCloudUserEmail(null);
      return;
    }
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    if (!user) {
      setCloudUserId(null);
      setCloudUserEmail(null);
      return;
    }

    setCloudUserId(user.id);
    setCloudUserEmail(user.email || 'Utente Cloud');
    const cloudProfileId = `sb_${user.id}`;
    setIsSyncingCloud(true);
    try {
      const remote = await pullCloudUserWorkspace(user.id);
      const metaName =
        remote?.profileMeta?.displayName ||
        (user.user_metadata?.display_name as string | undefined) ||
        user.email?.split('@')[0] ||
        'Utente Cloud';
      const metaRole =
        remote?.profileMeta?.role ||
        // I metadati li scrive l'utente in registrazione: non possono assegnare il ruolo admin
        (['partner', 'viewer'].includes(user.user_metadata?.role)
          ? (user.user_metadata.role as UserRole)
          : 'standard');

      const cloudProfile: RadarUserProfile = {
        id: cloudProfileId,
        displayName: metaName,
        email: user.email,
        role: metaRole,
        teamCode: remote?.profileMeta?.teamCode,
        isCloud: true,
        avatarColor: pickAvatarColor(1),
        createdAt: new Date().toISOString(),
      };

      setProfiles((prev) => {
        const next = [...prev.filter((p) => p.id !== cloudProfileId), cloudProfile];
        saveProfilesRegistry(next);
        return next;
      });

      const localWs = loadWorkspaceForProfile(cloudProfileId);
      // I token restano sul dispositivo: dal cloud arriva tutto il resto
      const targetWs = remote?.workspace
        ? mergeLocalSecrets(remote.workspace, localWs)
        : localWs;
      saveWorkspaceForProfile(cloudProfileId, targetWs);
      setActiveProfileId(cloudProfileId);
      saveActiveProfileId(cloudProfileId);
      setFavorites(new Set(targetWs.favorites));
      setUserMetaMap(targetWs.userMetaMap);
      setCustomListings(targetWs.customListings);
      setReminders(targetWs.reminders);
      setAlertRules(targetWs.alertRules);
      setTelegramCfg(targetWs.telegramCfg);
      setNotificationPrefs(normalizePrefs(targetWs.notificationPrefs));
      setLastCloudSyncAt(
        new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
      );
    } finally {
      setIsSyncingCloud(false);
    }
  };

  useEffect(() => {
    syncFromSupabaseSession();

    const onNativeOAuth = async (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail || '';
      const ok = await handleNativeOAuthCallbackPayload(detail);
      if (ok) {
        notifyToast('☁️ Login Google completato nell’app!');
        await syncFromSupabaseSession();
      }
    };
    window.addEventListener('phr-native-oauth', onNativeOAuth);
    return () => window.removeEventListener('phr-native-oauth', onNativeOAuth);
  }, []);

  // Persist active profile workspace locally + debounced Cloud RLS upsert when authenticated
  useEffect(() => {
    const snapshot = {
      favorites: [...favorites],
      userMetaMap,
      customListings,
      reminders,
      alertRules,
      telegramCfg,
      notificationPrefs,
      updatedAt: new Date().toISOString(),
    };
    saveWorkspaceForProfile(activeProfile.id, snapshot);

    if (!cloudUserId || activeProfile.id !== `sb_${cloudUserId}`) return;
    const timer = setTimeout(() => {
      pushCloudUserWorkspace(cloudUserId, cloudUserEmail || undefined, activeProfile, snapshot).then(
        (res) => {
          if (res.ok) {
            setLastCloudSyncAt(
              new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
            );
          }
        }
      );
    }, 1200);
    return () => clearTimeout(timer);
  }, [
    activeProfile.id,
    activeProfile.role,
    activeProfile.displayName,
    activeProfile.teamCode,
    cloudUserId,
    cloudUserEmail,
    favorites,
    userMetaMap,
    customListings,
    reminders,
    alertRules,
    telegramCfg,
    notificationPrefs,
  ]);

  // Dopo il login gli annunci diventano leggibili: non aspettare il prossimo controllo periodico
  const loadedForUser = useRef<string | null>(null);
  useEffect(() => {
    if (isSyncingCloud) return;
    if (cloudUserId && loadedForUser.current !== cloudUserId) loadLiveListings(false);
    loadedForUser.current = cloudUserId;
  }, [cloudUserId, isSyncingCloud]);

  // Annunci live + aggiunte e modifiche locali
  const allRawListings = useMemo(
    () => mergeListings(baseListings, customListings),
    [baseListings, customListings]
  );

  const enrichedListings = useMemo(
    () => allRawListings.map((l) => enrichListing(l)),
    [allRawListings]
  );

  const filteredListings = useMemo(
    () => filterAndSortListings(enrichedListings, filters, favorites, userMetaMap),
    [enrichedListings, filters, favorites, userMetaMap]
  );

  const comparedListings = useMemo(
    () => enrichedListings.filter((l) => compareIds.includes(l.id)),
    [enrichedListings, compareIds]
  );

  const handleUpdateUserMeta = (id: string, patch: Partial<ListingUserMeta>) => {
    if (!requireEditPermission('aggiornare note o pipeline CRM')) return;
    setUserMetaMap((prev) => {
      const curr = prev[id] || {
        stage: 'none',
        personalNotes: '',
        checkedItems: [],
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        [id]: { ...curr, ...patch, updatedAt: new Date().toISOString() },
      };
    });
  };

  const handleToggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) {
        notifyToast('Puoi confrontare fino a 4 immobili contemporaneamente.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleSendComparisonTelegram = async (items: EnrichedListing[]) => {
    if (!telegramCfg.botToken || !telegramCfg.chatId) {
      setShowTelegramModal(true);
      notifyToast('Configura prima Bot Token e Chat ID nel pannello Telegram!');
      return;
    }
    const lines = items.map((it, idx) => {
      const fin = computeQuickFinancials(it);
      const url = it.providers[0]?.url || '#';
      return `${idx + 1}. <b>${it.municipality} (${it.province})</b> — <a href="${url}">${escapeHtml(it.title)}</a>\n   💶 <b>${formatEur(it.currentPrice)}</b> (${formatEur(it.pricePerSqm)}/mq) · 🔑 Affitto zona <b>${formatRentSqm(it.zoneRentEurSqmMonth)}/m</b> (~${formatEur(it.estimatedMonthlyRentEur)}/m) · Mutuo ~${formatEur(fin.monthlyMortgageEur)}/m · ROI B&B <b>${fin.estimatedNetYieldPct}%</b> · Score <b>${it.dealScore}</b>`;
    });
    const res = await sendTelegramMessage(
      telegramCfg.botToken,
      telegramCfg.chatId,
      [`⚖️ <b>CONFRONTO IMMOBILI PUGLIA RADAR</b>`, ``, ...lines].join('\n')
    );
    if (res.ok) notifyToast('✈️ Confronto inviato su Telegram!');
    else notifyToast(`Errore Telegram: ${res.error}`);
  };

  const selectedListing = useMemo(
    () => enrichedListings.find((l) => l.id === selectedId) || null,
    [enrichedListings, selectedId]
  );

  const activeFiltersCount = useMemo(() => {
    let n = 0;
    if (filters.search.trim()) n++;
    if (filters.sellerFilter !== 'all') n++;
    n += filters.macroAreas.length;
    if (filters.provinces.length > 0) n += filters.provinces.length;
    if (filters.subZone !== 'all') n++;
    if (filters.municipality) n++;
    if (filters.providers.length > 0) n += filters.providers.length;
    if (filters.categories.length > 0) n += filters.categories.length;
    if (filters.conditions.length > 0) n += filters.conditions.length;
    if (filters.strategies.length > 0) n += filters.strategies.length;
    if (filters.features.length > 0) n += filters.features.length;
    if (filters.alertFilters.length > 0) n += filters.alertFilters.length;
    if (filters.crmStage !== 'all') n++;
    if (filters.minPrice !== '' || filters.maxPrice !== '') n++;
    if (filters.maxEurSqm !== '' || filters.minSqm !== '' || filters.maxSeaDistanceKm !== '') n++;
    if (filters.onlyWithAlerts) n++;
    if (filters.onlyFavorites) n++;
    return n;
  }, [filters]);

  const municipalities = useMemo(() => {
    const pool =
      filters.macroAreas.length === 0
        ? enrichedListings
        : enrichedListings.filter((l) => filters.macroAreas.includes(l.macroArea));
    return Array.from(new Set(pool.map((l) => l.municipality))).sort();
  }, [enrichedListings, filters.macroAreas]);

  // Live browser/PWA checker for due Reminders (fires BOTH PWA System Notification AND Telegram if configured!)
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      reminders.forEach((rem) => {
        if (!rem.sent && new Date(rem.dueAt).getTime() <= now) {
          const linked = enrichedListings.find((l) => l.id === rem.listingId);

          // 1. Fire PWA Native System Notification
          if (notificationPrefs.enabled && notificationPrefs.reminders) {
            sendLocalPwaNotification(
              `⏰ Reminder Puglia Radar`,
              `${rem.title}${rem.municipality ? ` (${rem.municipality})` : ''}`,
              rem.listingId
            );
          }

          // 2. Fire Telegram message if configured
          if (telegramCfg.botToken && telegramCfg.chatId) {
            sendTelegramMessage(
              telegramCfg.botToken,
              telegramCfg.chatId,
              formatReminderTelegramHtml(rem, linked)
            ).then((res) => {
              if (!res.ok) notifyToast(`Reminder non inviato su Telegram: ${res.error}`);
            });
          }

          setReminders((prev) =>
            prev.map((r) =>
              r.id === rem.id ? advanceReminder(r) : r
            )
          );
          notifyToast(`⏰ Reminder scattato: ${rem.title}`);
        }
      });
    }, 25000);
    return () => clearInterval(timer);
  }, [reminders, telegramCfg, enrichedListings, notificationPrefs]);

  // KPI metrics across all 7 Puglia Macrozones
  const kpis = useMemo(() => {
    const north = filteredListings.filter(
      (l) => l.macroArea === 'gargano_daunia' || l.macroArea === 'bat'
    ).length;
    const center = filteredListings.filter(
      (l) => l.macroArea === 'terra_di_bari' || l.macroArea === 'valle_ditria_brindisi'
    ).length;
    const south = filteredListings.filter(
      (l) =>
        l.macroArea === 'taranto_arco_ionico' ||
        l.macroArea === 'salento_adriatico_lecce' ||
        l.macroArea === 'salento_ionico_leuca'
    ).length;
    const belowAvgCount = filteredListings.filter((l) => l.vsZoneAllInPct <= BELOW_ZONE_THRESHOLD_PCT).length;
    const withDrop = filteredListings.filter((l) => l.dropFromInitialPct > 0);
    const arbitrageCount = filteredListings.filter((l) => l.providerSpreadEur >= 4000).length;
    return {
      total: filteredListings.length,
      north,
      center,
      south,
      belowAvgCount,
      dropsCount: withDrop.length,
      arbitrageCount,
    };
  }, [filteredListings]);

  const toggleFavorite = (id: string) => {
    if (!requireEditPermission('salvare i preferiti')) return;
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRecordPriceUpdate = async (listingId: string, newPrice: number, note: string) => {
    if (!requireEditPermission('registrare variazioni di prezzo')) return;
    const target = allRawListings.find((l) => l.id === listingId);
    if (!target) return;
    const today = new Date().toISOString().slice(0, 10);

    const updatedProviders = target.providers.map((p, idx) =>
      idx === 0 ? { ...p, price: newPrice, lastChecked: new Date().toISOString() } : p
    );

    const updated: PropertyListing = {
      ...target,
      previousPrice: target.currentPrice,
      currentPrice: newPrice,
      livePriceAtEdit:
        baseListings.find((l) => l.id === listingId)?.currentPrice ?? target.currentPrice,
      lastPriceChangeDate: today,
      providers: updatedProviders,
      priceHistory: [
        ...target.priceHistory,
        { date: today, price: newPrice, provider: target.primaryProvider, note },
      ],
    };

    setCustomListings((prev) => [...prev.filter((x) => x.id !== listingId), updated]);
    const enriched = enrichListing(updated);
    notifyToast(
      `Prezzo aggiornato a ${formatEur(newPrice)} (${
        enriched.dropFromInitialPct > 0 ? `-${enriched.dropFromInitialPct}%` : 'aggiornato'
      })`
    );

    if (telegramCfg.autoNotifyDrops && telegramCfg.botToken && telegramCfg.chatId && newPrice < target.currentPrice) {
      const res = await sendTelegramMessage(
        telegramCfg.botToken,
        telegramCfg.chatId,
        formatListingTelegramHtml(enriched, '📉 ALERT RIBASSO PREZZO RILEVATO!')
      );
      if (res.ok) {
        notifyToast('✈️ Alert ribasso inviato automaticamente su Telegram!');
      }
    }
  };

  const handleAttachProvider = (
    listingId: string,
    provider: ProviderId,
    url: string,
    price: number,
    agencyName: string
  ) => {
    if (!requireEditPermission('collegare portali')) return;
    const target = allRawListings.find((l) => l.id === listingId);
    if (!target) return;
    const updated: PropertyListing = {
      ...target,
      currentPrice: Math.min(target.currentPrice, price),
      livePriceAtEdit:
        baseListings.find((l) => l.id === listingId)?.currentPrice ?? target.currentPrice,
      providers: [
        ...target.providers,
        { provider, url, price, agencyName, lastChecked: new Date().toISOString() },
      ],
    };
    setCustomListings((prev) => [...prev.filter((x) => x.id !== listingId), updated]);
    setSelectedId(listingId);
    notifyToast(`Secondo portale (${PROVIDERS[provider].short}) collegato per confronto prezzi!`);
  };

  const handleSaveFilterAsRule = () => {
    if (!requireEditPermission('salvare regole di alert')) return;
    const areaLabel = zonesLabel(filters.macroAreas);
    const parts = [areaLabel];
    if (filters.sellerFilter === 'no_agency') parts.push('Solo Privati (0% Agenzia)');
    if (filters.sellerFilter === 'agency') parts.push('Solo Agenzie');
    if (filters.municipality) parts.push(filters.municipality);
    if (filters.maxPrice) parts.push(`≤ ${formatEur(Number(filters.maxPrice))}`);
    if (filters.maxEurSqm) parts.push(`≤ ${filters.maxEurSqm} €/mq`);

    const newRule: SavedAlertRule = {
      id: `rule-${Date.now()}`,
      name: parts.join(' · '),
      macroArea: filters.macroAreas.length === 1 ? filters.macroAreas[0] : 'all',
      macroAreas: filters.macroAreas,
      municipality: filters.municipality,
      sellerFilter: filters.sellerFilter,
      maxPrice: filters.maxPrice === '' ? undefined : filters.maxPrice,
      maxEurSqm: filters.maxEurSqm === '' ? undefined : filters.maxEurSqm,
      categories: filters.categories,
      notifyTelegram: true,
      active: true,
    };
    setAlertRules((prev) => [newRule, ...prev]);
    notifyToast(`🔔 Regola Alert salvata: "${newRule.name}"`);
    setShowTelegramModal(true);
  };

  const handleSendListingTelegram = async (item: EnrichedListing) => {
    if (!telegramCfg.botToken || !telegramCfg.chatId) {
      setReminderSeedListing(item);
      setShowTelegramModal(true);
      notifyToast('Configura Bot Token e Chat ID per inviare su Telegram');
      return;
    }
    const res = await sendTelegramMessage(
      telegramCfg.botToken,
      telegramCfg.chatId,
      formatListingTelegramHtml(item)
    );
    if (res.ok) notifyToast(`✈️ Scheda "${item.municipality}" inviata su Telegram!`);
    else notifyToast(`Errore Telegram: ${res.error}`);
  };

  const handleTriggerReminderNow = async (rem: TelegramReminder) => {
    if (!telegramCfg.botToken || !telegramCfg.chatId) {
      notifyToast('Inserisci prima Bot Token e Chat ID nella tab Configurazione!');
      return;
    }
    const linked = enrichedListings.find((l) => l.id === rem.listingId);
    const res = await sendTelegramMessage(
      telegramCfg.botToken,
      telegramCfg.chatId,
      formatReminderTelegramHtml(rem, linked)
    );
    if (res.ok) {
      setReminders((prev) =>
        prev.map((r) =>
          r.id === rem.id ? { ...r, sent: true, lastSentAt: new Date().toISOString() } : r
        )
      );
      notifyToast('✈️ Reminder inviato su Telegram!');
    } else {
      notifyToast(`Errore Telegram: ${res.error}`);
    }
  };

  const handleSendDigestNow = async () => {
    if (!telegramCfg.botToken || !telegramCfg.chatId) {
      notifyToast('Configura prima Bot Token e Chat ID nella tab Bot Token!');
      return;
    }
    const res = await sendTelegramMessage(
      telegramCfg.botToken,
      telegramCfg.chatId,
      formatDigestTelegramHtml(filteredListings.filter(isActiveListing))
    );
    if (res.ok) notifyToast('📊 Digest BAT & Salento inviato su Telegram!');
    else notifyToast(`Errore Telegram: ${res.error}`);
  };

  const handlePublishToMonitor = async () => {
    const { error } = await publishToMonitor(
      reminders,
      customListings.filter((l) => l.isCustomWatchlist)
    );
    notifyToast(error ? `Errore: ${error}` : '☁️ Reminder e annunci manuali consegnati al monitor!');
  };

  const pendingRemindersCount = reminders.filter((r) => !r.sent).length;

  return (
    <div className="safe-app-shell flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 bg-slate-950/95 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <img
            src="./icons/icon-192.png"
            alt="Puglia Radar"
            className="h-9 w-9 rounded-xl border border-emerald-500/40 object-cover shadow-lg shadow-emerald-500/10"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-extrabold tracking-tight text-white sm:text-base">
                Puglia Radar
              </h1>
              <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                v1.0.12
              </span>
              <span className="hidden rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300 md:inline">
                7 Macrozone · FG · BT · BA · BR · TA · LE
              </span>
            </div>
            <p className="hidden text-[11px] text-slate-400 sm:block">
              Sync Automatico Ogni Ora ({lastHourlySyncLabel}) · Notifiche Push PWA & Telegram
            </p>
          </div>
        </div>

        {/* Live Regional KPI Strip */}
        <div className="hidden xl:flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-1.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-teal-400"></span>
            <span className="text-slate-400">Nord (FG/BAT):</span>
            <strong className="text-white">{kpis.north}</strong>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-indigo-400"></span>
            <span className="text-slate-400">Centro (BA/Itria):</span>
            <strong className="text-white">{kpis.center}</strong>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400"></span>
            <span className="text-slate-400">Sud (TA/Salento):</span>
            <strong className="text-white">{kpis.south}</strong>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1 text-emerald-300">
            <TrendingDown className="h-3.5 w-3.5" />
            <span>Sotto €/mq:</span>
            <strong>{kpis.belowAvgCount}</strong>
          </div>
          {kpis.dropsCount > 0 && (
            <>
              <span className="text-slate-700">|</span>
              <div className="flex items-center gap-1 text-rose-300">
                <span>Ribassi:</span>
                <strong>{kpis.dropsCount}</strong>
              </div>
            </>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {/* Mobile View Toggle + Filters Button */}
          <div className="flex items-center gap-1.5 lg:hidden">
            <button
              onClick={() => {
                setSelectedId(null);
                setShowMobileFilters(true);
              }}
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
                activeFiltersCount > 0
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : 'border-slate-700 bg-slate-900 text-amber-300'
              }`}
              title="Apri Tassonomia e Filtri"
            >
              <Filter className="h-3.5 w-3.5" />
              <span>Filtri{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}</span>
            </button>
            <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-0.5">
              <button
                onClick={() => setMobileView('map')}
                className={`rounded-lg px-2 py-1 text-xs ${
                  mobileView === 'map' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400'
                }`}
                title="Mappa a schermo intero"
              >
                <MapIcon className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setMobileView('split')}
                className={`rounded-lg px-2 py-1 text-xs ${
                  mobileView === 'split' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400'
                }`}
              >
                Split
              </button>
              <button
                onClick={() => setMobileView('list')}
                className={`rounded-lg px-2 py-1 text-xs ${
                  mobileView === 'list' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400'
                }`}
                title="Lista offerte"
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <button
            onClick={() => setShowAuthModal(true)}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition hover:brightness-110 ${
              ROLE_META[activeProfile.role].badgeClass
            }`}
            title="Account, Login Multi-Dispositivo & Differenziazione Profili/Ruoli"
          >
            <UserCheck className="h-4 w-4" />
            <span className="max-w-[92px] truncate">{activeProfile.displayName}</span>
            {cloudUserEmail && <span className="text-[10px] text-emerald-300">☁️</span>}
          </button>

          <button
            onClick={() => setShowAnalyticsModal(true)}
            className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-2.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
            title="Osservatorio Mercato Puglia, Classifiche & Export CSV"
          >
            <BarChart3 className="h-4 w-4 text-amber-400" />
            <span className="hidden md:inline">Analytics & CSV</span>
          </button>

          <button
            onClick={() => setShowAppModal(true)}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
            title="Installa App Android / iPhone o scarica APK"
          >
            <Smartphone className="h-4 w-4 text-emerald-400" />
            <span className="hidden md:inline">App Mobile</span>
          </button>

          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-100 transition hover:border-amber-500/60 hover:bg-slate-800"
          >
            <Plus className="h-4 w-4 text-amber-400" />
            <span className="hidden sm:inline">Aggiungi / Portali</span>
          </button>

          <button
            onClick={() => {
              setReminderSeedListing(null);
              setShowTelegramModal(true);
            }}
            className="relative flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Telegram & Reminder</span>
            {pendingRemindersCount > 0 && (
              <span className="ml-0.5 rounded-full bg-slate-950 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                {pendingRemindersCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Native APK Auto-Update Banner & Live Download Progress */}
      {(updateAvailable || updateProgressPct !== null) && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-emerald-500/40 bg-emerald-950/90 px-4 py-2 text-xs text-emerald-100">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 animate-bounce text-emerald-400" />
            {updateProgressPct !== null ? (
              <span>
                Scaricamento aggiornamento <strong>Puglia Radar v{updateAvailable?.versionName}</strong>:{' '}
                <strong>{updateProgressPct}%</strong>
              </span>
            ) : (
              <span>
                Nuova versione disponibile: <strong>Puglia Radar v{updateAvailable?.versionName}</strong>
              </span>
            )}
          </div>
          {updateProgressPct !== null ? (
            <div className="h-2 w-36 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-emerald-400 transition-all duration-200"
                style={{ width: `${updateProgressPct}%` }}
              />
            </div>
          ) : (
            updateAvailable && (
              <button
                onClick={() => triggerNativeApkUpdate(updateAvailable)}
                className="rounded-lg bg-emerald-400 px-3 py-1 font-extrabold text-slate-950 hover:bg-emerald-300"
              >
                Aggiorna Ora
              </button>
            )
          )}
        </div>
      )}

      {/* Active Filters Summary Bar (instant feedback + 1-tap switch between Mappa, Lista, Reset) */}
      {activeFiltersCount > 0 && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <Filter className="h-3.5 w-3.5 text-amber-400" />
            <span>
              <strong>{filteredListings.length}</strong> immobili trovati ({activeFiltersCount}{' '}
              {activeFiltersCount === 1 ? 'filtro attivo' : 'filtri attivi'})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setMobileView('map');
                setMapFitTrigger((n) => n + 1);
              }}
              className="rounded-lg bg-slate-900 px-2.5 py-1 font-bold text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-slate-800 lg:hidden"
            >
              🗺️ Mappa
            </button>
            <button
              onClick={() => setMobileView('list')}
              className="rounded-lg bg-amber-500 px-2.5 py-1 font-extrabold text-slate-950 hover:bg-amber-400 lg:hidden"
            >
              📋 Lista ({filteredListings.length})
            </button>
            <button
              onClick={() => {
                setFilters(INITIAL_FILTERS);
                setSelectedId(null);
              }}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              ✕ Reset
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {baseListings.length === 0 && radarStatus !== 'loading' && radarStatus !== 'ok' && (
        <div className="fixed inset-x-4 top-1/3 z-[1200] mx-auto max-w-sm space-y-3 rounded-2xl border border-amber-500/40 bg-slate-950 p-5 text-center shadow-2xl">
          <h2 className="text-base font-bold text-white">
            {radarStatus === 'signed_out' ? 'Annunci privati' : radarStatus === 'denied' ? 'Account non abilitato' : 'Annunci non disponibili'}
          </h2>
          <p className="text-xs leading-relaxed text-slate-300">
            {radarStatus === 'signed_out'
              ? 'Accedi con il tuo account per vedere gli annunci.'
              : radarStatus === 'denied'
                ? 'Gli annunci sono visibili solo al proprietario del radar.'
                : 'Controlla la connessione e riprova.'}
          </p>
          <button
            onClick={() => (radarStatus === 'error' ? loadLiveListings(true) : setShowAuthModal(true))}
            className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            {radarStatus === 'error' ? 'Riprova' : 'Accedi'}
          </button>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-[1400] flex items-center gap-2 rounded-xl border border-amber-500/50 bg-slate-900/95 px-4 py-3 text-xs font-semibold text-amber-200 shadow-2xl backdrop-blur-md">
          <Bell className="h-4 w-4 text-amber-400" />
          {toast}
        </div>
      )}

      {/* Mobile Filters Slide-Over Drawer (with safe-app-shell so top bar is never behind phone status bar!) */}
      {showMobileFilters && (
        <div className="safe-app-shell fixed inset-0 z-[1300] flex flex-col bg-slate-950/95 p-3 backdrop-blur-md lg:hidden">
          <div className="mb-2 flex items-center justify-between px-1 pt-1">
            <span className="text-sm font-bold text-white">Tassonomia & Filtri Puglia</span>
            <button
              onClick={() => {
                setShowMobileFilters(false);
                setMapFitTrigger((n) => n + 1);
              }}
              className="flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950"
            >
              <X className="h-3.5 w-3.5" />
              Chiudi ({filteredListings.length})
            </button>
          </div>
          <div className="flex-1 overflow-hidden">
            <FilterSidebar
              filters={filters}
              allListings={enrichedListings}
              municipalities={municipalities}
              totalCount={enrichedListings.length}
              filteredCount={filteredListings.length}
              favoritesCount={favorites.size}
              isMobileDrawer={true}
              onApplyViewMap={() => {
                setShowMobileFilters(false);
                setSelectedId(null);
                setMobileView('map');
                setMapFitTrigger((n) => n + 1);
              }}
              onApplyViewList={() => {
                setShowMobileFilters(false);
                setSelectedId(null);
                setMobileView('list');
              }}
              onChange={(next) => {
                setFilters(next);
                setSelectedId(null);
              }}
              onReset={() => {
                setFilters(INITIAL_FILTERS);
                setSelectedId(null);
              }}
              onSaveAsAlertRule={() => {
                setShowMobileFilters(false);
                handleSaveFilterAsRule();
              }}
            />
          </div>
        </div>
      )}

      {/* Floating Comparison Bar when 1..4 properties selected */}
      {compareIds.length > 0 && !showCompareModal && (
        <div className="fixed bottom-4 left-1/2 z-[1250] flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-violet-500/60 bg-slate-950/95 px-4 py-2.5 text-xs shadow-2xl backdrop-blur-md">
          <Scale className="h-4 w-4 text-violet-400" />
          <span className="font-bold text-white">
            {compareIds.length}/4 in Confronto
          </span>
          <button
            onClick={() => setShowCompareModal(true)}
            className="rounded-xl bg-violet-500 px-3 py-1.5 font-extrabold text-white hover:bg-violet-400"
          >
            Confronta Ora
          </button>
          <button
            onClick={() => setCompareIds([])}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Svuota confronto"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Unified Mobile Fullscreen Selected Listing Sheet (opens reliably from Map, Split, AND List!) */}
      {selectedListing && (
        <div className="safe-app-shell fixed inset-0 z-[1250] flex flex-col bg-slate-950/95 p-2.5 backdrop-blur-md lg:hidden">
          <ListingDetailDrawer
            listing={selectedListing}
            isFavorite={favorites.has(selectedListing.id)}
            isCompared={compareIds.includes(selectedListing.id)}
            userMeta={userMetaMap[selectedListing.id]}
            onClose={() => setSelectedId(null)}
            onToggleFavorite={toggleFavorite}
            onToggleCompare={handleToggleCompare}
            onUpdateUserMeta={handleUpdateUserMeta}
            onCreateReminder={(item) => {
              setReminderSeedListing(item);
              setShowTelegramModal(true);
            }}
            onSendTelegramNow={handleSendListingTelegram}
            onRecordPriceUpdate={handleRecordPriceUpdate}
          />
        </div>
      )}

      {/* Main 3-Column Workspace */}
      <main
        className={`grid flex-1 grid-cols-1 gap-3 overflow-hidden p-2.5 sm:p-3 lg:grid-cols-12 lg:grid-rows-1 ${
          mobileView === 'split' ? 'grid-rows-2' : 'grid-rows-1'
        }`}
      >
        {/* Left: Taxonomy & Filters Sidebar */}
        <div className="hidden h-full overflow-hidden lg:col-span-3 lg:block">
          <FilterSidebar
            filters={filters}
            allListings={enrichedListings}
            municipalities={municipalities}
            totalCount={enrichedListings.length}
            filteredCount={filteredListings.length}
            favoritesCount={favorites.size}
            onChange={(next) => {
              setFilters(next);
              setSelectedId(null);
              setMapFitTrigger((n) => n + 1);
            }}
            onReset={() => {
              setFilters(INITIAL_FILTERS);
              setSelectedId(null);
            }}
            onSaveAsAlertRule={handleSaveFilterAsRule}
          />
        </div>

        {/* Center: Interactive Map Puglia (BAT & Salento) */}
        <div
          className={`h-full overflow-hidden ${
            mobileView === 'list' ? 'hidden lg:block' : 'block'
          } ${selectedListing ? 'lg:col-span-5' : 'lg:col-span-5'}`}
        >
          <PugliaMap
            listings={filteredListings}
            totalUnfilteredCount={enrichedListings.length}
            fitTrigger={mapFitTrigger}
            isVisible={mobileView !== 'list'}
            selectedId={selectedId}
            activeMacroAreas={filters.macroAreas}
            onSelectListing={(item) => setSelectedId(item.id)}
            onSelectMacroPreset={(area: MacroAreaId | 'all') => {
              setSelectedId(null);
              setFilters({
                ...filters,
                macroAreas: area === 'all' ? [] : toggleZone(filters.macroAreas, area),
                provinces: [],
                subZone: 'all',
                municipality: '',
              });
            }}
            onResetFilters={() => {
              setFilters(INITIAL_FILTERS);
              setSelectedId(null);
            }}
            onSwitchToList={() => setMobileView('list')}
            onNotify={notifyToast}
          />
        </div>

        {/* Right: Live Feed OR Selected Listing Drawer */}
        <div
          className={`flex h-full flex-col overflow-hidden ${
            mobileView === 'map' ? 'hidden lg:flex' : 'flex'
          } lg:col-span-4`}
        >
          {selectedListing ? (
            <div className="hidden h-full lg:block">
              <ListingDetailDrawer
                listing={selectedListing}
                isFavorite={favorites.has(selectedListing.id)}
                isCompared={compareIds.includes(selectedListing.id)}
                userMeta={userMetaMap[selectedListing.id]}
                onClose={() => setSelectedId(null)}
                onToggleFavorite={toggleFavorite}
                onToggleCompare={handleToggleCompare}
                onUpdateUserMeta={handleUpdateUserMeta}
                onCreateReminder={(item) => {
                  setReminderSeedListing(item);
                  setShowTelegramModal(true);
                }}
                onSendTelegramNow={handleSendListingTelegram}
                onRecordPriceUpdate={handleRecordPriceUpdate}
              />
            </div>
          ) : null}
          <div className={`flex h-full flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 shadow-xl ${selectedListing ? 'lg:hidden' : ''}`}>
              {/* Feed Header & Sorting */}
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Feed Offerte & Alert ({filteredListings.length})
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Clicca un immobile per storico prezzi e confronto portali
                  </p>
                </div>
                <select
                  value={filters.sortBy}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      sortBy: e.target.value as FilterState['sortBy'],
                    })
                  }
                  className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:border-amber-500 focus:outline-none"
                >
                  <option value="deal_score">Ordina: Deal Score</option>
                  <option value="yield_desc">Ordina: Maggior ROI B&B %</option>
                  <option value="rent_yield_desc">Ordina: Miglior Resa Affitto 4+4 %</option>
                  <option value="drop_pct">Ordina: Maggior Ribasso %</option>
                  <option value="eur_sqm_asc">Ordina: Minor €/mq</option>
                  <option value="price_asc">Ordina: Prezzo Crescente</option>
                  <option value="newest">Ordina: Più Recenti</option>
                </select>
              </div>

              {/* Listings Cards */}
              <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
                {filteredListings.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-8 text-center text-xs text-slate-400">
                    Nessun immobile corrisponde ai filtri selezionati. Prova ad allargare budget o zona.
                  </div>
                ) : (
                  filteredListings.map((item) => {
                    const isFav = favorites.has(item.id);
                    const isComp = compareIds.includes(item.id);
                    const itemStage = userMetaMap[item.id]?.stage || 'none';
                    const quickFin = computeQuickFinancials(item);
                    const bestProvider = [...item.providers].sort((a, b) => a.price - b.price)[0];
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedId(item.id)}
                        className="group cursor-pointer rounded-xl border border-slate-800 bg-slate-950/90 p-3.5 transition hover:border-amber-500/50 hover:bg-slate-950"
                      >
                        {/* Top Badges */}
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                MAP_PRESETS.find((p) => p.id === item.macroArea)?.badgeColor ||
                                'bg-sky-500/20 text-sky-300'
                              }`}
                            >
                              {item.municipality} ({item.province})
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                              {PROPERTY_CATEGORIES[item.category].icon}{' '}
                              {PROPERTY_CATEGORIES[item.category].label.split('/')[0]}
                            </span>
                            {!isActiveListing(item) && (
                              <span className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                                {item.status === 'removed' ? 'Rimosso' : 'Non più rilevato'}
                              </span>
                            )}
                            {item.sellerType === 'private' ? (
                              <span className="rounded border border-emerald-500/40 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                👤 Privato · 0% Agenzia
                              </span>
                            ) : (
                              <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-400">
                                🏢 Agenzia
                              </span>
                            )}
                            {item.providers.length > 1 && (
                              <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                                {item.providers.length} portali
                              </span>
                            )}
                            {itemStage !== 'none' && (
                              <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${CRM_STAGES[itemStage].badgeClass}`}>
                                {CRM_STAGES[itemStage].icon} {CRM_STAGES[itemStage].short}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                              Score {item.dealScore}
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleCompare(item.id);
                              }}
                              className={`rounded p-1 ${
                                isComp ? 'bg-violet-500/25 text-violet-300' : 'text-slate-600 hover:text-slate-300'
                              }`}
                              title="Aggiungi al confronto"
                            >
                              <Scale className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavorite(item.id);
                              }}
                              className={`rounded p-1 ${
                                isFav ? 'text-yellow-400' : 'text-slate-600 hover:text-slate-300'
                              }`}
                            >
                              <Star className="h-3.5 w-3.5" fill={isFav ? 'currentColor' : 'none'} />
                            </button>
                          </div>
                        </div>

                        {/* Title + Optional Thumbnail */}
                        <div className="flex gap-2.5">
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              loading="lazy"
                              className="h-14 w-20 shrink-0 rounded-lg border border-slate-800 object-cover"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <h3 className="line-clamp-2 text-xs font-bold leading-snug text-slate-100 group-hover:text-amber-300">
                              {item.title}
                            </h3>
                            <div className="mt-0.5 truncate text-[11px] text-slate-400">
                              {item.microZone} · {item.sqm} mq · {item.rooms} vani
                            </div>
                          </div>
                        </div>

                        {/* Price & Drop Row */}
                        <div className="mt-2.5 flex items-end justify-between border-t border-slate-800/80 pt-2">
                          <div>
                            <div className="flex items-baseline gap-2">
                              <span className="text-base font-extrabold text-white">
                                {formatEur(item.currentPrice)}
                              </span>
                              {item.dropFromInitialEur > 0 && (
                                <span className="flex items-center text-xs font-bold text-rose-400">
                                  <ArrowDownRight className="h-3.5 w-3.5" />-{item.dropFromInitialPct}%
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              <strong className="text-sky-300">{formatEur(item.pricePerSqm)}/mq</strong>{' '}
                              · Mutuo ~{formatEur(quickFin.monthlyMortgageEur)}/m ·{' '}
                              <span className="font-semibold text-amber-300">
                                ROI {quickFin.estimatedNetYieldPct}%
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-teal-300/90">
                              🔑 Affitto zona <strong>{formatRentSqm(item.zoneRentEurSqmMonth)}/m</strong>{' '}
                              (~{formatEur(item.estimatedMonthlyRentEur)}/mese · Resa {item.grossLongTermYieldPct}%)
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setReminderSeedListing(item);
                                setShowTelegramModal(true);
                              }}
                              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-amber-300 hover:border-amber-500/50 hover:bg-slate-800"
                              title="Crea Reminder Telegram su questo immobile"
                            >
                              <CalendarClock className="h-3.5 w-3.5" />
                            </button>
                            {bestProvider && (
                              <a
                                href={normalizeExternalUrl(bestProvider.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => handleExternalLinkClick(e, bestProvider.url)}
                                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${PROVIDERS[bestProvider.provider].badgeClass}`}
                              >
                                Apri {PROVIDERS[bestProvider.provider].short}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>

                        {/* Alert Chips */}
                        {item.alerts.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {item.alerts.map((al, idx) => (
                              <span
                                key={idx}
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${ALERT_TAXONOMY[al.type].colorClass}`}
                              >
                                {al.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
        </div>
      </main>

      {/* Modals */}
      <TelegramCenterModal
        isOpen={showTelegramModal}
        initialListing={reminderSeedListing}
        reminders={reminders}
        alertRules={alertRules}
        config={telegramCfg}
        listings={enrichedListings}
        onClose={() => setShowTelegramModal(false)}
        onAddReminder={(rem) =>
          setReminders((prev) => [
            {
              ...rem,
              id: `rem-${Date.now()}`,
              sent: false,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ])
        }
        onToggleReminderDone={(id) =>
          setReminders((prev) =>
            prev.map((r) => (r.id === id ? { ...r, sent: !r.sent } : r))
          )
        }
        onDeleteReminder={(id) =>
          setReminders((prev) => prev.filter((r) => r.id !== id))
        }
        onTriggerReminderNow={handleTriggerReminderNow}
        onSendDigestNow={handleSendDigestNow}
        onDeleteAlertRule={(id) =>
          setAlertRules((prev) => prev.filter((r) => r.id !== id))
        }
        onSaveConfig={setTelegramCfg}
        isOwner={radarStatus === 'ok'}
        hasMonitorKey={hasMonitorKey}
        onMonitorKeyCreated={() => setHasMonitorKey(true)}
        onPublishToMonitor={handlePublishToMonitor}
      />

      <AddListingModal
        isOpen={showAddModal}
        existingListings={allRawListings}
        onClose={() => setShowAddModal(false)}
        onAddListing={(item) => {
          if (!requireEditPermission('aggiungere immobili')) return;
          setCustomListings((prev) => [item, ...prev]);
          setSelectedId(item.id);
          notifyToast(`Aggiunto in mappa: ${item.title}`);
        }}
        onAttachProviderToExisting={handleAttachProvider}
        onImportJson={(imported) => {
          if (!requireEditPermission('importare immobili')) return;
          setCustomListings(imported);
          notifyToast(`Importati ${imported.length} immobili nel Radar!`);
        }}
      />

      <UserAuthModal
        isOpen={showAuthModal}
        profiles={profiles}
        activeProfile={activeProfile}
        cloudUserEmail={cloudUserEmail}
        isSyncingCloud={isSyncingCloud}
        lastCloudSyncAt={lastCloudSyncAt}
        onClose={() => setShowAuthModal(false)}
        onSwitchProfile={handleSwitchProfile}
        onCreateLocalProfile={(created) => {
          const next = [...profiles, created];
          setProfiles(next);
          saveProfilesRegistry(next);
          handleSwitchProfile(created.id);
        }}
        onUpdateProfileRole={(profId, nextRole, nextTeam) => {
          const next = profiles.map((p) =>
            p.id === profId ? { ...p, role: nextRole, teamCode: nextTeam } : p
          );
          setProfiles(next);
          saveProfilesRegistry(next);
          notifyToast(`Ruolo aggiornato a ${ROLE_META[nextRole].label}`);
        }}
        onDeleteLocalProfile={(profId) => {
          if (profId === 'default') return;
          const next = profiles.filter((p) => p.id !== profId);
          setProfiles(next);
          saveProfilesRegistry(next);
          if (activeProfile.id === profId) {
            handleSwitchProfile('default');
          }
          notifyToast('Profilo locale rimosso.');
        }}
        onCloudSessionChanged={syncFromSupabaseSession}
        onForceCloudSync={async () => {
          if (!cloudUserId) return;
          setIsSyncingCloud(true);
          try {
            const res = await pushCloudUserWorkspace(
              cloudUserId,
              cloudUserEmail || undefined,
              activeProfile,
              {
                favorites: [...favorites],
                userMetaMap,
                customListings,
                reminders,
                alertRules,
                telegramCfg,
                notificationPrefs,
                updatedAt: new Date().toISOString(),
              }
            );
            if (res.ok) {
              setLastCloudSyncAt(
                new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
              );
              notifyToast('☁️ Dati utente sincronizzati col Cloud!');
            } else {
              notifyToast(`Errore sync Cloud: ${res.error}`);
            }
          } finally {
            setIsSyncingCloud(false);
          }
        }}
        onCloudLogout={async () => {
          const sb = getSupabaseClient();
          await sb?.auth.signOut();
          setCloudUserId(null);
          setCloudUserEmail(null);
          clearCachedListings();
          setBaseListings([]);
          setRadarStatus('signed_out');
          handleSwitchProfile('default');
          notifyToast('Disconnesso dal Cloud: tornato al profilo locale.');
        }}
        onNotify={notifyToast}
      />
      <CompareModal
        isOpen={showCompareModal}
        items={comparedListings}
        onClose={() => setShowCompareModal(false)}
        onRemoveItem={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
        onClearAll={() => {
          setCompareIds([]);
          setShowCompareModal(false);
        }}
        onSelectOnMap={(item) => setSelectedId(item.id)}
        onSendComparisonTelegram={handleSendComparisonTelegram}
      />

      <MarketAnalyticsModal
        isOpen={showAnalyticsModal}
        listings={filteredListings}
        userMetaMap={userMetaMap}
        onClose={() => setShowAnalyticsModal(false)}
        onSelectListing={(item) => setSelectedId(item.id)}
      />

      <MobileAppModal
        isOpen={showAppModal}
        installPrompt={installPrompt}
        isStandalone={isStandalone}
        notificationPrefs={notificationPrefs}
        isCloudActive={Boolean(cloudUserId) && activeProfile.id === `sb_${cloudUserId}`}
        onChangeNotificationPrefs={(next) => {
          if (!requireEditPermission('cambiare le notifiche')) return;
          setNotificationPrefs(next);
        }}
        alertRules={alertRules}
        onToggleAlertRule={(id) => {
          if (!requireEditPermission('cambiare le notifiche')) return;
          setAlertRules((prev) => prev.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
        }}
        lastHourlySyncLabel={lastHourlySyncLabel}
        onClose={() => setShowAppModal(false)}
        onTriggerPwaInstall={async () => {
          if (!installPrompt) return;
          await installPrompt.prompt();
          const choice = await installPrompt.userChoice;
          if (choice.outcome === 'accepted') {
            setInstallPrompt(null);
            setShowAppModal(false);
            notifyToast('📲 App Puglia Radar installata!');
          }
        }}
        onRefreshListingsNow={() => loadLiveListings(true)}
      />
    </div>
  );
}
export default App;
