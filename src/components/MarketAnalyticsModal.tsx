import React, { useMemo } from 'react';
import { BarChart3, Download, Sparkles, TrendingDown, X } from 'lucide-react';
import { MAP_PRESETS } from '../data/taxonomy';
import { EnrichedListing, ListingUserMeta } from '../types';
import { BELOW_ZONE_THRESHOLD_PCT, formatEur, formatRentSqm } from '../utils/alertEngine';
import { computeQuickFinancials, CRM_STAGES } from '../utils/financeEngine';

interface MarketAnalyticsModalProps {
  isOpen: boolean;
  listings: EnrichedListing[];
  userMetaMap: Record<string, ListingUserMeta>;
  onClose: () => void;
  onSelectListing: (item: EnrichedListing) => void;
}

export const MarketAnalyticsModal: React.FC<MarketAnalyticsModalProps> = ({
  isOpen,
  listings,
  userMetaMap,
  onClose,
  onSelectListing,
}) => {
  const stats = useMemo(() => {
    if (listings.length === 0) return null;

    const avgPrice = Math.round(
      listings.reduce((acc, l) => acc + l.currentPrice, 0) / listings.length
    );
    const avgEurSqm = Math.round(
      listings.reduce((acc, l) => acc + l.pricePerSqm, 0) / listings.length
    );
    const avgRentEurSqm = Number(
      (listings.reduce((acc, l) => acc + l.zoneRentEurSqmMonth, 0) / listings.length).toFixed(1)
    );
    const avgLongTermYield = (
      listings.reduce((acc, l) => acc + l.grossLongTermYieldPct, 0) / listings.length
    ).toFixed(1);
    const belowOmiCount = listings.filter((l) => l.vsZoneAllInPct <= BELOW_ZONE_THRESHOLD_PCT).length;
    const avgYield = (
      listings.reduce((acc, l) => acc + computeQuickFinancials(l).estimatedNetYieldPct, 0) /
      listings.length
    ).toFixed(1);

    const macroStats = MAP_PRESETS.filter((p) => p.id !== 'all').map((preset) => {
      const group = listings.filter((l) => l.macroArea === preset.id);
      const groupAvgSqm =
        group.length > 0
          ? Math.round(group.reduce((a, b) => a + b.pricePerSqm, 0) / group.length)
          : 0;
      const groupAvgDiscount =
        group.length > 0
          ? Number(
              (group.reduce((a, b) => a + b.vsZoneAvgPct, 0) / group.length).toFixed(1)
            )
          : 0;
      const groupAvgRentSqm =
        group.length > 0
          ? Number(
              (group.reduce((a, b) => a + b.zoneRentEurSqmMonth, 0) / group.length).toFixed(1)
            )
          : 0;
      const topDeal = [...group].sort((a, b) => b.dealScore - a.dealScore)[0];
      return {
        preset,
        count: group.length,
        avgEurSqm: groupAvgSqm,
        avgRentSqm: groupAvgRentSqm,
        avgVsZone: groupAvgDiscount,
        topDeal,
      };
    });

    const maxSqmMacro = Math.max(...macroStats.map((m) => m.avgEurSqm), 1);

    const topDeals = [...listings].sort((a, b) => b.dealScore - a.dealScore).slice(0, 8);

    return {
      avgPrice,
      avgEurSqm,
      avgRentEurSqm,
      avgLongTermYield,
      belowOmiCount,
      avgYield,
      macroStats,
      maxSqmMacro,
      topDeals,
    };
  }, [listings]);

  if (!isOpen) return null;

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Provincia',
      'Comune',
      'Macrozona',
      'Venditore',
      'Titolo',
      'Prezzo_EUR',
      'EUR_mq',
      'Vs_Zona_Pct',
      'Affitto_Zona_EUR_mq_mese',
      'Canone_Mensile_Stimato_EUR',
      'Resa_Lorda_Affitto_4x4_Pct',
      'Superficie_mq',
      'Locali',
      'Distanza_Mare_km',
      'Rata_Mutuo_80_EUR',
      'ROI_Netto_BnB_Pct',
      'Offerta_Consigliata_EUR',
      'Deal_Score',
      'Stato_CRM',
      'Portale',
      'URL',
    ];

    const rows = listings.map((l) => {
      const fin = computeQuickFinancials(l);
      const stage = userMetaMap[l.id]?.stage || 'none';
      const best = [...l.providers].sort((a, b) => a.price - b.price)[0];
      const cells = [
        l.id,
        l.province,
        l.municipality,
        l.macroArea,
        l.sellerType === 'private' ? 'Privato_Senza_Agenzia' : 'Agenzia',
        `"${l.title.replace(/"/g, '""')}"`,
        l.currentPrice,
        l.pricePerSqm,
        l.vsZoneAvgPct,
        l.zoneRentEurSqmMonth,
        l.estimatedMonthlyRentEur,
        l.grossLongTermYieldPct,
        l.sqm,
        l.rooms,
        l.seaDistanceKm,
        fin.monthlyMortgageEur,
        fin.estimatedNetYieldPct,
        fin.suggestedOpeningOfferEur,
        l.dealScore,
        CRM_STAGES[stage].short,
        best?.provider || l.primaryProvider,
        best?.url || '',
      ];
      return cells.join(';');
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `puglia-radar-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  return (
    <div className="app-modal safe-app-shell fixed inset-0 z-[1350] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-5 py-4 relative pr-16 lg:pr-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Osservatorio Mercato Puglia · Analytics & Export ({listings.length} immobili)
              </h2>
              <p className="text-xs text-slate-400">
                Analisi live €/mq, scostamento OMI e potenziale rendita B&B sulle 7 Macrozone
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400"
            >
              <Download className="h-4 w-4" />
              Esporta Excel / CSV ({listings.length})
            </button>
            <button
              onClick={onClose}
              aria-label="Chiudi"
              className="absolute right-3 top-3 rounded-lg p-2.5 text-slate-300 hover:bg-slate-800 hover:text-white lg:static lg:p-1.5"
            >
              <X className="h-6 w-6 lg:h-5 lg:w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!stats ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Nessun immobile nella selezione corrente.
          </div>
        ) : (
          <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
            {/* Top 5 Summary Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
                <div className="text-[10px] font-semibold uppercase text-slate-400">
                  Prezzo Medio Selezione
                </div>
                <div className="mt-1 text-lg font-extrabold text-white">
                  {formatEur(stats.avgPrice)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
                <div className="text-[10px] font-semibold uppercase text-slate-400">
                  Acquisto Medio €/mq
                </div>
                <div className="mt-1 text-lg font-extrabold text-sky-300">
                  {formatEur(stats.avgEurSqm)}/mq
                </div>
              </div>
              <div className="rounded-xl border border-teal-500/30 bg-slate-950 p-3.5">
                <div className="text-[10px] font-semibold uppercase text-teal-300">
                  Affitto Medio Zona €/mq
                </div>
                <div className="mt-1 text-lg font-extrabold text-teal-300">
                  {formatRentSqm(stats.avgRentEurSqm)}/m
                </div>
                <div className="text-[10px] text-slate-400">
                  Resa 4+4 media: {stats.avgLongTermYield}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
                <div className="text-[10px] font-semibold uppercase text-slate-400">
                  Affari Sotto Media OMI
                </div>
                <div className="mt-1 text-lg font-extrabold text-emerald-400">
                  {stats.belowOmiCount}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    ({Math.round((stats.belowOmiCount / listings.length) * 100)}%)
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
                <div className="text-[10px] font-semibold uppercase text-slate-400">
                  ROI Netto B&B Medio
                </div>
                <div className="mt-1 text-lg font-extrabold text-amber-300">
                  {stats.avgYield}% / anno
                </div>
              </div>
            </div>

            {/* 7 Macrozone Breakdown Chart */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
              <h3 className="mb-3 text-sm font-bold text-white">
                Confronto €/mq e Opportunità tra le 7 Macrozone Pugliesi
              </h3>
              <div className="space-y-3">
                {stats.macroStats.map((m) => (
                  <div key={m.preset.id} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: m.preset.colorHex }}
                        />
                        <span className="font-bold text-slate-200">{m.preset.label}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                          {m.count} annunci
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-sky-300">
                          {m.avgEurSqm > 0 ? `${formatEur(m.avgEurSqm)}/mq` : '—'}
                        </span>
                        <span className="font-bold text-teal-300">
                          {m.avgRentSqm > 0 ? `🔑 ${formatRentSqm(m.avgRentSqm)}/m` : ''}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            m.avgVsZone <= 0 ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {m.avgVsZone > 0 ? `+${m.avgVsZone}%` : `${m.avgVsZone}%`} vs OMI
                        </span>
                      </div>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(6, (m.avgEurSqm / stats.maxSqmMacro) * 100)}%`,
                          backgroundColor: m.preset.colorHex,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Top 8 Absolute Best Deals */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
              <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-white">
                <Sparkles className="h-4 w-4 text-amber-400" />
                Top 8 Migliori Opportunità Attive (Clicca per aprire in Mappa)
              </h3>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {stats.topDeals.map((deal, idx) => {
                  const fin = computeQuickFinancials(deal);
                  return (
                    <button
                      key={deal.id}
                      onClick={() => {
                        onSelectListing(deal);
                        onClose();
                      }}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-left transition hover:border-amber-500/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                            #{idx + 1}
                          </span>
                          <span className="text-[11px] font-bold text-amber-300">
                            {deal.municipality} ({deal.province})
                          </span>
                          <span className="text-[10px] font-bold text-emerald-400">
                            Score {deal.dealScore}
                          </span>
                        </div>
                        <div className="mt-1 truncate font-bold text-white">{deal.title}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {deal.sqm} mq · ROI B&B ~{fin.estimatedNetYieldPct}% ·{' '}
                          <TrendingDown className="inline h-3 w-3 text-emerald-400" />{' '}
                          {deal.vsZoneAvgPct}% vs zona
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-sm font-extrabold text-white">
                          {formatEur(deal.currentPrice)}
                        </div>
                        <div className="text-[11px] font-bold text-sky-300">
                          {formatEur(deal.pricePerSqm)}/mq
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
