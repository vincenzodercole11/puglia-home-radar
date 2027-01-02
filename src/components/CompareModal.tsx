import React from 'react';
import { ExternalLink, Scale, Send, Trash2, Trophy, X } from 'lucide-react';
import { PROPERTY_CONDITIONS, PROVIDERS } from '../data/taxonomy';
import { EnrichedListing } from '../types';
import { formatEur, formatRentSqm } from '../utils/alertEngine';
import { computeQuickFinancials } from '../utils/financeEngine';
import { handleExternalLinkClick, normalizeExternalUrl } from '../utils/openExternal';

interface CompareModalProps {
  isOpen: boolean;
  items: EnrichedListing[];
  onClose: () => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onSelectOnMap: (item: EnrichedListing) => void;
  onSendComparisonTelegram: (items: EnrichedListing[]) => void;
}

export const CompareModal: React.FC<CompareModalProps> = ({
  isOpen,
  items,
  onClose,
  onRemoveItem,
  onClearAll,
  onSelectOnMap,
  onSendComparisonTelegram,
}) => {
  if (!isOpen || items.length === 0) return null;

  const financials = items.map((it) => computeQuickFinancials(it));
  const minPrice = Math.min(...items.map((x) => x.currentPrice));
  const minEurSqm = Math.min(...items.map((x) => x.pricePerSqm));
  const maxSqm = Math.max(...items.map((x) => x.sqm));
  const minSea = Math.min(...items.map((x) => x.seaDistanceKm));
  const maxScore = Math.max(...items.map((x) => x.dealScore));
  const maxYield = Math.max(...financials.map((f) => f.estimatedNetYieldPct));
  const maxLongYield = Math.max(...items.map((x) => x.grossLongTermYieldPct));

  return (
    <div className="app-modal safe-app-shell fixed inset-0 z-[1350] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Comparatore Immobili Side-by-Side ({items.length})
              </h2>
              <p className="text-xs text-slate-400">
                Evidenziati in verde i valori migliori per prezzo, €/mq, rendita B&B e vicinanza mare
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onSendComparisonTelegram(items)}
              className="flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
            >
              <Send className="h-3.5 w-3.5" />
              Invia Confronto su Telegram
            </button>
            <button
              onClick={onClearAll}
              className="rounded-xl border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              Svuota
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto p-4 text-xs">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="w-40 py-2 pr-3 text-[11px] font-semibold uppercase text-slate-400">
                  Metrica
                </th>
                {items.map((it) => (
                  <th key={it.id} className="p-2 align-top">
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                      {it.imageUrl && (
                        <img
                          src={it.imageUrl}
                          alt={it.title}
                          className="mb-2 h-24 w-full rounded-lg object-cover"
                        />
                      )}
                      <div className="flex items-center justify-between gap-1">
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                          {it.municipality} ({it.province})
                        </span>
                        <button
                          onClick={() => onRemoveItem(it.id)}
                          className="text-slate-500 hover:text-rose-400"
                          title="Rimuovi dal confronto"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        onClick={() => {
                          onSelectOnMap(it);
                          onClose();
                        }}
                        className="mt-1 line-clamp-2 text-left text-xs font-bold text-white hover:text-amber-300"
                      >
                        {it.title}
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Deal Score</td>
                {items.map((it) => (
                  <td key={it.id} className="p-2.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-extrabold ${
                        it.dealScore === maxScore
                          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50'
                          : 'text-slate-200'
                      }`}
                    >
                      {it.dealScore === maxScore && <Trophy className="h-3.5 w-3.5" />}
                      {it.dealScore}/100
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Prezzo Richiesto</td>
                {items.map((it) => (
                  <td
                    key={it.id}
                    className={`p-2.5 text-sm font-extrabold ${
                      it.currentPrice === minPrice ? 'text-emerald-400' : 'text-white'
                    }`}
                  >
                    {formatEur(it.currentPrice)}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Prezzo €/mq (vs Zona)</td>
                {items.map((it) => (
                  <td
                    key={it.id}
                    className={`p-2.5 font-bold ${
                      it.pricePerSqm === minEurSqm ? 'text-emerald-400' : 'text-sky-300'
                    }`}
                  >
                    {formatEur(it.pricePerSqm)}/mq{' '}
                    <span className="text-[11px] text-slate-400">({it.vsZoneAvgPct}%)</span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Venditore & Provvigioni</td>
                {items.map((it) => (
                  <td
                    key={it.id}
                    className={`p-2.5 font-bold ${
                      it.sellerType === 'private' ? 'text-emerald-400' : 'text-slate-300'
                    }`}
                  >
                    {it.sellerType === 'private' ? (
                      <>
                        👤 Privato (Senza Agenzia)
                        <span className="block text-[10px] font-normal text-emerald-300/90">
                          0 € provvigioni (risparmi ~{formatEur(it.estimatedAgencyFeeSavingEur)})
                        </span>
                      </>
                    ) : (
                      <>
                        🏢 Agenzia Immobiliare
                        <span className="block text-[10px] font-normal text-slate-400">
                          {it.providers[0]?.agencyName || 'Agenzia'} (~3% + IVA)
                        </span>
                      </>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Offerta Ingresso Cons.</td>
                {items.map((it, idx) => (
                  <td key={it.id} className="p-2.5 font-bold text-amber-300">
                    {formatEur(financials[idx].suggestedOpeningOfferEur)} (-
                    {financials[idx].suggestedDiscountPct}%)
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Rata Mutuo 80% (25a)</td>
                {items.map((it, idx) => (
                  <td key={it.id} className="p-2.5 text-slate-200">
                    <strong>{formatEur(financials[idx].monthlyMortgageEur)}</strong>/mese
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Affitto Medio Zona (€/mq)</td>
                {items.map((it) => (
                  <td
                    key={it.id}
                    className={`p-2.5 font-bold ${
                      it.grossLongTermYieldPct === maxLongYield ? 'text-emerald-400' : 'text-teal-300'
                    }`}
                  >
                    {formatRentSqm(it.zoneRentEurSqmMonth)}/mese
                    <span className="block text-[10px] font-normal text-slate-400">
                      ~{formatEur(it.estimatedMonthlyRentEur)}/mese · Resa 4+4: <strong>{it.grossLongTermYieldPct}%</strong>
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">ROI Netto B&B Stimato</td>
                {items.map((it, idx) => (
                  <td
                    key={it.id}
                    className={`p-2.5 font-extrabold ${
                      financials[idx].estimatedNetYieldPct === maxYield
                        ? 'text-emerald-400'
                        : 'text-slate-200'
                    }`}
                  >
                    {financials[idx].estimatedNetYieldPct}% / anno{' '}
                    <span className="block text-[10px] font-normal text-slate-400">
                      Lordo ~{formatEur(financials[idx].estimatedGrossRentYear)}/a
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Superficie & Locali</td>
                {items.map((it) => (
                  <td
                    key={it.id}
                    className={`p-2.5 font-semibold ${
                      it.sqm === maxSqm ? 'text-emerald-300' : 'text-slate-200'
                    }`}
                  >
                    {it.sqm} mq · {it.rooms} vani · {it.bathrooms} bagni
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Distanza dal Mare</td>
                {items.map((it) => (
                  <td
                    key={it.id}
                    className={`p-2.5 font-semibold ${
                      it.seaDistanceKm === minSea ? 'text-emerald-300' : 'text-slate-300'
                    }`}
                  >
                    {it.seaDistanceKm <= 1
                      ? `${Math.round(it.seaDistanceKm * 1000)} metri`
                      : `${it.seaDistanceKm} km`}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Stato Conservativo</td>
                {items.map((it) => (
                  <td key={it.id} className="p-2.5">
                    <span className={`rounded border px-2 py-0.5 text-[10px] ${PROPERTY_CONDITIONS[it.condition].badge}`}>
                      {PROPERTY_CONDITIONS[it.condition].label}
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-400">Link Diretto</td>
                {items.map((it) => {
                  const best = [...it.providers].sort((a, b) => a.price - b.price)[0];
                  return (
                    <td key={it.id} className="p-2.5">
                      {best && (
                        <a
                          href={normalizeExternalUrl(best.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => handleExternalLinkClick(e, best.url)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-amber-400"
                        >
                          Apri {PROVIDERS[best.provider].short} <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
