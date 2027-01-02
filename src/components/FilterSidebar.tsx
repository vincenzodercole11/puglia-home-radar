import React, { useMemo } from 'react';
import { BellPlus, ChevronDown, Filter, List, Map as MapIcon, RotateCcw, Search, Star, X } from 'lucide-react';
import {
  ALERT_TAXONOMY,
  FEATURE_TAGS,
  PROPERTY_CATEGORIES,
  PROPERTY_CONDITIONS,
  PROVIDERS,
  PUGLIA_PROVINCES,
  PURCHASE_STRATEGIES,
  SUB_ZONES,
} from '../data/taxonomy';
import {
  AlertType,
  CrmStage,
  EnrichedListing,
  FeatureTag,
  FilterState,
  MacroAreaId,
  PropertyCategory,
  PropertyCondition,
  ProviderId,
  PugliaProvince,
  PurchaseStrategy,
  SellerFilter,
  SubZoneArea,
} from '../types';
import { CRM_STAGES } from '../utils/financeEngine';
import { toggleZone, ZONES, zonesLabel } from '../utils/zones';

interface FilterSidebarProps {
  filters: FilterState;
  allListings: EnrichedListing[];
  municipalities: string[];
  totalCount: number;
  filteredCount: number;
  favoritesCount: number;
  isMobileDrawer?: boolean;
  onApplyViewMap?: () => void;
  onApplyViewList?: () => void;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  onSaveAsAlertRule: () => void;
}

function toggleInArray<T>(arr: T[], value: T): T[] {
  return arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];
}

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  filters,
  allListings,
  municipalities,
  totalCount,
  filteredCount,
  favoritesCount,
  isMobileDrawer = false,
  onApplyViewMap,
  onApplyViewList,
  onChange,
  onReset,
  onSaveAsAlertRule,
}) => {
  const changeZones = (macroAreas: MacroAreaId[]) =>
    onChange({ ...filters, macroAreas, provinces: [], subZone: 'all', municipality: '' });

  const update = <K extends keyof FilterState>(key: K, val: FilterState[K]) => {
    onChange({ ...filters, [key]: val });
  };

  // Precompute real counts across allListings so user never clicks a 0-result chip blindly
  const counts = useMemo(() => {
    const byProv: Record<string, number> = {};
    const byProvider: Record<string, number> = {};
    const byCat: Record<string, number> = {};
    const byAlert: Record<string, number> = {};
    let privateCount = 0;
    let agencyCount = 0;

    for (const item of allListings) {
      if (item.sellerType === 'private') privateCount++;
      else agencyCount++;
      byProv[item.province] = (byProv[item.province] || 0) + 1;
      byCat[item.category] = (byCat[item.category] || 0) + 1;

      const provSet = new Set([item.primaryProvider, ...item.providers.map((p) => p.provider)]);
      provSet.forEach((p) => {
        byProvider[p] = (byProvider[p] || 0) + 1;
      });

      const aTypes = new Set(item.alerts.map((a) => a.type));
      aTypes.forEach((t) => {
        byAlert[t] = (byAlert[t] || 0) + 1;
      });
      if (aTypes.has('strong_drop') || aTypes.has('price_drop')) {
        byAlert.any_drop = (byAlert.any_drop || 0) + 1;
      }
    }
    return { byProv, byProvider, byCat, byAlert, privateCount, agencyCount };
  }, [allListings]);

  const quickAlerts: AlertType[] = [
    'below_zone_avg',
    'auction_deadline',
    'price_drop',
    'strong_drop',
    'cross_provider_diff',
    'new_listing',
    'stale_negotiable',
  ];

  return (
    <aside className="flex h-full flex-col overflow-hidden bg-slate-900/95 lg:rounded-2xl lg:border lg:border-slate-800 lg:shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Filter className="hidden h-4 w-4 text-amber-400 lg:block" />
          <h2 className="hidden text-sm font-bold text-white lg:block">Filtri</h2>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-bold ${
              filteredCount > 0
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-rose-500/20 text-rose-300'
            }`}
          >
            {filteredCount} di {totalCount} annunci
          </span>
        </div>
        <button
          onClick={onReset}
          className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
          title="Azzera tutti i filtri"
        >
          <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
          Azzera
        </button>
      </div>

      {/* Scrollable Filter Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
        {/* Search & Quick Switches */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              enterKeyHint="search"
              value={filters.search}
              onChange={(e) => update('search', e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              placeholder="Cerca Dune Ioniche, Campomarino, Trani, Lecce, trullo..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-8 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => update('search', '')}
                className="absolute right-2 top-1.5 rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                title="Cancella testo ricerca"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {isMobileDrawer && filters.search.trim().length > 0 && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onApplyViewMap}
                className="flex items-center justify-center gap-1 rounded-xl bg-emerald-500 px-2.5 py-2 text-xs font-extrabold text-slate-950 shadow"
              >
                <MapIcon className="h-3.5 w-3.5" />
                Mappa ({filteredCount})
              </button>
              <button
                type="button"
                onClick={onApplyViewList}
                className="flex items-center justify-center gap-1 rounded-xl bg-amber-500 px-2.5 py-2 text-xs font-extrabold text-slate-950 shadow"
              >
                <List className="h-3.5 w-3.5" />
                Lista ({filteredCount})
              </button>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={() => update('onlyWithAlerts', !filters.onlyWithAlerts)}
              className={`flex-1 rounded-xl border px-2.5 py-1.5 font-semibold transition ${
                filters.onlyWithAlerts
                  ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              🔥 Solo con Alert
            </button>
            <button
              onClick={() => update('onlyFavorites', !filters.onlyFavorites)}
              className={`flex items-center justify-center gap-1 rounded-xl border px-3 py-1.5 font-semibold transition ${
                filters.onlyFavorites
                  ? 'border-yellow-500/60 bg-yellow-500/20 text-yellow-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Star className="h-3.5 w-3.5" /> ({favoritesCount})
            </button>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-400">
            <input
              type="checkbox"
              checked={filters.showUnlisted}
              onChange={(e) => update('showUnlisted', e.target.checked)}
              className="rounded border-slate-700"
            />
            Mostra anche annunci non più rilevati
          </label>

          {/* Seller Type Filter: Tutti vs Senza Agenzia (Privato 0% Comm.) vs Con Agenzia */}
          <div className="space-y-1.5 pt-0.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Venditore / Commissioni Agenzia
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'all', label: `Tutti (${totalCount})` },
                  { id: 'no_agency', label: `👤 Privato (${counts.privateCount})` },
                  { id: 'agency', label: `🏢 Agenzia (${counts.agencyCount})` },
                ] as { id: SellerFilter; label: string }[]
              ).map((opt) => {
                const active = filters.sellerFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => update('sellerFilter', opt.id)}
                    className={`rounded-xl border px-2 py-2 text-[11px] font-bold transition ${
                      active
                        ? opt.id === 'no_agency'
                          ? 'border-emerald-400 bg-emerald-500 text-slate-950 shadow'
                          : 'border-amber-400 bg-amber-500 text-slate-950 shadow'
                        : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                    }`}
                    title={
                      opt.id === 'no_agency'
                        ? 'Mostra solo vendita diretta da Privato (Senza Agenzia · 0% provvigioni)'
                        : opt.id === 'agency'
                        ? 'Mostra solo immobili gestiti da Agenzia Immobiliare'
                        : 'Mostra sia Privati che Agenzie'
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* CRM Pipeline Quick Filter */}
          <div className="flex items-center gap-2">
            <select
              value={filters.crmStage}
              onChange={(e) =>
                update('crmStage', e.target.value as CrmStage | 'all' | 'active_pipeline')
              }
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">Pipeline CRM: Tutti gli stati</option>
              <option value="active_pipeline">🚀 Solo in Trattativa / Pipeline Attiva</option>
              {(Object.keys(CRM_STAGES) as CrmStage[])
                .filter((s) => s !== 'none')
                .map((st) => (
                  <option key={st} value={st}>
                    {CRM_STAGES[st].icon} {CRM_STAGES[st].label}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {/* Geographic Taxonomy: 7 Macrozone Puglia & 6 Province */}
        <div className="space-y-2.5">
          <label className="block font-semibold uppercase tracking-wider text-slate-400">
            Macrozone & Province Puglia
          </label>

          {/* Quick Province Pills (FG, BT, BA, BR, TA, LE) with counts */}
          <div className="flex flex-wrap gap-1.5">
            {PUGLIA_PROVINCES.map((prov) => {
              const active = filters.provinces.includes(prov.id);
              const cnt = counts.byProv[prov.id] || 0;
              return (
                <button
                  key={prov.id}
                  onClick={() =>
                    update('provinces', toggleInArray(filters.provinces, prov.id as PugliaProvince))
                  }
                  className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                    active
                      ? 'border-amber-500 bg-amber-500 text-slate-950'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                  title={prov.name}
                >
                  {prov.id} <span className="opacity-75">({cnt})</span>
                </button>
              );
            })}
          </div>

          <details className="group rounded-xl border border-slate-700 bg-slate-950">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-slate-200 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 truncate">{zonesLabel(filters.macroAreas)}</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
            </summary>
            <div className="border-t border-slate-800 p-1.5">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-slate-200 hover:bg-slate-900">
                <input
                  type="checkbox"
                  checked={filters.macroAreas.length === 0}
                  onChange={() => changeZones([])}
                  className="h-4 w-4 shrink-0 accent-amber-500"
                />
                Tutta la Puglia
              </label>
              {ZONES.map((zone) => (
                <label
                  key={zone.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-slate-200 hover:bg-slate-900"
                >
                  <input
                    type="checkbox"
                    checked={filters.macroAreas.includes(zone.id)}
                    onChange={() => changeZones(toggleZone(filters.macroAreas, zone.id))}
                    className="h-4 w-4 shrink-0 accent-amber-500"
                  />
                  {zone.label}
                </label>
              ))}
            </div>
          </details>

          <select
            value={filters.subZone}
            onChange={(e) =>
              onChange({
                ...filters,
                subZone: e.target.value as SubZoneArea | 'all',
                provinces: [],
                municipality: '',
              })
            }
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200 focus:border-amber-500 focus:outline-none"
          >
            <option value="all">Tutte le Sub-Zone (Costa / Entroterra)</option>
            {SUB_ZONES.filter(
              (sz) => filters.macroAreas.length === 0 || filters.macroAreas.includes(sz.macro as MacroAreaId)
            ).map((sz) => (
              <option key={sz.id} value={sz.id}>
                {sz.label}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={filters.municipality}
              onChange={(e) => update('municipality', e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="">Tutti i Comuni ({municipalities.length})</option>
              {municipalities.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={filters.maxSeaDistanceKm}
              onChange={(e) =>
                update('maxSeaDistanceKm', e.target.value === '' ? '' : Number(e.target.value))
              }
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="">Distanza Mare: Tutte</option>
              <option value="0.5">🌊 Fronte Mare (&le; 500m)</option>
              <option value="2">🏖️ Entro 2 km dal mare</option>
              <option value="12">🚗 Entro 12 km dal mare</option>
            </select>
          </div>
        </div>

        {/* Budget & €/mq */}
        <div className="space-y-2">
          <label className="block font-semibold uppercase tracking-wider text-slate-400">
            Budget, €/mq & Dimensioni
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              placeholder="Prezzo Min €"
              value={filters.minPrice}
              onChange={(e) =>
                update('minPrice', e.target.value === '' ? '' : Number(e.target.value))
              }
              className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
            <input
              type="number"
              placeholder="Prezzo Max €"
              value={filters.maxPrice}
              onChange={(e) =>
                update('maxPrice', e.target.value === '' ? '' : Number(e.target.value))
              }
              className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
            <input
              type="number"
              placeholder="Max €/mq (es. 2000)"
              value={filters.maxEurSqm}
              onChange={(e) =>
                update('maxEurSqm', e.target.value === '' ? '' : Number(e.target.value))
              }
              className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
            <input
              type="number"
              placeholder="Superficie Min mq"
              value={filters.minSqm}
              onChange={(e) =>
                update('minSqm', e.target.value === '' ? '' : Number(e.target.value))
              }
              className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Alert Signal Filter with Live Counts */}
        <div>
          <label className="mb-2 block font-semibold uppercase tracking-wider text-slate-400">
            Segnali & Alert Prezzo
          </label>
          <div className="flex flex-wrap gap-1.5">
            {quickAlerts.map((al) => {
              const active = filters.alertFilters.includes(al);
              const meta = ALERT_TAXONOMY[al];
              const cnt =
                al === 'price_drop' ? counts.byAlert.any_drop || 0 : counts.byAlert[al] || 0;
              return (
                <button
                  key={al}
                  onClick={() => update('alertFilters', toggleInArray(filters.alertFilters, al))}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? meta.colorClass + ' ring-1 ring-white/30'
                      : cnt === 0
                      ? 'border-slate-800/60 bg-slate-950/40 text-slate-600'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                  title={meta.description}
                >
                  {al === 'auction_deadline' ? '⚖️ Aste' : meta.shortLabel} ({cnt})
                </button>
              );
            })}
          </div>
        </div>

        {/* Property Categories with Live Counts */}
        <div>
          <label className="mb-2 block font-semibold uppercase tracking-wider text-slate-400">
            Tipologia Immobile Pugliese
          </label>
          <div className="grid grid-cols-1 gap-1.5">
            {(Object.keys(PROPERTY_CATEGORIES) as PropertyCategory[]).map((cat) => {
              const meta = PROPERTY_CATEGORIES[cat];
              const active = filters.categories.includes(cat);
              const cnt = counts.byCat[cat] || 0;
              return (
                <button
                  key={cat}
                  onClick={() => update('categories', toggleInArray(filters.categories, cat))}
                  className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-left transition ${
                    active
                      ? 'border-sky-500/60 bg-sky-500/20 font-bold text-sky-200'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span>
                    <span className="mr-1.5">{meta.icon}</span>
                    {meta.label}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                    {cnt}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Multi-Provider Filter with Live Counts */}
        <div>
          <label className="mb-2 block font-semibold uppercase tracking-wider text-slate-400">
            Provider Monitorati
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(PROVIDERS) as ProviderId[]).map((pid) => {
              const p = PROVIDERS[pid];
              const active = filters.providers.includes(pid);
              const cnt = counts.byProvider[pid] || 0;
              return (
                <button
                  key={pid}
                  onClick={() => update('providers', toggleInArray(filters.providers, pid))}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? p.badgeClass + ' ring-1 ring-white/30'
                      : cnt === 0
                      ? 'border-slate-800/50 bg-slate-950/40 text-slate-600'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {p.short} ({cnt})
                </button>
              );
            })}
          </div>
        </div>

        {/* Condition & Strategy */}
        <div>
          <label className="mb-2 block font-semibold uppercase tracking-wider text-slate-400">
            Stato & Strategia d’Acquisto
          </label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {(Object.keys(PURCHASE_STRATEGIES) as PurchaseStrategy[]).map((st) => {
              const active = filters.strategies.includes(st);
              return (
                <button
                  key={st}
                  onClick={() => update('strategies', toggleInArray(filters.strategies, st))}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {PURCHASE_STRATEGIES[st].short}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(PROPERTY_CONDITIONS) as PropertyCondition[]).map((cond) => {
              const active = filters.conditions.includes(cond);
              return (
                <button
                  key={cond}
                  onClick={() => update('conditions', toggleInArray(filters.conditions, cond))}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? PROPERTY_CONDITIONS[cond].badge
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {PROPERTY_CONDITIONS[cond].label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Must-Have Features */}
        <div>
          <label className="mb-2 block font-semibold uppercase tracking-wider text-slate-400">
            Dotazioni Chiave
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(FEATURE_TAGS) as FeatureTag[]).map((ft) => {
              const active = filters.features.includes(ft);
              return (
                <button
                  key={ft}
                  onClick={() => update('features', toggleInArray(filters.features, ft))}
                  className={`rounded-lg border px-2 py-1 text-[11px] transition ${
                    active
                      ? 'border-amber-500/50 bg-amber-500/20 font-semibold text-amber-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {FEATURE_TAGS[ft]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer CTAs: on Mobile show big "Vedi su Mappa" + "Vedi Lista" right at the bottom! */}
      <div className="space-y-2 border-t border-slate-800 bg-slate-950/90 p-3">
        {isMobileDrawer && (
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={onApplyViewMap}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400"
            >
              <MapIcon className="h-4 w-4" />
              Mappa ({filteredCount})
            </button>
            <button
              onClick={onApplyViewList}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-amber-400"
            >
              <List className="h-4 w-4" />
              Vedi Lista ({filteredCount})
            </button>
          </div>
        )}
        <button
          onClick={onSaveAsAlertRule}
          className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition ${
            isMobileDrawer
              ? 'border border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
              : 'bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-slate-950 shadow-lg hover:brightness-110'
          }`}
        >
          <BellPlus className="h-4 w-4" />
          Salva come alert
        </button>
      </div>
    </aside>
  );
};
