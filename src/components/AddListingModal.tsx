import React, { useState } from 'react';
import { Bookmark, Download, Link2, PlusCircle, Upload, X } from 'lucide-react';
import {
  MUNICIPALITY_BENCHMARKS,
  PROPERTY_CATEGORIES,
  PROPERTY_CONDITIONS,
  PROVIDERS,
} from '../data/taxonomy';
import {
  PropertyCategory,
  PropertyCondition,
  PropertyListing,
  ProviderId,
} from '../types';
import {
  detectProviderFromUrl,
  inferCategoryFromText,
  inferMunicipalityFromText,
} from '../utils/alertEngine';

interface AddListingModalProps {
  isOpen: boolean;
  existingListings: PropertyListing[];
  onClose: () => void;
  onAddListing: (listing: PropertyListing) => void;
  onAttachProviderToExisting: (
    listingId: string,
    provider: ProviderId,
    url: string,
    price: number,
    agencyName: string
  ) => void;
  onImportJson: (listings: PropertyListing[]) => void;
}

export const AddListingModal: React.FC<AddListingModalProps> = ({
  isOpen,
  existingListings,
  onClose,
  onAddListing,
  onAttachProviderToExisting,
  onImportJson,
}) => {
  const [mode, setMode] = useState<'new' | 'attach' | 'bookmarklet'>('new');
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [municipality, setMunicipality] = useState('Trani');
  const [microZone, setMicroZone] = useState('Centro / Zona Mare');
  const [provider, setProvider] = useState<ProviderId>('immobiliare');
  const [category, setCategory] = useState<PropertyCategory>('appartamento');
  const [condition, setCondition] = useState<PropertyCondition>('abitabile');
  const [price, setPrice] = useState('185000');
  const [initialPrice, setInitialPrice] = useState('');
  const [sqm, setSqm] = useState('95');
  const [rooms, setRooms] = useState('3');
  const [seaDistanceKm, setSeaDistanceKm] = useState('0.5');
  const [agencyName, setAgencyName] = useState('Agenzia / Portale');
  const [attachTargetId, setAttachTargetId] = useState(existingListings[0]?.id || '');

  if (!isOpen) return null;

  const handleUrlPaste = (val: string) => {
    setUrl(val);
    if (!val) return;
    setProvider(detectProviderFromUrl(val));
    const city = inferMunicipalityFromText(val);
    setMunicipality(city);
    const bench = MUNICIPALITY_BENCHMARKS[city];
    if (bench) {
      setSeaDistanceKm(String(bench.seaKm));
    }
    setCategory(inferCategoryFromText(val));
    if (!title) {
      const cleanSlug = val
        .split('/')
        .filter(Boolean)
        .slice(-2)
        .join(' ')
        .replace(/[-_]/g, ' ');
      setTitle(`Immobile monitorato ${city} (${cleanSlug.slice(0, 42)})`);
    }
  };

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    const bench = MUNICIPALITY_BENCHMARKS[municipality] || MUNICIPALITY_BENCHMARKS.Trani;
    const numPrice = Number(price) || 150000;
    const numInit = initialPrice ? Number(initialPrice) : numPrice;
    const jitterLat = (Math.random() - 0.5) * 0.012;
    const jitterLng = (Math.random() - 0.5) * 0.012;
    const today = new Date().toISOString().slice(0, 10);

    const newItem: PropertyListing = {
      id: `watch-${Date.now()}`,
      title: title.trim() || `Immobile a ${municipality}`,
      macroArea: bench.macroArea,
      subZone: bench.subZone,
      province: bench.province,
      municipality,
      microZone: microZone.trim() || municipality,
      lat: Number((bench.lat + jitterLat).toFixed(4)),
      lng: Number((bench.lng + jitterLng).toFixed(4)),
      seaDistanceKm: Number(seaDistanceKm) || bench.seaKm,
      category,
      condition,
      strategies: ['prima_casa', 'casa_vacanze'],
      features: Number(seaDistanceKm) <= 0.6 ? ['vista_mare', 'terrazzo'] : ['terrazzo'],
      sqm: Number(sqm) || 90,
      rooms: Number(rooms) || 3,
      bathrooms: 1,
      currentPrice: numPrice,
      initialPrice: numInit,
      previousPrice: numInit,
      lastPriceChangeDate: numPrice < numInit ? today : undefined,
      listedAt: today,
      zoneBenchmarkEurSqm: bench.avgEurSqm,
      primaryProvider: provider,
      providers: [
        {
          provider,
          url: url.trim() || 'https://www.immobiliare.it/',
          price: numPrice,
          agencyName: agencyName.trim() || PROVIDERS[provider].name,
          lastChecked: new Date().toISOString(),
        },
      ],
      priceHistory:
        numInit !== numPrice
          ? [
              { date: today, price: numInit, provider, note: 'Prezzo iniziale riferimento' },
              { date: today, price: numPrice, provider, note: 'Prezzo attuale rilevato' },
            ]
          : [{ date: today, price: numPrice, provider, note: 'Inserito in Watchlist' }],
      description: `Aggiunto alla watchlist multi-provider (${PROVIDERS[provider].name}). Monitoraggio variazioni prezzo attivo.`,
      isCustomWatchlist: true,
    };

    onAddListing(newItem);
    onClose();
  };

  const handleSubmitAttach = (e: React.FormEvent) => {
    e.preventDefault();
    if (!attachTargetId) return;
    onAttachProviderToExisting(
      attachTargetId,
      provider,
      url.trim() || 'https://www.idealista.it/',
      Number(price) || 180000,
      agencyName.trim() || PROVIDERS[provider].name
    );
    onClose();
  };

  const appBaseUrl = window.location.origin + window.location.pathname;
  const bookmarkletHref = `javascript:(function(){var t=document.title||'Annuncio';var u=location.href;var body=document.body.innerText||'';var pm=body.match(/€\\s*([0-9]{2,3}(?:\\.[0-9]{3})+)/)||body.match(/([0-9]{2,3}(?:\\.[0-9]{3})+)\\s*€/);var p=pm?pm[1].replace(/\\./g,''):'';var sm=body.match(/([0-9]{2,3})\\s*m(?:q|²|2)/i);var s=sm?sm[1]:'';window.open('${appBaseUrl}?import_url='+encodeURIComponent(u)+'&import_title='+encodeURIComponent(t)+'&import_price='+p+'&import_sqm='+s,'_blank');})();`;

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(existingListings, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `puglia-home-radar-listings-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed)) {
          onImportJson(parsed);
          onClose();
        }
      } catch {
        alert('File JSON non valido');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="app-modal safe-app-shell fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-5 py-4">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-bold text-white">
              Aggiungi Offerta / Connettore Multi-Provider
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Chiudi"
            className="rounded-lg p-2.5 text-slate-300 hover:bg-slate-800 hover:text-white lg:p-1.5"
          >
            <X className="h-6 w-6 lg:h-5 lg:w-5" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-slate-800 bg-slate-950/60 px-5 py-2.5 text-xs">
          <button
            onClick={() => setMode('new')}
            className={`rounded-xl px-3 py-1.5 font-bold ${
              mode === 'new' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            + Nuovo Annuncio da URL
          </button>
          <button
            onClick={() => setMode('attach')}
            className={`rounded-xl px-3 py-1.5 font-bold ${
              mode === 'attach' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            🔀 Collega 2° Portale (Arbitraggio)
          </button>
          <button
            onClick={() => setMode('bookmarklet')}
            className={`rounded-xl px-3 py-1.5 font-bold ${
              mode === 'bookmarklet'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            ⚡ Bookmarklet 1-Click & Backup
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {mode === 'new' && (
            <form onSubmit={handleSubmitNew} className="space-y-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Incolla Link Annuncio (Immobiliare.it, Idealista, Casa.it, Subito, PVP Aste, Gate-away)
                </label>
                <div className="relative">
                  <Link2 className="absolute left-3 top-2.5 h-4 w-4 text-amber-400" />
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => handleUrlPaste(e.target.value)}
                    placeholder="https://www.immobiliare.it/annunci/..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Il parser riconosce automaticamente portale, comune BAT/Salento, coordinate e benchmark €/mq.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-slate-400">Titolo immobile</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Es. Trilocale vista mare Trani"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Comune (BAT / Salento)</label>
                  <select
                    value={municipality}
                    onChange={(e) => setMunicipality(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {Object.keys(MUNICIPALITY_BENCHMARKS).map((c) => (
                      <option key={c} value={c}>
                        {c} ({MUNICIPALITY_BENCHMARKS[c].province})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-slate-400">Provider</label>
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as ProviderId)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  >
                    {(Object.keys(PROVIDERS) as ProviderId[]).map((p) => (
                      <option key={p} value={p}>
                        {PROVIDERS[p].name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Prezzo Attuale €</label>
                  <input
                    type="number"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Prezzo Precedente € (opz.)</label>
                  <input
                    type="number"
                    value={initialPrice}
                    onChange={(e) => setInitialPrice(e.target.value)}
                    placeholder="Se già ribassato"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-slate-400">Superficie (mq)</label>
                  <input
                    type="number"
                    required
                    value={sqm}
                    onChange={(e) => setSqm(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Locali</label>
                  <input
                    type="number"
                    value={rooms}
                    onChange={(e) => setRooms(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Distanza Mare (km)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={seaDistanceKm}
                    onChange={(e) => setSeaDistanceKm(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-slate-400">Categoria</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PropertyCategory)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  >
                    {(Object.keys(PROPERTY_CATEGORIES) as PropertyCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {PROPERTY_CATEGORIES[c].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Stato</label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as PropertyCondition)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  >
                    {(Object.keys(PROPERTY_CONDITIONS) as PropertyCondition[]).map((c) => (
                      <option key={c} value={c}>
                        {PROPERTY_CONDITIONS[c].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Microzona / Quartiere</label>
                  <input
                    type="text"
                    value={microZone}
                    onChange={(e) => setMicroZone(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-slate-400">Venditore (Con o Senza Agenzia)</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAgencyName('Privato (Senza Agenzia)')}
                    className={`rounded-xl border py-2 font-bold transition ${
                      /^privato/i.test(agencyName)
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    👤 Privato · Senza Agenzia (0%)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAgencyName((curr) =>
                        /^privato/i.test(curr) ? 'Agenzia / Portale' : curr
                      )
                    }
                    className={`rounded-xl border py-2 font-bold transition ${
                      !/^privato/i.test(agencyName)
                        ? 'border-amber-400 bg-amber-500 text-slate-950'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    🏢 Con Agenzia
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-amber-500 py-2.5 font-bold text-slate-950 transition hover:bg-amber-400"
              >
                Aggiungi alla Mappa & Attiva Monitoraggio Prezzo
              </button>
            </form>
          )}

          {mode === 'attach' && (
            <form onSubmit={handleSubmitAttach} className="space-y-3">
              <p className="text-slate-300">
                Hai trovato lo <strong>stesso immobile</strong> pubblicato su un altro portale o da un'altra agenzia? Collegalo qui per calcolare subito lo spread e attivare l'alert <strong>Arbitraggio Multi-Provider</strong>.
              </p>
              <div>
                <label className="mb-1 block text-slate-400">Immobile esistente</label>
                <select
                  value={attachTargetId}
                  onChange={(e) => setAttachTargetId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  {existingListings.map((l) => (
                    <option key={l.id} value={l.id}>
                      [{l.municipality}] {l.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-slate-400">Secondo Portale</label>
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as ProviderId)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {(Object.keys(PROVIDERS) as ProviderId[]).map((p) => (
                      <option key={p} value={p}>
                        {PROVIDERS[p].name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Prezzo sul 2° Portale (€)</label>
                  <input
                    type="number"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-slate-400">URL Annuncio</label>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => handleUrlPaste(e.target.value)}
                    placeholder="https://www.idealista.it/..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Agenzia / Venditore</label>
                  <input
                    type="text"
                    value={agencyName}
                    onChange={(e) => setAgencyName(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Venditore (Con o Senza Agenzia)</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAgencyName('Privato (Senza Agenzia)')}
                    className={`rounded-xl border py-2 font-bold transition ${
                      /^privato/i.test(agencyName)
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    👤 Privato · Senza Agenzia (0%)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAgencyName((curr) =>
                        /^privato/i.test(curr) ? 'Agenzia / Portale' : curr
                      )
                    }
                    className={`rounded-xl border py-2 font-bold transition ${
                      !/^privato/i.test(agencyName)
                        ? 'border-amber-400 bg-amber-500 text-slate-950'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    🏢 Con Agenzia
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-violet-500 py-2.5 font-bold text-white hover:bg-violet-400"
              >
                Collega Portale & Ricalcola Arbitraggio
              </button>
            </form>
          )}

          {mode === 'bookmarklet' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
                  <Bookmark className="h-4 w-4" />
                  Bookmarklet Cattura Rapida dai Portali
                </div>
                <p className="mt-1.5 leading-relaxed text-slate-300">
                  Trascina il pulsante qui sotto nella barra dei Preferiti del browser. Quando navighi su{' '}
                  <strong>Immobiliare.it, Idealista, Casa.it o Subito.it</strong>, cliccalo per estrarre prezzo, mq e link dalla pagina aperta e inviarlo direttamente a Puglia Home Radar (aggirando qualsiasi blocco anti-bot cloud!):
                </p>
                <div className="mt-3">
                  <a
                    href={bookmarkletHref}
                    onClick={(e) => e.preventDefault()}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 font-extrabold text-slate-950 shadow-lg"
                    title="Trascinami nella barra dei preferiti!"
                  >
                    📲 + Puglia Home Radar
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 py-3 font-semibold text-slate-200 hover:border-slate-500"
                >
                  <Download className="h-4 w-4 text-sky-400" />
                  Esporta Database JSON
                </button>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 py-3 font-semibold text-slate-200 hover:border-slate-500">
                  <Upload className="h-4 w-4 text-emerald-400" />
                  Importa File JSON
                  <input type="file" accept=".json" onChange={handleFileImport} className="hidden" />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
