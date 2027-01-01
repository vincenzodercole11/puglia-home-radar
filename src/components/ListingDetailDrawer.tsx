import React, { useState } from 'react';
import {
  Bell,
  CalendarClock,
  ExternalLink,
  MapPin,
  Send,
  Star,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  ALERT_TAXONOMY,
  FEATURE_TAGS,
  PROPERTY_CATEGORIES,
  PROPERTY_CONDITIONS,
  PROVIDERS,
} from '../data/taxonomy';
import { EnrichedListing } from '../types';
import { formatDateIt, formatEur } from '../utils/alertEngine';

interface ListingDetailDrawerProps {
  listing: EnrichedListing | null;
  isFavorite: boolean;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onCreateReminder: (listing: EnrichedListing) => void;
  onSendTelegramNow: (listing: EnrichedListing) => void;
  onRecordPriceUpdate: (listingId: string, newPrice: number, note: string) => void;
}

function safeHref(rawUrl?: string): string {
  if (!rawUrl) return '#';
  try {
    return new URL(rawUrl.trim()).href;
  } catch {
    return encodeURI(rawUrl.trim());
  }
}

export const ListingDetailDrawer: React.FC<ListingDetailDrawerProps> = ({
  listing,
  isFavorite,
  onClose,
  onToggleFavorite,
  onCreateReminder,
  onSendTelegramNow,
  onRecordPriceUpdate,
}) => {
  const [simPrice, setSimPrice] = useState<string>('');
  const [simNote, setSimNote] = useState<string>('Nuovo ribasso rilevato');
  const [showPriceEditor, setShowPriceEditor] = useState<boolean>(false);

  if (!listing) return null;

  const bestOffer = [...listing.providers].sort((a, b) => a.price - b.price)[0];
  const primaryHref = safeHref(bestOffer?.url);

  const history = listing.priceHistory.length > 0
    ? listing.priceHistory
    : [{ date: listing.listedAt, price: listing.currentPrice, provider: listing.primaryProvider }];

  // Sparkline SVG coordinates
  const prices = history.map((h) => h.price);
  const maxP = Math.max(...prices, listing.initialPrice) * 1.02;
  const minP = Math.min(...prices, listing.currentPrice) * 0.98;
  const range = Math.max(1, maxP - minP);

  const svgWidth = 320;
  const svgHeight = 84;
  const points = history
    .map((pt, idx) => {
      const x =
        history.length === 1
          ? svgWidth / 2
          : 16 + (idx / (history.length - 1)) * (svgWidth - 32);
      const y = 14 + ((maxP - pt.price) / range) * (svgHeight - 28);
      return `${x},${y}`;
    })
    .join(' ');

  const handlePriceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(simPrice);
    if (!numeric || numeric <= 0) return;
    onRecordPriceUpdate(listing.id, numeric, simNote);
    setSimPrice('');
    setShowPriceEditor(false);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-700/90 bg-slate-900 shadow-2xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-800 bg-slate-950/80 p-4">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-bold uppercase text-amber-300">
              {listing.province} · {listing.municipality}
            </span>
            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
              Deal Score {listing.dealScore}/100
            </span>
            <span className={`rounded-md border px-2 py-0.5 text-[11px] ${PROPERTY_CONDITIONS[listing.condition].badge}`}>
              {PROPERTY_CONDITIONS[listing.condition].label}
            </span>
          </div>
          <h3 className="text-sm font-bold leading-snug text-white">{listing.title}</h3>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
            <MapPin className="h-3.5 w-3.5 text-sky-400" />
            {listing.microZone} · {listing.seaDistanceKm <= 1 ? `${Math.round(listing.seaDistanceKm * 1000)}m dal mare` : `${listing.seaDistanceKm} km dal mare`}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onToggleFavorite(listing.id)}
            className={`rounded-lg p-1.5 transition ${
              isFavorite ? 'bg-yellow-500/20 text-yellow-300' : 'text-slate-400 hover:bg-slate-800'
            }`}
            title="Salva tra i preferiti"
          >
            <Star className="h-4 w-4" fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        {/* Real Property Photo */}
        {listing.imageUrl && (
          <div className="relative h-44 w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            <img
              src={listing.imageUrl}
              alt={listing.title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
            <a
              href={primaryHref}
              target="_blank"
              rel="noopener noreferrer"
              className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-amber-400"
            >
              Apri su {bestOffer ? PROVIDERS[bestOffer.provider].short : 'Portale'} <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {/* Price & Drop Summary Box */}
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
          <div className="flex items-baseline justify-between">
            <div>
              <div className="text-xl font-extrabold text-white">
                {formatEur(listing.currentPrice)}
              </div>
              {listing.dropFromInitialEur > 0 && (
                <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500 line-through">
                    {formatEur(listing.initialPrice)}
                  </span>
                  <span className="font-bold text-rose-400">
                    -{formatEur(listing.dropFromInitialEur)} (-{listing.dropFromInitialPct}%)
                  </span>
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="text-sm font-bold text-sky-300">
                {formatEur(listing.pricePerSqm)}/mq
              </div>
              <div
                className={`text-[11px] font-medium ${
                  listing.vsZoneAvgPct <= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {listing.vsZoneAvgPct > 0 ? `+${listing.vsZoneAvgPct}%` : `${listing.vsZoneAvgPct}%`} vs media zona ({formatEur(listing.zoneBenchmarkEurSqm)}/mq)
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-2 border-t border-slate-800/90 pt-2.5 text-center">
            <div>
              <div className="text-[10px] text-slate-500">Superficie</div>
              <div className="font-bold text-slate-200">{listing.sqm} mq</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Locali</div>
              <div className="font-bold text-slate-200">{listing.rooms} vani</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Bagni</div>
              <div className="font-bold text-slate-200">{listing.bathrooms}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Sul mercato</div>
              <div className="font-bold text-slate-200">{listing.daysOnMarket} gg</div>
            </div>
          </div>
        </div>

        {/* Active Alerts */}
        {listing.alerts.length > 0 && (
          <div className="space-y-1.5">
            <div className="font-semibold uppercase tracking-wider text-slate-400">
              Alert & Segnali Rilevati
            </div>
            {listing.alerts.map((al, i) => (
              <div
                key={i}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 ${ALERT_TAXONOMY[al.type].colorClass}`}
              >
                <span className="font-bold">{al.label}</span>
                <span className="text-[11px] opacity-90">{al.detail}</span>
              </div>
            ))}
          </div>
        )}

        {/* Primary Direct Portal Link CTA */}
        {bestOffer && (
          <a
            href={primaryHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/15 transition hover:brightness-110"
          >
            <ExternalLink className="h-4 w-4" />
            Vai all’Annuncio su {PROVIDERS[bestOffer.provider].name} ({formatEur(bestOffer.price)})
          </a>
        )}

        {/* Telegram Quick Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onCreateReminder(listing)}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2.5 font-bold text-slate-950 transition hover:bg-amber-400"
          >
            <CalendarClock className="h-4 w-4" />
            Reminder Telegram
          </button>
          <button
            onClick={() => onSendTelegramNow(listing)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2.5 font-bold text-sky-200 transition hover:bg-sky-500/25"
          >
            <Send className="h-3.5 w-3.5" />
            Invia su Telegram
          </button>
        </div>

        {/* Multi-Provider Comparison */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold uppercase tracking-wider text-slate-400">
              Confronto Provider ({listing.providers.length})
            </span>
            <button
              onClick={() => {
                setSimPrice(String(Math.round(listing.currentPrice * 0.94)));
                setShowPriceEditor((v) => !v);
              }}
              className="flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:underline"
            >
              <TrendingDown className="h-3.5 w-3.5" />
              {showPriceEditor ? 'Chiudi' : 'Registra/Simula Ribasso'}
            </button>
          </div>

          {showPriceEditor && (
            <form
              onSubmit={handlePriceSubmit}
              className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3"
            >
              <div className="text-[11px] font-semibold text-amber-200">
                Aggiorna prezzo rilevato (attiva ricalcolo alert + notifica Telegram opzionale):
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  required
                  value={simPrice}
                  onChange={(e) => setSimPrice(e.target.value)}
                  placeholder="Nuovo prezzo €"
                  className="w-32 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                />
                <input
                  type="text"
                  value={simNote}
                  onChange={(e) => setSimNote(e.target.value)}
                  placeholder="Nota variazione"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-amber-400"
                >
                  Salva
                </button>
              </div>
            </form>
          )}

          <div className="space-y-1.5">
            {[...listing.providers]
              .sort((a, b) => a.price - b.price)
              .map((po, idx) => {
                const pMeta = PROVIDERS[po.provider];
                return (
                  <a
                    key={`${po.provider}-${idx}`}
                    href={safeHref(po.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 transition hover:border-amber-500/60"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${pMeta.badgeClass}`}>
                          {pMeta.name}
                        </span>
                        {idx === 0 && listing.providers.length > 1 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            MIGLIOR PREZZO
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">{po.agencyName}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{formatEur(po.price)}</span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                  </a>
                );
              })}
          </div>

          {/* Quick Verified Cross-Portal Search Links (for browser-only portals) */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-2.5">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Confronta stesso comune & fascia prezzo su altri portali:
            </div>
            <div className="flex flex-wrap gap-1.5">
              <a
                href={`https://www.immobiliare.it/vendita-case/${listing.municipality
                  .toLowerCase()
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')
                  .replace(/\s+/g, '-')}/?prezzoMassimo=${Math.ceil((listing.currentPrice * 1.15) / 10000) * 10000}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-500/20"
              >
                Immobiliare.it ({listing.municipality}) <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={`https://www.google.com/search?q=${encodeURIComponent(
                  `site:idealista.it vendita case ${listing.municipality} ${listing.sqm} mq`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded-lg border border-lime-500/30 bg-lime-500/10 px-2 py-1 text-[11px] font-semibold text-lime-300 hover:bg-lime-500/20"
              >
                Idealista ({listing.municipality}) <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://pvp.giustizia.it/pvp/"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded-lg border border-purple-500/30 bg-purple-500/10 px-2 py-1 text-[11px] font-semibold text-purple-300 hover:bg-purple-500/20"
              >
                Portale Aste PVP <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>

        {/* Price History Sparkline & Timeline */}
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold uppercase tracking-wider text-slate-400">
              Storico Variazioni Prezzo
            </span>
            <span className="text-[11px] text-slate-500">
              {history.length} rilevazioni
            </span>
          </div>

          <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full overflow-visible">
            <polyline
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />
            {history.map((pt, idx) => {
              const x =
                history.length === 1
                  ? svgWidth / 2
                  : 16 + (idx / (history.length - 1)) * (svgWidth - 32);
              const y = 14 + ((maxP - pt.price) / range) * (svgHeight - 28);
              return (
                <g key={idx}>
                  <circle cx={x} cy={y} r="4.5" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" />
                  <text
                    x={x}
                    y={y - 8}
                    textAnchor={idx === 0 ? 'start' : idx === history.length - 1 ? 'end' : 'middle'}
                    className="fill-slate-300 text-[9px] font-semibold"
                  >
                    {Math.round(pt.price / 1000)}k
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="mt-2 space-y-1.5 border-t border-slate-800 pt-2">
            {[...history].reverse().map((pt, idx) => (
              <div key={idx} className="flex items-center justify-between text-[11px]">
                <div className="text-slate-400">
                  <span className="font-medium text-slate-300">{formatDateIt(pt.date)}</span>
                  {pt.note ? ` · ${pt.note}` : ''}
                </div>
                <span className="font-bold text-slate-200">{formatEur(pt.price)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Description & Features */}
        <div className="space-y-2">
          <div className="font-semibold uppercase tracking-wider text-slate-400">
            Analisi & Caratteristiche ({PROPERTY_CATEGORIES[listing.category].label})
          </div>
          <p className="leading-relaxed text-slate-300">{listing.description}</p>
          {listing.auctionDate && (
            <div className="rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/10 px-3 py-2 text-fuchsia-200">
              <Bell className="mr-1.5 inline h-3.5 w-3.5" />
              <strong>Data Asta Giudiziaria:</strong> {formatDateIt(listing.auctionDate)}
            </div>
          )}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {listing.features.map((ft) => (
              <span
                key={ft}
                className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-slate-300"
              >
                ✓ {FEATURE_TAGS[ft]}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
