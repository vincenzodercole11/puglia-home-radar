import React from 'react';
import { BellPlus, Filter, RotateCcw, Search, Star } from 'lucide-react';
import {
  ALERT_TAXONOMY,
  FEATURE_TAGS,
  MAP_PRESETS,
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
  FeatureTag,
  FilterState,
  PropertyCategory,
  PropertyCondition,
  ProviderId,
  PugliaProvince,
  PurchaseStrategy,
  SubZoneArea,
} from '../types';
import { CRM_STAGES } from '../utils/financeEngine';

interface FilterSidebarProps {
  filters: FilterState;
  municipalities: string[];
  totalCount: number;
  filteredCount: number;
  favoritesCount: number;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  onSaveAsAlertRule: () => void;
}

function toggleInArray<T>(arr: T[], value: T): T[] {
  return arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];
}

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  filters,
  municipalities,
  totalCount,
  filteredCount,
  favoritesCount,
  onChange,
  onReset,
  onSaveAsAlertRule,
}) => {
  const update = <K extends keyof FilterState>(key: K, val: FilterState[K]) => {
    onChange({ ...filters, [key]: val });
  };

  const quickAlerts: AlertType[] = [
    'strong_drop',
    'price_drop',
    'cross_provider_diff',
    'below_zone_avg',
    'auction_deadline',
    'stale_negotiable',
    'new_listing',
  ];

  return (
    <aside className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold text-white">Tassonomia & Filtri</h2>
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300">
            {filteredCount}/{totalCount}
          </span>
        </div>
        <button
          onClick={onReset}
          className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          title="Azzera tutti i filtri"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      {/* Scrollable Filter Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
        {/* Search & Quick Switches */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => update('search', e.target.value)}
              placeholder="Cerca Trani, Lecce, Otranto, pajara, porto..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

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

          {/* CRM Pipeline Quick Filter */}
          <div className="flex items-center gap-2">
            <select
              value={filters.crmStage}
              onChange={(e) => update('crmStage', e.target.value as CrmStage | 'all' | 'active_pipeline')}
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

        {/* Alert Signal Filter */}
        <div>
          <label className="mb-2 block font-semibold uppercase tracking-wider text-slate-400">
            Segnali & Alert Prezzo
          </label>
          <div className="flex flex-wrap gap-1.5">
            {quickAlerts.map((al) => {
              const active = filters.alertFilters.includes(al);
              const meta = ALERT_TAXONOMY[al];
              return (
                <button
                  key={al}
                  onClick={() => update('alertFilters', toggleInArray(filters.alertFilters, al))}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? meta.colorClass
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                  title={meta.description}
                >
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Geographic Taxonomy: 7 Macrozone Puglia & 6 Province */}
        <div className="space-y-2.5">
          <label className="block font-semibold uppercase tracking-wider text-slate-400">
            Macrozone & Province Puglia
          </label>

          {/* Quick Province Pills (FG, BT, BA, BR, TA, LE) */}
          <div className="flex flex-wrap gap-1">
            {PUGLIA_PROVINCES.map((prov) => {
              const active = filters.provinces.includes(prov.id);
              return (
                <button
                  key={prov.id}
                  onClick={() =>
                    update('provinces', toggleInArray(filters.provinces, prov.id as PugliaProvince))
                  }
                  className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                    active
                      ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                  title={prov.name}
                >
                  {prov.id}
                </button>
              );
            })}
          </div>

          <select
            value={filters.macroArea}
            onChange={(e) =>
              onChange({
                ...filters,
                macroArea: e.target.value as FilterState['macroArea'],
                subZone: 'all',
                municipality: '',
              })
            }
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200 focus:border-amber-500 focus:outline-none"
          >
            {MAP_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>

          <select
            value={filters.subZone}
            onChange={(e) => update('subZone', e.target.value as SubZoneArea | 'all')}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200 focus:border-amber-500 focus:outline-none"
          >
            <option value="all">Tutte le Sub-Zone (Costa / Entroterra)</option>
            {SUB_ZONES.filter(
              (sz) => filters.macroArea === 'all' || sz.macro === filters.macroArea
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
              <option value="">Tutti i Comuni</option>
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

        {/* Multi-Provider Filter */}
        <div>
          <label className="mb-2 block font-semibold uppercase tracking-wider text-slate-400">
            Provider Monitorati
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(PROVIDERS) as ProviderId[]).map((pid) => {
              const p = PROVIDERS[pid];
              const active = filters.providers.includes(pid);
              return (
                <button
                  key={pid}
                  onClick={() => update('providers', toggleInArray(filters.providers, pid))}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? p.badgeClass
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {p.short}
                </button>
              );
            })}
          </div>
        </div>

        {/* Property Categories */}
        <div>
          <label className="mb-2 block font-semibold uppercase tracking-wider text-slate-400">
            Tipologia Immobile Pugliese
          </label>
          <div className="grid grid-cols-1 gap-1.5">
            {(Object.keys(PROPERTY_CATEGORIES) as PropertyCategory[]).map((cat) => {
              const meta = PROPERTY_CATEGORIES[cat];
              const active = filters.categories.includes(cat);
              return (
                <button
                  key={cat}
                  onClick={() => update('categories', toggleInArray(filters.categories, cat))}
                  className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-left transition ${
                    active
                      ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span>
                    <span className="mr-1.5">{meta.icon}</span>
                    {meta.label}
                  </span>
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
            Dotazioni Chiave (AND)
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

      {/* Footer CTA: Save current filter as Telegram Alert Rule */}
      <div className="border-t border-slate-800 bg-slate-950/70 p-3">
        <button
          onClick={onSaveAsAlertRule}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-amber-500/10 transition hover:brightness-110"
        >
          <BellPlus className="h-4 w-4" />
          Salva Filtro come Alert Telegram
        </button>
      </div>
    </aside>
  );
};
