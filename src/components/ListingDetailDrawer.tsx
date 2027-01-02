import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calculator,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Eye,
  MapPin,
  MessageCircle,
  Navigation,
  Scale,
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
import { CrmStage, EnrichedListing, ListingUserMeta } from '../types';
import { formatDateIt, formatEur, formatRentSqm } from '../utils/alertEngine';
import { isActiveListing } from '../utils/listingMerge';
import { handleExternalLinkClick, normalizeExternalUrl } from '../utils/openExternal';
import {
  calculateDetailedSimulation,
  computeQuickFinancials,
  CRM_STAGES,
  defaultRenovationEurSqm,
  DUE_DILIGENCE_CHECKLIST,
  estimateTourismParams,
} from '../utils/financeEngine';

interface ListingDetailDrawerProps {
  listing: EnrichedListing | null;
  isFavorite: boolean;
  isCompared: boolean;
  userMeta?: ListingUserMeta;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleCompare: (id: string) => void;
  onUpdateUserMeta: (id: string, patch: Partial<ListingUserMeta>) => void;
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
  isCompared,
  userMeta,
  onClose,
  onToggleFavorite,
  onToggleCompare,
  onUpdateUserMeta,
  onCreateReminder,
  onSendTelegramNow,
  onRecordPriceUpdate,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'finance' | 'crm'>('overview');
  const [simPrice, setSimPrice] = useState<string>('');
  const [simNote, setSimNote] = useState<string>('Nuovo ribasso rilevato');
  const [showPriceEditor, setShowPriceEditor] = useState<boolean>(false);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);

  // Financial Simulator interactive state
  const [offerPriceSim, setOfferPriceSim] = useState<number>(0);
  const [isFirstHome, setIsFirstHome] = useState<boolean>(false);
  const [agencyFeePct, setAgencyFeePct] = useState<number>(3);
  const [renoPerSqm, setRenoPerSqm] = useState<number>(150);
  const [ltvPct, setLtvPct] = useState<number>(80);
  const [loanYears, setLoanYears] = useState<number>(25);
  const [interestRatePct, setInterestRatePct] = useState<number>(3.15);
  const [nightlyRate, setNightlyRate] = useState<number>(120);
  const [occupiedNights, setOccupiedNights] = useState<number>(110);
  const [rentSqmSim, setRentSqmSim] = useState<number>(8.5);
  const [longTermTaxPct, setLongTermTaxPct] = useState<number>(21);

  useEffect(() => {
    if (!listing) return;
    setOfferPriceSim(userMeta?.customOfferEur || listing.currentPrice);
    setRenoPerSqm(defaultRenovationEurSqm(listing.condition));
    setAgencyFeePct(
      listing.sellerType === 'private' || listing.category === 'asta_opportunita' ? 0 : 3
    );
    const tourism = estimateTourismParams(listing);
    setNightlyRate(tourism.nightlyRateEur);
    setOccupiedNights(tourism.occupiedNights);
    setRentSqmSim(listing.zoneRentEurSqmMonth || 8.5);
  }, [listing?.id]);

  if (!listing) return null;

  const currentMeta: ListingUserMeta = userMeta || {
    stage: 'none',
    personalNotes: '',
    checkedItems: [],
    updatedAt: new Date().toISOString(),
  };

  const quickFin = computeQuickFinancials(listing);
  const bestOffer = [...listing.providers].sort((a, b) => a.price - b.price)[0];
  const primaryHref = normalizeExternalUrl(bestOffer?.url);

  const streetViewUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${listing.lat},${listing.lng}`;
  const googleMapsNavUrl = `https://www.google.com/maps/search/?api=1&query=${listing.lat},${listing.lng}`;

  const simResult = calculateDetailedSimulation({
    purchasePrice: offerPriceSim || listing.currentPrice,
    sqm: listing.sqm,
    isFirstHome,
    isAuction: listing.category === 'asta_opportunita',
    agencyFeePct,
    renovationPerSqm: renoPerSqm,
    ltvPct,
    years: loanYears,
    interestRatePct,
    nightlyRateEur: nightlyRate,
    occupiedNights,
    rentEurSqmMonth: rentSqmSim,
    longTermTaxPct,
  });

  const history =
    listing.priceHistory.length > 0
      ? listing.priceHistory
      : [{ date: listing.listedAt, price: listing.currentPrice, provider: listing.primaryProvider }];

  const prices = history.map((h) => h.price);
  const maxP = Math.max(...prices, listing.initialPrice) * 1.02;
  const minP = Math.min(...prices, listing.currentPrice) * 0.98;
  const range = Math.max(1, maxP - minP);
  const svgWidth = 320;
  const svgHeight = 84;
  const points = history
    .map((pt, idx) => {
      const x = history.length === 1 ? svgWidth / 2 : 16 + (idx / (history.length - 1)) * (svgWidth - 32);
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

  const targetOffer = currentMeta.customOfferEur || quickFin.suggestedOpeningOfferEur;
  const negotiationScript = `Buongiorno, vi contatto in merito all'annuncio "${listing.title}" a ${listing.municipality} (${listing.sqm} mq, prezzo richiesto ${formatEur(listing.currentPrice)}). Sarei interessato a fissare un sopralluogo in settimana: potreste confermarmi se l'immobile è libero, la conformità urbanistico-catastale e se la proprietà valuta proposte rapide attorno a ${formatEur(targetOffer)}? Grazie.`;

  const toggleChecklistItem = (checkId: string) => {
    const exists = currentMeta.checkedItems.includes(checkId);
    const next = exists
      ? currentMeta.checkedItems.filter((x) => x !== checkId)
      : [...currentMeta.checkedItems, checkId];
    onUpdateUserMeta(listing.id, { checkedItems: next });
  };

  return (
    <div className="flex h-full flex-col overflow-hidden lg:rounded-2xl lg:border border-slate-700/90 bg-slate-900 shadow-2xl">
      {/* Header */}
      <div className="border-b border-slate-800 bg-slate-950/90 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-bold uppercase text-amber-300">
                {listing.province} · {listing.municipality}
              </span>
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                Score {listing.dealScore}/100
              </span>
              <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-bold text-indigo-300">
                ROI B&B ~{quickFin.estimatedNetYieldPct}%
              </span>
              {listing.sellerType === 'private' ? (
                <span className="rounded-md border border-emerald-500/40 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                  👤 Privato · 0% Agenzia (-{formatEur(listing.estimatedAgencyFeeSavingEur)})
                </span>
              ) : (
                <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                  🏢 Con Agenzia
                </span>
              )}
              {!isActiveListing(listing) && (
                <span className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                  {listing.status === 'removed' ? 'Annuncio rimosso' : 'Non più rilevato'}
                  {listing.lastSeenAt ? ` · visto il ${formatDateIt(listing.lastSeenAt)}` : ''}
                </span>
              )}
              {currentMeta.stage !== 'none' && (
                <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${CRM_STAGES[currentMeta.stage].badgeClass}`}>
                  {CRM_STAGES[currentMeta.stage].icon} {CRM_STAGES[currentMeta.stage].short}
                </span>
              )}
            </div>
            <h3 className="line-clamp-2 text-sm font-bold leading-snug text-white">{listing.title}</h3>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="truncate">{listing.microZone}</span> ·{' '}
              {listing.seaDistanceKm <= 1
                ? `${Math.round(listing.seaDistanceKm * 1000)}m mare`
                : `${listing.seaDistanceKm}km mare`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => onToggleCompare(listing.id)}
              className={`rounded-lg p-2.5 transition lg:p-1.5 ${
                isCompared
                  ? 'bg-violet-500/25 text-violet-300 ring-1 ring-violet-400/50'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
              title="Aggiungi/rimuovi dal Comparatore"
            >
              <Scale className="h-5 w-5 lg:h-4 lg:w-4" />
            </button>
            <button
              onClick={() => onToggleFavorite(listing.id)}
              className={`rounded-lg p-2.5 transition lg:p-1.5 ${
                isFavorite ? 'bg-yellow-500/20 text-yellow-300' : 'text-slate-400 hover:bg-slate-800'
              }`}
              title="Salva tra i preferiti"
            >
              <Star className="h-5 w-5 lg:h-4 lg:w-4" fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
            <button
              onClick={onClose}
              aria-label="Chiudi scheda"
              className="rounded-lg p-2 text-slate-200 hover:bg-slate-800 hover:text-white lg:p-1.5"
            >
              <X className="h-6 w-6 lg:h-4 lg:w-4" />
            </button>
          </div>
        </div>

        {/* 3 Power Tabs */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-900 p-1 text-[11px] font-bold">
          <button
            onClick={() => setActiveTab('overview')}
            className={`flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
              activeTab === 'overview'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Scheda & Link
          </button>
          <button
            onClick={() => setActiveTab('finance')}
            className={`flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
              activeTab === 'finance'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Calculator className="h-3.5 w-3.5" />
            Mutuo & ROI
          </button>
          <button
            onClick={() => setActiveTab('crm')}
            className={`flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
              activeTab === 'crm'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            CRM & Offerta
          </button>
        </div>
      </div>

      {/* TAB 1: OVERVIEW, LINKS, STREET VIEW & PRICE HISTORY */}
      {activeTab === 'overview' && (
        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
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
                onClick={(e) => handleExternalLinkClick(e, primaryHref)}
                className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-amber-400"
              >
                Apri su {bestOffer ? PROVIDERS[bestOffer.provider].short : 'Portale'}{' '}
                <ExternalLink className="h-3.5 w-3.5" />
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
                {listing.dropFromInitialEur > 0 ? (
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500 line-through">
                      {formatEur(listing.initialPrice)}
                    </span>
                    <span className="font-bold text-rose-400">
                      -{formatEur(listing.dropFromInitialEur)} (-{listing.dropFromInitialPct}%)
                    </span>
                  </div>
                ) : (
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Mutuo 80%: <strong className="text-slate-200">~{formatEur(quickFin.monthlyMortgageEur)}/mese</strong> · Offerta consigliata:{' '}
                    <strong className="text-emerald-300">{formatEur(quickFin.suggestedOpeningOfferEur)}</strong>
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
                  {listing.vsZoneAvgPct > 0 ? `+${listing.vsZoneAvgPct}%` : `${listing.vsZoneAvgPct}%`} vs zona ({formatEur(listing.zoneBenchmarkEurSqm)}/mq)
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
                <div className="text-[10px] text-slate-500">Stato</div>
                <div className="truncate font-bold text-slate-200">
                  {PROPERTY_CONDITIONS[listing.condition].label.split(' ')[0]}
                </div>
              </div>
            </div>

            {/* Zone Average Rental €/mq/month Benchmark Strip */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-[11px]">
              <div>
                <span className="text-slate-300">🔑 Affitto medio zona ({listing.municipality}):</span>{' '}
                <strong className="text-teal-300">
                  {formatRentSqm(listing.zoneRentEurSqmMonth)}/mese
                </strong>
              </div>
              <div className="text-right">
                <span className="font-bold text-white">
                  ~{formatEur(listing.estimatedMonthlyRentEur)}/mese
                </span>{' '}
                <span className="text-teal-300 font-semibold">
                  (Resa lorda {listing.grossLongTermYieldPct}%)
                </span>
              </div>
            </div>
          </div>

          {/* Primary Direct Portal Link CTA */}
          {bestOffer && (
            <a
              href={primaryHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => handleExternalLinkClick(e, primaryHref)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/15 transition hover:brightness-110"
            >
              <ExternalLink className="h-4 w-4" />
              Vai all’Annuncio su {PROVIDERS[bestOffer.provider].name} ({formatEur(bestOffer.price)})
            </a>
          )}

          {/* Street View + Google Maps Navigation + Compare */}
          <div className="grid grid-cols-3 gap-2">
            <a
              href={streetViewUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => handleExternalLinkClick(e, streetViewUrl)}
              className="flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-[11px] font-bold text-amber-300 hover:border-amber-500/50"
            >
              <Eye className="h-3.5 w-3.5" />
              Street View
            </a>
            <a
              href={googleMapsNavUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => handleExternalLinkClick(e, googleMapsNavUrl)}
              className="flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-[11px] font-bold text-sky-300 hover:border-sky-500/50"
            >
              <Navigation className="h-3.5 w-3.5" />
              Naviga GPS
            </a>
            <button
              onClick={() => onToggleCompare(listing.id)}
              className={`flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-bold ${
                isCompared
                  ? 'border-violet-500 bg-violet-500/20 text-violet-200'
                  : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-violet-500/50'
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
              {isCompared ? 'In Confronto' : 'Confronta'}
            </button>
          </div>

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
                  Aggiorna prezzo rilevato (ricalcola alert + invia notifica Telegram se attiva):
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    required
                    value={simPrice}
                    onChange={(e) => setSimPrice(e.target.value)}
                    placeholder="Nuovo prezzo €"
                    className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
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
                      href={normalizeExternalUrl(po.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => handleExternalLinkClick(e, po.url)}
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
                    .replace(/['’]/g, '-')
                    .replace(/\s+/g, '-')}/?prezzoMassimo=${Math.ceil((listing.currentPrice * 1.15) / 10000) * 10000}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) =>
                    handleExternalLinkClick(
                      e,
                      `https://www.immobiliare.it/vendita-case/${listing.municipality
                        .toLowerCase()
                        .normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '')
                        .replace(/['’]/g, '-')
                        .replace(/\s+/g, '-')}/?prezzoMassimo=${Math.ceil((listing.currentPrice * 1.15) / 10000) * 10000}`
                    )
                  }
                  className="flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-500/20"
                >
                  Immobiliare.it ({listing.municipality}) <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={`https://www.google.com/search?q=${encodeURIComponent(
                    `site:idealista.it vendita case ${listing.municipality} ${listing.sqm} mq`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) =>
                    handleExternalLinkClick(
                      e,
                      `https://www.google.com/search?q=${encodeURIComponent(
                        `site:idealista.it vendita case ${listing.municipality} ${listing.sqm} mq`
                      )}`
                    )
                  }
                  className="flex items-center gap-1 rounded-lg border border-lime-500/30 bg-lime-500/10 px-2 py-1 text-[11px] font-semibold text-lime-300 hover:bg-lime-500/20"
                >
                  Idealista ({listing.municipality}) <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="https://pvp.giustizia.it/pvp/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => handleExternalLinkClick(e, 'https://pvp.giustizia.it/pvp/')}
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
              <span className="text-[11px] text-slate-500">{history.length} rilevazioni</span>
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
                  history.length === 1 ? svgWidth / 2 : 16 + (idx / (history.length - 1)) * (svgWidth - 32);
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
      )}

      {/* TAB 2: SIMULATORE FINANZIARIO, COSTI ROGITO, MUTUO & ROI B&B */}
      {activeTab === 'finance' && (
        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {/* Top Summary KPIs */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
              <div className="text-[10px] font-semibold uppercase text-emerald-300">
                Rata Mutuo Stimata
              </div>
              <div className="mt-0.5 text-lg font-extrabold text-white">
                {formatEur(simResult.monthlyMortgage)}/mese
              </div>
              <div className="text-[10px] text-slate-300">
                Reddito cons.: ≥ {formatEur(simResult.recommendedNetMonthlyIncome)}/mese
              </div>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
              <div className="text-[10px] font-semibold uppercase text-amber-300">
                ROI Netto Affitti Brevi
              </div>
              <div className="mt-0.5 text-lg font-extrabold text-white">
                {simResult.netYieldPct}% / anno
              </div>
              <div className="text-[10px] text-slate-300">
                Netto: {formatEur(simResult.netAnnualRent)}/anno (Payback {simResult.paybackYears}a)
              </div>
            </div>
          </div>

          {/* Interactive Purchase & Mortgage Controls */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">1. Prezzo d’Acquisto & Spese Accessorie</span>
              <div className="flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[10px]">
                <button
                  onClick={() => setIsFirstHome(true)}
                  className={`rounded-md px-2 py-1 font-bold ${
                    isFirstHome ? 'bg-sky-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  1ª Casa (2%)
                </button>
                <button
                  onClick={() => setIsFirstHome(false)}
                  className={`rounded-md px-2 py-1 font-bold ${
                    !isFirstHome ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  2ª Casa / Inv. (9%)
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-400">Prezzo Acquisto / Offerta simulata</span>
                <strong className="text-amber-300">{formatEur(offerPriceSim)}</strong>
              </div>
              <input
                type="range"
                min={Math.round(listing.currentPrice * 0.7)}
                max={Math.round(listing.currentPrice * 1.05)}
                step={1000}
                value={offerPriceSim}
                onChange={(e) => setOfferPriceSim(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-400">Ristrutturazione €/mq</span>
                  <strong className="text-slate-200">{renoPerSqm} €/mq</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1400}
                  step={50}
                  value={renoPerSqm}
                  onChange={(e) => setRenoPerSqm(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-400">Agenzia (% + IVA)</span>
                  <strong className="text-slate-200">{agencyFeePct}%</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.5}
                  value={agencyFeePct}
                  onChange={(e) => setAgencyFeePct(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </div>
            </div>

            <div className="space-y-1 border-t border-slate-800 pt-2.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-400">Imposta Registro/Catastale stimata:</span>
                <span>{formatEur(simResult.registrationTax)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Notaio stimato:</span>
                <span>{formatEur(simResult.notaryFee)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Agenzia (IVA 22% incl.):</span>
                <span>{formatEur(simResult.agencyFeeWithVat)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Budget Ristrutturazione ({listing.sqm} mq):</span>
                <span>{formatEur(simResult.renovationCost)}</span>
              </div>
              {simResult.taxCredit10Years > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Recupero Bonus Ristrutturazione (10 anni):</span>
                  <span>-{formatEur(simResult.taxCredit10Years)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-800 pt-1.5 text-xs font-extrabold text-white">
                <span>Investimento Totale Chiavi in Mano:</span>
                <span>{formatEur(simResult.totalInvestment)}</span>
              </div>
              <div className="flex justify-between font-bold text-amber-300">
                <span>Liquidità Iniziale Necessaria (Anticipo + Spese):</span>
                <span>{formatEur(simResult.cashNeededUpfront)}</span>
              </div>
            </div>
          </div>

          {/* Mortgage Controls */}
          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
            <div className="font-bold text-white">2. Parametri Mutuo Bancario</div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400">LTV Finanziato: {ltvPct}%</label>
                <input
                  type="range"
                  min={0}
                  max={95}
                  step={5}
                  value={ltvPct}
                  onChange={(e) => setLtvPct(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400">Durata: {loanYears} anni</label>
                <input
                  type="range"
                  min={10}
                  max={30}
                  step={5}
                  value={loanYears}
                  onChange={(e) => setLoanYears(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400">Tasso TAN: {interestRatePct}%</label>
                <input
                  type="range"
                  min={1.5}
                  max={5.5}
                  step={0.1}
                  value={interestRatePct}
                  onChange={(e) => setInterestRatePct(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
            </div>
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Capitale Mutuo: <strong className="text-white">{formatEur(simResult.loanAmount)}</strong></span>
              <span>Interessi totali: <strong className="text-slate-300">{formatEur(simResult.totalInterestPaid)}</strong></span>
            </div>
          </div>

          {/* Tourism / Short-Term Rental Yield Simulator */}
          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
            <div className="font-bold text-white">
              3. Rendita Casa Vacanze / B&B ({listing.municipality})
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-400">Prezzo medio/notte</span>
                  <strong className="text-amber-300">{formatEur(nightlyRate)}</strong>
                </div>
                <input
                  type="range"
                  min={55}
                  max={450}
                  step={5}
                  value={nightlyRate}
                  onChange={(e) => setNightlyRate(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-400">Notti occupate/anno</span>
                  <strong className="text-amber-300">{occupiedNights} gg</strong>
                </div>
                <input
                  type="range"
                  min={30}
                  max={260}
                  step={5}
                  value={occupiedNights}
                  onChange={(e) => setOccupiedNights(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>
            </div>

            <div className="space-y-1 border-t border-slate-800 pt-2 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-400">Incasso Lordo Annuo:</span>
                <span className="font-bold text-white">{formatEur(simResult.grossAnnualRevenue)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Commissioni Portali, Utenze & Gestione (~18%):</span>
                <span>-{formatEur(simResult.otaAndManagementCosts)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cedolare Secca Affitti Brevi (21%):</span>
                <span>-{formatEur(simResult.cedolareSeccaTax)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-1.5 font-bold text-emerald-300">
                <span>Utile Netto Annuo (prima del mutuo):</span>
                <span>{formatEur(simResult.netAnnualRent)}/anno</span>
              </div>
              <div
                className={`flex justify-between font-extrabold ${
                  simResult.netAnnualCashflowAfterMortgage >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                <span>Cashflow Netto Annuo (dopo rata mutuo):</span>
                <span>
                  {simResult.netAnnualCashflowAfterMortgage >= 0 ? '+' : ''}
                  {formatEur(simResult.netAnnualCashflowAfterMortgage)}/anno
                </span>
              </div>
            </div>
          </div>

          {/* 4. Long-Term Residential Rental Benchmark (€/mq/month) vs Mortgage */}
          <div className="space-y-2.5 rounded-xl border border-teal-500/30 bg-slate-950 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-teal-300">
                  4. Affitto Residenziale Lungo Termine (Zona {formatRentSqm(listing.zoneRentEurSqmMonth)}/m)
                </div>
                <div className="text-[10px] text-slate-400">
                  Confronto canone mensile di mercato ({listing.municipality}) vs rata mutuo
                </div>
              </div>
              <div className="flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setLongTermTaxPct(21)}
                  className={`rounded-md px-2 py-1 font-bold ${
                    longTermTaxPct === 21 ? 'bg-teal-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  4+4 (21%)
                </button>
                <button
                  type="button"
                  onClick={() => setLongTermTaxPct(10)}
                  className={`rounded-md px-2 py-1 font-bold ${
                    longTermTaxPct === 10 ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  3+2 Conc. (10%)
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-400">
                  Canone affitto simulato (media zona: {formatRentSqm(listing.zoneRentEurSqmMonth)}/mese)
                </span>
                <strong className="text-teal-300">
                  {formatRentSqm(rentSqmSim)}/mese ({formatEur(simResult.longTermMonthlyGross)}/m)
                </strong>
              </div>
              <input
                type="range"
                min={4.0}
                max={18.0}
                step={0.2}
                value={rentSqmSim}
                onChange={(e) => setRentSqmSim(Number(e.target.value))}
                className="w-full accent-teal-400"
              />
            </div>

            <div className="space-y-1 border-t border-slate-800 pt-2 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-400">Canone Lordo Mensile / Annuo ({listing.sqm} mq):</span>
                <span className="font-bold text-white">
                  {formatEur(simResult.longTermMonthlyGross)}/m · {formatEur(simResult.longTermAnnualGross)}/a
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">
                  Netto post Cedolare ({longTermTaxPct}%) & Gestione (5%):
                </span>
                <span className="font-bold text-teal-300">
                  {formatEur(simResult.longTermMonthlyNet)}/m · {formatEur(simResult.longTermAnnualNet)}/a
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">ROI Netto Locazione Classica:</span>
                <span className="font-extrabold text-white">{simResult.longTermNetYieldPct}% / anno</span>
              </div>
              <div
                className={`flex justify-between border-t border-slate-800 pt-1.5 font-extrabold ${
                  simResult.longTermMonthlyDeltaAfterMortgage >= 0
                    ? 'text-emerald-400'
                    : 'text-amber-300'
                }`}
              >
                <span>Saldo Mensile Affitto Netto vs Rata Mutuo:</span>
                <span>
                  {simResult.longTermMonthlyDeltaAfterMortgage >= 0 ? '+' : ''}
                  {formatEur(simResult.longTermMonthlyDeltaAfterMortgage)}/mese
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CRM PIPELINE, NEGOTIATION OFFER SCRIPT & SOPRALLUOGO CHECKLIST */}
      {activeTab === 'crm' && (
        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {/* CRM Stage Selector */}
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
            <div className="font-bold text-white">Stato Pipeline Trattativa</div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(CRM_STAGES) as CrmStage[]).map((st) => {
                const active = currentMeta.stage === st;
                const meta = CRM_STAGES[st];
                return (
                  <button
                    key={st}
                    onClick={() => onUpdateUserMeta(listing.id, { stage: st })}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                      active
                        ? meta.badgeClass + ' ring-1 ring-white/30'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {meta.icon} {meta.short}
                  </button>
                );
              })}
            </div>

            {/* Personal Notes */}
            <div className="pt-2">
              <label className="mb-1 block text-[11px] text-slate-400">
                Note Personali Sopralluogo / Agenzia (salvate sul dispositivo)
              </label>
              <textarea
                rows={3}
                value={currentMeta.personalNotes}
                onChange={(e) => onUpdateUserMeta(listing.id, { personalNotes: e.target.value })}
                placeholder="Es. Parlato con agente Marco, tetto rifatto nel 2022, proprietario disposto a chiudere entro marzo..."
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Smart Negotiation Strategy & Ready Message */}
          <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-300">
                🎯 Strategia d’Offerta & Messaggio Agenzia
              </span>
              <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                Sconto consigliato -{quickFin.suggestedDiscountPct}%
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-300">La tua offerta target (€):</span>
              <input
                type="number"
                step={1000}
                value={targetOffer}
                onChange={(e) =>
                  onUpdateUserMeta(listing.id, { customOfferEur: Number(e.target.value) })
                }
                className="w-32 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-bold text-emerald-300"
              />
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-[11px] leading-relaxed text-slate-300">
              {negotiationScript}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(negotiationScript);
                  setCopiedScript(true);
                  setTimeout(() => setCopiedScript(false), 2500);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 py-2 font-bold text-white hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5 text-amber-400" />
                {copiedScript ? 'Copiato!' : 'Copia Testo'}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(negotiationScript)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) =>
                  handleExternalLinkClick(
                    e,
                    `https://wa.me/?text=${encodeURIComponent(negotiationScript)}`
                  )
                }
                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 font-bold text-slate-950 hover:bg-emerald-400"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Invia su WhatsApp
              </a>
            </div>
          </div>

          {/* Due Diligence Checklist */}
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">
                <CheckSquare className="mr-1.5 inline h-3.5 w-3.5 text-sky-400" />
                Checklist Due Diligence & Sopralluogo
              </span>
              <span className="text-[11px] font-bold text-sky-300">
                {currentMeta.checkedItems.length}/{DUE_DILIGENCE_CHECKLIST.length} verificati
              </span>
            </div>

            <div className="space-y-1.5 pt-1">
              {DUE_DILIGENCE_CHECKLIST.map((item) => {
                const checked = currentMeta.checkedItems.includes(item.id);
                return (
                  <label
                    key={item.id}
                    onClick={() => toggleChecklistItem(item.id)}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2 transition ${
                      checked
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                        : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {}}
                      className="mt-0.5 rounded border-slate-600 accent-emerald-500"
                    />
                    <div className="text-[11px] leading-snug">
                      <span className="mr-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-400">
                        {item.category}
                      </span>
                      {item.label}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
