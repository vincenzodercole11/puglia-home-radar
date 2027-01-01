import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Flame, Layers, LocateFixed, Ruler, Sparkles, X } from 'lucide-react';
import { MAP_PRESETS } from '../data/taxonomy';
import { EnrichedListing, MacroAreaId } from '../types';

interface PugliaMapProps {
  listings: EnrichedListing[];
  totalUnfilteredCount: number;
  fitTrigger: number;
  selectedId: string | null;
  activeMacroArea: MacroAreaId | 'all';
  onSelectListing: (listing: EnrichedListing) => void;
  onSelectMacroPreset: (area: MacroAreaId | 'all') => void;
  onResetFilters: () => void;
  onSwitchToList?: () => void;
  onNotify?: (msg: string) => void;
}

type TileStyle = 'topo' | 'osm' | 'dark' | 'satellite';
type PinColorMode = 'alerts' | 'heatmap_sqm';

const TILE_LAYERS: Record<TileStyle, { label: string; url: string; attribution: string }> = {
  topo: {
    label: 'Chiara',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri, OpenStreetMap contributors',
  },
  osm: {
    label: 'Strade',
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

function getPinClassAndBadge(
  item: EnrichedListing,
  mode: PinColorMode
): { cls: string; badge: string } {
  if (mode === 'heatmap_sqm') {
    const sqmPrice = item.pricePerSqm;
    const badge = `${sqmPrice}€/mq`;
    if (sqmPrice < 950) return { cls: 'radar-pin-heat-1', badge };
    if (sqmPrice < 1450) return { cls: 'radar-pin-heat-2', badge };
    if (sqmPrice < 1950) return { cls: 'radar-pin-heat-3', badge };
    if (sqmPrice < 2550) return { cls: 'radar-pin-heat-4', badge };
    return { cls: 'radar-pin-heat-5', badge };
  }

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
  totalUnfilteredCount,
  fitTrigger,
  selectedId,
  activeMacroArea,
  onSelectListing,
  onSelectMacroPreset,
  onResetFilters,
  onSwitchToList,
  onNotify,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const focusRingsLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsLayerRef = useRef<L.LayerGroup | null>(null);
  const rulerLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectListing);
  onSelectRef.current = onSelectListing;

  const [tileStyle, setTileStyle] = useState<TileStyle>('topo');
  const [pinMode, setPinMode] = useState<PinColorMode>('alerts');
  const [showFocusZones, setShowFocusZones] = useState<boolean>(true);
  const [measureMode, setMeasureMode] = useState<boolean>(false);
  const [measurePts, setMeasurePts] = useState<L.LatLng[]>([]);
  const [measuredText, setMeasuredText] = useState<string | null>(null);

  const measureModeRef = useRef(measureMode);
  measureModeRef.current = measureMode;

  // Initialize Leaflet map
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [40.95, 16.95],
      zoom: 8,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tile = L.tileLayer(TILE_LAYERS[tileStyle].url, {
      attribution: TILE_LAYERS[tileStyle].attribution,
      maxZoom: 19,
    }).addTo(map);

    const focusRings = L.layerGroup().addTo(map);
    const gpsLayer = L.layerGroup().addTo(map);
    const rulerLayer = L.layerGroup().addTo(map);
    const markers = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tile;
    focusRingsLayerRef.current = focusRings;
    gpsLayerRef.current = gpsLayer;
    rulerLayerRef.current = rulerLayer;
    markersLayerRef.current = markers;

    // Distance ruler map click listener
    map.on('click', (ev: L.LeafletMouseEvent) => {
      if (!measureModeRef.current) return;
      setMeasurePts((prev) => {
        if (prev.length >= 2) return [ev.latlng];
        return [...prev, ev.latlng];
      });
    });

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

  // Render Distance Ruler line & endpoints
  useEffect(() => {
    const group = rulerLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (measurePts.length === 0) {
      setMeasuredText(null);
      return;
    }

    measurePts.forEach((pt) => {
      L.circleMarker(pt, {
        radius: 6,
        color: '#f59e0b',
        fillColor: '#fbbf24',
        fillOpacity: 1,
        weight: 2,
      }).addTo(group);
    });

    if (measurePts.length === 2) {
      const distMeters = measurePts[0].distanceTo(measurePts[1]);
      const label =
        distMeters < 1000
          ? `${Math.round(distMeters)} metri`
          : `${(distMeters / 1000).toFixed(2)} km`;
      setMeasuredText(label);

      L.polyline(measurePts, {
        color: '#f59e0b',
        weight: 3,
        dashArray: '8 6',
      }).addTo(group);
    } else {
      setMeasuredText('Tocca il 2° punto sulla mappa...');
    }
  }, [measurePts]);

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
      L.circle(preset.center, {
        radius: preset.radiusMeters,
        color: preset.colorHex,
        weight: isFocused ? 2.5 : 1.5,
        dashArray: isFocused ? undefined : '6 6',
        fillColor: preset.colorHex,
        fillOpacity: isFocused ? 0.1 : 0.04,
        interactive: false,
      }).addTo(group);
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
      const { cls, badge } = getPinClassAndBadge(item, pinMode);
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
        iconSize: [128, 34],
        iconAnchor: [64, 17],
      });

      const marker = L.marker([item.lat, item.lng], {
        icon,
        interactive: true,
        bubblingMouseEvents: false,
        zIndexOffset: isSelected ? 1000 : item.dropFromInitialPct >= 10 ? 500 : 100,
      });

      const triggerSelect = () => {
        if (measureModeRef.current) {
          setMeasurePts((prev) =>
            prev.length >= 2
              ? [L.latLng(item.lat, item.lng)]
              : [...prev, L.latLng(item.lat, item.lng)]
          );
          return;
        }
        onSelectRef.current(item);
      };

      marker.on('click', triggerSelect);

      // Direct touch/pointer tap handler so mobile finger taps with tiny jitter still open the listing reliably
      marker.on('add', () => {
        const el = marker.getElement();
        if (!el) return;
        let startX = 0;
        let startY = 0;
        el.addEventListener(
          'pointerdown',
          (ev: PointerEvent) => {
            startX = ev.clientX;
            startY = ev.clientY;
          },
          { passive: true }
        );
        el.addEventListener('pointerup', (ev: PointerEvent) => {
          const moved = Math.hypot(ev.clientX - startX, ev.clientY - startY);
          if (moved < 14) {
            ev.stopPropagation();
            triggerSelect();
          }
        });
      });

      marker.addTo(group);
    });
  }, [listings, selectedId, pinMode]);

  const fitFilteredBounds = () => {
    const map = mapRef.current;
    if (!map || listings.length === 0) return;
    map.invalidateSize();
    const bounds = L.latLngBounds(listings.map((l) => [l.lat, l.lng] as [number, number]));
    map.fitBounds(bounds.pad(0.2), { maxZoom: 14 });
  };

  // Automatically zoom/pan map to filtered results whenever user applies a filter or bumps fitTrigger!
  useEffect(() => {
    const map = mapRef.current;
    if (!map || listings.length === 0) return;
    if (fitTrigger > 0 || (totalUnfilteredCount > 0 && listings.length < totalUnfilteredCount)) {
      const timer = setTimeout(() => {
        map.invalidateSize();
        const bounds = L.latLngBounds(listings.map((l) => [l.lat, l.lng] as [number, number]));
        map.fitBounds(bounds.pad(0.22), { maxZoom: 14, animate: true });
      }, 90);
      return () => clearTimeout(timer);
    }
  }, [fitTrigger, listings.length, totalUnfilteredCount]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      onNotify?.('Geolocalizzazione GPS non supportata dal browser.');
      return;
    }
    onNotify?.('📍 Ricerca posizione GPS in corso...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const map = mapRef.current;
        const gpsGroup = gpsLayerRef.current;
        if (gpsGroup) {
          gpsGroup.clearLayers();
          L.circle([lat, lng], {
            radius: 3500,
            color: '#38bdf8',
            weight: 2,
            fillColor: '#38bdf8',
            fillOpacity: 0.12,
            interactive: false,
          }).addTo(gpsGroup);
          L.circleMarker([lat, lng], {
            radius: 8,
            color: '#ffffff',
            weight: 2.5,
            fillColor: '#0284c7',
            fillOpacity: 1,
          })
            .bindTooltip('La tua posizione GPS', { direction: 'top' })
            .addTo(gpsGroup);
        }
        map?.flyTo([lat, lng], 13, { duration: 0.9 });
        const userLatLng = L.latLng(lat, lng);
        const nearby = listings.filter(
          (l) => userLatLng.distanceTo([l.lat, l.lng]) <= 5000
        ).length;
        onNotify?.(`📍 Posizione trovata! ${nearby} immobili monitorati entro 5 km da te.`);
      },
      () => {
        onNotify?.('Impossibile leggere il GPS: verifica i permessi di posizione.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl ${
        tileStyle === 'dark' ? 'map-tiles-dark' : ''
      }`}
    >
      {/* Top Floating Controls */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-[500] flex flex-col gap-1.5">
        {/* Row 1: 7 Macrozone Quick Jump */}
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
        </div>

        {/* Row 2: Tools (GPS Near Me, Heatmap €/mq, Ruler, Fit Bounds, Map Layers) */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="no-scrollbar pointer-events-auto flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur-md">
            <button
              onClick={handleLocateMe}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-sky-500/20 px-2 py-1 text-[11px] font-bold text-sky-300 ring-1 ring-sky-400/40 hover:bg-sky-500/30"
              title="Trova immobili vicino alla tua posizione GPS"
            >
              <Crosshair className="h-3.5 w-3.5" />
              Vicino a Me
            </button>

            <button
              onClick={() => setPinMode((m) => (m === 'alerts' ? 'heatmap_sqm' : 'alerts'))}
              className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                pinMode === 'heatmap_sqm'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
              title="Colora i pin in base al prezzo €/mq (Heatmap convenienza)"
            >
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              {pinMode === 'heatmap_sqm' ? 'Heatmap €/mq ON' : '€/mq'}
            </button>

            <button
              onClick={() => {
                setMeasureMode((v) => !v);
                setMeasurePts([]);
              }}
              className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                measureMode
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
              title="Misura distanza in linea d'aria tra 2 punti o dal mare"
            >
              <Ruler className="h-3.5 w-3.5" />
              Misura
            </button>

            <button
              onClick={fitFilteredBounds}
              className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-800"
              title="Inquadra tutti i risultati filtrati"
            >
              <LocateFixed className="h-3.5 w-3.5 text-amber-400" />
              <span>({listings.length})</span>
            </button>
          </div>

          <div className="no-scrollbar pointer-events-auto flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur-md">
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
              title="Mostra/nascondi i 7 perimetri Macrozone Puglia"
            >
              <Sparkles className="mr-0.5 inline h-3 w-3" />7 Zone
            </button>
          </div>
        </div>
      </div>

      {/* Empty State Overlay when filters return 0 listings */}
      {listings.length === 0 && totalUnfilteredCount > 0 && (
        <div className="pointer-events-auto absolute inset-x-4 top-1/2 z-[650] mx-auto max-w-sm -translate-y-1/2 rounded-2xl border border-rose-500/50 bg-slate-950/95 p-5 text-center shadow-2xl backdrop-blur-md">
          <div className="text-sm font-extrabold text-white">
            Nessun immobile con questi filtri
          </div>
          <p className="mt-1 text-xs text-slate-400">
            La combinazione selezionata ha restituito 0 risultati sui {totalUnfilteredCount} immobili attivi.
          </p>
          <button
            onClick={onResetFilters}
            className="mt-3 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
          >
            Azzera Filtri e Mostra Tutti ({totalUnfilteredCount})
          </button>
        </div>
      )}

      {/* Floating Mobile Pill at Bottom Right to open Filtered List directly from Map */}
      {listings.length > 0 && listings.length < totalUnfilteredCount && onSwitchToList && (
        <button
          onClick={onSwitchToList}
          className="pointer-events-auto absolute bottom-4 left-3 z-[600] flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-xl sm:hidden"
        >
          📋 Apri Lista ({listings.length} filtrati)
        </button>
      )}

      {/* Active Distance Ruler Banner */}
      {measureMode && (
        <div className="pointer-events-auto absolute bottom-14 left-1/2 z-[600] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-amber-500/60 bg-slate-950/95 px-3.5 py-2 text-xs font-bold text-amber-200 shadow-2xl">
          <Ruler className="h-4 w-4 text-amber-400" />
          <span>{measuredText || 'Tocca 2 punti o 2 pin sulla mappa per misurare la distanza'}</span>
          <button
            onClick={() => {
              setMeasurePts([]);
              setMeasureMode(false);
            }}
            className="ml-1 rounded-lg bg-slate-800 p-1 text-slate-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Left Legend */}
      <div className="pointer-events-auto absolute bottom-3 left-3 z-[500] hidden sm:flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-[11px] text-slate-300 shadow-lg backdrop-blur-md">
        {pinMode === 'heatmap_sqm' ? (
          <>
            <span className="font-bold text-slate-200">Heatmap €/mq:</span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600"></span> &lt;950€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-green-600"></span> 950-1.450€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-600"></span> 1.450-1.950€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-600"></span> 1.950-2.550€
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600"></span> &gt;2.550€
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500"></span> Ribasso ≥10%
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500"></span> Ribasso
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-violet-500"></span> Arbitraggio / Asta
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span> Sotto €/mq Zona
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500"></span> Standard
            </span>
          </>
        )}
      </div>

      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
};
