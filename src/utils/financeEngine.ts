import { CrmStage, EnrichedListing, MacroAreaId, PropertyCondition } from '../types';

export const CRM_STAGES: Record<
  CrmStage,
  { label: string; short: string; badgeClass: string; icon: string }
> = {
  none: {
    label: 'Da valutare',
    short: 'Nuovo',
    badgeClass: 'bg-slate-800 text-slate-400 border-slate-700',
    icon: '⚪',
  },
  shortlist: {
    label: 'Interessante / Shortlist',
    short: 'Shortlist',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    icon: '⭐',
  },
  to_call: {
    label: 'Da chiamare Agenzia',
    short: 'Da chiamare',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    icon: '📞',
  },
  visit_scheduled: {
    label: 'Visita Fissata',
    short: 'Visita Fissata',
    badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    icon: '📅',
  },
  visited: {
    label: 'Visitato / Sopralluogo fatto',
    short: 'Visitato',
    badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    icon: '👀',
  },
  negotiating: {
    label: 'In Trattativa / Proposta',
    short: 'Trattativa',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    icon: '🤝',
  },
  discarded: {
    label: 'Scartato (Nascondi)',
    short: 'Scartato',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    icon: '🚫',
  },
};

export const DUE_DILIGENCE_CHECKLIST: { id: string; category: string; label: string }[] = [
  { id: 'urbanistica', category: 'Documenti', label: 'Conformità urbanistica e planimetria catastale allineata' },
  { id: 'agibilita', category: 'Documenti', label: 'Certificato di agibilità / assenza abusi o sanatorie aperte' },
  { id: 'provenienza', category: 'Documenti', label: 'Atto di provenienza verificato (no donazioni critiche / ipoteche)' },
  { id: 'umidita_volte', category: 'Struttura', label: 'Assenza umidità di risalita / integrità tufo, pietra leccese o solai' },
  { id: 'acquedotto', category: 'Impianti', label: 'Allaccio Acquedotto Pugliese + fognatura (o fossa Imhoff a norma)' },
  { id: 'impianti', category: 'Impianti', label: 'Impianto elettrico/idrico/clima funzionante o preventivato' },
  { id: 'condominio', category: 'Spese', label: 'Spese condominiali ordinarie basse e nessun lavoro straordinario deliberato' },
  { id: 'esposizione', category: 'Vivibilità', label: 'Luminosità, esposizione solare e ventilazione naturale' },
  { id: 'parcheggio', category: 'Vivibilità', label: 'Facilità di parcheggio anche in alta stagione (luglio/agosto)' },
  { id: 'cin_bnb', category: 'Rendita', label: 'Idoneità per CIN / Affitti Brevi (nessun divieto regolamento condominiale)' },
];

export function defaultRenovationEurSqm(condition: PropertyCondition): number {
  switch (condition) {
    case 'nuovo_ristrutturato':
      return 0;
    case 'abitabile':
      return 160;
    case 'da_ristrutturare':
      return 680;
    case 'grezzo_rudere':
      return 980;
  }
}

export function estimateTourismParams(listing: EnrichedListing): {
  nightlyRateEur: number;
  occupiedNights: number;
} {
  const macroBaseAdr: Record<MacroAreaId, number> = {
    gargano_daunia: 115,
    bat: 105,
    terra_di_bari: 125,
    valle_ditria_brindisi: 145,
    taranto_arco_ionico: 100,
    salento_adriatico_lecce: 135,
    salento_ionico_leuca: 135,
  };

  let adr = macroBaseAdr[listing.macroArea] || 110;
  // Adjust by size/rooms
  adr += Math.max(0, (listing.rooms - 2) * 24);
  if (listing.category === 'villa' || listing.category === 'tipico_pugliese') adr += 45;
  if (listing.seaDistanceKm <= 0.5) adr += 28;
  else if (listing.seaDistanceKm <= 2) adr += 14;

  let nights = 92;
  if (listing.municipality === 'Lecce' || listing.municipality === 'Bari' || listing.municipality === 'Trani' || listing.municipality === 'Alberobello' || listing.municipality === 'Polignano a Mare' || listing.municipality === 'Monopoli' || listing.municipality === 'Ostuni') {
    nights = 145; // Year-round art/tourism cities
  } else if (listing.seaDistanceKm <= 1.5) {
    nights = 112; // Prime beach towns May-Oct
  }

  return {
    nightlyRateEur: Math.round(adr / 5) * 5,
    occupiedNights: nights,
  };
}

export interface QuickFinancialSummary {
  monthlyMortgageEur: number;
  zoneRentEurSqmMonth: number;
  estimatedMonthlyLongTermRentEur: number;
  longTermGrossYieldPct: number;
  longTermNetYieldPct: number;
  rentMinusMortgageMonthlyEur: number;
  estimatedGrossRentYear: number;
  estimatedNetYieldPct: number;
  suggestedOpeningOfferEur: number;
  suggestedDiscountPct: number;
}

export function computeQuickFinancials(
  listing: EnrichedListing,
  ltvPct = 80,
  years = 25,
  annualRatePct = 3.15
): QuickFinancialSummary {
  const loanPrincipal = listing.currentPrice * (ltvPct / 100);
  const monthlyRate = annualRatePct / 100 / 12;
  const n = years * 12;
  const monthlyMortgageEur =
    monthlyRate > 0
      ? Math.round(
          (loanPrincipal * (monthlyRate * Math.pow(1 + monthlyRate, n))) /
            (Math.pow(1 + monthlyRate, n) - 1)
        )
      : Math.round(loanPrincipal / n);

  const { nightlyRateEur, occupiedNights } = estimateTourismParams(listing);
  const estimatedGrossRentYear = nightlyRateEur * occupiedNights;
  const renoEstimate = defaultRenovationEurSqm(listing.condition) * listing.sqm;
  const acquisitionOverhead =
    listing.sellerType === 'private' || listing.category === 'asta_opportunita' ? 1.035 : 1.07;
  const totalCapital = listing.currentPrice * acquisitionOverhead + renoEstimate;
  // Net after 21% cedolare secca + ~18% OTA/cleaning/utilities
  const netRentYear = estimatedGrossRentYear * 0.61;
  const estimatedNetYieldPct =
    totalCapital > 0 ? Number(((netRentYear / totalCapital) * 100).toFixed(1)) : 0;

  // Long-term residential rental (4+4 / 3+2) based on zone €/mq/month benchmark
  const zoneRentEurSqmMonth = listing.zoneRentEurSqmMonth || 8.0;
  const estimatedMonthlyLongTermRentEur =
    listing.estimatedMonthlyRentEur || Math.round(listing.sqm * zoneRentEurSqmMonth);
  const annualGrossLongRent = estimatedMonthlyLongTermRentEur * 12;
  const longTermGrossYieldPct =
    listing.currentPrice > 0
      ? Number(((annualGrossLongRent / listing.currentPrice) * 100).toFixed(1))
      : 0;
  // Net long-term after 21% cedolare secca & ~6% annual maintenance/vacancy allowance
  const netAnnualLongRent = annualGrossLongRent * 0.73;
  const longTermNetYieldPct =
    totalCapital > 0 ? Number(((netAnnualLongRent / totalCapital) * 100).toFixed(1)) : 0;
  const rentMinusMortgageMonthlyEur =
    Math.round(netAnnualLongRent / 12) - monthlyMortgageEur;

  // Compute smart negotiation offer
  let discount = 7;
  if (listing.category === 'asta_opportunita') {
    discount = 0; // Auctions already show minimum bid
  } else {
    if (listing.daysOnMarket >= 90) discount += 5;
    if (listing.vsZoneAvgPct > 0) discount += Math.min(8, Math.round(listing.vsZoneAvgPct * 0.4));
    if (listing.condition === 'da_ristrutturare') discount += 3;
    if (listing.dropFromInitialPct >= 10) discount = Math.max(5, discount - 2);
  }
  const suggestedDiscountPct = Math.min(20, discount);
  const suggestedOpeningOfferEur =
    Math.round((listing.currentPrice * (1 - suggestedDiscountPct / 100)) / 1000) * 1000;

  return {
    monthlyMortgageEur,
    zoneRentEurSqmMonth,
    estimatedMonthlyLongTermRentEur,
    longTermGrossYieldPct,
    longTermNetYieldPct,
    rentMinusMortgageMonthlyEur,
    estimatedGrossRentYear,
    estimatedNetYieldPct,
    suggestedOpeningOfferEur,
    suggestedDiscountPct,
  };
}

export function calculateDetailedSimulation(params: {
  purchasePrice: number;
  sqm: number;
  isFirstHome: boolean;
  isAuction: boolean;
  agencyFeePct: number;
  renovationPerSqm: number;
  ltvPct: number;
  years: number;
  interestRatePct: number;
  nightlyRateEur: number;
  occupiedNights: number;
  rentEurSqmMonth?: number;
  longTermTaxPct?: number;
}) {
  // Taxes: cadastral value typically ~45-55% of market value in Puglia
  const estimatedCadastralBase = params.purchasePrice * 0.48;
  const registrationTax = params.isFirstHome
    ? Math.max(1000, Math.round(estimatedCadastralBase * 0.02))
    : Math.max(1000, Math.round(estimatedCadastralBase * 0.09));

  const notaryFee = params.isAuction ? 800 : Math.round(1800 + params.purchasePrice * 0.006);
  const agencyFeeWithVat = params.isAuction
    ? 0
    : Math.round(params.purchasePrice * (params.agencyFeePct / 100) * 1.22);

  const renovationCost = Math.round(params.sqm * params.renovationPerSqm);
  const taxCredit10Years = Math.round(Math.min(renovationCost, 96000) * (params.isFirstHome ? 0.5 : 0.36));

  const totalInvestment =
    params.purchasePrice + registrationTax + notaryFee + agencyFeeWithVat + renovationCost;

  const loanAmount = Math.round(params.purchasePrice * (params.ltvPct / 100));
  const cashNeededUpfront = totalInvestment - loanAmount;

  const r = params.interestRatePct / 100 / 12;
  const n = params.years * 12;
  const monthlyMortgage =
    loanAmount <= 0
      ? 0
      : r > 0
      ? Math.round((loanAmount * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1))
      : Math.round(loanAmount / n);

  const totalInterestPaid = Math.max(0, monthlyMortgage * n - loanAmount);
  const recommendedNetMonthlyIncome = Math.round(monthlyMortgage / 0.32);

  // Short-term rental / B&B yield
  const grossAnnualRevenue = params.nightlyRateEur * params.occupiedNights;
  const otaAndManagementCosts = Math.round(grossAnnualRevenue * 0.18 + 900); // portals + utilities/cleaning
  const cedolareSeccaTax = Math.round(grossAnnualRevenue * 0.21);
  const netAnnualRent = Math.max(0, grossAnnualRevenue - otaAndManagementCosts - cedolareSeccaTax);
  const netAnnualCashflowAfterMortgage = netAnnualRent - monthlyMortgage * 12;
  const netYieldPct =
    totalInvestment > 0 ? Number(((netAnnualRent / totalInvestment) * 100).toFixed(2)) : 0;
  const cashOnCashPct =
    cashNeededUpfront > 0
      ? Number(
          (((netAnnualCashflowAfterMortgage + taxCredit10Years / 10) / cashNeededUpfront) * 100).toFixed(2)
        )
      : 0;
  const paybackYears =
    netAnnualRent > 0 ? Number((totalInvestment / netAnnualRent).toFixed(1)) : 99;

  // Long-term residential rental (4+4 libero 21% or 3+2 canone concordato 10%)
  const effectiveRentSqm = params.rentEurSqmMonth ?? 8.0;
  const ltTaxRate = (params.longTermTaxPct ?? 21) / 100;
  const longTermMonthlyGross = Math.round(params.sqm * effectiveRentSqm);
  const longTermAnnualGross = longTermMonthlyGross * 12;
  const longTermAnnualTax = Math.round(longTermAnnualGross * ltTaxRate);
  const longTermAnnualMaint = Math.round(longTermAnnualGross * 0.05);
  const longTermAnnualNet = Math.max(
    0,
    longTermAnnualGross - longTermAnnualTax - longTermAnnualMaint
  );
  const longTermMonthlyNet = Math.round(longTermAnnualNet / 12);
  const longTermNetYieldPct =
    totalInvestment > 0 ? Number(((longTermAnnualNet / totalInvestment) * 100).toFixed(2)) : 0;
  const longTermMonthlyDeltaAfterMortgage = longTermMonthlyNet - monthlyMortgage;

  return {
    registrationTax,
    notaryFee,
    agencyFeeWithVat,
    renovationCost,
    taxCredit10Years,
    totalInvestment,
    loanAmount,
    cashNeededUpfront,
    monthlyMortgage,
    totalInterestPaid,
    recommendedNetMonthlyIncome,
    grossAnnualRevenue,
    otaAndManagementCosts,
    cedolareSeccaTax,
    netAnnualRent,
    netAnnualCashflowAfterMortgage,
    netYieldPct,
    cashOnCashPct,
    paybackYears,
    longTermMonthlyGross,
    longTermAnnualGross,
    longTermMonthlyNet,
    longTermAnnualNet,
    longTermNetYieldPct,
    longTermMonthlyDeltaAfterMortgage,
  };
}
