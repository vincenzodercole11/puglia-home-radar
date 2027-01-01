import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, LocateFixed, Sparkles } from 'lucide-react';
import { MAP_PRESETS } from '../data/taxonomy';
import { EnrichedListing, MacroAreaId } from '../types';

interface PugliaMapProps {
  listings: EnrichedListing[];
  selectedId: string | null;
  activeMacroArea: MacroAreaId | 'all';
  onSelectListing: (listing: EnrichedListing) => void;
  onSelectMacroPreset: (area: MacroAreaId | 'all') => void;
}

type TileStyle = 'topo' | 'osm' | 'dark' | 'satellite';

const TILE_LAYERS: Record<TileStyle, { label: string; url: string; attribution: string }> = {
  topo: {
    label: 'Chiara',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri, OpenStreetMap contributors',
  },
  osm: {
    label: 'Stradale',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  dark: {
    label: 'Dark',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Imagery',
  },
};

function getPinClassAndBadge(item: EnrichedListing): { cls: string; badge: string } {
  const types = item.alerts.map((a) => a.type);
  if (types.includes('strong_drop')) {
    return { cls: 'radar-pin-drop', badge: `▼${item.dropFromInitialPct}%` };
  }
  if (types.includes('cross_provider_diff') && item.dropFromInitialPct > 0) {
    return { cls: 'radar-pin-arb', badge: `▼${item.dropFromInitialPct}%·2P` };
  }
  if (types.includes('price_drop')) {
    return { cls: 'radar-pin-mild-drop', badge: `▼${item.dropFromInitialPct}%` };
  }
  if (types.includes('cross_provider_diff')) {
    return { cls: 'radar-pin-arb', badge: `≠Portali` };
  }
  if (types.includes('auction_deadline')) {
    return { cls: 'radar-pin-arb', badge: '⚖️ASTA' };
  }
  if (types.includes('below_zone_avg')) {
    return { cls: 'radar-pin-value', badge: `${item.vsZoneAvgPct}%/mq` };
  }
  return { cls: 'radar-pin-default', badge: item.daysOnMarket <= 7 ? 'NUOVO' : `${item.sqm}mq` };
}

export const PugliaMap: React.FC<PugliaMapProps> = ({
  listings,
  selectedId,
  activeMacroArea,
  onSelectListing,
  onSelectMacroPreset,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const focusRingsLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectListing);
  onSelectRef.current = onSelectListing;

  const [tileStyle, setTileStyle] = useState<TileStyle>('topo');
  const [showFocusZones, setShowFocusZones] = useState<boolean>(true);

  // Initialize Leaflet map + ResizeObserver so mobile viewport changes never leave blank areas
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [40.88, 17.18],
      zoom: 8,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tile = L.tileLayer(TILE_LAYERS[tileStyle].url, {
      attribution: TILE_LAYERS[tileStyle].attribution,
      maxZoom: 19,
    }).addTo(map);

    const focusRings = L.layerGroup().addTo(map);
    const markers = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tile;
    focusRingsLayerRef.current = focusRings;
    markersLayerRef.current = markers;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(el);

    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch tile style
  useEffect(() => {
    if (!mapRef.current) return;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }
    tileLayerRef.current = L.tileLayer(TILE_LAYERS[tileStyle].url, {
      attribution: TILE_LAYERS[tileStyle].attribution,
      maxZoom: 19,
    }).addTo(mapRef.current);
  }, [tileStyle]);

  // Draw all 7 Puglia Macrozone radar perimeters
  useEffect(() => {
    const group = focusRingsLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showFocusZones) return;

    MAP_PRESETS.forEach((preset) => {
      if (preset.id === 'all' || !preset.radiusMeters) return;
      const isFocused = activeMacroArea === preset.id;
      const circle = L.circle(preset.center, {
        radius: preset.radiusMeters,
        color: preset.colorHex,
        weight: isFocused ? 2.5 : 1.5,
        dashArray: isFocused ? undefined : '6 6',
        fillColor: preset.colorHex,
        fillOpacity: isFocused ? 0.1 : 0.04,
        interactive: false,
      });
      circle.addTo(group);
    });
  }, [showFocusZones, activeMacroArea]);

  // Fly to preset when activeMacroArea changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const preset = MAP_PRESETS.find((p) => p.id === activeMacroArea);
    if (preset) {
      map.invalidateSize();
      map.flyTo(preset.center, preset.zoom, { duration: 0.85 });
    }
  }, [activeMacroArea]);

  // Fly to selected listing
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;
    const found = listings.find((l) => l.id === selectedId);
    if (found) {
      const targetZoom = Math.max(map.getZoom(), 13);
      map.flyTo([found.lat, found.lng], targetZoom, { duration: 0.65 });
    }
  }, [selectedId]);

  // Render property markers
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    listings.forEach((item) => {
      const priceShort = `${Math.round(item.currentPrice / 1000)}k €`;
      const { cls, badge } = getPinClassAndBadge(item);
      const isSelected = item.id === selectedId;

      const html = `
        <div class="radar-pin ${cls} ${isSelected ? 'is-selected' : ''}" title="${item.title.replace(/"/g, '&quot;')}">
          <span>${priceShort}</span>
          <span class="radar-pin-badge">${badge}</span>
        </div>
      `;

      const icon = L.divIcon({
        className: 'radar-pin-wrapper',
        html,
        iconSize: [124, 34],
        iconAnchor: [62, 17],
      });

      const marker = L.marker([item.lat, item.lng], {
        icon,
        interactive: true,
        bubblingMouseEvents: false,
        zIndexOffset: isSelected ? 1000 : item.dropFromInitialPct >= 10 ? 500 : 100,
      });

      marker.on('click', () => {
        onSelectRef.current(item);
      });

      marker.addTo(group);
    });
  }, [listings, selectedId]);

  const fitFilteredBounds = () => {
    const map = mapRef.current;
    if (!map || listings.length === 0) return;
    map.invalidateSize();
    const bounds = L.latLngBounds(listings.map((l) => [l.lat, l.lng] as [number, number]));
    map.fitBounds(bounds.pad(0.18), { maxZoom: 14 });
  };

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl ${
        tileStyle === 'dark' ? 'map-tiles-dark' : ''
      }`}
    >
      {/* Compact Top Floating Controls (Mobile-first single-line scrollable pills) */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-[500] flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar pointer-events-auto flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur-md">
          {MAP_PRESETS.map((preset) => {
            const active = activeMacroArea === preset.id;
            return (
              <button
                key={preset.id}
                onClick={() => onSelectMacroPreset(preset.id)}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
                title={preset.description}
              >
                {preset.shortLabel}
              </button>
            );
          })}
          <button
            onClick={fitFilteredBounds}
            className="shrink-0 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
            title="Centra tutti i risultati filtrati"
          >
            <LocateFixed className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden md:inline">Inquadra ({listings.length})</span>
          </button>
        </div>

        {/* Tile & Radar Perimeter Switcher */}
        <div className="no-scrollbar pointer-events-auto flex items-center gap-1 self-start overflow-x-auto rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur-md sm:self-auto">
          <Layers className="ml-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
          {(Object.keys(TILE_LAYERS) as TileStyle[]).map((style) => (
            <button
              key={style}
              onClick={() => setTileStyle(style)}
              className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                tileStyle === style
                  ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {TILE_LAYERS[style].label}
            </button>
          ))}
          <button
            onClick={() => setShowFocusZones((v) => !v)}
            className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              showFocusZones
                ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
            title="Mostra/nascondi perimetri radar BAT e Salento"
          >
            <Sparkles className="inline h-3 w-3 mr-0.5" />
            Radar
          </button>
        </div>
      </div>

      {/* Bottom Left Legend */}
      <div className="pointer-events-auto absolute bottom-3 left-3 z-[500] hidden sm:flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-[11px] text-slate-300 shadow-lg backdrop-blur-md">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500"></span> Ribasso ≥10%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500"></span> Ribasso Prezzo
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-500"></span> Arbitraggio / Asta
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span> Sotto €/mq Zona
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-500"></span> Standard / Nuovo
        </span>
      </div>

      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
};
